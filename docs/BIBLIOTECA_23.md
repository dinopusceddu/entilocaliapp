# Biblioteca documentale della versione 2.3

## Consultazione

Aprire Normativa e contratti e scegliere Documenti principali, Archivio approfondimenti o Ultimi aggiornamenti. Il catalogo è riservato agli utenti con sessione valida. La ricerca unificata include le schede della biblioteca quando il filtro è Tutti. La wiki è un prototipo per amministratori con cinque esempi, ricerca per materia e collegamenti agli strumenti. La generazione delle voci è rinviata alla 2.4.

## Gestione editoriale

- Caricare i modelli generali nella cartella indipendente. Sono letti solo i file al primo livello. Il nome è il titolo iniziale. In Gestione biblioteca e fonti scegliere Documenti principali, Modifica scheda, compilare la descrizione e salvare. La prima pubblicazione avviene al successivo aggiornamento riuscito. L’ordinamento è manuale. Un nuovo ID identifica un nuovo documento.
- Per gli approfondimenti la descrizione è un estratto della sintesi canonica riconoscibile. L’estrazione non richiede token AI. Se manca un estratto affidabile, la scheda resta in gestione fino alla compilazione della descrizione. Modificare titolo, descrizione e macroarea solo nell’app.
- Per abilitare lo scaricamento verificare il diritto di distribuire il PDF completo. Selezionare le schede in Autorizzazioni, motivare la decisione e autorizzare il file. L’azione vale per tutte le schede collegate. Una regola per fonte si basa sulla corrispondenza esatta dell’autore o ente. Si applica anche ai nuovi PDF della stessa fonte se tutte le schede soddisfano la regola e il contenitore non ha esiti misti. Le decisioni sul file prevalgono e non vengono trasferite a una nuova impronta.
- Non attivare regole generali per autori che pubblicano su testate con condizioni differenti. Se mancano l’originale o un’impronta valida, verificare la provenienza nel sistema canonico. La biblioteca non modifica Drive.

## Configurazione per ambiente

1. Eseguire il backup prima di operare in produzione. Applicare le due migrazioni library in ordine su Supabase con pg_cron e pg_net attivi. Le nuove tabelle sono protette da RLS, senza accesso diretto per gli utenti. I metadati sono raccolti in due istantanee di catalogo con correzioni, decisioni e registro separati.
2. Abilitare Drive API e Sheets API nel progetto Google del servizio. Usare un’identità tecnica dedicata con ruolo Lettore sui soli fogli indice e registro, sui 17 corpus e relativa cartella, sugli originali necessari e sulla cartella principale esterna. Non rendere pubblici i documenti. Inserire il JSON della credenziale nei segreti delle Edge Functions come `GOOGLE_SERVICE_ACCOUNT_JSON`. Non usare variabili VITE per le credenziali.
3. Configurare una sola riga in `public.library_runtime` tramite accesso amministrativo al database. Gli identificativi di staging sono già registrati. Per una nuova istanza valorizzare folder con l’ID della cartella documenti principali, corpus con l’ID di 04_CORPUS_NOTEBOOK, sheet_index con l’ID del foglio indice, register_id con l’ID del registro, endpoint con https://PROJECT_REF.supabase.co/functions/v1/library. Lasciare job_token al valore generato dal database ed enabled a false.
4. Pubblicare la funzione library. L’autenticazione è gestita internamente con auth.getUser e controllo del ruolo nel profilo. Il token casuale dello scheduler consente soltanto la sincronizzazione. Le richieste Google hanno scope drive.readonly.
5. Con un amministratore usare Aggiorna ora. Verificare che entrambe le letture abbiano esito positivo. Controllare almeno una scheda da PDF singolo e due schede dello stesso fascicolo. Aprire il file alla pagina indicata, provare revoca e nuova autorizzazione, sostituzione del file, sospensione e accesso con utente ordinario. La funzione confronta l’impronta SHA-256 del PDF con il registro prima della consegna. L’anteprima Office è testuale e limitata, il download è integrale.
6. Dopo collaudo impostare enabled a true nella riga di configurazione. Dalla 2.4 library-rome avvia la lettura alle ore 7 italiane dal lunedì al venerdì, con tentativi di recupero alle 7.15 e alle 8. In caso di errore rimane la precedente istantanea della sezione interessata. Disabilitare enabled per fermare il processo periodico. Il comando manuale continua a funzionare.

## Verifiche e limiti

Eseguire `npx vitest run src/library src/pages/normativa` e `npm run build`. Provare separatamente il servizio con accessi reali prima del rilascio. Il collaudo in browser con dati dimostrativi non verifica le credenziali Google. Non attivare il rilascio in produzione prima della conferma finale. La versione 2.2 resta disponibile in caso di ripristino e non usa le nuove tabelle.
