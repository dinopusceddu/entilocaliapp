# Versione 2.2 · Contrattazione integrativa 2027

Ramo locale `codex/versione-2-2` a partire da `13be0c8`. [Guida operativa](../CCDI_2027.md).

## Verifiche svolte

- Dopo il ripristino delle bozze originali sono passate le 34 prove del modulo con `npx vitest run src/ccdi` e la compilazione. Le 126 prove precedenti riguardavano la prima implementazione.
- Verificati i rinvii con ogni singola esclusione facoltativa e con esclusioni cumulative nei due modelli. Controllati direttamente nel Word i numeri, i titoli, i collegamenti dell’indice e i segnalibri dopo la rimozione di uno e di undici articoli, con integrazione delle ferie nella breve.
- Caso dimostrativo Vallechiara con Fondo di 413.000 euro e disponibilità di 158.000 euro. Il [confronto dei testi e dei prospetti](CONFRONTO_CCDI_2027.md) copre 20 triennali e 12 accordi economici. Le tabelle degli articoli 3 e 4 dell’Allegato A riportano le effettive voci di costituzione del Fondo 2027.
- Microsoft Word ha aperto tre campioni e riconosciuto quattro tabelle in ciascuno. In Edge, con contesto simulato, sono stati provati l’esclusione di un articolo, la selezione di un’alternativa, la compilazione nel testo e lo scaricamento della bozza.
- Le prove di persistenza riportate di seguito precedono la revisione dei modelli Word.

- Su Supabase di staging sono stati salvati e riletti i due questionari e una revisione per un ente sintetico. Verificato che un secondo utente ordinario non leggesse la pratica. Al termine sono stati rimossi i due account e l’ente di prova. Il test di persistenza è separato dalla prova del browser.

## Perimetro

Nessuna migrazione del database. La verifica riguarda i casi indicati. Non costituisce validazione giuridica delle clausole, di ogni possibile combinazione o degli adempimenti dell’ente. I controlli sulle date utilizzano le informazioni inserite dall’operatore. Le modifiche successive in Word non sono acquisite dall’app.

Le prove della pagina Distribuzione segnalano un avviso React relativo a un elemento div in un paragrafo. La compilazione segnala dimensioni elevate di alcuni moduli JavaScript.
