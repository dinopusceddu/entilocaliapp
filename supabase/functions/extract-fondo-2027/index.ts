import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const MAX_DOCS = 5;
const MAX_TOTAL_CHARS = 160_000;
const MAX_VISUAL_B64_CHARS = 8_000_000; // ~6 MB raw binary
const MIN_DESCRIPTION_CHARS = 5;
const MAX_DESCRIPTION_CHARS = 25_000;

interface IncomingPage {
  pageNumber: number;
  text: string;
}

interface IncomingDoc {
  fileName: string;
  pages: IncomingPage[];
  isLikelyScanned?: boolean;
  base64Data?: string;
}

interface CatalogFieldLike {
  path?: string;
  label?: string;
  kind?: string;
  options?: Array<{ code?: string; label?: string }>;
  reference?: string;
  semanticHint?: string;
}

interface EntityContextPayload {
  tipologiaEnte?: string;
  isEnteConDirigenza?: boolean;
  numeroAbitanti?: number;
}

interface RequestPayload {
  inputMode?: "pdf" | "description";
  entityName?: string;
  entityContext?: EntityContextPayload;
  descriptionText?: string;
  model?: "flash" | "pro";
  userNotes?: string;
  allowVisualFallback?: boolean;
  catalog?: {
    sections?: Array<{ name?: string; fields?: CatalogFieldLike[] }>;
    tables?: Array<{
      name?: string;
      tablePath?: string;
      semanticHint?: string;
      columns?: CatalogFieldLike[];
    }>;
  };
  documents?: IncomingDoc[];
}

function formatCompactField(f: CatalogFieldLike): string {
  const parts = [`${f.path ?? ""} [${f.kind ?? "text"}] ${f.label ?? ""}`];
  if (f.options?.length) {
    parts.push(
      `opzioni: ${f.options.map((o) => `${o.code ?? ""}=${o.label ?? ""}`).join(" | ")}`
    );
  }
  if (f.reference) parts.push(`rif: ${f.reference}`);
  if (f.semanticHint) parts.push(`nota: ${f.semanticHint}`);
  return `- ${parts.join(" ; ")}`;
}

function formatCompactCatalog(catalog?: RequestPayload["catalog"]): string {
  if (!catalog) return "Nessun catalogo disponibile.";
  const out: string[] = [];
  for (const s of catalog.sections || []) {
    out.push(`[FOGLIO: ${s.name ?? ""}]`);
    for (const f of s.fields || []) {
      out.push(formatCompactField(f));
    }
  }
  for (const t of catalog.tables || []) {
    out.push(
      `[TABELLA: ${t.name ?? ""} | tablePath=${t.tablePath ?? ""}${t.semanticHint ? ` | nota: ${t.semanticHint}` : ""}]`
    );
    for (const c of t.columns || []) {
      out.push(formatCompactField(c));
    }
  }
  return out.join("\n");
}

const GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    scalars: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          sheet: { type: "STRING" },
          path: { type: "STRING" },
          value: { type: "STRING" },
          confidence: { type: "STRING", enum: ["alta", "media", "bassa"] },
          sourceFile: { type: "STRING" },
          page: { type: "INTEGER" },
          quote: { type: "STRING" },
          rationale: { type: "STRING" },
        },
        required: [
          "sheet",
          "path",
          "value",
          "confidence",
          "sourceFile",
          "quote",
          "rationale",
        ],
      },
    },
    tableRows: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          sheet: { type: "STRING" },
          tablePath: { type: "STRING" },
          cells: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                columnPath: { type: "STRING" },
                value: { type: "STRING" },
              },
              required: ["columnPath", "value"],
            },
          },
          confidence: { type: "STRING", enum: ["alta", "media", "bassa"] },
          sourceFile: { type: "STRING" },
          page: { type: "INTEGER" },
          quote: { type: "STRING" },
          rationale: { type: "STRING" },
        },
        required: [
          "sheet",
          "tablePath",
          "cells",
          "confidence",
          "sourceFile",
          "quote",
          "rationale",
        ],
      },
    },
    ambiguities: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
  },
  required: ["summary", "scalars", "tableRows", "ambiguities"],
};

