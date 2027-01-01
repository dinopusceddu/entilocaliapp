import { useId, useRef, type MouseEvent } from 'react';
import { version } from '../../supabase/functions/fl-access/fields';
export const sections = [
  [
    'Titolare e contatti',
    'Funzione Pubblica CGIL Lombardia, via Palmanova 22, 20132 Milano. Per informazioni ed esercizio dei diritti scrivere a fplombardia@cgil.lombardia.it.',
  ],
  [
    'Finalità e dati',
    'Utilizziamo nome, cognome, e-mail, federazione territoriale di riferimento e funzione per valutare la domanda, attivare e proteggere l’account e indirizzare le comunicazioni. Ente e motivazione sono facoltativi. La mancata indicazione dei dati obbligatori impedisce l’invio. La federazione di riferimento non attesta l’iscrizione al sindacato. La decisione spetta a un incaricato regionale.',
  ],
  [
    'Servizi e assistenza',
    'Trattiamo dati e documenti inseriti nelle pratiche del Fondo e nella contrattazione, messaggi, letture, richieste di assistenza, schermate allegate e informazioni tecniche per erogare il servizio, risolvere problemi e garantire sicurezza. Oscurare dati personali non necessari prima di caricare documenti o immagini.',
  ],
  [
    'Intelligenza artificiale',
    'Quando utilizzi l’assistenza AI o l’analisi documentale, i contenuti pertinenti della pratica, i quesiti e i documenti possono essere trasmessi a Google Gemini. Verifica gli esiti prima di utilizzarli. Non inserire dati personali superflui.',
  ],
  [
    'Destinatari',
    'Accedono ai dati gli incaricati autorizzati secondo le mansioni. L’infrastruttura utilizza Supabase, Cloudflare e Google e un servizio di posta. L’accesso agli allegati è limitato al segnalante e agli incaricati regionali.',
  ],
  [
    'Diritti',
    'Puoi chiedere accesso, rettifica, cancellazione, limitazione, opposizione e portabilità nei casi previsti dal Regolamento UE 2016/679 e revocare eventuali consensi. Puoi presentare reclamo al Garante per la protezione dei dati personali su www.garanteprivacy.it.',
  ],
  [
    'Presa visione',
    'La presa visione è registrata con data e versione e non equivale a consenso.',
  ],
];
export function Privacy() {
  const ref = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  function open(event: MouseEvent<HTMLButtonElement>) {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.toggleAttribute('data-pointer-open', event.detail > 0);
    dialog.showModal();
    heading.current?.focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }

  async function pdf() {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    let y = 20;
    for (const [title, body] of [
      [
        'Toolbox Funzioni Locali',
        'Informativa ai sensi dell’art. 13 del Regolamento UE 2016/679 · ' + version,
      ],
      ...sections,
    ]) {
      const lines = doc.setFontSize(11).splitTextToSize(body, 172);
      if (y + lines.length * 5 + 16 > 280) {
        doc.addPage();
        y = 20;
      }
      doc.setFont('helvetica', 'bold').text(title, 18, y);
      doc.setFont('helvetica', 'normal').text(lines, 18, y + 7);
      y += lines.length * 5 + 15;
    }
    doc.save('Informativa-Toolbox-' + version + '.pdf');
  }
  return (
    <div className="fl24">
      <button ref={trigger} type="button" aria-haspopup="dialog" onClick={open}>
        Informativa sulla privacy
      </button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onClose={() => {
          if (!ref.current?.open) trigger.current?.focus({ preventScroll: true });
        }}
      >
        <div className="fl24">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} ref={heading} tabIndex={-1} className="privacy-dialog-title">
              Informativa sul trattamento dei dati personali
            </h2>
            <button type="button" className="shrink-0" onClick={() => ref.current?.close()}>
              Chiudi
            </button>
          </div>
          <p>Art. 13 del Regolamento UE 2016/679 · {version}</p>
          {sections.map(([title, text]) => (
            <div key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
          <div className="row">
            <button type="button" onClick={pdf}>
              Scarica PDF
            </button>
            <button type="button" onClick={() => window.print()}>
              Stampa
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
export const Check = () => (
  <label>
    <input required name="accepted" type="checkbox" />
    Dichiaro di aver letto e compreso l’informativa sul trattamento dei dati personali della Toolbox Funzioni
    Locali (versione {version}).
  </label>
);
