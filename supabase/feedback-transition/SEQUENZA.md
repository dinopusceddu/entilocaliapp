# Transizione Feedback per il passo 17

Il candidato è la revisione `6c02a0b6ac154babe1682aac6ab67c10862b0321`. I due file numerati in questa cartella formano una sequenza alternativa ai precedenti `20261205000000` e `20261210085804`. Quei due file restano nel repository perché lo staging li ha già registrati. Per produzione si autorizzano e si registrano singolarmente i file di questa cartella. Un invio cumulativo delle migrazioni includerebbe anche la vecchia sequenza.

## Contratti verificati

| Operazione | Bundle pubblicato | Candidato | Ruoli e nota nella fase di compatibilità |
|---|---|---|---|
| Invio | `INSERT` con rappresentazione completa | `INSERT` con proiezione esplicita | Segnalante autenticato, `user_id` uguale alla sua identità, stato `OPEN` e nota vuota. |
| Storico | `SELECT *` filtrata per `user_id` | `SELECT` delle colonne del segnalante | Il segnalante vede solo il proprio storico. Per il bundle precedente il campo nota resta nella rappresentazione con valore nullo. Per il candidato il campo è escluso. |
| Ritiro | `DELETE` filtrata per ID | Stessa richiesta diretta | Il segnalante può ritirare una propria riga ancora `OPEN`. La condizione è verificata al momento della cancellazione. |
| Elenco amministrativo | `SELECT *` ordinata per data | `list_app_feedback_admin()` | L’amministratore vede tutte le righe e le note. La vista controlla il profilo per l’accesso diretto. La RPC controlla il profilo tramite `is_admin()`. |
| Presa in carico e modifica | `PATCH` di stato e nota con rappresentazione completa | `update_app_feedback_admin(uuid,text,text)` | Autenticazione e ruolo amministrativo richiesti. Entrambi i percorsi usano la stessa validazione degli stati. |
| Eliminazione amministrativa | `DELETE` filtrata per ID | `delete_app_feedback_admin(uuid)` | Autenticazione e ruolo amministrativo richiesti per la riga di un altro utente. |

Il catalogo iniziale assegna a `authenticated` la lettura di tutta la riga, compresa `admin_notes`. La RLS limita le righe del segnalante alle proprie e permette all’amministratore di vedere tutte le righe. La prova API sullo schema iniziale ha confermato che la nota può già comparire nel payload del segnalante, anche se la UI la omette. La vista della fase 1 elimina quella visibilità al livello del server. I ruoli anonimo e utente ordinario sono esclusi dalle RPC amministrative. `service_role` conserva CRUD sullo stesso endpoint tramite i suoi grant separati.

## Sequenza da autorizzare

1. Verificare che il progetto di destinazione sia `yggokplxleredipknfbq` e che la tabella, le colonne, i grant e le quattro policy corrispondano al catalogo qualificato. Verificare che entrambe le vecchie migrazioni risultino assenti e che `feedback_private` sia escluso dagli schemi esposti nella Data API. Il catalogo verificato non mostra trigger applicativi, pubblicazioni o dipendenze esterne dalla tabella. Se compare una dipendenza nuova, esaminarla prima di spostare la relazione.
2. Applicare [`20261210152500_feedback_compatibility.sql`](20261210152500_feedback_compatibility.sql). Lo spostamento della tabella conserva righe, note, vincoli e identità della relazione. La vista mantiene il nome REST `public.app_feedback`. Il ricaricamento della cache PostgREST deve essere concluso prima del cambio di frontend. In produzione, verificare definizioni e permessi in sola lettura.
3. Pubblicare il candidato con una decisione separata. In questa fase entrambi i frontend possono operare e la nota resta riservata lato server. Mantenere lo schema transitorio mentre il bundle precedente può ancora essere eseguito da schede già aperte.
4. Applicare [`20261210152501_feedback_restrict_direct_access.sql`](20261210152501_feedback_restrict_direct_access.sql) dopo il passaggio al candidato e la ricarica o la chiusura confermata delle schede precedenti. Il cambio di versione servita dal sito non ricarica le schede già aperte. Se manca la conferma operativa, mantenere la fase 1. La fase 2 revoca l’accesso diretto alla nota e l’aggiornamento diretto, limita la visibilità diretta alla propria riga e lascia il ritiro delle proprie righe `OPEN`. Le funzioni del candidato continuano a gestire le operazioni amministrative.
5. Per tornare al bundle precedente dopo la fase 2, applicare prima [`restore_compatibility.sql`](restore_compatibility.sql) come ripristino registrato in una nuova migrazione. Attendere la ricarica della cache e verificare la disponibilità degli accessi diretti. Solo a quel punto servire la versione precedente. Il ripristino mantiene la mascheratura della nota per il segnalante e le RPC per le schede del candidato già aperte.

Se occorre annullare la sola fase 1 mentre è ancora online il bundle precedente, usare [`rollback_phase1.sql`](rollback_phase1.sql) come migrazione compensativa. Il ripristino, provato su PostgreSQL e PostgREST isolati, riporta la relazione e i suoi permessi nel contratto originario senza riscrivere le righe. Riattiva anche la visibilità originaria della nota nelle risposte API al segnalante. Dopo il reload della cache, verificare la proiezione diretta, i quattro criteri RLS e l’identità della relazione.

La fase 2 applicata mentre una scheda amministrativa precedente è ancora attiva può rendere fuorviante la cancellazione. La richiesta REST può restituire `204` per zero righe e il frontend rimuove la riga in memoria. Il dato resta nella tabella. L’aggiornamento diretto viene respinto e il `SELECT *` dello storico perde accesso alla colonna riservata.

## Riproduzione isolata

`fixture.sql` ricostruisce il catalogo con dati sintetici. Eseguire `node scripts/collaudo_feedback_transizione.mjs` dalla radice del candidato con PostgreSQL 17.6 e PostgREST 14.17 in una cartella temporanea. `FEEDBACK_TEST_TOOLS` indica la cartella contenente il pacchetto `embedded-postgres@17.6.0-beta.15` e `postgrest/postgrest.exe`. Su Windows, `FEEDBACK_TEST_DLL_PATH` può indicare le DLL aggiuntive e `CHROME_PATH` l’eseguibile di Chrome. `--api-only` esegue le prove sul database e sull’API. Il collaudo browser carica gli asset pubblici della build precedente e instrada le richieste Feedback dei due frontend verso il PostgREST locale, con identità sintetiche.
