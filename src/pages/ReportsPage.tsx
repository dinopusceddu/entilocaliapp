// pages/ReportsPage.tsx
import React from 'react';
import { saveAs } from 'file-saver';
import { Documents2027Section } from '../components/Documents2027Section';
import { presentFundDossier2027 } from '../presenters/fundDocuments2027';
import { buildDocuments2027Pdf, buildDocuments2027Workbook, document2027Filename, document2027Text } from '../services/documents/fundDocuments2027';
import { useAppContext } from '../contexts/AppContext.tsx';
import { Card } from '../components/shared/Card.tsx';
import { Button } from '../components/shared/Button.tsx';
import { 
    generateFullSummaryPDF, 
    generateFADXLS,
    exportDefinitiveTabella15XLS,
    exportDefinitiveTabella15CSV,
    previewDraftTabella15XLS,
    previewDraftTabella15CSV
} from '../services/reportService.ts';
import { DocumentFactory } from '../services/documents/documentFactory.ts';
import { mapToTabella15 } from '../logic/calculation/tabella15Mapper.ts';
import { TEXTS_UI } from '../constants.ts';
import { LoadingSpinner } from '../components/shared/LoadingSpinner.tsx';
import { useNormativeData } from '../hooks/useNormativeData.ts';
import { FundCalculationPrompt } from '../components/FundCalculationPrompt';
import { DOCUMENT_KINDS, assertDocumentFinalReady, resolveDocumentKindReadiness } from '../domain/documentKindReadiness';
import type { DocumentKind, DocumentOutputMode } from '../domain/documentKindReadiness';
import { resolveChecklist } from '../logic/cabina/resolveChecklist';


