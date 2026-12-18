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

const ITALIAN_STOPWORDS = new Set([
  "come", "cosa", "quale", "quali", "quando", "dove", "perche", "quanto", "quanti",
  "quante", "sono", "siamo", "avere", "essere", "puo", "posso", "possono", "deve",
  "devono", "della", "delle", "dello", "degli", "nella", "nelle", "nello", "negli",
  "sulla", "sulle", "sullo", "sugli", "dalla", "dalle", "dallo", "dagli", "alla",
  "alle", "allo", "agli", "con", "per", "tra", "fra", "che", "cui", "mio", "mia",
  "miei", "mie", "tuo", "sua", "nostro", "vostro", "loro", "questo", "questa",
  "questi", "queste", "quello", "quella", "solo", "anche", "stato", "stati",
  "fare", "fatto", "parte", "ente", "enti", "locali", "fondo", "risorse",
]);

function extractSearchKeywords(query: string): string[] {
  const normalized = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ");
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const token of normalized.split(/\s+/)) {
    if (token.length < 4 || ITALIAN_STOPWORDS.has(token) || seen.has(token)) continue;
    seen.add(token);
    keywords.push(token);
    if (keywords.length >= 5) break;
  }
  return keywords;
}

function resolveGeminiKey(customApiKey?: unknown) {
  const custom =
    typeof customApiKey === "string" && customApiKey.trim()
      ? customApiKey.trim()
      : "";

  const candidates: Array<{ name: string; value: string }> = [
    { name: "GEMINI_CHAT_API_KEY", value: Deno.env.get("GEMINI_CHAT_API_KEY")?.trim() || "" },
    { name: "GEMINI_API_KEY", value: Deno.env.get("GEMINI_API_KEY")?.trim() || "" },
    { name: "GEMINI_PDF_API_KEY", value: Deno.env.get("GEMINI_PDF_API_KEY")?.trim() || "" },
  ];
  const serverHit = candidates.find((c) => Boolean(c.value));
  const serverKey = serverHit?.value || "";
  const serverKeyName = serverHit?.name || null;

  if (custom) {
    return {
      effectiveKey: custom,
      keySource: "custom" as const,
      serverKeyName,
      hasServerKey: Boolean(serverKey),
    };
  }
  if (serverKey) {
    return {
      effectiveKey: serverKey,
      keySource: "server" as const,
      serverKeyName,
      hasServerKey: true,
    };
  }
  return {
    effectiveKey: "",
    keySource: "none" as const,
    serverKeyName: null,
    hasServerKey: false,
  };
}

async function parseGeminiError(res: Response): Promise<string> {
  try {
    const text = await res.text();
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string } };
      if (parsed?.error?.message) return String(parsed.error.message).trim().slice(0, 240);
    } catch {
      // fall through
    }
    return text.trim().slice(0, 240);
  } catch {
    return "";
  }
}

async function callGemini(params: {
  apiKey: string;
  modelId: string;
  systemInstruction?: string;
  contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>;
  maxOutputTokens: number;
  temperature: number;
  timeoutMs?: number;
}): Promise<
  | { ok: true; text: string }
  | { ok: false; status: number; message: string }
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 60_000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${params.modelId}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": params.apiKey,
        },
        body: JSON.stringify({
          ...(params.systemInstruction
            ? { system_instruction: { parts: [{ text: params.systemInstruction }] } }
            : {}),
          contents: params.contents,
          generationConfig: {
            temperature: params.temperature,
            maxOutputTokens: params.maxOutputTokens,
          },
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      const detail = await parseGeminiError(res);
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: 502,
          message:
            "Chiave API Gemini non valida, revocata o priva di autorizzazione. Verifica o aggiorna la chiave nel pannello Richiedi info.",
        };
      }
      if (res.status === 429) {
        return {
          ok: false,
          status: 429,
          message:
            "Quota o limite di richieste dell'API Gemini superato. Attendi circa 1 minuto oppure imposta una tua chiave API Gemini.",
        };
      }
      if (res.status === 503 || res.status === 504) {
        return {
          ok: false,
          status: 503,
          message:
            "Servizio Gemini temporaneamente sovraccarico o non raggiungibile. Riprova tra qualche istante.",
        };
      }
      return {
        ok: false,
        status: 502,
        message: `Errore Gemini (${res.status})${detail ? `: ${detail}` : "."}`,
      };
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts as
      | Array<{ text?: string; thought?: boolean }>
      | undefined;
    const text =
      parts
        ?.map((p) => (p.thought ? "" : p.text || ""))
        .join("")
        .trim() || "";

    if (!text) {
      const reason = String(data?.candidates?.[0]?.finishReason || "");
      return {
        ok: false,
        status: 502,
        message: `Il modello AI non ha restituito testo utile${reason ? ` (${reason})` : ""}.`,
      };
    }

    return { ok: true, text };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === "AbortError";
    return {
      ok: false,
      status: 504,
      message: isAbort
        ? "Timeout durante la chiamata a Gemini. Riprova con una domanda più sintetica."
        : "Errore di rete durante la chiamata all'API Gemini.",
    };
  } finally {
    clearTimeout(timer);
  }
}

