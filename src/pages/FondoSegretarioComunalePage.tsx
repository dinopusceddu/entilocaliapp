// pages/FondoSegretarioComunalePage.tsx
import React from 'react';
import { useAppContext } from '../contexts/AppContext.tsx';
import { FondoSegretarioComunaleData, TipologiaEnte } from '../types.ts';
import { Select } from '../components/shared/Select.tsx';
import { Input } from '../components/shared/Input.tsx';
import { Card } from '../components/shared/Card.tsx';
import { Current2027EvidenceFields } from '../components/Current2027Section';
import { TEXTS_UI, RIF_CCNL_SEG_2022_2024_ART36, RIF_CCNL_SEG_2022_2024_ART40C1, RIF_CCNL_SEG_2022_2024_ART40C2, RIF_CCNL_SEG_2022_2024_ART39 } from '../constants.ts';
import { FundingItem } from '../components/shared/FundingItem.tsx';
import { useNormativeData } from '../hooks/useNormativeData.ts';
import { formatNumber } from '../utils/formatters.ts';

import { formatCurrency } from '../utils/formatters.ts';
import FinancialMath from '../utils/financialMath';
import { mapLegacyTipologiaEnteToArt33EntityType } from '../logic/shared/art33ApplicationPolicy';

const positionDescription = "A seguito del conglobamento di cui al comma 5, con decorrenza dal 31.12.2009, i valori complessivi annui lordi, per tredici mensilità, della retribuzione di posizione dei segretari comunali e provinciali, di cui all’art. 3 del CCNL del 16 maggio 2001 per il biennio economico 2000-2001, sono così determinati.";

const SectionTotal: React.FC<{ label: string; total?: number, isPercentage?: boolean }> = ({ label, total, isPercentage = false }) => {
  const formatValue = () => {
    if (total === undefined || isNaN(total)) return TEXTS_UI.notApplicable;
    if (isPercentage) return `${formatNumber(total)}%`;
    return formatCurrency(total);
  };
  return (
    <div className="mt-4 pt-4 border-t-2 border-[#d1c0c1]">
      <div className="flex justify-between items-center">
        <span className="text-base font-bold text-[#1b0e0e]">{label}</span>
        <span className="text-lg font-bold text-[#ea2832]">
          {formatValue()}
        </span>
      </div>
    </div>
  );
};