export const ReportsPage: React.FC = () => {
  const a11yId = React.useId();
  const { state, dispatch } = useAppContext();
  const { data: normativeData } = useNormativeData();
  const { calculationResult, fundData, currentUser, isLoading, complianceChecks } = state;
  const isClosed = fundData.metadata?.snapshotStatus === 'CLOSED';
  const dossier = state.currentYear === 2027 && fundData.annualData.annoRiferimento === 2027
    ? presentFundDossier2027(fundData, calculationResult, state.currentEntity?.name) : undefined;
  const download2027: React.ComponentProps<typeof Documents2027Section>['download'] = async (kind, format) => {
    if (!dossier) return;
    if (kind === 'SUMMARY_PDF') {
      if (calculationResult && currentUser) return generateFullSummaryPDF(calculationResult, dossier.DETERMINA.entity, currentUser, { dossier2027: dossier });
      buildDocuments2027Pdf(Object.values(dossier)).save(document2027Filename(dossier.DETERMINA, 'Riepilogo_Fondo', 'pdf', true));
      return;
    }
    if (kind === 'FAD_XLS') {
      if (calculationResult) return generateFADXLS(calculationResult, dossier.DETERMINA.entity, undefined, undefined, { dossier2027: dossier });
      const buffer = await buildDocuments2027Workbook(dossier).xlsx.writeBuffer();
      saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        document2027Filename(dossier.DETERMINA, 'Fondo_Dipendenti', 'xlsx', true));
      return;
    }
    const model = dossier[kind];
    const label = { DETERMINA: 'Determina', RELAZIONE: 'Relazione_tecnico_finanziaria', PROSPETTO: 'Prospetto_contrattazione' }[kind];
    if (calculationResult && currentUser) {
      const factory = new DocumentFactory(calculationResult, model.entity, currentUser, fundData.annualData.documentMetadata, complianceChecks, dossier);
      if (kind === 'DETERMINA' && format === 'pdf') return factory.generateDeterminaDocumentPDF();
      if (format === 'txt') return kind === 'DETERMINA' ? factory.generateDetermina()
        : kind === 'RELAZIONE' ? factory.generateRelazioneTecnica() : factory.generateProspettoContrattazione();
    }
    if (format === 'pdf') buildDocuments2027Pdf([model]).save(document2027Filename(model, label, 'pdf'));
    else saveAs(new Blob([document2027Text(model)], { type: 'text/plain;charset=utf-8' }), document2027Filename(model, label, 'txt'));
  };
  const documentReadiness = React.useMemo(() => {
    const issues = resolveChecklist({ complianceChecks, canonicalFund: calculationResult?.canonicalFund });
    return Object.fromEntries(DOCUMENT_KINDS.map(documentKind => [documentKind,
      resolveDocumentKindReadiness({ documentKind, canonicalFund: calculationResult?.canonicalFund,
        issues, previewAvailable: !!calculationResult })
    ])) as Record<DocumentKind, ReturnType<typeof resolveDocumentKindReadiness>>;
  }, [calculationResult, complianceChecks]);

  const [meta, setMeta] = React.useState({
    notaGenerale: fundData.annualData.documentMetadata?.notaGenerale || '',
    numeroDetermina: fundData.annualData.documentMetadata?.numeroDetermina || '',
    dataDetermina: fundData.annualData.documentMetadata?.dataDetermina || '',
    numDeliberaGc: fundData.annualData.documentMetadata?.numDeliberaGc || '',
    dataDeliberaGc: fundData.annualData.documentMetadata?.dataDeliberaGc || '',
    adoptionStatus: fundData.annualData.documentMetadata?.adoptionStatus || '' as '' | 'DOCUMENTED_ADOPTED' | 'NOT_DOCUMENTED',
    numVerbaleRevisori: fundData.annualData.documentMetadata?.numVerbaleRevisori || '',
    dataVerbaleRevisori: fundData.annualData.documentMetadata?.dataVerbaleRevisori || '',
    opinionOutcome: fundData.annualData.documentMetadata?.opinionOutcome || '' as '' | 'FAVORABLE' | 'UNFAVORABLE' | 'OTHER' | 'UNKNOWN',
    transmissionStatus: fundData.annualData.documentMetadata?.transmissionStatus || '' as '' | 'DOCUMENTED_SENT' | 'NOT_DOCUMENTED',
    firmaDigitale: fundData.annualData.documentMetadata?.firmaDigitale || '',
  });

  React.useEffect(() => {
    setMeta({
      notaGenerale: fundData.annualData.documentMetadata?.notaGenerale || '',
      numeroDetermina: fundData.annualData.documentMetadata?.numeroDetermina || '',
      dataDetermina: fundData.annualData.documentMetadata?.dataDetermina || '',
      numDeliberaGc: fundData.annualData.documentMetadata?.numDeliberaGc || '',
      dataDeliberaGc: fundData.annualData.documentMetadata?.dataDeliberaGc || '',
      adoptionStatus: fundData.annualData.documentMetadata?.adoptionStatus || '' as '' | 'DOCUMENTED_ADOPTED' | 'NOT_DOCUMENTED',
      numVerbaleRevisori: fundData.annualData.documentMetadata?.numVerbaleRevisori || '',
      dataVerbaleRevisori: fundData.annualData.documentMetadata?.dataVerbaleRevisori || '',
      opinionOutcome: fundData.annualData.documentMetadata?.opinionOutcome || '' as '' | 'FAVORABLE' | 'UNFAVORABLE' | 'OTHER' | 'UNKNOWN',
      transmissionStatus: fundData.annualData.documentMetadata?.transmissionStatus || '' as '' | 'DOCUMENTED_SENT' | 'NOT_DOCUMENTED',
      firmaDigitale: fundData.annualData.documentMetadata?.firmaDigitale || '',
    });
  }, [fundData.annualData.documentMetadata]);

  const handleSaveMeta = () => {
    if (isClosed) return;
    dispatch({
      type: 'UPDATE_ANNUAL_DATA',
      payload: { documentMetadata: { ...fundData.annualData.documentMetadata, ...meta } }
    });
    alert('Metadati della determina salvati nel contesto Ente/Anno.');
  };

  const handleGenerateFullSummary = async (mode?: DocumentOutputMode) => {
    if (calculationResult && complianceChecks) {
      try {
        if (mode === 'DEFINITIVE_EXPORT') assertDocumentFinalReady(documentReadiness.SUMMARY_PDF);
        await generateFullSummaryPDF(calculationResult, fundData.annualData.denominazioneEnte || 'Ente', currentUser, { mode, complianceChecks });
      } catch (error) {
        console.error("Errore generazione Riepilogo Generale PDF:", error);
        alert("Errore durante la generazione del Riepilogo Generale PDF. Controllare la console per dettagli.");
      }
    } else {
      alert("Dati del fondo o controlli di conformità non calcolati. Eseguire prima il calcolo completo.");
    }
  };



  const handleGenerateFADXLS = async (mode?: DocumentOutputMode) => {
    if (calculationResult && normativeData) {
      try {
        if (mode === 'DEFINITIVE_EXPORT') assertDocumentFinalReady(documentReadiness.FAD_XLS);
        await generateFADXLS(
          calculationResult,
          fundData.annualData.denominazioneEnte || 'Ente',
          fundData.distribuzioneRisorseData,
          normativeData,
          { mode, complianceChecks }
        );
      } catch (error) {
        console.error("Errore generazione XLS Fondo Dipendente:", error);
        alert("Errore durante la generazione del XLS del Fondo Dipendente. Controllare la console per dettagli.");
      }
    } else {
      alert("Dati del Fondo non disponibili o calcolo non eseguito.");
    }
  };

  const getDocFactory = () => {
    if (calculationResult && currentUser) {
        return new DocumentFactory(
            calculationResult, 
            fundData.annualData.denominazioneEnte || 'Ente', 
            currentUser,
            fundData.annualData.documentMetadata,
            complianceChecks
        );
    }
    return null;
  };

  const docFactory = React.useMemo(() => {
    if (calculationResult && currentUser) {
      return new DocumentFactory(
        calculationResult,
        fundData.annualData.denominazioneEnte || 'Ente',
        currentUser,
        fundData.annualData.documentMetadata,
        complianceChecks
      );
    }
    return null;
  }, [calculationResult, currentUser, fundData.annualData, complianceChecks]);

  const isDefinitiveExportReady = docFactory?.isDefinitiveExportReady() ?? false;

  const tabella15Data = React.useMemo(() => {
    if (calculationResult && normativeData) {
      return mapToTabella15(calculationResult, normativeData);
    }
    return null;
  }, [calculationResult, normativeData]);

  const isTabella15DefinitiveReady = tabella15Data?.isArithmeticExportReady ?? false;

  // Administrative Documents: Definitive guarded handlers
  const handleExportDefinitiveDeterminaPDF = () => {
    const factory = getDocFactory();
    if (!factory) return;
    try {
      factory.exportDefinitiveDeterminaPDF();
    } catch (error: any) {
      console.error("Errore export definitivo Determina PDF:", error);
      alert(error?.message || "Export definitivo Determina PDF bloccato: fondo in istruttoria o prerequisiti mancanti.");
    }
  };

  const handleExportDefinitiveDeterminaTXT = () => {
    const factory = getDocFactory();
    if (!factory) return;
    try {
      factory.exportDefinitiveDetermina();
    } catch (error: any) {
      console.error("Errore export definitivo Determina TXT:", error);
      alert(error?.message || "Export definitivo Determina TXT bloccato: fondo in istruttoria o prerequisiti mancanti.");
    }
  };

  const handleExportDefinitiveRelazioneTecnica = () => {
    const factory = getDocFactory();
    if (!factory) return;
    try {
      factory.exportDefinitiveRelazioneTecnica();
    } catch (error: any) {
      console.error("Errore export definitivo Relazione Tecnica:", error);
      alert(error?.message || "Export definitivo Relazione Tecnica bloccato: fondo in istruttoria o prerequisiti mancanti.");
    }
  };

  const handleExportDefinitiveProspetto = () => {
    const factory = getDocFactory();
    if (!factory) return;
    try {
      factory.exportDefinitiveProspetto();
    } catch (error: any) {
      console.error("Errore export definitivo Prospetto:", error);
      alert(error?.message || "Export definitivo Prospetto bloccato: fondo in istruttoria o prerequisiti mancanti.");
    }
  };

  // Administrative Documents: Explicit draft preview handlers
  const handlePreviewDraftDeterminaPDF = () => {
    const factory = getDocFactory();
    if (factory) {
      factory.previewDraftDeterminaPDF();
    }
  };

  const handlePreviewDraftDeterminaTXT = () => {
    const factory = getDocFactory();
    if (factory) {
      factory.previewDraftDetermina();
    }
  };

  const handlePreviewDraftRelazioneTecnica = () => {
    const factory = getDocFactory();
    if (factory) {
      factory.previewDraftRelazioneTecnica();
    }
  };

  const handlePreviewDraftProspetto = () => {
    const factory = getDocFactory();
    if (factory) {
      factory.previewDraftProspetto();
    }
  };

  // Tabella 15: Definitive guarded handlers
  const handleExportDefinitiveTabella15XLS = async () => {
    if (calculationResult && normativeData) {
      try {
        await exportDefinitiveTabella15XLS(calculationResult, normativeData);
      } catch (error: any) {
        console.error("Errore export definitivo XLS Tabella 15:", error);
        alert(error?.message || "Export definitivo Tabella 15 bloccato: quadratura aritmetica non completata o annualità in istruttoria.");
      }
    }
  };

  const handleExportDefinitiveTabella15CSV = () => {
    if (calculationResult && normativeData) {
      try {
        exportDefinitiveTabella15CSV(calculationResult, normativeData);
      } catch (error: any) {
        console.error("Errore export definitivo CSV Tabella 15:", error);
        alert(error?.message || "Export definitivo Tabella 15 bloccato: quadratura aritmetica non completata o annualità in istruttoria.");
      }
    }
  };

  // Tabella 15: Explicit draft / technical preview handlers
  const handlePreviewDraftTabella15XLS = async () => {
    if (calculationResult && normativeData) {
      try {
        await previewDraftTabella15XLS(calculationResult, normativeData);
      } catch (error) {
        console.error("Errore generazione anteprima XLS Tabella 15:", error);
        alert("Errore durante la generazione dell'anteprima XLS Tabella 15.");
      }
    }
  };

  const handlePreviewDraftTabella15CSV = () => {
    if (calculationResult && normativeData) {
      try {
        previewDraftTabella15CSV(calculationResult, normativeData);
      } catch (error) {
        console.error("Errore generazione anteprima CSV Tabella 15:", error);
        alert("Errore durante la generazione dell'anteprima CSV Tabella 15.");
      }
    }
  };


  if (isLoading && !calculationResult && !dossier) {
    return <LoadingSpinner text="Attendere il calcolo del fondo..." />;
  }
  if (!dossier && (!calculationResult || calculationResult.compliance?.art23c2?.status === 'STALE')) {
    return <Card title="Calcola il Fondo per aprire i documenti">
      <p className="mb-4 text-sm">
        Il calcolo usa i dati della pratica aperta. I documenti restano disponibili come bozze finché mancano i riscontri richiesti.
      </p>
      <FundCalculationPrompt normativeReady={!!normativeData} />
    </Card>;
  }

  return (
    <div className="space-y-8">
      <h2 className="text-[#1b0e0e] tracking-light text-2xl sm:text-[30px] font-bold leading-tight">Generazione Report e Documentazione</h2>

      {dossier && <Documents2027Section key={state.hydratedSnapshotKey} dossier={dossier} download={download2027} />}

      {calculationResult && !dossier && (
        <div className="grid grid-cols-1 md:grid-cols-1 gap-6">
          <Card title="Riepilogo Generale Calcoli e Risultanze" className="bg-[#fffbea] border-[#fde68a]">
            <p className="text-sm text-[#1b0e0e] mb-4">
              Genera un report PDF completo che include tutti i dati di input, i calcoli dettagliati per ciascun fondo,
              i risultati del simulatore di incremento e il riepilogo dei controlli di conformità.
            </p>
            <p className="text-sm mb-2">{documentReadiness.SUMMARY_PDF.status === 'FINAL_READY' ? 'Definitivo disponibile. Anteprima in bozza disponibile.' : `Definitivo non disponibile: ${documentReadiness.SUMMARY_PDF.primaryReason} Anteprima in bozza disponibile.`}</p>
            <Button variant="primary" onClick={() => handleGenerateFullSummary()} disabled={!calculationResult || isLoading} size="md">
              {isLoading ? TEXTS_UI.calculating : "Genera Riepilogo Generale (PDF)"}
            </Button>
            <Button variant="ghost" onClick={() => handleGenerateFullSummary('DRAFT_PREVIEW')} disabled={isLoading} size="sm">Anteprima Riepilogo (PDF)</Button>
            <Button variant="secondary" onClick={() => handleGenerateFullSummary('DEFINITIVE_EXPORT')} disabled={isLoading || documentReadiness.SUMMARY_PDF.status !== 'FINAL_READY'} size="sm">Riepilogo Definitivo (PDF)</Button>
          </Card>
        </div>
      )}

      {calculationResult && (
        <div className="mt-8">
          <details open={dossier ? undefined : true}>
          <summary className="cursor-pointer font-semibold">{dossier ? 'Estremi degli atti e attestazioni (facoltativi in bozza)' : 'Metadati amministrativi'}</summary>
          <Card title="Metadati Amministrativi Determina" className="border-primary/30">
            <p className="text-sm text-[#1b0e0e] mb-4">
              {isClosed
                ? 'I metadati amministrativi sono consultabili ma non modificabili perché l’annualità è chiusa.'
                : 'Inserisci i dati amministrativi da includere nella Determina di Costituzione. Verranno salvati e ripristinati per questo Ente/Anno.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mb-4">
              <div>
                <label htmlFor={`${a11yId}-field-1`} className="block text-xs font-semibold text-[#1b0e0e] mb-1">Numero Determina</label>
                <input id={`${a11yId}-field-1`}
                  type="text" 
                  value={meta.numeroDetermina} 
                  onChange={(e) => setMeta({...meta, numeroDetermina: e.target.value})} 
                  disabled={isClosed}
                  className="w-full text-sm border border-primary/20 rounded p-1"
                />
              </div>
              <div>
                <label htmlFor={`${a11yId}-field-2`} className="block text-xs font-semibold text-[#1b0e0e] mb-1">Data Determina</label>
                <input id={`${a11yId}-field-2`}
                  type="text" 
                  value={meta.dataDetermina} 
                  onChange={(e) => setMeta({...meta, dataDetermina: e.target.value})} 
                  disabled={isClosed}
                  className="w-full text-sm border border-primary/20 rounded p-1"
                />
              </div>
              <div>
                <label htmlFor={`${a11yId}-field-3`} className="block text-xs font-semibold text-[#1b0e0e] mb-1">Num. Delibera GC</label>
                <input id={`${a11yId}-field-3`}
                  type="text" 
                  value={meta.numDeliberaGc} 
                  onChange={(e) => setMeta({...meta, numDeliberaGc: e.target.value})} 
                  disabled={isClosed}
                  className="w-full text-sm border border-primary/20 rounded p-1"
                />
              </div>
              <div>
                <label htmlFor={`${a11yId}-field-4`} className="block text-xs font-semibold text-[#1b0e0e] mb-1">Data Delibera GC</label>
                <input id={`${a11yId}-field-4`}
                  type="text" 
                  value={meta.dataDeliberaGc} 
                  onChange={(e) => setMeta({...meta, dataDeliberaGc: e.target.value})} 
                  disabled={isClosed}
                  className="w-full text-sm border border-primary/20 rounded p-1"
                />
              </div>
              <div>
                <label htmlFor={`${a11yId}-field-5`} className="block text-xs font-semibold text-[#1b0e0e] mb-1">Num. Verbale Revisori</label>
                <input id={`${a11yId}-field-5`}
                  type="text" 
                  value={meta.numVerbaleRevisori} 
                  onChange={(e) => setMeta({...meta, numVerbaleRevisori: e.target.value})} 
                  disabled={isClosed}
                  className="w-full text-sm border border-primary/20 rounded p-1"
                />
              </div>
              <div>
                <label htmlFor={`${a11yId}-field-6`} className="block text-xs font-semibold text-[#1b0e0e] mb-1">Data Verbale Revisori</label>
                <input id={`${a11yId}-field-6`}
                  type="text" 
                  value={meta.dataVerbaleRevisori} 
                  onChange={(e) => setMeta({...meta, dataVerbaleRevisori: e.target.value})} 
                  disabled={isClosed}
                  className="w-full text-sm border border-primary/20 rounded p-1"
                />
              </div>
              <div>
                <label htmlFor={`${a11yId}-field-7`} className="block text-xs font-semibold text-[#1b0e0e] mb-1">Firma Digitale (Es. Il Responsabile)</label>
                <input id={`${a11yId}-field-7`}
                  type="text" 
                  value={meta.firmaDigitale} 
                  onChange={(e) => setMeta({...meta, firmaDigitale: e.target.value})} 
                  disabled={isClosed}
                  className="w-full text-sm border border-primary/20 rounded p-1 sm:col-span-2"
                />
              </div>
              <div>
                <label htmlFor={`${a11yId}-field-8`} className="block text-xs font-semibold text-[#1b0e0e] mb-1">Esito Parere Revisori</label>
                <select id={`${a11yId}-field-8`}
                  value={meta.opinionOutcome}
                  onChange={(e) => setMeta({...meta, opinionOutcome: e.target.value as typeof meta.opinionOutcome})}
                  disabled={isClosed}
                  className="w-full text-sm border border-primary/20 rounded p-1"
                >
                  <option value="">-- non impostato --</option>
                  <option value="UNKNOWN">Non documentato (UNKNOWN)</option>
                  <option value="FAVORABLE">Parere favorevole (FAVORABLE)</option>
                  <option value="UNFAVORABLE">Parere non favorevole (UNFAVORABLE)</option>
                  <option value="OTHER">Altro (OTHER)</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${a11yId}-field-9`} className="block text-xs font-semibold text-[#1b0e0e] mb-1">Stato trasmissione ai Revisori (transmissionStatus)</label>
                <select id={`${a11yId}-field-9`}
                  value={meta.transmissionStatus}
                  onChange={(e) => setMeta({...meta, transmissionStatus: e.target.value as typeof meta.transmissionStatus})}
                  disabled={isClosed}
                  className="w-full text-sm border border-primary/20 rounded p-1"
                >
                  <option value="">-- non impostato --</option>
                  <option value="NOT_DOCUMENTED">Non documentata (NOT_DOCUMENTED)</option>
                  <option value="DOCUMENTED_SENT">Trasmissione documentata (DOCUMENTED_SENT)</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${a11yId}-field-10`} className="block text-xs font-semibold text-[#1b0e0e] mb-1">Adozione delibera GC (adoptionStatus)</label>
                <select id={`${a11yId}-field-10`}
                  value={meta.adoptionStatus}
                  onChange={(e) => setMeta({...meta, adoptionStatus: e.target.value as typeof meta.adoptionStatus})}
                  disabled={isClosed}
                  className="w-full text-sm border border-primary/20 rounded p-1"
                >
                  <option value="">-- non impostato --</option>
                  <option value="NOT_DOCUMENTED">Non documentata (NOT_DOCUMENTED)</option>
                  <option value="DOCUMENTED_ADOPTED">Delibera adottata e documentata (DOCUMENTED_ADOPTED)</option>
                </select>
              </div>
            </div>
            {dossier && <label className="mb-3 block">Nota generale della pratica
              <textarea disabled={isClosed} className="block w-full rounded border p-2" value={meta.notaGenerale}
                onChange={event => setMeta({ ...meta, notaGenerale: event.target.value })} />
            </label>}
            <Button variant="primary" onClick={handleSaveMeta} disabled={isClosed} size="sm">
              {isClosed ? 'Annualità Chiusa' : 'Salva Metadati Determina'}
            </Button>
          </Card></details>
        </div>
      )}

      {calculationResult && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
          {!dossier && <Card title="Modulistica Amministrativa" className="border-[#994d51]/20 bg-[#fdfcfc]">
            <p className="text-sm text-[#1b0e0e] mb-4">
              Documenti per la costituzione e la contrattazione del Fondo.
              {!isDefinitiveExportReady ? (
                <span className="block mt-2 text-xs text-amber-700 bg-amber-50 p-2 rounded border border-amber-200">
                  <strong>Stato Documento: BOZZA IN ISTRUTTORIA.</strong> Export definitivo disabilitato. I documenti generati contengono la dicitura di bozza e la formula istruttoria (non definitiva).
                  {!calculationResult.canonicalFund && " (Dati del Fondo non disponibili)."}
                  {calculationResult.canonicalFund && calculationResult.canonicalFund.status !== 'VALID' && " (Fondo in corso di istruttoria o prerequisiti mancanti)."}
                  {documentReadiness.DETERMINA.primaryReason}
                </span>
              ) : (
                <span className="block mt-2 text-xs text-green-700 bg-green-50 p-2 rounded border border-green-200">
                  <strong>Stato Documento: DEFINITIVO.</strong> Il fondo è validato e non presenta prerequisiti mancanti.
                </span>
              )}
            </p>
            <ul className="text-sm mb-3">
              {(['DETERMINA', 'RELAZIONE', 'PROSPETTO'] as const).map((kind, index) => <li key={kind}>
                {['Determina', 'Relazione tecnico-finanziaria', 'Prospetto contrattazione'][index]}: anteprima in bozza disponibile; {documentReadiness[kind].status === 'FINAL_READY' ? 'definitivo disponibile.' : `definitivo non disponibile: ${documentReadiness[kind].primaryReason}`}
              </li>)}
            </ul>
            <div className="flex flex-wrap gap-2">
              {isDefinitiveExportReady ? (
                <>
                  <Button variant="primary" onClick={handleExportDefinitiveDeterminaPDF} disabled={!calculationResult || isLoading} size="sm">
                    Genera Determina Definitiva (PDF)
                  </Button>
                  <Button variant="secondary" onClick={handleExportDefinitiveDeterminaTXT} disabled={!calculationResult || isLoading} size="sm">
                    Determina Definitiva (TXT)
                  </Button>
                  <Button variant="secondary" onClick={handleExportDefinitiveRelazioneTecnica} disabled={!calculationResult || isLoading} size="sm">
                    Relazione Tecnica Definitiva
                  </Button>
                  <Button variant="secondary" onClick={handleExportDefinitiveProspetto} disabled={!calculationResult || isLoading} size="sm">
                    Prospetto Definitivo
                  </Button>
                  <Button variant="ghost" onClick={handlePreviewDraftDeterminaPDF} disabled={!calculationResult || isLoading} size="sm">
                    Scarica Bozza (PDF)
                  </Button>
                  <Button variant="ghost" onClick={handlePreviewDraftRelazioneTecnica} disabled={isLoading} size="sm">Bozza Relazione Tecnica</Button>
                  <Button variant="ghost" onClick={handlePreviewDraftProspetto} disabled={isLoading} size="sm">Bozza Prospetto</Button>
                </>
              ) : (
                <>
                  <Button variant="primary" onClick={handlePreviewDraftDeterminaPDF} disabled={!calculationResult || isLoading} size="sm">
                    Scarica Bozza Determina (PDF)
                  </Button>
                  <Button variant="secondary" onClick={handlePreviewDraftDeterminaTXT} disabled={!calculationResult || isLoading} size="sm">
                    Bozza Determina (TXT)
                  </Button>
                  <Button variant="secondary" onClick={handlePreviewDraftRelazioneTecnica} disabled={!calculationResult || isLoading} size="sm">
                    Bozza Relazione Tecnica
                  </Button>
                  <Button variant="secondary" onClick={handlePreviewDraftProspetto} disabled={!calculationResult || isLoading} size="sm">
                    Bozza Prospetto
                  </Button>
                  <Button variant="ghost" onClick={handleExportDefinitiveDeterminaPDF} disabled={true} size="sm" title="Disponibile solo con fondo validato e completo">
                    Determina Definitiva (Bloccata)
                  </Button>
                </>
              )}
            </div>
          </Card>}
          <Card title="Tabella 15 del Conto Annuale (Riconciliazione Tecnica)" className="border-primary/20 bg-primary/5">
            <p className="text-sm text-[#1b0e0e] mb-4">
              Esporta il dataset della Tabella 15 (Conto Annuale) mappato dalle voci del fondo corrente.
              <strong className="text-orange-600 block mt-2">Stato Schema: RGS_SCHEMA_UNVERIFIED</strong>
              <span className="text-xs text-gray-600 block mt-1">
                Schema RGS/SICO annuale non verificato — file non validato per trasmissione ministeriale. Utilizzabile esclusivamente per riconciliazione interna.
              </span>
              {isTabella15DefinitiveReady ? (
                <span className="block mt-2 text-xs text-green-700 bg-green-50 p-2 rounded border border-green-200">
                  <strong>Quadratura Aritmetica: COMPLETATA.</strong> Tutte le voci sono riconciliate con il fondo canonico.
                </span>
              ) : (
                <span className="block mt-2 text-xs text-amber-700 bg-amber-50 p-2 rounded border border-amber-200">
                  <strong>Quadratura Aritmetica: NON COMPLETATA.</strong> Annualità in istruttoria, voci non classificate o fondo non determinato.
                </span>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              {isTabella15DefinitiveReady ? (
                <>
                  <Button variant="primary" onClick={handleExportDefinitiveTabella15XLS} disabled={!calculationResult || isLoading} size="md">
                    Scarica Riconciliazione Definitiva (XLS)
                  </Button>
                  <Button variant="secondary" onClick={handleExportDefinitiveTabella15CSV} disabled={!calculationResult || isLoading} size="md">
                    Scarica Riconciliazione Definitiva (CSV)
                  </Button>
                  <Button variant="secondary" onClick={() => dispatch({ type: 'SET_ACTIVE_TAB', payload: 'tabella15' })} size="md">
                    Anteprima
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="primary" onClick={handlePreviewDraftTabella15XLS} disabled={!calculationResult || isLoading} size="md">
                    Scarica Prospetto Tecnico Provvisorio (XLS)
                  </Button>
                  <Button variant="secondary" onClick={handlePreviewDraftTabella15CSV} disabled={!calculationResult || isLoading} size="md">
                    Scarica Prospetto Tecnico Provvisorio (CSV)
                  </Button>
                  <Button variant="ghost" onClick={handleExportDefinitiveTabella15XLS} disabled={true} size="md" title="Export definitivo bloccato: quadratura aritmetica non completata">
                    Export Definitivo (Bloccato)
                  </Button>
                  <Button variant="secondary" onClick={() => dispatch({ type: 'SET_ACTIVE_TAB', payload: 'tabella15' })} size="md">
                    Anteprima
                  </Button>
                </>
              )}
            </div>
          </Card>
        </div>
      )}

      {calculationResult && !dossier && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
          <Card title="Esportazione Dati Fondo (XLS)">
            <p className="text-sm text-[#1b0e0e] mb-4">
              Scarica il dettaglio analitico delle voci del Fondo.
            </p>
            <p className="text-sm mb-2">{documentReadiness.FAD_XLS.status === 'FINAL_READY' ? 'Definitivo disponibile. Anteprima in bozza disponibile.' : `Definitivo non disponibile: ${documentReadiness.FAD_XLS.primaryReason} Anteprima in bozza disponibile.`}</p>
            <Button variant="secondary" onClick={() => handleGenerateFADXLS()} disabled={!calculationResult || isLoading} size="sm">
              {isLoading ? TEXTS_UI.calculating : "Genera XLS Fondo"}
            </Button>
            <Button variant="ghost" onClick={() => handleGenerateFADXLS('DRAFT_PREVIEW')} disabled={isLoading} size="sm">Anteprima XLS Fondo</Button>
            <Button variant="secondary" onClick={() => handleGenerateFADXLS('DEFINITIVE_EXPORT')} disabled={isLoading || documentReadiness.FAD_XLS.status !== 'FINAL_READY'} size="sm">XLS Fondo Definitivo</Button>
          </Card>
        </div>
      )}
    </div>
  );
};
