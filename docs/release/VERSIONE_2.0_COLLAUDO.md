# Versione 2.0 · Rapporto di collaudo del 18 dicembre 2026

Il candidato applicativo è `060104c` sul branch `codex/versione-2.0`. L’aggiornamento successivo riguarda il rapporto e la selezione delle suite in GitHub Actions. La pubblicazione richiede l’approvazione esplicita dell’utente.

## Confronto con la versione iniziale

La prima esecuzione su 2.763 test aveva 36 fallimenti. Il confronto con `cd720ec` ha riprodotto 35 dei 36 casi. Le suite PDF e autorità FAD hanno richiesto i parametri Supabase fittizi per potersi avviare nella copia isolata. La differenza residua interessa l’aspettativa sul suggerimento EQ storico nel nuovo percorso 2027.

| Casi iniziali | Intervento e verifica |
| --- | --- |
| 1 autosalvataggio | Gestito lo stato parziale senza dati annuali durante la valutazione degli input. |
| 3 migrazioni | Fine riga LF fissati per SQL senza cambiare gli hash attesi. Verifiche estese alle revoche complete e alle sequenze ARAN con revoche esplicite. |
| 2 provenienza | Estratto RSU tracciato e caso di test con verifica art. 23 esplicitamente pronta per il margine. |
| 1 EQ | Verificata la persistenza dello zero anche nel percorso dedicato 2027, senza suggerimento storico. |
| 29 documenti e interfaccia | Uniformati spazi e separatori delle migliaia. Aggiornate le attese di testo conservando i controlli sui valori, anche dopo la serializzazione. |

## Risultati locali

- Vitest ha eseguito 224 suite e 2.764 test, tutti superati. Il nuovo test distingue campo vuoto, zero, motivazione assente e importi incompatibili. La suite della chat verifica che le credenziali personali non siano inviate.
- TypeScript e build Vite completati. La build locale usa la configurazione di staging. Vite segnala file oltre 500 kB e un’importazione di pdf.js sia statica sia dinamica.
- Il test offline `node scripts/verifica_raccordo_2027.mjs --documents` ha letto sei PDF, tre TXT e un XLSX. Sul caso sintetico il Fondo netto è di 107.000 euro, di cui 105.000 rilevanti per il limite. Il disponibile è di 77.000 euro. Dopo la correzione della proposta da 1.400 a 1.500 euro e del welfare da 2.400 a 2.300, la riapertura conferma gli importi e l’integrità del 2026.
- Il test `node scripts/test_chat_quota.mjs` usa PostgreSQL temporaneo con embedded-postgres. Verifica permessi, rate limit, isolamento, monitoraggio, modifica della soglia e concorrenza. Dopo 19 successi e un errore, una sola di due richieste concorrenti ottiene l’ultimo posto. Eseguirlo fuori dal primo minuto dopo la mezzanotte italiana per il vincolo temporale della simulazione.
- In Edge la build locale con autenticazione di staging mostra Versione 2.0, cancella la vecchia chiave e presenta la Toolbox senza scorrimento orizzontale a 390 e 1440 pixel. Il collaudo ha usato dati sintetici. Gli avvisi di PDF.js riguardano il rendering grafico in Node. La verifica automatica dei documenti controlla testo e importi.

## Staging

Sul progetto `mcasgpaivyosaroxrodm` sono state applicate le migrazioni `aran_permissions` e `chat_limits`. La funzione chat-rag è alla versione 4. Il sorgente di chat-rag, extract-fondo-2027 e aran-sync coincide con quello locale. Le migrazioni ARAN preesistenti hanno in parte identificativi diversi, quindi verificare gli oggetti effettivi prima di pianificare una migrazione.

- Due account sintetici hanno verificato salvataggio, aggiornamento con controllo di versione, rilettura e isolamento. La rimozione della pratica con la funzione versionata ha preceduto l’eliminazione dell’account. Verificata l’assenza di residui dei test.
- La chat ha respinto una richiesta anonima (401) e una domanda vuota (400). Una risposta Gemini valida ha generato un solo record completato. Un utente ordinario non può modificare le soglie o accedere direttamente ai contatori. Una variazione transazionale da 20 a 21 è stata annullata e il valore 20 verificato.
- La quota iniziale di 20 risposte al giorno per account è configurabile. Il giorno segue Europe/Rome. La protezione separata limita a 12 tentativi al minuto e le prenotazioni non concluse scadono dopo tre minuti. Non vengono memorizzate domande o risposte nelle tabelle dei contatori.
- Un PDF sintetico è stato convertito in testo e inviato alla funzione di estrazione con un catalogo di prova. Il risultato validato riporta 107.000 euro a pagina 1. Questo caso non verifica scansioni fotografiche.
- Provati il rollback transazionale della migrazione delle quote e il ripristino del limite. Il ripristino completo da backup di produzione non è stato eseguito.

## Sequenza dopo l’approvazione

1. Confermare il contenuto del branch, la revisione di main e le automazioni di pubblicazione. Eseguire i controlli della pull request. Se cambia il contenuto applicativo, ripetere i controlli interessati e ottenere una nuova approvazione.
2. Prima di ogni azione che possa pubblicare, identificare la versione Cloudflare attiva, conservare la versione delle funzioni e verificare disponibilità e possibilità di ripristino del backup Supabase. Fermare il rilascio se il recupero non è disponibile.
3. In produzione le funzioni versionate sono già presenti. Escludere il contratto riservato allo staging e le migrazioni storiche già recepite. Confrontare lo schema corrente con il candidato. Preparare pg_net e pg_cron, applicare le migrazioni ARAN mancanti in ordine di dipendenza e poi aran_permissions e chat_limits. Verificare permessi e isolamento prima di attivare la sincronizzazione.
4. Configurare i segreti lato server e l’endpoint ARAN dell’ambiente corretto. Pubblicare le funzioni necessarie, comprese aran-sync ed extract-fondo-2027 che risultano assenti, e aggiornare chat-rag. Validare autenticazione, accessi e compatibilità. Non copiare segreti, account o dati di staging.
5. Integrare in main e pubblicare su Cloudflare la build della revisione approvata con le variabili di produzione. Verificare accesso, versione, lettura delle pratiche, documenti e servizi. Registrare revisione, distribuzione e tag v2.0.0.
6. In caso di errore bloccante fermare la distribuzione, sospendere le nuove attività pianificate, ripristinare il Worker e le funzioni precedenti compatibili. Conservare i dati e le quote. Applicare solo modifiche compensative verificate. Se occorre recuperare dati, verificare prima la copia in un ambiente separato e riconciliare le scritture successive al backup.
