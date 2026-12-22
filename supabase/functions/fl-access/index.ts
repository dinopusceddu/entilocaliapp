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
async function mail(to: string, subject: string, body: string, url = '') {
  const escape = (s: string) =>
    s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const transport = nodemailer.createTransport({
    host: env('FL24_SMTP_HOST'),
    port: Number(env('FL24_SMTP_PORT') || 465),
    secure: (env('FL24_SMTP_PORT') || '465') === '465',
    requireTLS: true,
    auth: { user: env('FL24_SMTP_USER'), pass: env('FL24_SMTP_PASSWORD') },
    connectionTimeout: 10000,
  });
  await transport.sendMail({
    from: env('FL24_FROM'),
    to,
    subject: 'Toolbox Funzioni Locali · ' + subject,
    text: body + '\n' + url,
    html:
      '<img width="58" alt="FP CGIL Lombardia" src="' +
      site +
      '/logo.png"><h2>' +
      escape(subject) +
      '</h2><p>' +
      escape(body) +
      '</p>' +
      (url ? '<a href="' + escape(url) + '">Continua nella Toolbox</a>' : '') +
      '<p>FP CGIL Lombardia</p>',
  });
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
    if (!['apply', 'verify', 'integrate', 'recover', 'ask', 'reject', 'approve', 'resend'].includes(op))
      return reply('Operazione non disponibile', false);
    const admin = ['ask', 'reject', 'approve', 'resend'].includes(op);
    if (admin) {
      const {
        data: { user },
      } = await db.auth.getUser((req.headers.get('authorization') || '').replace(/^Bearer /, ''));
      if (!user) return reply('Sessione scaduta', false);
      actor = user.id;
    }
    if (
      !site.startsWith('https://') ||
      !env('FL24_SMTP_HOST') ||
      !env('FL24_FROM') ||
      !env('FL24_SMTP_PASSWORD') ||
      !env('FL24_SMTP_USER')
    )
      return reply('Servizio e-mail da configurare. Contatta l’amministratore.', false);
    const email = String(x.email || '')
      .trim()
      .toLowerCase();
    const token = crypto.randomUUID() + crypto.randomUUID(),
      digest = await hash(token);
    const reason = String(x.reason || '')
      .trim()
      .slice(0, 1500);
    if (!admin) {
      const ip =
        req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
      if ((await run('limit', { key: await hash('ip:' + ip) })) > 30)
        return reply('Troppe richieste. Riprova più tardi.', false);
      if (op === 'apply' || op === 'recover') {
        if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || email.length > 254 || x.website)
          return reply('Verificare i dati.', false);
        if ((await run('limit', { key: await hash(op + email) })) > 4) return reply(generic);
        if (op === 'recover') {
          const { data, error } = await db.auth.admin.generateLink({ type: 'recovery', email });
          if (!error && data.properties)
            await mail(
              email,
              'Recupero password',
              'Imposta una nuova password. Se non hai fatto richiesta, ignora il messaggio.',
              site + '/#fl24=recovery&key=' + data.properties.hashed_token,
            );
        } else {
          const data = await run(op, { email, details: details(x), version, hash: digest });
          if (data)
            await mail(
              email,
              'Verifica il tuo indirizzo',
              'Conferma la richiesta entro 24 ore.',
              site + '/#fl24=verify&key=' + token,
            );
        }
        return reply(generic);
      }
      if (op === 'integrate' && !reason) return reply('Inserire le informazioni richieste.', false);
      const data = await run(op, {
        old: await hash(String(x.key)),
        reason: op === 'integrate' ? reason : '',
      });
      try {
        await mail(data.email, 'Domanda ricevuta', 'La domanda è in attesa di valutazione regionale.');
      } catch {
        return reply('Domanda registrata. Ricevuta e-mail non consegnata.');
      }
      return reply('Domanda ricevuta. Riceverai l’esito via e-mail.');
    }
    const r = await run(op, { id, reason, hash: digest });
    if (op === 'ask' || op === 'reject') {
      try {
        await mail(
          r.email,
          op === 'ask' ? 'Integrazione richiesta' : 'Richiesta respinta',
          reason,
          op === 'ask' ? site + '/#fl24=integrate&key=' + token : '',
        );
      } catch {
        return reply('Decisione registrata. E-mail non consegnata.', false);
      }
    } else {
      try {
        const { data, error } = await db.auth.admin.generateLink({
          type: r.account ? 'recovery' : 'invite',
          email: r.email,
        });
        if (error || !data.user || !data.properties || (r.account && r.account !== data.user.id))
          throw Error();
        await run('bind', { id, account: data.user.id });
        await mail(
          r.email,
          'Richiesta approvata',
          'Completa l’attivazione scegliendo la tua password.',
          site + '/#fl24=' + (r.account ? 'recovery' : 'invite') + '&key=' + data.properties.hashed_token,
        );
        await run('sent', { id });
      } catch {
        await run('failed', { id });
        return reply('Invito non consegnato. Verifica e riprova.', false);
      }
    }
    return reply('Operazione completata.');
  } catch {
    return reply(
      op === 'verify' || op === 'integrate'
        ? 'Collegamento non valido o scaduto.'
        : 'Operazione non completata. Verifica i dati e riprova.',
      false,
    );
  }
});
