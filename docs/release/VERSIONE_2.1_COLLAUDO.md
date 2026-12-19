# Versione 2.1 – Rapporto di collaudo

## Perimetro

Ramo `codex/versione-2-1` derivato dalla revisione `7873a00` del Fondo 2027. Le attività documentali di compilazione automatica delle clausole del contratto integrativo sono pianificate per la versione 2.2.

## Interventi

- Determina di costituzione. La RIA e gli assegni ad personam del personale cessato ai sensi dell'art. 37, comma 3, lett. e), del CCNL 28 ottobre 2026 hanno una propria clausola. Le decurtazioni ulteriori prive di codice sono ora riportate anche nelle premesse. La quota economica rilevante e il computo figurativo vengono esplicitati separatamente.
- Controllo dello 0,22% del monte salari 2021. Nel percorso 2027 il controllo segue il riparto documentato, compresa la scelta di zero confermato. La mancanza di stanziamento, di conferma o di presupposti normativi dà luogo a un avviso istruttorio. Restano separati i controlli delle annualità precedenti.
- Rettifica. Quando la registrazione di un atto adottato è stata salvata, l'operatore avvia la nuova bozza con motivazione. Lo storico conserva estremi, totale, motivazione e data di apertura. Dopo la rettifica occorre verificare il nuovo importo, registrare il nuovo atto e riesaminare riparto e coperture. Il documento e il prospetto riportano gli estremi precedenti disponibili.
- Documenti. È disponibile il comando per scaricare la bozza Word modificabile della relazione illustrativa e tecnico-finanziaria. Il modello deriva dal file Word fornito dall'utente, con le integrazioni strutturali della circolare RGS n. 25/2012. Il file si può generare anche se la pratica è incompleta. Le voci da acquisire rimangono riconoscibili e modificabili. Le attestazioni di competenza dell'ente e gli estremi di certificazione richiedono un riscontro espresso.
- Cabina di regia. La prossima attività mostra anche il primo problema istruttorio da risolvere. Si conservano i percorsi preesistenti di consultazione, il dettaglio storico facoltativo e i distinti indicatori del riparto.

## Verifiche

La prima esecuzione locale ha superato 2.781 test in 225 file. La verifica GitHub ha poi rilevato una ripetizione degli avvisi nella Cabina di regia 2026. La correzione è coperta dal test S3-017. Per il risultato finale consultare i [controlli della PR 82](https://github.com/dinopusceddu/entilocaliapp/pull/82/checks). Le verifiche mirate successive hanno superato 24 test in 4 file e coprono la determina, il limite, il percorso di rettifica, la normalizzazione dello storico, la generazione del DOCX reale e il pulsante che avvia la generazione. Il typecheck e la build Vite finale della versione 2.1 sono stati completati in configurazione di staging. Vite segnala dimensioni elevate di alcuni bundle, una dipendenza PDF che usa eval e importazioni sia statiche sia dinamiche. I risultati numerici del caso Vallechiara sono stati riprodotti sul motore della versione candidata.

| Prova | Risultato |
| --- | --- |
| Fondo lordo iniziale | 420.000 euro |
| Limite storico e adeguamento | 500.000 + 20.000 euro |
| Risorse rilevanti iniziali | 524.250 euro, eccedenza 4.250 euro |
| Decurtazione e Fondo netto | 7.000 euro, 413.000 euro |
| Quadratura economica | 337.250 euro soggetti + 75.750 euro esclusi |
| Computo figurativo | 10.000 euro distinti dal Fondo |
| Verifica complessiva ente | 517.250 euro, margine 2.750 euro |
| Distribuzione e consuntivo | 158.000 euro da destinare, 155.000 liquidati, 3.000 economie |
| Esportazione e reimportazione Excel | 0 differenze |
| Riepilogo documentale | 18 pagine generate e controllo della determina |
| Modello Word | Verifica XML, assenza di campi tecnici residui, apertura e controllo grafico in Word. Impaginato dimostrativo di 8 pagine, 17 tabelle. |
| Guida operativa | Aggiornata, 39 pagine. |
| Riscontro delle fonti | Matrice delle fonti normative per le voci modificate e manuale aggiornato in `../output/manuale-v21`. |

## Staging

Il progetto Supabase è stato identificato come entilocaliapp-staging (mcasgpaivyosaroxrodm). La prova remota ha creato due account sintetici e una pratica. Il collaudo ha confermato salvataggio, aggiornamento con controllo di versione, rilettura della pratica, isolamento tra gli account e persistenza dello storico della rettifica. Ente e account di prova sono stati rimossi al termine.

La pagina Documenti è stata eseguita in Edge in locale con il contesto dimostrativo di Vallechiara e con le connessioni esterne bloccate. Il pulsante ha salvato un DOCX. La lettura del contenuto XML ha confermato ente, Moduli III e IV, importi del Fondo e del limite e assenza di segnaposto tecnici irrisolti. La prova non ha usato dati personali di produzione.

## Rilascio

Versione 2.1.0, tag Git v2.1.0. La compilazione di produzione ha superato TypeScript e Vite. È stata verificata la corrispondenza tra il modello Word sorgente e quello incluso nella build. Il rilascio riguarda gli asset del frontend, senza migrazioni del database. Il riferimento Git per il ripristino è il commit 5f52118.
