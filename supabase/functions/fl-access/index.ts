import { createClient } from 'npm:@supabase/supabase-js@2.49.8';
import nodemailer from 'npm:nodemailer@7.0.13';
import { details, version } from './fields.ts';
const env = (k: string) => Deno.env.get(k) || '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Cache-Control': 'no-store',
};
const reply = (message: string, ok = true) => Response.json({ message, ok }, { headers: cors });
const hash = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
const generic = 'Se la richiesta è valida, riceverai le istruzioni via e-mail.';
const site = env('FL24_SITE_URL').replace(/\/$/, '');
interface Delivery {
  id: string;
  email: string;
  account: string | null;
  delivery: {
    attempt: string;
    kind: 'verification' | 'receipt' | 'integration' | 'rejection' | 'invitation';
    reason: string | null;
  };
}
async function mail(to: string, subject: string, body: string, url = '') {
  const host = env('FL24_SMTP_HOST');
  const from = env('FL24_FROM');
  const user = env('FL24_SMTP_USER');
  const pass = env('FL24_SMTP_PASSWORD');
  if (!host || !from || !user || !pass || (url && !url.startsWith('https://'))) {
    throw Error('Configurazione e-mail incompleta');
  }
  const escape = (s: string) =>
    s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const port = Number(env('FL24_SMTP_PORT') || 465);
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  const sent = await transport.sendMail({
    from,
    to,
    subject: 'Toolbox Funzioni Locali · ' + subject,
    headers: { 'Auto-Submitted': 'auto-generated' },
    text: [body, url, 'FP CGIL Lombardia'].filter(Boolean).join('\n\n'),
    html:
      '<p>' +
      escape(body).replaceAll('\n', '<br>') +
      '</p>' +
      (url ? '<p><a href="' + escape(url) + '">Continua nella Toolbox</a></p>' : '') +
      '<p>FP CGIL Lombardia</p>',
  });
  if (!sent.accepted.length) throw Error('E-mail rifiutata dal server');
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let actor: string | null = null,
    op = '',
    id = '';
  const run = async (action: string, p: Record<string, unknown>) => {
    const { data, error } = await db.rpc('fl24_access', { op: action, p, actor_id: actor });
    if (error) throw error;
    return data;
  };
  try {
    if (req.method !== 'POST' || Number(req.headers.get('content-length')) > 16000)
      return reply('Richiesta non valida', false);
    const x = await req.json();
    op = String(x.op);
    id = String(x.id || '');
    const admin = ['ask', 'reject', 'approve', 'resend', 'retry_delivery'].includes(op);
    if (!admin && !['apply', 'verify', 'integrate', 'activate', 'recover'].includes(op))
      return reply('Operazione non disponibile', false);
    if (admin) {
      const {
        data: { user },
      } = await db.auth.getUser((req.headers.get('authorization') || '').replace(/^Bearer /, ''));
      if (!user) return reply('Sessione scaduta', false);
      actor = user.id;
    }
    const email = String(x.email || '')
      .trim()
      .toLowerCase();
    const token = crypto.randomUUID() + crypto.randomUUID(),
      digest = await hash(token);
    const link = (mode: string) => site + '/#fl24=' + mode + '&key=' + token;
    const deliver = async (result: Delivery) => {
      const { id, email, account, delivery } = result;
      const { attempt, kind, reason } = delivery;
      let status = 'accepted';
      try {
        switch (kind) {
          case 'verification':
            await mail(email, 'Verifica il tuo indirizzo', 'Conferma la richiesta entro 24 ore.', link('verify'));
            break;
          case 'receipt':
            await mail(email, 'Domanda ricevuta', 'La tua domanda di accesso è stata registrata.');
            break;
          case 'integration':
            await mail(
              email,
              'Integrazione richiesta',
              [reason, 'Integra la richiesta entro 7 giorni.'].filter(Boolean).join('\n\n'),
              link('integrate'),
            );
            break;
          case 'rejection':
            await mail(email, 'Richiesta respinta', reason || 'La domanda di accesso è stata respinta.');
            break;
          case 'invitation': {
            if (!account) {
              const savedAccount = await run('invitation_account', { id, attempt });
              if (savedAccount) {
                await run('bind', { id, attempt, account: savedAccount });
              } else {
                const { data, error } = await db.auth.admin.generateLink({ type: 'invite', email });
                if (error || !data.user) throw Error('Invito non associabile');
                await run('bind', { id, attempt, account: data.user.id });
              }
            }
            await mail(
              email,
              'Richiesta approvata',
              'Completa l’attivazione scegliendo la tua password.',
              link('activate'),
            );
            break;
          }
        }
      } catch {
        status = 'failed';
      }
      if (!(await run('delivery_finish', { id, attempt, status }))) throw Error('Esito già registrato');
      return status === 'accepted';
    };
    const reason = String(x.reason || '')
      .trim()
      .slice(0, 1500);
    if (!admin) {
      const ip =
        req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
      if ((await run('limit', { key: await hash('ip:' + ip) })) > 30)
        return reply('Troppe richieste. Riprova più tardi.', false);
      if (op === 'activate') {
        const key = typeof x.key === 'string' ? x.key : '';
        const password = typeof x.password === 'string' ? x.password : '';
        const expired = 'Collegamento non valido o scaduto. Chiedi il reinvio dell’invito.';
        if (key.length !== 72) return reply(expired, false);
        if (password.length < 10 || new TextEncoder().encode(password).length > 72)
          return reply('Scegli una password di almeno 10 caratteri, più breve se contiene molti caratteri speciali.', false);
        const activationHash = await hash(key);
        const account = await run('activation_target', { hash: activationHash });
        if (!account) return reply(expired, false);

        const { error } = await db.auth.admin.updateUserById(account, {
          password,
          email_confirm: true,
          app_metadata: { fl24_activation_hash: activationHash },
        });
        if (error?.code === 'weak_password')
          return reply('La password non è abbastanza sicura. Scegline un’altra.', false);
        if (error) {
          if (!(await run('activation_target', { hash: activationHash }))) return reply(expired, false);
          return reply('Non è stato possibile salvare la password. Riprova.', false);
        }
        return reply('Password impostata e accesso attivato. Accedi con la nuova password.');
      }
      if (op === 'apply' || op === 'recover') {
        if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || email.length > 254 || x.website)
          return reply('Verificare i dati.', false);
        if ((await run('limit', { key: await hash(op + email) })) > 4) return reply(generic);
        if (op === 'recover') {
          if (!(await run('recovery_allowed', { email }))) return reply(generic);
          const { data, error } = await db.auth.admin.generateLink({ type: 'recovery', email });
          if (!error && data.properties)
            await mail(
              email,
              'Recupero password',
              'Imposta una nuova password. Se non hai fatto richiesta, ignora il messaggio.',
              site + '/#fl24=recovery&key=' + data.properties.hashed_token,
            );
        } else {
          let application: ReturnType<typeof details>;
          try {
            application = details(x);
          } catch {
            return reply('Verificare i dati.', false);
          }
          const data = await run(op, { email, details: application, version, hash: digest });
          if (data) await deliver(data);
        }
        return reply(generic);
      }
      if (op === 'integrate' && !reason) return reply('Inserire le informazioni richieste.', false);
      const data = await run(op, {
        old: await hash(String(x.key)),
        reason: op === 'integrate' ? reason : '',
      });
      try {
        if (await deliver(data)) return reply('Domanda ricevuta. Riceverai l’esito via e-mail.');
      } catch {
        // The link already changed the request even if recording the SMTP result fails.
      }
      return reply('Domanda registrata. Invio della ricevuta e-mail non riuscito.');
    }
    const retry = op === 'retry_delivery' || op === 'resend';
    const result = await run(op, { id, kind: x.kind, reason: retry ? undefined : reason, hash: digest });
    try {
      if (await deliver(result)) return reply('E-mail accettata dal server di invio.');
    } catch {
      return reply('Esito dell’invio non disponibile. Controlla lo stato nello storico.', false);
    }
    return reply(
      retry ? 'Reinvio e-mail non riuscito.' : 'Decisione registrata. Invio e-mail non riuscito.',
      false,
    );
  } catch {
    if (op === 'apply' || op === 'recover') return reply(generic);
    return reply(
      op === 'verify' || op === 'integrate'
        ? 'Collegamento non valido o scaduto.'
        : 'Operazione non completata. Verifica i dati e riprova.',
      false,
    );
  }
});
