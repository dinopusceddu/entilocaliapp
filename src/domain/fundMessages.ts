// Le chiavi restano nel risultato di calcolo. Tradurre solo al momento della consultazione.
const messages: Record<string, string> = {
  'CCNL2026-022-MS2021-MISSING': 'Indicare il monte salari 2021 per determinare l’importo massimo dell’incremento dello 0,22%.',
  'CCNL2026-022-MS2021-INVALID': 'Verificare il monte salari 2021 utilizzato per lo 0,22%. L’importo deve essere pari o superiore a zero.',
  'CCNL2026-022-AMOUNT-INVALID': 'Rettificare lo stanziamento relativo allo 0,22%. L’importo non può essere negativo.',
  'CCNL2026-022-SUPERAMENTO': 'Lo stanziamento supera il massimo consentito per l’incremento dello 0,22%. Verificare l’importo e il monte salari 2021.',
  'CCNL2026-022-COSFEL-UNDETERMINED': 'Indicare l’esito dell’approvazione della Commissione per la stabilità finanziaria degli enti locali (COSFEL) per l’incremento dello 0,22%.',
  CCNL_014_MS2021_MISSING: 'Acquisire il monte salari 2021 per verificare la quota dello 0,14%.',
  CCNL_014_MS2021_INVALID: 'Verificare il monte salari 2021 utilizzato per lo 0,14%. L’importo non può essere negativo.',
  CCNL_014_RECOVERY_ORIGIN_AND_ELIGIBILITY: 'Indicare l’anno di competenza e documentare i presupposti per il recupero della quota dello 0,14%.',
  CCNL_022_ACTIVATION_2025_MISSING: 'Documentare la decisione dell’ente sull’incremento dello 0,22% per il 2025.',
  CCNL_022_ACTIVATION_EXCEEDS_MAXIMUM: 'L’incremento dello 0,22% supera il massimo disponibile. Verificare lo stanziamento.',
  CCNL_022_RECOVERY_2024_BASES_MISSING: 'Acquisire i dati di base per il recupero della quota dello 0,22% relativa al 2024.',
  CCNL_022_RECOVERY_2024_BASES_INVALID: 'Verificare i dati di base del recupero dello 0,22% relativo al 2024.',
  CCNL_BOUND_RESIDUAL_EVIDENCE_MISSING: 'Documentare la destinazione vincolata delle somme residue.',
  CCNL_FIRST_QUALIFICATION_AFTER_2026_REQUIRES_APPLICABLE_RULE: 'Indicare la disposizione che consente di riconoscere per la prima volta la risorsa dopo il 2026.',
  DIRIGENZA_APPLICABILITY_MISSING: 'Indicare se nell’ente è presente personale dirigente nel 2027.',
  DIRIGENZA_RESOURCE_DETAIL_MISSING: 'Completare il prospetto del Fondo della dirigenza distinguendo le risorse soggette al limite da quelle escluse.',
  DIRIGENZA_RESOURCE_INVALID: 'Verificare gli importi delle singole risorse del Fondo della dirigenza.',
  DIRIGENZA_RESOURCE_TOTAL_INVALID: 'Verificare il totale del Fondo della dirigenza e la sua corrispondenza con le singole voci.',
  DIRIGENZA_INPUT_INVALID: 'Verificare i dati inseriti nel prospetto della dirigenza.',
  HISTORICAL_2016_CERTIFICATE_INVALID: 'Rettificare il limite complessivo documentato per il 2016. L’importo non può essere negativo.',
  ART33_ANALYTICAL_FTE_INVALID: 'Verificare il prospetto analitico del personale in unità equivalenti a tempo pieno.',
  ART33_CALCULATED_FTE_INVALID: 'Verificare le percentuali di servizio e i cedolini utilizzati per determinare il personale equivalente.',
  ART33_MANUAL_FTE_CURRENT_MISSING: 'Indicare il numero di unità equivalenti a tempo pieno per l’anno di riferimento.',
  ART33_MANUAL_FTE2018_MISSING: 'Indicare il numero di unità equivalenti a tempo pieno per il 2018.',
  ART33_MANUAL_FTE_INVALID: 'Verificare il numero di unità equivalenti a tempo pieno indicato nel prospetto del personale.',
  MONEY_MALFORMED: 'Inserire un importo numerico valido.',
  MONEY_NOT_FINITE: 'Verificare il valore inserito. L’importo non è leggibile.',
  MONEY_INVALID_PRECISION: 'Verificare il numero di cifre decimali dell’importo.',
  MONEY_NEGATIVE_NOT_ALLOWED: 'L’importo della voce non può essere negativo.',
  MONEY_OUT_OF_SAFE_RANGE: 'Verificare le cifre e i separatori dell’importo, che supera la capacità di calcolo.',
  MONEY_AGGREGATE_OUT_OF_SAFE_RANGE: 'Il totale non è calcolabile. Verificare le singole somme e i separatori decimali.',
  LEGACY_CARRY_FORWARD_UNQUALIFIED: 'Precisare quali incrementi delle annualità precedenti sono già consolidati nella parte stabile.',
  ART33_ANALYTICAL_FIELDS_MISSING: 'Completare il prospetto del personale con le percentuali di servizio e i cedolini emessi nell’anno di riferimento.',
  ART33_APPLICABILITY_UNDETERMINED: 'Indicare la tipologia dell’ente e verificare se si applica l’adeguamento del limite per variazione del personale.',
  ART33_SCOPE_UNDETERMINED: 'Precisare quali dipendenti e risorse rientrano nel calcolo dell’adeguamento del limite.',
  ART33_FRD2018_MISSING: 'Inserire l’importo del Fondo risorse decentrate 2018 rilevante per l’adeguamento del limite.',
  ART33_EQ2018_MISSING: 'Indicare le risorse destinate nel 2018 alla retribuzione di posizione e di risultato delle posizioni organizzative.',
  ART33_PERSONALE2018_MISSING_OR_ZERO: 'Indicare il personale in servizio nel 2018 in unità equivalenti a tempo pieno. Per il calcolo la consistenza deve essere positiva.',
  ART33_PERSONALE_CURRENT_MISSING: 'Indicare la consistenza del personale nell’anno di riferimento in unità equivalenti a tempo pieno.',
  ART60_BASE_2026_UNDETERMINED: 'Verificare come la base 2026 recepisce lo scorporo dell’indennità di comparto.',
  ART60_PLATEA_01012026_MISSING: 'Acquisire il prospetto dei destinatari dell’indennità di comparto al 1° gennaio 2026.',
  'Acquisire il prospetto 2026 con la decurtazione art. 60 già recepita nella stabile.': 'Indicare nel prospetto 2026 la decurtazione già operata sulla parte stabile per il conglobamento dell’indennità di comparto (art. 60).',
  'Acquisisci il prospetto dei destinatari in servizio al 31 dicembre 2023.': 'Acquisire il prospetto del personale destinatario dell’incremento in servizio al 31 dicembre 2023.',
  'Verifica se l’ente è destinatario del provvedimento di riparto ex art. 43 e registra il riscontro.': 'Indicare se l’ente è destinatario del riparto previsto dall’art. 43 del CCNL e riportare l’esito della verifica.',
  'Completa il prospetto delle cessazioni 2026 con riferimenti distinti, importi mensili e tredicesima.': 'Completare il prospetto delle cessazioni del 2026 indicando per ciascuna cessazione il riferimento, l’importo mensile e la quota di tredicesima.',
  PNRR_AMOUNT_INVALID: 'Verificare l’importo dell’incremento per il PNRR.',
  PNRR_APPLIED_AMOUNT_MISSING: 'Indicare la somma effettivamente destinata al Fondo per il PNRR.',
  PNRR_EXERCISE_DECISION_UNSET: 'Indicare se l’ente intende avvalersi della facoltà di incremento per il PNRR.',
  PNRR_ELIGIBILITY_UNDETERMINED: 'Completare la verifica dei requisiti dell’ente per l’incremento connesso al PNRR.',
  PNRR_INCIDENCE_INVALID: 'Verificare la percentuale di incidenza risultante dall’ultimo rendiconto approvato.',
  PNRR_MAXIMUM_EXCEEDED: 'L’incremento per il PNRR supera il massimo disponibile. Verificare l’importo stanziato.',
  PNRR_NOT_APPLICABLE_PERIOD: 'L’incremento per il PNRR non è previsto per l’annualità selezionata. Verificare la voce riportata.',
  PNRR_REFERENCE_YEAR_MISSING: 'Indicare l’annualità di riferimento dell’incremento per il PNRR.',
  PNRR_STABLE_2016_INVALID: 'Rettificare la parte stabile del Fondo 2016 utilizzata per il calcolo dell’incremento PNRR.',
  PNRR_STABLE_2016_MISSING: 'Indicare la parte stabile del Fondo 2016 per determinare l’incremento massimo per il PNRR.',
  PNRR_SUBJECT_MISSING: 'Indicare la tipologia di ente per verificare se può beneficiare dell’incremento PNRR.',
};