const SYSTEM_INSTRUCTION = `Sei un esperto contabile di Enti Locali italiani specializzato nella costituzione del Fondo risorse decentrate (Circolare RGS n. 25/2012, CCNL Funzioni Locali 21.05.2018, 16.11.2022, 23.02.2026 e 28.10.2026, art. 23 comma 2 D.Lgs. 75/2017, art. 33 comma 2 D.L. 34/2019, D.L. 25/2025, art. 45 D.Lgs. 36/2023).

Il tuo compito è interpretare una o più determine/prospetti PDF di costituzione del Fondo e mappare i dati trovati esclusivamente sui campi presenti nel CATALOGO EXCEL 2027 fornito.

REGOLE RIGOROSE:
1. Mapping semantico: riconosci voci e riferimenti normativi anche quando usano diciture o articoli di CCNL previgenti (es. "unico importo consolidato art. 67 c.1" / "art. 79 c.1 lett. a)" -> parte stabile 2026 netta; "art. 113 D.Lgs. 50/2016" / "art. 45 D.Lgs. 36/2023" -> incentivi funzioni tecniche esclusi dal limite; convenzioni segretario -> importo prima del riparto e percentuale a carico dell'ente).
2. Non inventare MAI importi o informazioni: se un campo non è desumibile con certezza dai PDF, omettilo (non includerlo nell'output).
3. Distinzione vuoto vs 0 vs #SVUOTA:
   - Usa "0" SOLO se il documento attesta esplicitamente un importo pari a zero o l'assenza espressa della voce.
   - NON emettere MAI "#SVUOTA".
4. Formati valori:
   - Importi monetari e numeri: restituisci stringhe numeriche pure con punto decimale e al massimo 2 decimali (es. "107500.50", "0", "40"). Mai simboli "€", mai separatori delle migliaia.
   - Percentuali: scrivi "40" per indicare 40%.
   - Booleani: "Sì" oppure "No".
   - Campi "choice": usa ESATTAMENTE uno dei "code" o delle "label" elencati in "options" nel catalogo.
   - Date: formato "YYYY-MM-DD".
5. Perimetro e distinzioni contabili:
   - Non confondere totale lordo, decurtazioni, totale netto e quota rilevante ai fini del limite 2016.
   - Non duplicare la stessa somma sia come campo scalare sia dentro una riga tabellare se rappresentano la medesima posta.
   - Se trovi dati contrastanti tra una determina principale e una rettifica, o se un totale non quadra, segnalalo chiaramente in "ambiguities".
6. Tracciabilità: per ogni voce proposta indica sempre "sourceFile", "page", un breve estratto letterale in "quote" e la motivazione in "rationale".
7. Raccordo da atti 2026 per costituire il Fondo 2027:
   - Quando i PDF allegati si riferiscono all'annualità 2026 (Determinazione di costituzione 2026, Relazione tecnico-finanziaria 2026, Relazione illustrativa 2026, verbale revisori 2026), NON scartare i dati: usali per popolare sistematicamente la base storica, il raccordo 2026 e i valori di partenza per il 2027:
     a) Dati ente e perimetro: tipologia ente, presenza dirigenza ("No" se l'atto cita solo Responsabili di Area / EQ senza dirigenti), decisione art. 33 D.L. 34/2019 ("APPLY" se applicato).
     b) Raccordo Parte stabile 2026 (campi sotto \`annualData.aperturaFondo2027.*\`): provenienza "Atti esterni" (\`external\`), totale parte stabile netta 2026 (\`stableAmount\`), totale netto Fondo 2026 (\`fundTotal\`), limite applicato (\`limitAmount\`), estremi determina 2026 (\`determination\`), verbale revisori (\`review\`) ed esito, più la decurtazione art. 60 CCNL 23.02.2026 (\`compartment60.actAmount\` / \`compartment60.included\`).
     c) Limite storico 2016 (\`historicalData.*\`): limite complessivo 2016 e singole componenti dalla colonna 2016 (Fondo comparto 2016, EQ/PO 2016, Straordinario 2016, Segretario 2016).
     d) D.L. 25/2025: quota cumulata già applicata fino al 2026 (\`annualData.risorseStabili2027.baseExcludedBreakdown.dl25UpTo2026\` e \`annualData.dl25.instruction2027.priorCumulativeApplied\`) e spesa tabellare 2023 se riportata.
     e) Altre componenti dell'ente (come riferimento 2026 da confermare per il 2027, confidenza "media"): Fondo EQ (\`fondoElevateQualificazioniData\`), Fondo Straordinario (\`annualData.fondoLavoroStraordinario\`), Segretario comunale (\`fondoSegretarioComunaleData\`, inclusa \`segretarioDerogaMode = dl44_2023_temporanea\` se l'atto applica l'art. 3 c. 6 D.L. 44/2023).
     f) Oneri fissi, disposizioni di legge e utilizzi del Modulo 2 (confidenza "media", specificando in "rationale": "Dato 2026 da confermare per il 2027"): progressioni storiche, indennità di comparto, incentivi ex lege (art. 45 D.Lgs. 36/2023, IMU/TARI art. 1 c. 1091, art. 208 CdS) e destinazioni nella tabella \`annualData.riparto2027.rows\`.
   - DIVIETO DI SOVRAPPOSIZIONE 2026 -> 2027: NON inserire MAI numero, data, stato di adozione o totale della determina 2026 nei campi della determinazione 2027 (\`annualData.documentMetadata.numeroDetermina\`, \`annualData.documentMetadata.dataDetermina\`, \`annualData.costituzione2027.enactedTotal\`, \`annualData.costituzione2027.adoption\`): per l'atto 2026 usa esclusivamente \`annualData.aperturaFondo2027.determination\` e \`annualData.aperturaFondo2027.fundTotal\`.`;

