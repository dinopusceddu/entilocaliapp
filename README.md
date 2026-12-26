<div align="center">
  <img src="./docs/LOGO_LOMBARDIA.png" alt="FP CGIL Lombardia" width="260" />
</div>

# Toolbox Funzioni Locali · Versione 2.4.1

**Toolbox Funzioni Locali** aiuta uffici degli enti locali, delegati e RSU a costituire il Fondo risorse decentrate, verificare gli importi e preparare il riparto e i documenti per la contrattazione integrativa. È sviluppata per **FP CGIL Lombardia**.

**Versione 2.4.1 · Sicurezza delle segnalazioni.** La precedente interfaccia di accesso alle segnalazioni è stata ritirata. In Assistenza e segnalazioni ogni utente può seguire le proprie pratiche, leggere le risposte e allegare schermate. Solo gli incaricati regionali possono gestire tutte le pratiche e leggere le note interne. L’informativa resta alla versione 2.4.0.

Il Centro notifiche collega le attività regionali alle domande di accesso, ai pareri ARAN, alla Biblioteca e alle segnalazioni. Dal profilo si aggiornano i riferimenti territoriali e si consulta l’informativa. [Configurazione e collaudo 2.4](docs/release/VERSIONE_2.4_COLLAUDO.md).

**Versione 2.3.** In Normativa, la biblioteca riunisce i documenti principali e gli approfondimenti per materia. Il prototipo della wiki è riservato agli amministratori. [Configurazione e collaudo della biblioteca](docs/BIBLIOTECA_23.md).

**Versione 2.2.** Dal riparto del Fondo 2027 puoi preparare il CCDI triennale o il solo accordo economico annuale con Allegato A in Word. Consulta la [guida alla contrattazione integrativa](docs/CCDI_2027.md).

**Novità della versione 2.1.** La nuova bozza Word della relazione illustrativa e tecnico-finanziaria completa i moduli RGS e riprende i dati disponibili del Fondo 2027, lasciando modificabili i campi da acquisire.

**[Apri l’applicazione](https://entilocaliapp.fpcgillombardia.workers.dev)** · [Codice della versione 2.2](https://github.com/dinopusceddu/entilocaliapp/tree/v2.2.0) · [Rapporto di collaudo](docs/release/VERSIONE_2.2_COLLAUDO.md)

## Come iniziare con il Fondo 2027

Dopo l’accesso, apri **Tutti i Fondi** e scegli l’ente e l’annualità. Se è la prima pratica, seleziona **Nuovo ente**. Per il 2027, la **Cabina di regia** mostra lo stato della pratica, i dati mancanti e i controlli da completare.

1. **Raccogli i dati.** Scarica il modello Excel oppure importa un foglio già compilato. Puoi anche partire da una determina, una relazione in PDF o una descrizione testuale. Controlla le differenze proposte dall’AI prima di salvare.
2. **Costituisci il Fondo.** Verifica il quadro storico 2016 e la base certificata 2026. Compila le risorse stabili e variabili, le decurtazioni e lo straordinario. Completa le sezioni per le Elevate Qualificazioni (EQ), il segretario e, se presente, la dirigenza.
3. **Verifica gli importi.** Esamina le voci soggette ed escluse dal limite dell’art. 23, gli adeguamenti e il margine disponibile. Segui i collegamenti dei rilievi per tornare ai campi da correggere.
4. **Distribuisci le risorse.** Confronta gli importi proposti con quelli concordati nel contratto integrativo. Registra le somme erogate, i residui e le economie.
5. **Prepara i documenti.** Controlla la determina di costituzione precompilata, la relazione tecnico-finanziaria e i prospetti. Scarica i documenti in PDF o TXT e i riepiloghi in Excel.

> [!IMPORTANT]
> Puoi salvare una bozza senza indicare il numero di partecipanti. Per concludere il riparto devi inserirlo esplicitamente. Se indichi **zero**, devi motivarlo e verificare che non siano previsti premi da distribuire a partecipanti assenti.

## Consultazione e assistenza

- **Normativa e pareri ARAN** — Cerca per parola, codice, contratto o articolo e consulta i collegamenti tra fonti e schede della guida.
- **Richiedi info** — Formula domande a Gemini tenendo conto dei dati della pratica aperta. La piattaforma gestisce la chiave API. La quota iniziale è di **20 risposte completate al giorno per utente**. Gli amministratori possono modificare la soglia e consultare i consumi.
- **NotebookLM** — Apri l’assistente sulle fonti normative dalla Toolbox. Il servizio si apre in una nuova scheda e richiede un account Google.

Verifica gli importi e i riferimenti proposti dall’AI sui documenti originali. Prima della firma, completa gli eventuali segnaposto e controlla lo stato di bozza dei documenti.

## Sviluppo locale

L’interfaccia usa React 18, TypeScript, Vite e Tailwind CSS. Supabase gestisce autenticazione, database PostgreSQL ed Edge Functions. L’applicazione è pubblicata su Cloudflare Workers con asset statici.

Per riprodurre l’ambiente usato dai controlli GitHub, usa Node.js 24.14.0 e npm 11.9.0.

```bash
git clone https://github.com/dinopusceddu/entilocaliapp.git
cd entilocaliapp
npm ci
```

Crea un file `.env.local` nella radice del progetto e inserisci i valori di un ambiente Supabase di sviluppo configurato per l’applicazione.

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Usa soltanto la chiave pubblica `anon` nel frontend. Conserva le chiavi Gemini e `service_role` sul server. Tieni `.env.local` fuori da Git.

| Comando | Funzione |
| --- | --- |
| `npm run dev` | Avvia il server locale |
| `npx tsc --noEmit` | Controlla i tipi TypeScript |
| `npx vitest run` | Esegue la suite Vitest |
| `npm run build` | Compila l’applicazione |
| `npm run preview` | Avvia l’anteprima della build |

## Rilasci e documentazione

Per la versione `v2.1.0` sono stati verificati il caso Vallechiara, il recupero dei dati in staging e il download della relazione Word. Il [rapporto di collaudo](docs/release/VERSIONE_2.1_COLLAUDO.md) descrive anche le verifiche nel browser, sui documenti e in staging.

- [Guida e note delle versioni precedenti](https://github.com/dinopusceddu/entilocaliapp/blob/backup-pre-v2.0/README.md)
- [Registro del rilascio del 28 ottobre 2026](docs/release/B1_RBR7_20261028.md)