const recovery: Record<string, string> = {
  MS2021_MISSING: 'Indicare il monte salari 2021.',
  MS2021_INVALID: 'Rettificare il monte salari 2021.',
  ALREADY_RECOGNIZED_EXCEEDS_AUTHORIZED: 'La somma già riconosciuta supera quella autorizzata. Verificare gli atti di costituzione.',
  AMOUNTS_MISSING: 'Indicare le somme autorizzate, già riconosciute e da recuperare.',
  DECISION_INVALID: 'Verificare la decisione dell’ente sul recupero.',
  DUPLICATE_COMPETENCE_YEAR: 'La stessa annualità è indicata più volte. Eliminare la duplicazione.',
  FULL_DECISION_CONFLICT: 'L’importo indicato non corrisponde al recupero integrale del residuo.',
  IDENTITY_INVALID: 'Precisare la voce contrattuale e l’anno di competenza.',
  INSTRUCTION_MISSING: 'Completare l’istruttoria relativa alle somme da recuperare.',
  INSTRUCTIONS_CONTAINER_INVALID: 'Verificare il prospetto delle somme da recuperare.',
  MODE_INVALID: 'Indicare la modalità di recupero delle somme.',
  ORIGIN_ADMINISTRATIVE_STATUS_INVALID: 'Verificare lo stato degli atti dell’annualità di provenienza.',
  ORIGIN_ADMINISTRATIVE_STATUS_MISSING: 'Indicare lo stato degli atti dell’annualità di provenienza.',
  ORIGIN_NOT_CLOSED_AND_DEFINED: 'Verificare la chiusura e la definizione dell’annualità di provenienza.',
  PERFORMANCE_CLAUSE_INVALID: 'Verificare la clausola relativa alla destinazione delle somme alla performance.',
  PERFORMANCE_CLAUSE_MISSING: 'Indicare la clausola relativa alla destinazione delle somme alla performance.',
  PROVENANCE_INVALID: 'Verificare la provenienza delle somme da recuperare.',
  RECOGNITION_YEAR_INVALID: 'Verificare l’anno di riconoscimento del recupero.',
  REQUEST_EXCEEDS_RESIDUAL: 'L’importo da recuperare supera il residuo disponibile.',
  ZERO_DECISION_CONFLICT: 'È stato indicato un importo positivo nonostante la decisione di non procedere al recupero.',
};

