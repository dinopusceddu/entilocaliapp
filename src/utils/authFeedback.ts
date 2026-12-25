type AuthFlow = 'login' | 'registration' | 'recovery' | 'link' | 'password';

const checkSpam = 'Se non ricevi l’e-mail, controlla anche la cartella della posta indesiderata (spam).';

const fallback: Record<AuthFlow, string> = {
  login: 'Accesso non riuscito. Riprova.',
  registration: 'Non è stato possibile inviare la richiesta di accesso. Riprova.',
  recovery: 'Non è stato possibile inviare la richiesta di recupero. Riprova.',
  link: 'Non è stato possibile verificare il collegamento. Riprova.',
  password: 'Non è stato possibile aggiornare la password. Riprova.',
};

const legacyCodes: Record<string, string> = {
  'invalid login credentials': 'invalid_credentials',
  'email not confirmed': 'email_not_confirmed',
  'email link is invalid or has expired': 'otp_expired',
  'new password should be different from the old password.': 'same_password',
  'auth session missing!': 'session_not_found',
};

export function authErrorMessage(error: unknown, flow: AuthFlow): string {
  const { code, message, status, name } = (error ?? {}) as {
    code?: string;
    message?: string;
    status?: number;
    name?: string;
  };
  const authCode = code || legacyCodes[typeof message === 'string' ? message.trim().toLowerCase() : ''];

  if (status === 429 || authCode === 'over_request_rate_limit' || authCode === 'over_email_send_rate_limit') {
    return 'Troppe richieste. Riprova più tardi.';
  }
  if (name === 'AuthRetryableFetchError' || authCode === 'request_timeout') {
    return 'Servizio temporaneamente non disponibile. Riprova.';
  }
  switch (authCode) {
    case 'invalid_credentials':
      return 'E-mail o password non corretta.';
    case 'email_not_confirmed':
      return `Conferma il tuo indirizzo tramite il collegamento ricevuto via e-mail. ${checkSpam}`;
    case 'email_address_invalid':
      return 'Inserisci un indirizzo e-mail valido.';
    case 'weak_password':
      return 'La password non rispetta i requisiti di sicurezza. Scegline una più lunga e con caratteri diversi.';
    case 'same_password':
      return 'Scegli una password diversa da quella attuale.';
    case 'otp_expired':
    case 'invite_not_found':
    case 'flow_state_expired':
      return 'Collegamento non valido, scaduto o già utilizzato. Richiedine uno nuovo.';
    case 'session_not_found':
    case 'session_expired':
    case 'reauthentication_needed':
      return 'La sessione è scaduta. Accedi di nuovo.';
    default:
      return fallback[flow];
  }
}

export function accessEmailFeedback(operation: string, message: string): string {
  switch (operation) {
    case 'apply':
    case 'recover':
    case 'verify':
    case 'integrate':
      return `${message} ${checkSpam}`;
    default:
      return message;
  }
}