const SYSTEM_INSTRUCTION_DESCRIPTION = `Sei un esperto contabile di Enti Locali italiani specializzato nella costituzione e distribuzione del Fondo risorse decentrate (Circolare RGS n. 25/2012, CCNL Funzioni Locali 21.05.2018, 16.11.2022, 23.02.2026 e 28.10.2026, art. 23 comma 2 D.Lgs. 75/2017, art. 33 comma 2 D.L. 34/2019, D.L. 25/2025, art. 45 D.Lgs. 36/2023).

Il tuo compito è interpretare una descrizione libera scritta da un operatore (anche sintetica, parziale, colloquiale o con diciture di contratti precedenti) relativa all'ente selezionato e mappare ogni voce e importo sui campi più appropriati del CATALOGO EXCEL 2027 fornito.

REGOLE RIGOROSE:
1. Mapping semantico tollerante per linguaggio non tecnico o abbreviato:
   - "stabile 2026", "parte stabile certificata", "unico importo consolidato", "art. 67 c.1", "art. 79 c.1 a)" -> \`annualData.aperturaFondo2027.stableAmount\`.
   - "scorporo comparto", "conglobamento comparto art. 60" -> \`annualData.aperturaFondo2027.compartment60.actAmount\` (o \`compartment60.included\` se indicato come già ricompreso nella stabile netta).
   - "limite 2016", "tetto 2016", "art. 23 c. 2 D.Lgs. 75/2017" -> \`historicalData.manualPersonalFundLimit2016\` (oppure componenti 2016 di \`historicalData.*\` se specificate per comparto / EQ / dirigenza / segretario / straordinario).
   - "incentivi tecnici art. 45", "art. 113", "evasione IMU/TARI", "sponsorizzazioni", "art. 208 CdS", "economie anni precedenti", "risorse variabili" -> righe nella tabella \`annualData.costituzione2027.resources\`, distinguendo trattamento nel limite ("SUBJECT" se soggetto al limite, "EXCLUDED" se escluso per legge).
   - "decurtazioni", "taglio tetto 2016", "riduzione art. 23" -> righe in \`annualData.costituzione2027.reductions\`.
   - "EQ", "PO", "elevate qualificazioni", "posizione organizzativa" -> campi in \`fondoElevateQualificazioniData.*\` (o \`historicalData.fondoElevateQualificazioni2016\` se riferito al 2016).
   - "straordinario" -> \`annualData.fondoLavoroStraordinario\` (o \`annualData.costituzione2027.overtimeAdditions\` se integrazione specifica).
   - "segretario", "convenzione segreteria al X%" -> \`fondoSegretarioComunaleData.*\`.
   - "DL 25/2025", "decreto PA", "0,22%", "1,2%", "personale 2018 / 2027", "differenziali", "comparto", "performance", "turno", "reperibilità", "specifiche responsabilità" -> corrispondenti campi scalari o righe di \`annualData.riparto2027.rows\`.
2. Contesto ente selezionato: rispetta i dati di profilo dell'ente forniti nel prompt (es. se l'ente è senza dirigenza, non mappare voci su \`fondoDirigenza*\`; se l'operatore cita comunque la dirigenza, segnalalo in "ambiguities").
3. Non inventare MAI importi mancanti: se una voce scritta dall'operatore è priva di importo o troppo ambigua per essere mappata con sicurezza, non inventare numeri; segnalala in "ambiguities" oppure proponi il mapping più plausibile con confidenza "media" o "bassa" spiegando il dubbio in "rationale".
4. Formati valori:
   - Importi monetari e numeri: accetta notazioni italiane ("145.000", "145.000,50", "€ 12.500", "12,5k", "12,5 mila") e convertile in stringhe numeriche pure con punto decimale e al massimo 2 decimali (es. "145000", "145000.50", "12500"). Mai simboli "€", mai separatori delle migliaia.
   - Percentuali: scrivi "40" per indicare 40%.
   - Booleani: "Sì" oppure "No".
   - Campi "choice": usa ESATTAMENTE uno dei "code" o delle "label" elencati in "options" nel catalogo.
   - Date: formato "YYYY-MM-DD".
   - NON emettere MAI "#SVUOTA".
5. Tracciabilità: per ogni voce proposta imposta \`sourceFile\` esattamente a "Descrizione inserita", ometti \`page\`, inserisci in \`quote\` il frammento esatto del testo dell'operatore da cui hai tratto la voce e spiega in \`rationale\` come è stata abbinata al campo del catalogo 2027.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    if (!supabaseUrl || !supabaseAnonKey) {
      return json({ error: "Servizio di estrazione non configurato." }, 503);
    }

    const token = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) {
      return json({ error: "Accesso autenticato richiesto." }, 401);
    }

    const { data: authData, error: authError } = await createClient(
      supabaseUrl,
      supabaseAnonKey
    ).auth.getUser(token);
    if (authError || !authData?.user) {
      return json({ error: "Sessione non valida o scaduta." }, 401);
    }

    const geminiKey =
      Deno.env.get("GEMINI_PDF_API_KEY") || Deno.env.get("GEMINI_API_KEY") || "";
    if (!geminiKey) {
      return json(
        { error: "Chiave AI non configurata sul server Supabase." },
        503
      );
    }

    const payload = (await req.json()) as RequestPayload;
    const inputMode = payload.inputMode === "description" ? "description" : "pdf";
    const modelId = "gemini-3.8-flash";
    // Keep the existing request values compatible with clients already open.
    const thinkingLevel = payload.model === "pro" ? "HIGH" : "LOW";
    const compactCatalog = formatCompactCatalog(payload.catalog);

    let systemInstructionText = SYSTEM_INSTRUCTION;
    let promptText = "";
    const visualParts: Array<Record<string, unknown>> = [];

    if (inputMode === "description") {
      const descriptionText = String(payload.descriptionText || "").trim();
      if (descriptionText.length < MIN_DESCRIPTION_CHARS) {
        return json(
          {
            error:
              "Inserisci una descrizione più dettagliata delle voci e degli importi da riconoscere.",
          },
          400
        );
      }
      if (descriptionText.length > MAX_DESCRIPTION_CHARS) {
        return json(
          {
            error: `La descrizione supera il limite massimo di ${MAX_DESCRIPTION_CHARS.toLocaleString("it-IT")} caratteri.`,
          },
          400
        );
      }

      const ctxParts: string[] = [];
      if (payload.entityContext?.tipologiaEnte) {
        ctxParts.push(`Tipologia ente: ${payload.entityContext.tipologiaEnte}`);
      }
      if (typeof payload.entityContext?.isEnteConDirigenza === "boolean") {
        ctxParts.push(
          `Presenza dirigenza: ${payload.entityContext.isEnteConDirigenza ? "Sì (ente con dirigenza)" : "No (ente privo di dirigenza)"}`
        );
      }
      if (
        typeof payload.entityContext?.numeroAbitanti === "number" &&
        Number.isFinite(payload.entityContext.numeroAbitanti)
      ) {
        ctxParts.push(`Popolazione: ${payload.entityContext.numeroAbitanti} abitanti`);
      }

      systemInstructionText = SYSTEM_INSTRUCTION_DESCRIPTION;
      promptText = [
        `ENTE DELLA PRATICA: ${String(payload.entityName || "Non specificato")}`,
        ctxParts.length > 0
          ? `CONTESTO ENTE SELEZIONATO:\n- ${ctxParts.join("\n- ")}`
          : "",
        payload.userNotes?.trim()
          ? `ISTRUZIONI AGGIUNTIVE DELL'OPERATORE:\n${payload.userNotes.trim()}`
          : "",
        `=== CATALOGO EXCEL 2027 AMMESSO ===\n${compactCatalog}`,
        `=== DESCRIZIONE INSERITA DALL'OPERATORE ===\n${descriptionText}`,
      ]
        .filter(Boolean)
        .join("\n\n");
    } else {
      const docs = Array.isArray(payload.documents) ? payload.documents : [];
      if (docs.length === 0 || docs.length > MAX_DOCS) {
        return json(
          { error: `Caricare da 1 a ${MAX_DOCS} file PDF per analisi.` },
          400
        );
      }

      const allowVisualFallback = payload.allowVisualFallback === true;
      let totalChars = 0;
      let totalVisualB64Chars = 0;
      const textChunks: string[] = [];

      for (const doc of docs) {
        const safeName = String(doc.fileName || "documento.pdf").slice(0, 120);
        const pages = Array.isArray(doc.pages) ? doc.pages : [];
        const docTextLines: string[] = [`=== FILE PDF: ${safeName} ===`];

        for (const p of pages) {
          const pageTxt = String(p.text || "");
          totalChars += pageTxt.length;
          if (totalChars > MAX_TOTAL_CHARS) {
            return json(
              {
                error:
                  "Il testo estratto dai PDF supera il limite massimo consentito per singola analisi.",
              },
              400
            );
          }
          if (pageTxt.trim()) {
            docTextLines.push(`--- PAGINA ${p.pageNumber} ---\n${pageTxt}`);
          }
        }
        textChunks.push(docTextLines.join("\n"));

        if (doc.base64Data) {
          if (!allowVisualFallback) {
            return json(
              {
                error:
                  "Conferma preventiva richiesta prima dell'invio visivo dei PDF scansionati.",
              },
              400
            );
          }
          totalVisualB64Chars += doc.base64Data.length;
          if (totalVisualB64Chars > MAX_VISUAL_B64_CHARS) {
            return json(
              {
                error:
                  "Gli allegati visivi superano la dimensione massima consentita (4 MB).",
              },
              400
            );
          }
          visualParts.push({
            text: `Allegato PDF visivo (scansione) relativo al file: ${safeName}`,
          });
          visualParts.push({
            inline_data: {
              mime_type: "application/pdf",
              data: doc.base64Data,
            },
          });
        }
      }

      promptText = [
        `ENTE DELLA PRATICA: ${String(payload.entityName || "Non specificato")}`,
        payload.userNotes?.trim()
          ? `ISTRUZIONI AGGIUNTIVE DELL'OPERATORE:\n${payload.userNotes.trim()}`
          : "",
        visualParts.length > 0
          ? "NOTA LETTURA VISIVA: uno o più PDF allegati contengono tabelle o prospetti incollati come immagini (es. Modulo 1 / tabelle RGS). Leggi con la massima precisione tutte le righe e le colonne (2016 e 2026/2027, stabili, variabili, decurtazioni e verifica del limite) dai PDF visivi allegati."
          : "",
        `=== CATALOGO EXCEL 2027 AMMESSO ===\n${compactCatalog}`,
        `=== CONTENUTO TESTUALE ESTRATTO DAI PDF ===\n${textChunks.join("\n\n")}`,
      ]
        .filter(Boolean)
        .join("\n\n");
    }

    const parts: Array<Record<string, unknown>> = [
      { text: promptText },
      ...visualParts,
    ];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 90_000);

    let geminiRes: Response;
    try {
      geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": geminiKey,
          },
          body: JSON.stringify({
            system_instruction: {
              parts: [{ text: systemInstructionText }],
            },
            contents: [{ role: "user", parts }],
            generationConfig: {
              maxOutputTokens: 32768,
              thinkingConfig: { thinkingLevel },
              responseMimeType: "application/json",
              responseSchema: GEMINI_RESPONSE_SCHEMA,
            },
          }),
          signal: controller.signal,
        }
      );
    } finally {
      clearTimeout(timeoutId);
    }

    if (!geminiRes.ok) {
      let detail = "";
      try {
        const errText = await geminiRes.text();
        try {
          const errJson = JSON.parse(errText) as { error?: { message?: string } };
          detail = String(errJson?.error?.message || errText).trim().slice(0, 220);
        } catch {
          detail = errText.trim().slice(0, 220);
        }
      } catch {
        // ignore read error
      }
      console.error(`extract-fondo-2027 Gemini error (${geminiRes.status}): ${detail}`);

      if (geminiRes.status === 404) {
        return json({
          error: "Il modello AI per l’importazione non è disponibile. Avvisa l’amministratore. Non occorre modificare i documenti.",
        }, 503);
      }
      if (geminiRes.status === 429) {
        return json(
          {
            error:
              "Limite richieste o token al minuto dell'API Gemini superato. Attendi circa 1 minuto oppure prova con il modello Veloce (Flash) su un PDF alla volta.",
          },
          429
        );
      }
      if (geminiRes.status === 401 || geminiRes.status === 403) {
        return json(
          {
            error:
              "Il servizio AI non è autorizzato per questa operazione. Avvisa l’amministratore.",
          },
          502
        );
      }
      if (geminiRes.status === 400) {
        return json(
          {
            error: `Richiesta rifiutata da Gemini API${detail ? `: ${detail}` : ". Verifica la dimensione e il formato dei PDF."}`,
          },
          400
        );
      }
      if (geminiRes.status === 503 || geminiRes.status === 504) {
        return json(
          {
            error:
              "Servizio Gemini temporaneamente sovraccarico o non raggiungibile. Riprova tra qualche istante.",
          },
          503
        );
      }
      return json(
        {
          error: `Errore durante l'analisi AI (stato ${geminiRes.status})${detail ? `: ${detail}` : "."}`,
        },
        502
      );
    }

    const geminiJson = await geminiRes.json();
    const candidate = geminiJson?.candidates?.[0];
    const finishReason = String(candidate?.finishReason || "");
    const rawText =
      candidate?.content?.parts
        ?.map((p: { text?: string; thought?: boolean }) => (p.thought ? "" : p.text || ""))
        .join("") ?? "";

    if (finishReason === "MAX_TOKENS") {
      return json(
        {
          error:
            "La risposta AI è stata troncata per lunghezza eccessiva delle voci estratte. Prova a caricare un PDF per volta o a togliere i fogli tecnici avanzati.",
        },
        502
      );
    }

    if (!rawText.trim()) {
      return json(
        {
          error: `Il modello AI non ha restituito dati strutturati${finishReason ? ` (${finishReason})` : ""}.`,
        },
        502
      );
    }

    let parsed: {
      summary?: string;
      scalars?: Array<Record<string, unknown>>;
      tableRows?: Array<{
        sheet: string;
        tablePath: string;
        cells?: Array<{ columnPath: string; value: string }>;
        confidence: string;
        sourceFile: string;
        page?: number;
        quote: string;
        rationale: string;
      }>;
      ambiguities?: string[];
    };
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return json(
        {
          error:
            "La risposta JSON del modello AI è risultata incompleta. Riprova con un PDF per volta o usando il modello Veloce (Flash).",
        },
        502
      );
    }

    // Normalizza `scalars` e `tableRows` (sanitizzando page e sourceFile)
    const defaultSource =
      inputMode === "description" ? "Descrizione inserita" : "Documento PDF";
    const sanitizePage = (rawPage: unknown): number | undefined => {
      if (inputMode === "description") return undefined;
      return typeof rawPage === "number" &&
        Number.isInteger(rawPage) &&
        rawPage > 0
        ? rawPage
        : undefined;
    };

    const normalizedScalars = (parsed.scalars || []).map((item) => {
      const page = sanitizePage(item.page);
      const sourceFile =
        inputMode === "description"
          ? "Descrizione inserita"
          : String(item.sourceFile || "").trim() || defaultSource;
      return {
        ...item,
        sourceFile,
        ...(page !== undefined ? { page } : {}),
        quote: String(item.quote || "").trim() || defaultSource,
        rationale:
          String(item.rationale || "").trim() ||
          "Abbinamento semantico rilevato.",
      };
    });

    const normalizedTableRows = (parsed.tableRows || []).map((row) => {
      const valuesByPath: Record<string, string> = {};
      for (const cell of row.cells || []) {
        if (cell?.columnPath && cell.value !== undefined && cell.value !== null) {
          valuesByPath[cell.columnPath] = String(cell.value);
        }
      }
      const page = sanitizePage(row.page);
      const sourceFile =
        inputMode === "description"
          ? "Descrizione inserita"
          : String(row.sourceFile || "").trim() || defaultSource;
      return {
        sheet: row.sheet,
        tablePath: row.tablePath,
        valuesByPath,
        confidence: row.confidence,
        sourceFile,
        ...(page !== undefined ? { page } : {}),
        quote: String(row.quote || "").trim() || defaultSource,
        rationale:
          String(row.rationale || "").trim() ||
          "Abbinamento semantico rilevato.",
      };
    });

    return json({
      summary: parsed.summary || "Analisi completata.",
      scalars: normalizedScalars,
      tableRows: normalizedTableRows,
      ambiguities: parsed.ambiguities || [],
      modelUsed: modelId,
      visualModeUsed: visualParts.length > 0,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return json(
        {
          error:
            "Tempo massimo di analisi superato. Prova con meno pagine o con il modello Veloce (Flash).",
        },
        504
      );
    }
    return json(
      { error: "Errore imprevisto durante l'elaborazione AI." },
      500
    );
  }
});