const dl25: Record<string, string> = {
  AMOUNT_INVALID: 'Verificare l’importo dell’incremento.',
  BASELINE_MISSING: 'Indicare gli importi di base per il calcolo dell’incremento.',
  CEILING_INVALID: 'Verificare il limite massimo dell’incremento.',
  CONSTITUTED_AMOUNT_MISSING: 'Indicare l’incremento iscritto nel Fondo.',
  CUMULATIVE_BELOW_PRIOR: 'L’incremento complessivo è inferiore a quanto già consolidato negli anni precedenti.',
  CURRENT_YEAR_DECISION_MISSING: 'Indicare l’incremento deliberato per l’anno, anche se pari a zero.',
  DELTA_EXCEEDS_FINANCIAL_ROOM: 'Il nuovo incremento supera la disponibilità finanziaria dell’ente.',
  DELTA_EXCEEDS_RESIDUAL: 'Il nuovo incremento supera il margine residuo.',
  DELTA_INVALID: 'Verificare l’importo del nuovo incremento.',
  DIRECT_SCOPE_NOT_QUALIFIED: 'Verificare se la disposizione si applica direttamente all’ente.',
  FINANCIAL_NOT_QUALIFIED: 'Completare la verifica delle condizioni finanziarie dell’ente.',
  FINANCIAL_ROOM_MISSING: 'Indicare le disponibilità finanziarie per l’incremento.',
  LEGACY_AMOUNT_INVALID: 'Verificare l’importo riportato dalle annualità precedenti.',
  LEGACY_STOCK_EXCEEDS_CEILING: 'Gli incrementi pregressi superano il limite complessivo.',
  LEGACY_STOCK_UNQUALIFIED: 'Precisare quali incrementi pregressi sono già compresi nella parte stabile.',
  REFERENCE_YEAR_MISSING: 'Indicare l’anno di riferimento.',
  STOCK_INCONSISTENT_WITH_DECISION: 'Riconciliare l’incremento complessivo con la decisione dell’ente.',
  TRANSFER_REQUIRES_LEGAL_REVIEW: 'Verificare i presupposti giuridici del riporto prima di confermare l’importo.',
  YEAR_NOT_APPLICABLE: 'Verificare l’annualità per cui è stato indicato l’incremento.',
  STOCK_MISSING: 'Indicare gli incrementi già consolidati negli anni precedenti, anche se pari a zero.',
  STOCK_INVALID: 'Rettificare l’importo degli incrementi già consolidati.',
  STOCK_PROVENANCE_MISSING: 'Indicare l’atto che documenta gli incrementi già consolidati.',
  STOCK_EXCEEDS_CEILING: 'Gli incrementi già consolidati superano il limite complessivo.',
};

