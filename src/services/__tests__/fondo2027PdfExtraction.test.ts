import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import normative from '../../../public/normativa.json';
import type { FundData, NormativeData } from '../../domain';
import { createEmptyFundData } from '../../domain/emptyFund';
import { buildPdfExtractionCatalog } from '../fondo2027PdfCatalog';
import {
  extractEdgeFunctionErrorMessage,
  sanitizeAndFilterExtractionResponse,
} from '../fondo2027PdfAiClient';
import { buildAndValidateFilledWorkbook2027 } from '../fondo2027WorkbookFiller';
import { readFundWorkbook2027 } from '../fundWorkbook2027';
import { detectVisualPage, reconstructPageLines } from '../pdfTextTableExtractor';

const norme = normative as NormativeData;
const entity = 'Comune di Prova';

function createPractice(): FundData {
  const data = createEmptyFundData(2027);
  data.annualData.denominazioneEnte = entity;
  data.metadata = { snapshotStatus: 'OPEN' };
  return data;
}

describe('Workflow Importazione Determine PDF → Excel Fondo 2027', () => {
  it('costruisce un catalogo compatto senza campi DERIVED_ONLY né riferimenti secondari fuori Atti principali', () => {
    const catalog = buildPdfExtractionCatalog(norme, { includeAdvancedSheets: false });
    const allPaths = [
      ...catalog.sections.flatMap((s) => s.fields.map((f) => f.path)),
      ...catalog.tables.flatMap((t) => t.columns.map((c) => c.path)),
    ];

    expect(allPaths).toContain('annualData.aperturaFondo2027.stableAmount');
    expect(allPaths).toContain('annualData.documentMetadata.numeroDetermina');
    expect(allPaths).toContain('fondoSegretarioComunaleData.fin_percentualeCoperturaPostoSegretario');
    // Campi secondari devono essere esclusi dal catalogo AI
    expect(allPaths).not.toContain('annualData.risorseStabili2027.baseSource');
    expect(allPaths).not.toContain(
      'fondoAccessorioDipendenteData.cl_totaleParzialeRisorsePerConfrontoTetto2016'
    );

    const stableField = catalog.sections
      .flatMap((s) => s.fields)
      .find((f) => f.path === 'annualData.aperturaFondo2027.stableAmount');
    expect(stableField?.semanticHint).toContain('art. 79');
  });

  it('ricostruisce correttamente le righe tabellari dalle coordinate (x, y) dei PDF digitali', () => {
    const lines = reconstructPageLines([
      { str: '€ 100.000,00', transform: [1, 0, 0, 1, 320, 700], width: 65 },
      { str: 'Parte stabile certificata 2026', transform: [1, 0, 0, 1, 40, 700], width: 150 },
      { str: 'Stanziamento variabile', transform: [1, 0, 0, 1, 40, 680], width: 120 },
      { str: '6.500,00', transform: [1, 0, 0, 1, 320, 680], width: 45 },
    ]);

    expect(lines).toBe(
      'Parte stabile certificata 2026 | € 100.000,00\nStanziamento variabile | 6.500,00'
    );
  });

  it('filtra #SVUOTA e path inesistenti nella risposta AI con tracciamento in ambiguities', () => {
    const filtered = sanitizeAndFilterExtractionResponse(
      {
        summary: 'Determina n. 12 del Comune di Prova',
        scalars: [
          {
            sheet: 'Parte stabile 2026',
            path: 'annualData.aperturaFondo2027.stableAmount',
            value: '100000',
            confidence: 'alta',
            sourceFile: 'det2027.pdf',
            page: 1,
            quote: 'Parte stabile certificata 2026: € 100.000,00',
            rationale: 'Voce consolidata',
          },
          {
            sheet: 'Parte stabile 2026',
            path: 'annualData.aperturaFondo2027.compartment60.actAmount',
            value: '#SVUOTA',
            confidence: 'bassa',
            sourceFile: 'det2027.pdf',
            page: 1,
            quote: '-',
            rationale: 'Test blocco SVUOTA',
          },
          {
            sheet: 'Altro',
            path: 'campo.inesistente.xyz',
            value: '123',
            confidence: 'bassa',
            sourceFile: 'det2027.pdf',
            quote: '123',
            rationale: 'Path inventato',
          },
        ],
        tableRows: [],
        ambiguities: [],
      },
      norme
    );

    expect(filtered.scalars).toHaveLength(1);
    expect(filtered.scalars[0].path).toBe('annualData.aperturaFondo2027.stableAmount');
    expect(filtered.ambiguities.some((a) => a.includes('#SVUOTA'))).toBe(true);
    expect(filtered.ambiguities.some((a) => a.includes('campo.inesistente.xyz'))).toBe(true);
  });

  it('compila il template Excel preservando firma/metadati e supera il dry-run readFundWorkbook2027 (scalari, 0 esplicito, segretario e tabelle)', async () => {
    const base = createPractice();

    const fillResult = await buildAndValidateFilledWorkbook2027({
      baseFundData: base,
      includeBaseDataInFile: false,
      normativeData: norme,
      entityName: entity,
      scalars: [
        {
          id: 's1',
          included: true,
          sheet: 'Parte stabile 2026',
          path: 'annualData.aperturaFondo2027.stableAmount',
          value: '100000.00',
          confidence: 'alta',
          sourceFile: 'det2027.pdf',
          page: 2,
          quote: 'Parte stabile 2026: € 100.000,00',
          rationale: 'Consolidato 2026',
          fieldLabel: 'Parte stabile netta del Fondo 2026',
          fieldKind: 'money',
        },
        {
          id: 's2',
          included: true,
          sheet: 'Parte stabile 2026',
          path: 'annualData.aperturaFondo2027.compartment60.actAmount',
          value: '0',
          confidence: 'alta',
          sourceFile: 'det2027.pdf',
          page: 2,
          quote: 'Scorporo comparto pari a € 0,00',
          rationale: 'Zero esplicito attestato',
          fieldLabel: 'Decurtazione stabile art. 60',
          fieldKind: 'money',
        },
        {
          id: 's3',
          included: true,
          sheet: 'Segretario',
          path: 'fondoSegretarioComunaleData.st_art60c1_CCNL2024_retribuzionePosizioneClassi',
          value: '10000',
          confidence: 'alta',
          sourceFile: 'det2027.pdf',
          page: 3,
          quote: 'Posizione Segretario ante riparto: € 10.000',
          rationale: 'Convenzione segreteria',
          fieldLabel: 'Retribuzione di posizione Segretario',
          fieldKind: 'money',
        },
        {
          id: 's4',
          included: true,
          sheet: 'Segretario',
          path: 'fondoSegretarioComunaleData.fin_percentualeCoperturaPostoSegretario',
          value: '40',
          confidence: 'alta',
          sourceFile: 'det2027.pdf',
          page: 3,
          quote: 'Quota a carico del Comune: 40%',
          rationale: 'Percentuale convenzione',
          fieldLabel: 'Percentuale copertura Segretario',
          fieldKind: 'number',
        },
      ],
      tableRows: [
        {
          id: 't1',
          included: true,
          sheet: 'Dettaglio risorse variabili',
          tablePath: 'annualData.costituzione2027.resources',
          valuesByPath: {
            'annualData.costituzione2027.resources.*.kind': 'a',
            'annualData.costituzione2027.resources.*.title': 'Incentivi funzioni tecniche art. 45',
            'annualData.costituzione2027.resources.*.treatment': 'EXCLUDED',
            'annualData.costituzione2027.resources.*.amount': '2000',
            'annualData.costituzione2027.resources.*.confirmed': 'Sì',
          },
          confidence: 'alta',
          sourceFile: 'det2027.pdf',
          page: 4,
          quote: 'Art. 45 D.Lgs. 36/2023 € 2.000,00 esclusi dal limite',
          rationale: 'Risorsa variabile esclusa',
        },
      ],
    });

    expect(fillResult.ok).toBe(true);
    expect(fillResult.errors).toEqual([]);
    expect(fillResult.buffer).toBeDefined();
    expect(fillResult.previewImport).toBeDefined();

    // Verifica firma intatta nel workbook generato
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(fillResult.buffer!);
    expect(wb.getWorksheet('Istruzioni')?.getCell('C1').value).toBe(
      'FONDO-RISORSE-DECENTRATE-2027/1'
    );

    // Round-trip completo con readFundWorkbook2027
    const reimported = await readFundWorkbook2027(fillResult.buffer!, base, norme, entity);
    expect(reimported.data.annualData.aperturaFondo2027?.stableAmount).toBe(100000);
    expect(reimported.data.annualData.aperturaFondo2027?.compartment60?.actAmount).toBe(0);
    expect(
      reimported.data.fondoSegretarioComunaleData
        ?.st_art60c1_CCNL2024_retribuzionePosizioneClassi
    ).toBe(10000);
    expect(
      reimported.data.fondoSegretarioComunaleData?.fin_percentualeCoperturaPostoSegretario
    ).toBe(40);
    expect(reimported.data.annualData.costituzione2027?.resources).toHaveLength(1);
    expect(reimported.data.annualData.costituzione2027?.resources?.[0]).toMatchObject({
      title: 'Incentivi funzioni tecniche art. 45',
      treatment: 'EXCLUDED',
      amount: 2000,
    });
  });

  it('intercetta nel dry-run un importo negativo su campo non negativo senza andare in crash', async () => {
    const base = createPractice();
    const invalid = await buildAndValidateFilledWorkbook2027({
      baseFundData: base,
      includeBaseDataInFile: false,
      normativeData: norme,
      entityName: entity,
      scalars: [
        {
          id: 'bad-1',
          included: true,
          sheet: 'Parte stabile 2026',
          path: 'annualData.aperturaFondo2027.stableAmount',
          value: '-500',
          confidence: 'bassa',
          sourceFile: 'det2027.pdf',
          quote: '-500',
          rationale: 'Test valore negativo non consentito',
          fieldLabel: 'Parte stabile netta del Fondo 2026',
          fieldKind: 'money',
        },
      ],
      tableRows: [],
    });

    expect(invalid.ok).toBe(false);
    expect(invalid.errors.length).toBeGreaterThan(0);
    expect(invalid.proposalErrors['bad-1']).toBeDefined();
  });

  it('estrae il messaggio di errore dettagliato dal body JSON di risposta non-2xx dell’Edge Function', async () => {
    const response = new Response(
      JSON.stringify({
        error: 'Limite richieste o token al minuto dell’API Gemini superato.',
      }),
      { status: 429, headers: { 'Content-Type': 'application/json' } }
    );
    const message = await extractEdgeFunctionErrorMessage({
      message: 'Edge Function returned a non-2xx status code',
      context: response,
    });
    expect(message).toBe(
      'Limite richieste o token al minuto dell’API Gemini superato. (HTTP 429)'
    );
  });

  it('rileva le pagine con tabelle incollate come immagine anche dentro PDF digitali multi-pagina', () => {
    // Copertina pag. 1 con stemma comunale ma testo sufficiente (>= 140 car.) -> resta digitale
    expect(detectVisualPage({ pageNumber: 1, textLength: 210, hasImage: true })).toBe(false);
    // Pag. 2 della Relazione (solo intestazione + immagine Excel con poco testo) -> attiva modalità visiva
    expect(detectVisualPage({ pageNumber: 2, textLength: 190, hasImage: true })).toBe(true);
    // Pagina normale senza immagine con testo > 80 car. -> digitale
    expect(detectVisualPage({ pageNumber: 2, textLength: 190, hasImage: false })).toBe(false);
    // Pagina quasi vuota (< 80 car.) anche senza flag immagine -> scansione
    expect(detectVisualPage({ pageNumber: 3, textLength: 20, hasImage: false })).toBe(true);
  });

  it('sanitizza correttamente proposte provenienti da descrizione testuale (senza page, con sourceFile Descrizione inserita)', () => {
    const filtered = sanitizeAndFilterExtractionResponse(
      {
        summary: 'Riconoscimento voci da descrizione per Comune di Prova',
        scalars: [
          {
            sheet: 'Parte stabile 2026',
            path: 'annualData.aperturaFondo2027.stableAmount',
            value: '145000',
            confidence: 'alta',
            sourceFile: 'Descrizione inserita',
            quote: 'Parte stabile 2026: 145.000 euro',
            rationale: 'Abbinamento semantico a parte stabile netta 2026',
          },
        ],
        tableRows: [
          {
            sheet: 'Dettaglio risorse variabili',
            tablePath: 'annualData.costituzione2027.resources',
            valuesByPath: {
              'annualData.costituzione2027.resources.*.kind': 'a',
              'annualData.costituzione2027.resources.*.title': 'Incentivi tecnici art. 45',
              'annualData.costituzione2027.resources.*.treatment': 'EXCLUDED',
              'annualData.costituzione2027.resources.*.amount': '12000',
              'annualData.costituzione2027.resources.*.confirmed': 'Sì',
            },
            confidence: 'alta',
            sourceFile: 'Descrizione inserita',
            quote: 'Incentivi tecnici art. 45 per 12.000 euro',
            rationale: 'Voce variabile ex art. 45 D.Lgs. 36/2023 esclusa dal limite',
          },
        ],
        ambiguities: [],
      },
      norme
    );

    expect(filtered.scalars).toHaveLength(1);
    expect(filtered.scalars[0].page).toBeUndefined();
    expect(filtered.scalars[0].sourceFile).toBe('Descrizione inserita');
    expect(filtered.tableRows).toHaveLength(1);
    expect(filtered.tableRows[0].page).toBeUndefined();
    expect(filtered.tableRows[0].valuesByPath['annualData.costituzione2027.resources.*.amount']).toBe('12000');
  });
});