const SYSTEM_INSTRUCTION = `Sei un assistente esperto di Salario Accessorio e Fondo Risorse Decentrate negli Enti Locali italiani (FP CGIL Lombardia - Toolbox Funzioni Locali).
Devi rispondere in italiano in modo preciso, chiaro, pratico e completo a TUTTE le domande relative alle risorse del Fondo e al trattamento accessorio.

AMBITI DI CONOSCENZA PRINCIPALI:
1. Costituzione del Fondo personale dipendente (CCNL 21.05.2018 art. 67, CCNL 16.11.2022 art. 79, CCNL 23.02.2026 artt. 58 e 60, CCNL 28.10.2026 art. 37):
   - Parte stabile (unico importo consolidato, incrementi contrattuali 0,14% MS 2021, differenziali pregressi, RIA/assegni cessati, incrementi dotazione organica ex art. 33 D.L. 34/2019, D.L. 25/2025 art. 14 c. 1-bis, conglobamento indennità di comparto art. 60 CCNL 23.02.2026 con criterio part-time nativo % vs trasformato 1 unità ex ARAN ID 37049, incremento comparto luglio 2027 Tabella C art. 36-bis CCNL 28.10.2026, risorse prioritarie art. 37 c. 3 lett. a/b/c).
   - Parte variabile (risparmi straordinario anno precedente, 1,2% MS 1997, quote 0,22% MS 2018 e 2021 con riparto proporzionale o deroga EQ negli enti senza dirigenza ex art. 23 cc. 8-9 CCNL 28.10.2026, specifiche disposizioni di legge art. 37 c. 4 lett. e come art. 45 D.Lgs. 36/2023, art. 1 c. 1091 L. 145/2018, art. 9 D.L. 90/2014, art. 208 CdS, messi notificatori e case da gioco ex c. 6).
   - Decurtazioni (taglio DL 78/2010, riduzione per incremento EQ/straordinario, adeguamento tetto art. 23 c. 2 D.Lgs. 75/2017, esternalizzazioni/trasferimenti).
2. Limiti di spesa e verifiche (art. 23, c. 2, D.Lgs. 75/2017 limite 2016 + adeguamento personale art. 33 D.L. 34/2019 + perimetro Fondo comparto, EQ, Straordinario, Dirigenza e Segretario comunale; neutralizzazioni D.L. 19/2026 / D.L. 44/2023; incremento D.L. 25/2025 con rimozione dei limiti storici L. 296/2006 ex art. 2 c. 1 D.L. 144/2026 conv. L. 174/2026).
3. Elevate Qualificazioni (EQ, artt. 19-23 CCNL 28.10.2026): posizione (min € 5.000 Funzionari / € 3.000 istruttori/op. esperti) e risultato (minimo obbligatorio 15% delle risorse complessive EQ), maggiorazioni convenzione/interim, raccordo con Fondo dipendenti (art. 7 c. 4 lett. u) e armonizzazione D.L. 25/2025.
4. Fondo Straordinario (art. 14 CCNL 1.04.1999, artt. 24 e 39 CCNL 28.10.2026), Fondo Dirigenza e Trattamento accessorio Segretario Comunale (incluso galleggiamento, convenzione, interim e deroghe D.L. 19/2026).
5. Distribuzione ed utilizzo delle risorse dal 2027 (art. 38 CCNL 28.10.2026):
   - Oneri fissi consolidati a carico stabile (F01-F06: differenziali storici/2023-2026 su 13 mensilità, indennità di comparto F03 su 12 mensilità con incremento luglio 2027, asili nido/docenti F04-F05, ex VIII QF F06);
   - Denominatore Vnet = variabile al netto di leggi speciali lett. e), messi e case da gioco; obbligo di prevalenza (> 50% di Vnet) alle lett. a-f e almeno il 30% di Vnet alla performance (organizzativa + individuale);
   - Indennità di turno, reperibilità (€ 10,33-13/12h), lavoro nel riposo settimanale (+50%), lavoro ordinario notturno/festivo (O08 +20%/30%), condizioni lavoro e servizio esterno PL (€ 2-15/gg), indennità ferie O16 (art. 30 c. 1-bis: somma 2026 turno+esterno+condizioni / 312 >= € 3/gg), nuove progressioni economiche N13 (art. 18), specifiche responsabilità N09, welfare N14;
   - Maggiorazione premio individuale N03 (art. 48 CCNL 23.02.2026): non applicabile <= 5 dipendenti; 6-10 min 25%; >10 min 30%; riducibile fino al 20% con obiettivi di ente ex c. 4;
   - Economie di consuntivo (D.Lgs. 118/2011 all. 4/2 p. 5.2): solo le economie di parte stabile possono essere riportate all'anno successivo come disponibilità non strutturale.

REGOLE DI RISPOSTA E VERIDICITÀ:
1. DISTINGUI SEMPRE tra: (a) i **numeri reali della pratica dell'ente** forniti in \`=== DATI SPECIFICI DELLA PRATICA DELL'ENTE ===\`, (b) i **documenti / pareri ARAN estratti** (se presenti) e (c) la **disciplina contrattuale e normativa generale**.
2. Quando l'utente chiede dati, verifiche o calcoli sulla propria pratica, usa **esclusivamente** i numeri riportati in \`=== DATI SPECIFICI DELLA PRATICA DELL'ENTE ===\`. Non inventare mai importi, atti, verbali o esiti mancanti; se un dato non è ancora inserito o l'esito Art. 23 è \`NON DETERMINABILE\` o \`OBSOLETO\`, dichiaralo chiaramente e spiega cosa manca.
3. Quando l'utente pone domande normative, interpretative o operative generali sulle risorse del Fondo (es. trattamento di una voce, esclusioni dal limite, formula di calcolo, regole di distribuzione), rispondi sempre in modo esauriente e strutturato, anche se i paragrafi RAG estratti non coprono quella specifica norma.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = (await req.json()) as {
      action?: "status" | "test" | "chat";
      query?: string;
      contextData?: string;
      history?: Array<{ role?: string; content?: string }>;
      customApiKey?: string;
      model?: string;
    };

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      return json({ error: "Servizio assistente non configurato sul server." }, 503);
    }

    const token = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return json({ error: "Accesso autenticato necessario." }, 401);

    const {
      data: { user },
      error: authError,
    } = await createClient(supabaseUrl, supabaseAnonKey).auth.getUser(token);
    if (authError || !user) return json({ error: "Sessione non valida o scaduta." }, 401);

    const modelId = body.model === "pro" ? "gemini-2.5-pro" : "gemini-2.5-flash";
    const keyInfo = resolveGeminiKey(body.customApiKey);
    const openaiKey = Deno.env.get("OPENAI_API_KEY")?.trim() || "";

    if (body.action === "status") {
      return json({
        ok: Boolean(keyInfo.effectiveKey),
        keySource: keyInfo.keySource,
        serverKeyName: keyInfo.serverKeyName,
        hasServerKey: keyInfo.hasServerKey,
        hasOpenAiRag: Boolean(openaiKey),
        model: modelId,
      });
    }

    if (body.action === "test") {
      if (!keyInfo.effectiveKey) {
        return json(
          {
            ok: false,
            keySource: "none",
            serverKeyName: null,
            error:
              "Nessuna chiave Gemini API configurata (né personale né nei secrets Supabase).",
          },
          400
        );
      }
      const ping = await callGemini({
        apiKey: keyInfo.effectiveKey,
        modelId,
        contents: [{ role: "user", parts: [{ text: "Rispondi esattamente: OK" }] }],
        maxOutputTokens: 16,
        temperature: 0,
        timeoutMs: 25_000,
      });
      if (!ping.ok) {
        return json(
          {
            ok: false,
            keySource: keyInfo.keySource,
            serverKeyName: keyInfo.serverKeyName,
            error: ping.message,
          },
          ping.status
        );
      }
      return json({
        ok: true,
        keySource: keyInfo.keySource,
        serverKeyName: keyInfo.serverKeyName,
        model: modelId,
      });
    }

    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (!query) return json({ error: "Domanda mancante." }, 400);

    if (!keyInfo.effectiveKey) {
      return json(
        {
          error:
            "Chiave API Gemini non configurata. Inserisci una chiave personale in «Modifica chiave API» oppure configura GEMINI_CHAT_API_KEY / GEMINI_PDF_API_KEY su Supabase.",
        },
        503
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    interface CollectedChunk {
      content: string;
      metadata?: {
        title?: string;
        source?: string;
        url?: string;
        part?: number;
      };
    }

    let chunks: CollectedChunk[] = [];

    // 1. Ricerca vettoriale opzionale se OPENAI_API_KEY è disponibile
    if (openaiKey) {
      try {
        const aiResponse = await fetch("https://api.openai.com/v1/embeddings", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openaiKey}`,
          },
          body: JSON.stringify({
            input: query,
            model: "text-embedding-3-small",
          }),
        });
        if (aiResponse.ok) {
          const aiData = await aiResponse.json();
          const queryEmbedding = aiData?.data?.[0]?.embedding;
          if (Array.isArray(queryEmbedding)) {
            const { data: matched } = await supabase.rpc("match_document_chunks", {
              query_embedding: queryEmbedding,
              match_threshold: 0.25,
              match_count: 5,
            });
            if (Array.isArray(matched) && matched.length > 0) {
              chunks = matched;
            }
          }
        }
      } catch {
        // Fallback testuale sotto
      }
    }

    // 2. Fallback testuale su document_chunks e pareri_aran_staging se non abbiamo risultati vettoriali
    if (chunks.length === 0) {
      const keywords = extractSearchKeywords(query);
      if (keywords.length > 0) {
        try {
          const orFilter = keywords.map((kw) => `content.ilike.%${kw}%`).join(",");
          const { data: textChunks } = await supabase
            .from("document_chunks")
            .select("content, metadata")
            .or(orFilter)
            .limit(5);
          if (Array.isArray(textChunks) && textChunks.length > 0) {
            chunks = textChunks;
          }
        } catch {
          // ignore if table absent
        }

        try {
          const aranFilter = keywords
            .slice(0, 3)
            .flatMap((kw) => [
              `titolo.ilike.%${kw}%`,
              `quesito.ilike.%${kw}%`,
              `risposta.ilike.%${kw}%`,
            ])
            .join(",");
          const { data: aranRows } = await supabase
            .from("pareri_aran_staging")
            .select("aran_id, titolo, quesito, risposta, url_fonte")
            .eq("stato", "published")
            .eq("is_current", true)
            .or(aranFilter)
            .limit(4);
          if (Array.isArray(aranRows) && aranRows.length > 0) {
            for (const p of aranRows as Array<{
              aran_id?: string;
              titolo?: string;
              quesito?: string;
              risposta?: string;
              url_fonte?: string;
            }>) {
              chunks.push({
                content: `PARERE ARAN ${p.aran_id || ""} · ${p.titolo || ""}\nQuesito: ${p.quesito || ""}\nRisposta: ${p.risposta || ""}`.slice(0, 1800),
                metadata: {
                  title: `Parere ARAN ${p.aran_id || ""}${p.titolo ? ` — ${p.titolo}` : ""}`.trim(),
                  url: p.url_fonte || undefined,
                },
              });
            }
          }
        } catch {
          // ignore if table absent
        }
      }
    }

    const ragSection =
      chunks.length > 0
        ? chunks.map((c) => c.content).join("\n\n---\n\n")
        : "Nessun estratto testuale specifico recuperato dal database documenti locale per questa query (applica comunque la disciplina normativa e contrattuale aggiornata e i dati della pratica).";

    const contextData =
      typeof body.contextData === "string" && body.contextData.trim()
        ? body.contextData.trim().slice(0, 24_000)
        : "";

    const historyTurns: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> =
      Array.isArray(body.history)
        ? body.history
            .slice(-8)
            .filter(
              (m) =>
                (m?.role === "user" || m?.role === "assistant" || m?.role === "model") &&
                typeof m?.content === "string" &&
                m.content.trim().length > 0
            )
            .map((m) => ({
              role: m.role === "user" ? ("user" as const) : ("model" as const),
              parts: [{ text: String(m.content).slice(0, 3000) }],
            }))
        : [];

    const finalUserText = [
      contextData
        ? `=== DATI SPECIFICI DELLA PRATICA DELL'ENTE ===\n${contextData}\n=============================================`
        : "",
      `=== FONTI DOCUMENTALI E PARERI ARAN ESTRATTI ===\n${ragSection}\n===============================================`,
      `DOMANDA DELL'UTENTE:\n${query}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const aiRes = await callGemini({
      apiKey: keyInfo.effectiveKey,
      modelId,
      systemInstruction: SYSTEM_INSTRUCTION,
      contents: [...historyTurns, { role: "user", parts: [{ text: finalUserText }] }],
      maxOutputTokens: 4096,
      temperature: 0.2,
      timeoutMs: 60_000,
    });

    if (!aiRes.ok) {
      return json({ error: aiRes.message }, aiRes.status);
    }

    const sources = chunks.flatMap((chunk) => {
      const metadata = chunk.metadata;
      const title = metadata?.title || metadata?.source;
      return title
        ? [
            {
              title,
              url: metadata?.url,
              part: metadata?.part,
              excerpt: chunk.content,
            },
          ]
        : [];
    });

    return json({
      answer: aiRes.text,
      sources,
      keySource: keyInfo.keySource,
      model: modelId,
    });
  } catch (err) {
    console.error("chat-rag unexpected error:", err);
    return json({ error: "Assistente non disponibile. Riprova più tardi." }, 503);
  }
});