const historical: Record<string, string> = {
  fondoDipendenti: 'Fondo del personale dipendente', fondoEqPo: 'posizioni organizzative',
  fondoDirigenza: 'Fondo della dirigenza', risorseSegretario: 'trattamento accessorio del segretario',
  fondoStraordinario: 'lavoro straordinario', altreVociSoggette: 'altre risorse soggette al limite',
};

export function fundMessage(value: string): string {
  if (value.includes('; ') && /^[A-Z0-9_-]+; /.test(value)) return value.split('; ').map(fundMessage).join(' ');
  if (value.startsWith('Aggregato legacy privo di istruttoria')) return 'Distinguere gli importi per anno di competenza e documentare le somme già riconosciute.';
  if (value.startsWith('Alias legacy ')) return 'Per l’incremento dello 0,22% è stato utilizzato il dato già registrato nella precedente versione.';
  if (value.startsWith('Cache Art. 23 (')) return 'Il totale registrato in precedenza non coincide con le voci soggette al limite. Per la verifica si utilizza il totale ricalcolato.';
  if (value.startsWith('Art. 60 legacy')) return 'La decurtazione per il conglobamento dell’indennità di comparto non si applica alle annualità precedenti al 2026.';
  if (value.startsWith('Incremento 0,22% legacy')) return 'L’incremento dello 0,22% non è stato conteggiato perché l’annualità è precedente al 2025.';
  const [code, field, year] = value.trim().split(':');
  const kind = field === 'CCNL_014' ? ' dello 0,14%' : field === 'CCNL_022' ? ' dello 0,22%' : '';
  const period = /^\d{4}$/.test(year) ? ' per il ' + year : '';
  if (code.startsWith('CCNL_RECOVERY_') || kind) {
    const reason = recovery[code.slice('CCNL_RECOVERY_'.length)] ?? messages[code];
    return 'Recupero' + kind + period + ' · ' + (reason ?? 'Verificare il prospetto delle somme da recuperare.');
  }
  if (Object.prototype.hasOwnProperty.call(messages, code)) return messages[code];
  if (/^(PRIOR_)?DL25_/.test(code)) {
    return 'D.L. 25/2025 · ' + (dl25[code.replace(/^(PRIOR_)?DL25_/, '')] ?? 'Verificare il prospetto degli incrementi della parte stabile.');
  }
  if (/^HISTORICAL_2016_(MISSING|INVALID)$/.test(code)) {
    return (code.endsWith('INVALID') ? 'Rettificare' : 'Indicare') + ' l’importo 2016 relativo alla voce «' + (historical[field] ?? 'limite storico') + '».';
  }
  const requirement = /^PNRR_REQUIREMENT_([ABCD])_NOT_SATISFIED$/.exec(code);
  if (requirement) return 'Incremento PNRR · Il requisito ' + requirement[1] + ' non risulta soddisfatto. Verificare il prospetto dei requisiti.';
  if (/^[A-Z][A-Z0-9]*(?:[-_][A-Z0-9]+)+$/.test(code)) return 'Verificare i dati e gli atti di riferimento della voce segnalata prima di confermare il prospetto.';
  return value;
}