export const FondoSegretarioComunalePage: React.FC = () => {
  const { state, dispatch } = useAppContext();
  const isClosed = state.fundData?.metadata?.snapshotStatus === 'CLOSED';
  const { data: normativeData } = useNormativeData();
  const data = state.fundData.fondoSegretarioComunaleData || {} as FondoSegretarioComunaleData;

  const handleChange = (field: keyof FondoSegretarioComunaleData, value?: number) => {
    if (isClosed) return;
    dispatch({ type: 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA', payload: { [field]: value } });
  };

  const sommaRisorseStabili =
    (data.st_art3c6_CCNL2011_retribuzionePosizione || 0) +
    (data.st_art58c1_CCNL2024_differenzialeAumento || 0) +
    (data.st_art60c1_CCNL2024_retribuzionePosizioneClassi || 0) +
    (data.st_art60c3_CCNL2024_maggiorazioneComplessita || 0) +
    (data.st_art60c5_CCNL2024_allineamentoDirigEQ || 0) +
    (data.st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni || 0) +
    (data.st_art56c1h_CCNL2024_indennitaReggenzaSupplenza || 0) +
    (data.st_art36_CCNL2022_2024_incrementoRetribuzionePosizione || 0);

  const sommaRisorseVariabili =
    (data.va_art56c1f_CCNL2024_dirittiSegreteria || 0) +
    (data.va_art56c1i_CCNL2024_altriCompensiLegge || 0) +
    (data.va_art8c3_DL13_2023_incrementoPNRR || 0) +
    (data.va_art61c2_CCNL2024_retribuzioneRisultato10 || 0) +
    (data.va_art61c2bis_CCNL2024_retribuzioneRisultato15 || 0) +
    (data.va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane || 0) +
    (data.va_art61c3_CCNL2024_incremento022MonteSalari2018 || 0) +
    (data.va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021 || 0) +
    (data.va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021 || 0) +
    (data.va_art40c1_CCNL2026_incremento080MS2021 || 0) +
    (data.va_art40c2_CCNL2026_incremento022MS2021_L207 || 0) +
    (data.va_art21c1m_CCNL2026_incentiviFunzioniTecniche || 0);

  const totaleRisorse = sommaRisorseStabili + sommaRisorseVariabili;
  const percentualeCopertura = data.fin_percentualeCoperturaPostoSegretario === undefined ? 100 : data.fin_percentualeCoperturaPostoSegretario;
  const convenzione = state.currentYear === 2027 && state.fundData.annualData.quadroRisorse2027?.secretaryMode === 'shared';
  const position = data.st_art3c6_CCNL2011_retribuzionePosizione;
  const share = data.fin_percentualeCoperturaPostoSegretario;
  const positionShare = position != null && share != null && share > 0 && share < 100
    ? FinancialMath.multiplyExact(position, share / 100) : undefined;
  const compact = (value: number) => {
    const [integer, decimal] = value.toLocaleString('it-IT', { maximumFractionDigits: 2, useGrouping: false }).split(',');
    return integer.replace(/\B(?=(\d{3})+$)/g, '.') + (decimal ? ',' + decimal : '');
  };
  const entityType = state.fundData.annualData.entityClassification?.entityType ??
    mapLegacyTipologiaEnteToArt33EntityType(state.fundData.annualData.tipologiaEnte);
  const itemsRilevantiPerLimite: (keyof FondoSegretarioComunaleData)[] = [
    'st_art3c6_CCNL2011_retribuzionePosizione',
    'st_art60c1_CCNL2024_retribuzionePosizioneClassi',
    'st_art60c3_CCNL2024_maggiorazioneComplessita',
    'st_art60c5_CCNL2024_allineamentoDirigEQ',
    'va_art61c2_CCNL2024_retribuzioneRisultato10',
    'va_art61c2bis_CCNL2024_retribuzioneRisultato15',
    'va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane',
  ];
  const sommaBaseRisorseRilevantiLimite = itemsRilevantiPerLimite.reduce((sum, key) => {
    return sum + ((data as any)[key] || 0);
  }, 0);
  const totaleRisorseRilevantiLimiteCalcolato = sommaBaseRisorseRilevantiLimite * (percentualeCopertura / 100);

  if (!normativeData) {
    return <div className="p-4 text-center">Caricamento dati normativi...</div>;
  }

  const { riferimenti_normativi: norme } = normativeData;

  const totaleRisorseEffettivamenteDisponibili = totaleRisorse * (percentualeCopertura / 100);
  const totaleRisorseEscluseDalLimite = totaleRisorseEffettivamenteDisponibili - totaleRisorseRilevantiLimiteCalcolato;
  const infoTotaleRisorseRilevantiLimite = `Calcolato come: (Somma voci rilevanti per Art. 23 c.2) * (% Copertura Segretario). Valore base: ${TEXTS_UI.notApplicable === sommaBaseRisorseRilevantiLimite.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ? 'N/D' : '€ ' + sommaBaseRisorseRilevantiLimite.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`;

  const isPiccoloComune = state.fundData.annualData.tipologiaEnte === TipologiaEnte.COMUNE &&
    state.fundData.annualData.numeroAbitanti !== undefined &&
    state.fundData.annualData.numeroAbitanti <= 3000;

  const handleDerogaModeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (isClosed) return;
    dispatch({
      type: 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA',
      payload: { segretarioDerogaMode: e.target.value as any }
    });
  };

  const handleQuota2016Change = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isClosed) return;
    const val = e.target.value === '' ? undefined : Number(e.target.value);
    dispatch({
      type: 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA',
      payload: { quotaSegretario2016Neutralizzabile: val }
    });
  };

  return (
    <div className="space-y-8 pb-20">
      <h2 className="text-[#1b0e0e] tracking-light text-2xl sm:text-[30px] font-bold leading-tight">Risorse Segretario Comunale</h2>
      <Current2027EvidenceFields id="segretario" />

      {isClosed && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-center gap-3 text-amber-900 text-sm font-medium shadow-sm">
          <span className="text-xl">🔒</span>
          <div>
            <strong>Annualità Chiusa (Sola Lettura):</strong> Questo esercizio è stato definitivamente chiuso. Tutte le modifiche sono disabilitate per garantire l'immutabilità dei dati storici.
          </div>
        </div>
      )}

      <Card title="RISORSE STABILI" className="mb-6" isCollapsible={true} defaultCollapsed={false}>
        <FundingItem<FondoSegretarioComunaleData> id="st_art3c6_CCNL2011_retribuzionePosizione"
          description={state.currentYear === 2027 ? 'Retribuzione di posizione prima del riparto' : positionDescription}
          riferimentoNormativo={norme.ccnl_seg_01032011_art3c6 as string}
          inputInfo={convenzione ? position != null && share != null && positionShare != null
            ? `€${compact(position)} complessivi · ${compact(share)}% · €${compact(positionShare)} a carico ${entityType === 'COMUNE' ? 'del Comune' : 'dell’ente'}`
            : 'Inserisci la posizione complessiva e la percentuale a carico dell’ente per vedere la quota.' : undefined}
          value={position} onChange={handleChange} disabled={isClosed} />
        {state.currentYear === 2027 && <details className="my-2 text-sm text-slate-700">
          <summary className="cursor-pointer">Descrizione contrattuale della posizione · art. 3, comma 6, CCNL 2011</summary>
          <p>{positionDescription}</p>
        </details>}
        <FundingItem<FondoSegretarioComunaleData> id="st_art58c1_CCNL2024_differenzialeAumento" description={state.currentYear === 2027 ? 'Differenziale della posizione dal 2021' : "Con decorrenza dal 1° gennaio 2021, i valori complessivi annui lordi, per tredici mensilità, della retribuzione di posizione dei segretari comunali e provinciali, di cui all’art. 107, comma 1 del CCNL del 17.12.2020 sono rideterminati come indicato nella seguente tabella (riportare il solo differenziale di aumento rispetto il CCNL precedente che non rileva ai fini del limite)"}
          normativeReferenceFull={state.currentYear === 2027 ? "Con decorrenza dal 1° gennaio 2021, i valori complessivi annui lordi, per tredici mensilità, della retribuzione di posizione dei segretari comunali e provinciali, di cui all’art. 107, comma 1 del CCNL del 17.12.2020 sono rideterminati come indicato nella seguente tabella (riportare il solo differenziale di aumento rispetto il CCNL precedente che non rileva ai fini del limite)" : undefined}
          riferimentoNormativo={norme.ccnl_seg_16072024_art58c1 as string} value={data.st_art58c1_CCNL2024_differenzialeAumento} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="st_art60c1_CCNL2024_retribuzionePosizioneClassi" description={state.currentYear === 2027 ? 'Posizione per classe demografica' : "La retribuzione di posizione è erogata, in base alle classi demografiche degli enti, entro i seguenti valori minimi e massimi complessivi annui lordi per tredici mensilità."}
          normativeReferenceFull={state.currentYear === 2027 ? "La retribuzione di posizione è erogata, in base alle classi demografiche degli enti, entro i seguenti valori minimi e massimi complessivi annui lordi per tredici mensilità." : undefined}
          riferimentoNormativo={norme.ccnl_seg_16072024_art60c1 as string} value={data.st_art60c1_CCNL2024_retribuzionePosizioneClassi} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="st_art60c3_CCNL2024_maggiorazioneComplessita" description={state.currentYear === 2027 ? 'Maggiorazione per complessità' : "Nei comuni capoluogo, nelle province e nelle città metropolitane la soglia massima della retribuzione di posizione di cui al comma 1 può essere autonomamente rideterminata, per tener conto dell’esercizio delle funzioni in presenza di strutture complesse, in misura non superiore al 15%, ove sussista la relativa capacità di bilancio e nel rispetto dell’art. 23, comma 2 del D. Lgs. n. 75/2017."}
          normativeReferenceFull={state.currentYear === 2027 ? "Nei comuni capoluogo, nelle province e nelle città metropolitane la soglia massima della retribuzione di posizione di cui al comma 1 può essere autonomamente rideterminata, per tener conto dell’esercizio delle funzioni in presenza di strutture complesse, in misura non superiore al 15%, ove sussista la relativa capacità di bilancio e nel rispetto dell’art. 23, comma 2 del D. Lgs. n. 75/2017." : undefined}
          riferimentoNormativo={norme.ccnl_seg_16072024_art60c3 as string} value={data.st_art60c3_CCNL2024_maggiorazioneComplessita} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="st_art60c5_CCNL2024_allineamentoDirigEQ" description={state.currentYear === 2027 ? 'Allineamento alla posizione di dirigenti o EQ' : "Gli enti assicurano, altresì, che nel complessivo rispetto dell’art. 23 comma 2 del D. Lgs. 75/2017 la retribuzione di posizione non sia inferiore a quella stabilita nell’Ente per l’incarico dirigenziale più elevato in essere o, in assenza di dirigenti, a quella più elevata, stabilita nell’Ente, per il personale con incarico di elevata qualificazione."}
          normativeReferenceFull={state.currentYear === 2027 ? "Gli enti assicurano, altresì, che nel complessivo rispetto dell’art. 23 comma 2 del D. Lgs. 75/2017 la retribuzione di posizione non sia inferiore a quella stabilita nell’Ente per l’incarico dirigenziale più elevato in essere o, in assenza di dirigenti, a quella più elevata, stabilita nell’Ente, per il personale con incarico di elevata qualificazione." : undefined}
          riferimentoNormativo={norme.ccnl_seg_16072024_art60c5 as string} value={data.st_art60c5_CCNL2024_allineamentoDirigEQ} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni" description={state.currentYear === 2027 ? 'Retribuzione aggiuntiva per convenzione' : "La struttura della retribuzione dei segretari comunali e provinciali si compone delle seguenti voci: g) retribuzione aggiuntiva per sedi convenzionate, ove spettante (risorse che non rilevano sul limite del salario accessorio)."}
          normativeReferenceFull={state.currentYear === 2027 ? "La struttura della retribuzione dei segretari comunali e provinciali si compone delle seguenti voci: g) retribuzione aggiuntiva per sedi convenzionate, ove spettante (risorse che non rilevano sul limite del salario accessorio)." : undefined}
          riferimentoNormativo={norme.ccnl_seg_16072024_art56c1g as string} value={data.st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="st_art56c1h_CCNL2024_indennitaReggenzaSupplenza" description={state.currentYear === 2027 ? 'Indennità di reggenza o supplenza' : "La struttura della retribuzione dei segretari comunali e provinciali si compone delle seguenti voci: h) indennità di reggenza o supplenza ove spettante, per gli incarichi di cui all’art. 62 (risorse che non rilevano sul limite del salario accessorio)."}
          normativeReferenceFull={state.currentYear === 2027 ? "La struttura della retribuzione dei segretari comunali e provinciali si compone delle seguenti voci: h) indennità di reggenza o supplenza ove spettante, per gli incarichi di cui all’art. 62 (risorse che non rilevano sul limite del salario accessorio)." : undefined}
          riferimentoNormativo={norme.ccnl_seg_16072024_art56c1h as string} value={data.st_art56c1h_CCNL2024_indennitaReggenzaSupplenza} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="st_art36_CCNL2022_2024_incrementoRetribuzionePosizione" description={state.currentYear === 2027 ? 'Incremento contrattuale della posizione' : "Incremento della retribuzione di posizione in funzione delle classi. La quota incrementale contrattuale NON rileva ai fini del limite ex art. 23 c.2 mentre la parte pregressa vi rientra."}
          normativeReferenceFull={state.currentYear === 2027 ? "Incremento della retribuzione di posizione in funzione delle classi. La quota incrementale contrattuale NON rileva ai fini del limite ex art. 23 c.2 mentre la parte pregressa vi rientra." : undefined}
          riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART36} value={data.st_art36_CCNL2022_2024_incrementoRetribuzionePosizione} onChange={handleChange} disabled={isClosed} />
        <SectionTotal label={convenzione ? 'Risorse stabili prima del riparto' : 'SOMMA RISORSE STABILI'} total={sommaRisorseStabili} />
      </Card>

      <Card title="RISORSE VARIABILI" className="mb-6" isCollapsible={true} defaultCollapsed={true}>
        <FundingItem<FondoSegretarioComunaleData> id="va_art56c1f_CCNL2024_dirittiSegreteria" description="La struttura della retribuzione dei segretari comunali e provinciali si compone delle seguenti voci: f) diritti di segreteria, ove spettanti in base alle vigenti disposizioni di legge in materia (risorse che non rilevano sul limite del salario accessorio)." riferimentoNormativo={norme.ccnl_seg_16072024_art56c1f as string} value={data.va_art56c1f_CCNL2024_dirittiSegreteria} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art56c1i_CCNL2024_altriCompensiLegge" description="La struttura della retribuzione dei segretari comunali e provinciali si compone delle seguenti voci: i) altri compensi previsti da norme di legge (risorse che non rilevano sul limite del salario accessorio)." riferimentoNormativo={norme.ccnl_seg_16072024_art56c1i as string} value={data.va_art56c1i_CCNL2024_altriCompensiLegge} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art8c3_DL13_2023_incrementoPNRR" description="Per i segretari comunali e provinciali, la medesima facoltà di incremento percentuale (in misura non superiore al 5 per cento) del trattamento accessorio oltre il limite di cui all'articolo 23, comma 2, del decreto legislativo 25 maggio 2017, n. 75, è calcolata sui valori della retribuzione di posizione, spettanti in base all'ente di titolarità, come definiti dal comma 1 dell'articolo 107 del contratto collettivo nazionale di lavoro relativo al personale dell'area delle funzioni locali, sottoscritto in data 17 dicembre 2020, nonché sul valore della retribuzione di risultato come risultante dai contratti collettivi vigenti." riferimentoNormativo={norme.art8_dl13_2023 as string} value={data.va_art8c3_DL13_2023_incrementoPNRR} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art61c2_CCNL2024_retribuzioneRisultato10" description="Gli enti destinano a tale compenso (retribuzione di risultato), con risorse a carico dei rispettivi bilanci e nei limiti della propria capacità di spesa un importo non superiore al 10% del monte salari erogato (Ordinariamente RILEVANTE nel limite dell'art. 23 c. 2)." riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART39} value={data.va_art61c2_CCNL2024_retribuzioneRisultato10} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art61c2bis_CCNL2024_retribuzioneRisultato15" description="Gli enti possono elevare fino al 15% il limite percentuale per retribuzione di risultato in casi di seguito indicati (es. enti con dirigenza). Tali somme sono RILEVANTI per il rispetto dell'art. 23, comma 2." riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART39} value={data.va_art61c2bis_CCNL2024_retribuzioneRisultato15} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane" description="I limiti stabiliti possono essere superati negli enti metropolitani per allineamento rispetto alle retribuzioni dirigenziali (RILEVANTE per rispetto dell'art. 23, comma 2 del D. Lgs. 75/2017)." riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART39} value={data.va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art61c3_CCNL2024_incremento022MonteSalari2018" description="Facoltà di ulteriore incremento fino allo 0,22% MS 2018 (NON rileva ex Legge bilancio 2022)." riferimentoNormativo={`${norme.ccnl_seg_16072024_art61c3}`} value={data.va_art61c3_CCNL2024_incremento022MonteSalari2018} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021" description="Incremento annuo di risorse destinate alla retribuzione di risultato pari allo 0,80% del monte salari 2021 dei segretari. Ai sensi della Dichiarazione congiunta n. 2, NON rileva ai fini del limite art. 23 c.2." riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART40C1} value={data.va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021" description="Ulteriore incremento per retribuzione di risultato nel limite dello 0,22% del monte salari 2021 riferito ai segretari. Qualificato espressamente come oltre il limite (NON rileva)." riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART40C2} value={data.va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art40c1_CCNL2026_incremento080MS2021" description="Incremento 0,80% MS 2021 (Art. 40 c. 1 CCNL 23.02.2026, destinabile a welfare, NON rileva ai fini del limite)" riferimentoNormativo="Art. 40 c. 1 CCNL 23.02.2026" value={data.va_art40c1_CCNL2026_incremento080MS2021} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art40c2_CCNL2026_incremento022MS2021_L207" description="Ulteriore incremento 0,22% MS 2021 da Legge Bilancio 2025 (Art. 40 c. 2 CCNL 23.02.2026, NON rileva ai fini del limite)" riferimentoNormativo="Art. 40 c. 2 CCNL 23.02.2026" value={data.va_art40c2_CCNL2026_incremento022MS2021_L207} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoSegretarioComunaleData> id="va_art21c1m_CCNL2026_incentiviFunzioniTecniche" description="Incentivi per lo svolgimento di funzioni tecniche (NON rileva ai fini del limite)" riferimentoNormativo="Art. 21 c. 1 lett m) CCNL 23.02.2026" value={data.va_art21c1m_CCNL2026_incentiviFunzioniTecniche} onChange={handleChange} disabled={isClosed} />
        <SectionTotal label="SOMMA RISORSE VARIABILI" total={sommaRisorseVariabili} />
      </Card>

      {isPiccoloComune && (
        <Card title="DEROGA PICCOLI COMUNI D.L. 19/2026" className="mb-6">
          <div className="p-4 space-y-4">
            <p className="text-sm text-[#5f5252]">
              Ai sensi del D.L. 19/2026, i Comuni con popolazione fino a 3.000 abitanti possono escludere dal limite ex Art. 23 c. 2 la spesa per il trattamento accessorio del Segretario Comunale, limitatamente alle voci di posizione base e risultato (10%).
            </p>
            
            <Select
              id="segretarioDerogaMode"
              label="Modalità Applicazione Deroga"
              value={data.segretarioDerogaMode || 'ordinario'}
              onChange={handleDerogaModeChange}
              disabled={isClosed}
              options={[
                { value: 'ordinario', label: 'Ordinario (Nessuna deroga / Rilevante)' },
                { value: 'dl19_2026_solo_corrente', label: 'Solo Corrente (Esclusione spesa corrente)' },
                { value: 'dl19_2026_doppia_neutralizzazione', label: 'Doppia Neutralizzazione (Esclusione corrente + Scomputo storico 2016)' }
              ]}
            />

            {data.segretarioDerogaMode === 'dl19_2026_doppia_neutralizzazione' && (
              <Input monetaryPath="quotaSegretario2016Neutralizzabile"
                id="quotaSegretario2016Neutralizzabile"
                label="Quota Storica 2016 da Neutralizzare (Euro)"
                type="number"
                value={data.quotaSegretario2016Neutralizzabile ?? ''}
                onChange={handleQuota2016Change}
                disabled={isClosed}
                placeholder="Inserire quota 2016 storica per le sole voci escluse"
                inputInfo="Specificare l'importo storico del 2016 relativo alla retribuzione di posizione e risultato del Segretario da sottrarre dal limite 2016 complessivo dell'ente."
              />
            )}
          </div>
        </Card>
      )}

      <Card title="RIEPILOGO E ADEGUAMENTI FINALI" className="mb-6" isCollapsible={true} defaultCollapsed={true}>
        <FundingItem<FondoSegretarioComunaleData> id="fin_totaleRisorseRilevantiLimite" description="Totale risorse che rilevano ai fini del limite del salario accessorio" riferimentoNormativo="Calcolato automaticamente sulla base delle voci rilevanti e della % di copertura." value={totaleRisorseRilevantiLimiteCalcolato} onChange={handleChange} disabled={true} inputInfo={infoTotaleRisorseRilevantiLimite} />
        <SectionTotal label={convenzione ? 'Risorse stabili e variabili prima del riparto' : 'TOTALE RISORSE (Stabili + Variabili)'} total={totaleRisorse} />
        {state.currentYear !== 2027 && <FundingItem<FondoSegretarioComunaleData> id="fin_percentualeCoperturaPostoSegretario" description="Percentuale di copertura del posto di Segretario a carico dell'Ente nell'anno di riferimento" riferimentoNormativo="Es. 100% se interamente a carico, 50% se condiviso con altro ente, ecc." value={data.fin_percentualeCoperturaPostoSegretario} onChange={handleChange} isPercentage={true} disabled={isClosed} />}
        <div className="mt-8 pt-4 border-t-2 border-[#d1c0c1] flex justify-between items-center text-sm">
          <span className="font-medium text-gray-700">Delle quali Escluse dal Limite (Art. 23 c.2):</span>
          <span className="font-bold text-[#ea2832] pr-2">
            {formatCurrency(totaleRisorseEscluseDalLimite)}
          </span>
        </div>
      </Card>

      <div className="fixed bottom-0 left-0 lg:left-16 right-0 p-4 bg-[#fcf8f8]/80 backdrop-blur-sm border-t border-t-[#f3e7e8] shadow-[0_-4px_10px_rgba(0,0,0,0.05)] z-20">
        <div className="max-w-[960px] mx-auto flex flex-wrap justify-between items-center gap-x-3 md:pl-52 xl:pl-24 2xl:pl-0">
          <span className="text-lg font-bold text-[#1b0e0e]">{convenzione ? 'Quota a carico dell’ente' : 'TOTALE RISORSE DISPONIBILI:'}</span>
          <span className="whitespace-nowrap text-2xl font-bold text-[#ea2832]">
            {formatCurrency(convenzione && share == null ? undefined : totaleRisorseEffettivamenteDisponibili)}
          </span>
        </div>
      </div>

    </div>
  );
};