const labels: Record<string, string> = {
  AUDITOR: 'Revisore', REQUIRES_REVIEW: 'Da verificare',
  READY: 'Pronto per il riporto', CONTROL_ONLY: 'Solo per verifica', CONFLICT: 'Da riconciliare',
  UNINSTRUCTED: 'Istruttoria da completare', RESOLVED_ZERO: 'Nessuna somma da recuperare',
  NOT_TO_RECOVER: 'Recupero non disposto', RECOVER_PARTIAL: 'Recupero parziale', RECOVER_FULL: 'Recupero integrale',
  NOT_APPLICABLE: 'Non applicabile', BOUND_RESIDUAL_CARRY: 'Riporto di somme vincolate',
  FUND_VARIABLE_RESIDUAL: 'Risorse variabili residue', PERFORMANCE_ARREARS: 'Arretrati destinati alla performance',
  EXERCISED: 'Facoltà esercitata', NOT_EXERCISED: 'Facoltà non esercitata', UNSET: 'Decisione da documentare',
  VALID: 'Determinato', INVALID: 'Dati da rettificare', UNDETERMINED: 'Da completare', MISSING: 'Dato mancante',
  MANUAL: 'Inserimento manuale', CALCULATED: 'Calcolo automatico', TRANSFERRED: 'Riporto', RECOVERY: 'Recupero',
  LEGACY_MIGRATED: 'Dato riportato dalla precedente versione', SUBJECT: 'Soggetto al limite', EXCLUDED: 'Escluso dal limite',
  ADMIN: 'Amministratore', GUEST: 'Utente', USER: 'Utente', HR: 'Personale', FINANCE: 'Servizio finanziario',
};
export function fundLabel(key: string) {
  return labels[key] ?? fundMessage(key);
}

const transferFields: Record<string, string> = {
  'annualData.hasDirigenza': 'Presenza di personale dirigente',
  'annualData.pnrrExerciseDecision': 'Decisione sull’incremento per il PNRR',
  'historicalData.manualPersonalFundLimit2016': 'Limite storico del trattamento accessorio 2016',
  'fondoElevateQualificazioniData.va_incremento022_ms2021_eq': 'Quota dello 0,22% destinata alle Elevate qualificazioni',
  'annualData.fondoCertificatoParteStabile2018': 'Parte stabile certificata del Fondo 2018',
  'simulato.art79c1c.stimaLegacy': 'Stima dell’incremento per il personale (art. 79, comma 1, lett. c)',
  'simulato.dl25.limiteMassimoDL25': 'Incremento massimo ai sensi del D.L. 25/2025',
  'simulato.pnrr.totaleLimiteMassimoPnrr': 'Incremento massimo per il PNRR',
  'simulato.limiteArt23Attualizzato': 'Limite aggiornato del trattamento accessorio',
};
export function transferFieldLabel(path: string, definitions: readonly { key: string; description: string }[]) {
  return transferFields[path] ?? definitions.find(d => 'fondoAccessorioDipendenteData.' + d.key === path)?.description ?? 'Voce del prospetto di trasferimento';
}

export function monetaryMessage(issue: {path: string; code: string}) {
  const section = /dirigenza/i.test(issue.path) ? 'Fondo della dirigenza'
    : /segretario/i.test(issue.path) ? 'Trattamento del segretario'
    : /historicalData|art23/i.test(issue.path) ? 'Dati storici e verifica del limite'
    : /ccnl/i.test(issue.path) ? 'Incrementi contrattuali'
    : /dl25/i.test(issue.path) ? 'Incremento previsto dal D.L. 25/2025'
    : /pnrr/i.test(issue.path) ? 'Risorse PNRR'
    : /straordinario/i.test(issue.path) ? 'Lavoro straordinario'
    : /distribuzion/i.test(issue.path) ? 'Distribuzione delle risorse'
    : /elevateQualificazioni|fondi.eq/i.test(issue.path) ? 'Elevate qualificazioni'
    : 'Verifica degli importi';
  return section + ' · ' + fundMessage(issue.code);
}
