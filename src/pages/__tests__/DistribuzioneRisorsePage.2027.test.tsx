import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { takeArt23Return } from '../../components/art23Navigation';
import { createEmptyFundData } from '../../domain/emptyFund';
import { AreaQualifica, TipologiaEnte, NavigationScope } from '../../domain/enums';
import { deriveCanonicalFundResult } from '../../logic/calculation/canonicalFundLedger';
import { DistribuzioneRisorsePage } from '../DistribuzioneRisorsePage';
import normative from '../../../public/normativa.json';

let mockContextValue: any;

vi.mock('../../contexts/AppContext.tsx', () => ({
  useAppContext: () => mockContextValue,
}));
vi.mock('../../contexts/AppContext', () => ({
  useAppContext: () => mockContextValue,
}));
vi.mock('../../hooks/useNormativeData.ts', () => ({
  useNormativeData: () => ({ data: normative, isLoading: false }),
}));

function renderDistribuzione2027(configure?: (fund: ReturnType<typeof createEmptyFundData>) => void) {
  const fund = createEmptyFundData(2027, 'Comune Distribuzione Test');
  fund.metadata = { snapshotStatus: 'OPEN' };
  fund.annualData.tipologiaEnte = TipologiaEnte.COMUNE;
  fund.annualData.entityClassification = {
    entityType: 'COMUNE',
    territorialContext: 'ORDINARY_REGIME',
  };
  fund.annualData.costituzione2027 = {
    adoption: 'adopted',
    constitutiveAct: 'Determina 10/2027',
    enactedTotal: 110000,
  };
  fund.annualData.utilizzi2027 = {
    fixed: {
      progression: { mode: 'notApplicable' },
      allowance: { mode: 'notApplicable' },
      nursery: { mode: 'notApplicable' },
      formerVIII: { mode: 'notApplicable' },
    },
  };
  fund.personaleServizio.dettagli = [
    {
      id: 'emp-1',
      fullYearService: true,
      areaQualifica: AreaQualifica.ISTRUTTORE,
      partTimePercentage: 100,
      previousYearAllowancesTotal: 1560, // 1560 / 312 = € 5,00/gg * 20 = € 100,00
      vacationDays2027: 20,
    },
  ];
  fund.fondoElevateQualificazioniData = {
    ris_fondoPO2017: 20000,
    st_art16c2_retribuzionePosizione: 16000,
    va_art16c3_retribuzioneRisultato: 4000,
  };
  configure?.(fund);

  const proto = { source: 'MANUAL', operation: 'ADDITION', art23Treatment: 'SUBJECT', status: 'VALID', competenceYear: 2027 } as const;
  const canonicalFund = deriveCanonicalFundResult([
    { ...proto, id: 'stable', amount: 90000, component: 'STABLE' },
    { ...proto, id: 'var', amount: 15000, component: 'VARIABLE', provenance: { kind: 'a', act: 'Bilancio' } },
    {
      ...proto,
      id: 'tech',
      amount: 5000,
      component: 'VARIABLE',
      art23Treatment: 'EXCLUDED',
      provenance: {
        kind: 'e',
        statutoryCode: 'art45_dlgs36_2023',
        statutorySource: 'Art. 45, D.Lgs. 36/2023',
        title: 'Incentivi tecnici',
        destination: 'Incentivi funzioni tecniche',
      },
    },
  ]);

  let latestFund = fund;
  const setScopeAndTab = vi.fn();
  const saveState = vi.fn().mockResolvedValue({ success: true });
  const dispatch = vi.fn();
  const Wrapper = () => {
    const [fundState, setFundState] = useState(fund);
    latestFund = fundState;
    mockContextValue = {
      state: {
        currentUser: { id: 'u1', email: 'test@example.com' },
        currentEntity: { id: 'e1', name: 'Comune Distribuzione Test' },
        currentYear: 2027,
        hydratedSnapshotKey: 'e1:2027',
        localSources: {},
        complianceChecks: [],
        fundData: fundState,
        calculationResult: {
          canonicalFund,
          compliance: { art23c2: { status: 'VALID' } },
        },
      },
      dispatch: (action: any) => {
        dispatch(action);
        if (action.type === 'UPDATE_ANNUAL_DATA') {
          setFundState(prev => {
            const next = { ...prev, annualData: { ...prev.annualData, ...action.payload } };
            latestFund = next;
            return next;
          });
        } else if (action.type === 'UPDATE_DISTRIBUZIONE_RISORSE_DATA') {
          setFundState(prev => {
            const next = {
              ...prev,
              distribuzioneRisorseData: { ...prev.distribuzioneRisorseData, ...action.payload },
            };
            latestFund = next;
            return next;
          });
        }
      },
      saveState,
      performLocalCalculation: vi.fn().mockResolvedValue(undefined),
      setScopeAndTab,
    };
    return <DistribuzioneRisorsePage />;
  };

  const view = render(<Wrapper />);
  return { ...view, getFund: () => latestFund, dispatch, saveState, setScopeAndTab };
}

describe('DistribuzioneRisorsePage — Revisione 2027', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it.each([
    [false, 'Apri Risorse stabili 2027', 'risorse-stabili-2027'],
    [true, 'Apri Variabili e Straordinario', 'variabili-decurtazioni-2027'],
  ])('guida l’avvio della Distribuzione 2027 con parte stabile avviata = %s', (stableStarted, label, sourceId) => {
    const { getFund, dispatch, saveState, setScopeAndTab } = renderDistribuzione2027(fund => {
      delete fund.annualData.costituzione2027;
      if (stableStarted) fund.annualData.risorseStabili2027 = {};
      fund.distribuzioneRisorseData.p_indennitaTurno = { stanziate: 1800 };
    });

    expect(screen.getByRole('heading', { name: 'Distribuzione 2027 da avviare' })).toBeVisible();
    expect(screen.getByText(/Avvia risorse variabili/)).toBeVisible();
    expect(screen.queryByTestId('phase-switch-2027')).not.toBeInTheDocument();
    expect(screen.queryByText('Totale da Distribuire')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(setScopeAndTab).toHaveBeenCalledWith(NavigationScope.FONDO, 'fondoDipendenti');
    expect(takeArt23Return('e1:2027')).toEqual({ key: 'e1:2027', sourceId });
    expect(dispatch).not.toHaveBeenCalled();
    expect(saveState).not.toHaveBeenCalled();
    expect(getFund().annualData.costituzione2027).toBeUndefined();
    expect(getFund().distribuzioneRisorseData.p_indennitaTurno?.stanziate).toBe(1800);
  });

  it.each([
    ['riparto salvato', 'riparto-turni-storici'],
    ['dati storici', 'riparto-storico:p_indennitaTurno'],
  ])('consente di consultare %s in un 2027 chiuso senza prospetto di costituzione', (source, rowId) => {
    const { dispatch, saveState } = renderDistribuzione2027(fund => {
      fund.metadata = { snapshotStatus: 'CLOSED' };
      delete fund.annualData.costituzione2027;
      delete fund.annualData.utilizzi2027;
      if (source === 'riparto salvato') {
        fund.annualData.riparto2027 = { rows: [{ id: 'turni-storici', institute: 'shifts', proposed: 1800 }] };
      } else {
        fund.distribuzioneRisorseData.p_indennitaTurno = { stanziate: 1800 };
      }
    });

    expect(screen.getByText(/Puoi consultare il riparto salvato/)).toBeVisible();
    expect(document.getElementById(rowId)).toHaveTextContent('1.800,00');
    expect(screen.getByRole('button', { name: /Fase 1 · Contrattazione/ })).toBeDisabled();
    expect(screen.queryByText('Totale da Distribuire')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Apri Variabili|Apri Risorse stabili|Prosegui alla contrattazione/ })).not.toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
    expect(saveState).not.toHaveBeenCalled();
  });

  it('non chiede di avviare il riparto in una pratica 2027 chiusa e priva di dati di distribuzione', () => {
    renderDistribuzione2027(fund => {
      fund.metadata = { snapshotStatus: 'CLOSED' };
      delete fund.annualData.costituzione2027;
      delete fund.annualData.utilizzi2027;
    });

    expect(screen.getByText(/non contiene un riparto 2027 da consultare/)).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('Totale da Distribuire')).not.toBeInTheDocument();
  });

  it('mostra lo switch Fase 1/2 in cima, esclude performance da Destinazioni e semplifica Stanziato/Concordato CCI', () => {
    renderDistribuzione2027(fund => {
      fund.annualData.riparto2027 = {
        rows: [
          { id: 'row-turni', institute: 'shifts', source: 'variable', proposed: 5000, paid: 3200 },
        ],
      };
    });

    // Switch Fase 1 / Fase 2 presente una sola volta in cima alla pagina
    expect(screen.getByTestId('phase-switch-2027')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Fase 1 · Contrattazione/i })).toHaveLength(1);

    // Il duplicato EQ editabile e i blocchi rimossi non esistono più nel 2027
    expect(screen.queryByText(/Utilizzi Risorse Elevate Qualificazioni \(EQ\): Riparto Posizione e Risultato/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Somme liberate nell’onere 2027/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Somma liberata per cessazioni/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Quota a bilancio, separata dal Fondo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Quota finanziata fuori dal Fondo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Residui contabili di Fondi precedenti/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Art\. 38, comma 4 · Adeguamento al minimo di € 2,00/i)).not.toBeInTheDocument();

    // Performance individuale/organizzativa/maggiorazione NON sono selezionabili nel menu Istituto di Destinazioni per istituto
    const instituteSelect = screen.getAllByLabelText('Istituto')[1];
    const optionTexts = Array.from(instituteSelect.querySelectorAll('option')).map(opt => opt.textContent ?? '');
    expect(optionTexts.some(txt => /N01 ·|N02 ·|N03 ·/.test(txt))).toBe(false);

    // Presenza KPI 2027 e sezione Voci esterne read-only
    expect(screen.getByTestId('distribution-2027-kpis')).toBeInTheDocument();
    expect(screen.getByTestId('distribution-external-non-fund')).toBeInTheDocument();
    expect(screen.getByTestId('external-eq-readonly')).toHaveTextContent('20.000,00');

    // Campo semplificato: di default in riga compare Stanziato / concordato (€) ma NON Concordato in CCI separato finché non spuntato
    expect(screen.getAllByLabelText(/Importo stanziato \/ concordato/i).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(/^Importo definitivo concordato in CCI \(€\)/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByLabelText(/L’importo definitivo concordato in CCI differisce dallo stanziato iniziale/i)[1]);
    expect(screen.getByLabelText(/^Importo definitivo concordato in CCI \(€\)/i)).toBeInTheDocument();

    // Vista di default rilevata come distribution (paid presente): bottone calcolo risparmio residuo visibile (5000 - 3200 = 1800)
    expect(screen.getByRole('button', { name: /Calcola risparmio residuo \(€\s*1\.800,00\)/i })).toBeInTheDocument();
    expect(screen.getByTestId('closeout-auto-savings')).toBeInTheDocument();

    // Switch verso Fase 1 nasconde erogato, risparmi e l'intera sezione consuntivo
    fireEvent.click(screen.getByRole('button', { name: /Fase 1 · Contrattazione/i }));
    expect(screen.queryByLabelText(/Effettivamente erogato \/ liquidato/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('closeout-savings-split')).not.toBeInTheDocument();

    // Switch verso Fase 2 riapre erogato/risparmi e mostra la ripartizione economie 2028
    fireEvent.click(screen.getByRole('button', { name: /Fase 2 · Distribuzione/i }));
    expect(screen.getAllByLabelText(/Effettivamente erogato \/ liquidato/i).length).toBeGreaterThan(0);
    expect(screen.getByTestId('closeout-savings-split')).toBeInTheDocument();
  });

  it('include automaticamente in tempo reale performance, disattivazione Art. 48 <= 5 dip., scorporo progetti ed economie Fase 2 senza righe duplicate', () => {
    const { getFund } = renderDistribuzione2027(fund => {
      // Fondo libero = 90.000 stabili + 15.000 variabili = 105.000
      // Mettiamo 85.000 su altra destinazione stabile -> residuo performance = 20.000
      fund.annualData.riparto2027 = {
        rows: [{ id: 'row-turno', institute: 'shifts', source: 'stable', proposed: 85000 }],
        organisationalProjects: [{ id: 'prj-1', title: 'Progetto digitalizzazione', amount: 1000 }],
      };
      fund.distribuzioneRisorseData.criteri_percPerfIndividuale = 50;
    });

    // L’elenco storico non sostituisce la dichiarazione esplicita.
    expect(screen.queryByText(/Modulo dedicato/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('art48-module-2027')).toHaveTextContent(/Organico da acquisire/i);
    fireEvent.change(screen.getByLabelText(/Numero di dipendenti che partecipano/i), {target:{value:'1'}});
    expect(screen.getByTestId('art48-module-2027')).toHaveTextContent(/Disattivato \(1 dip\. ≤ 5\)/i);

    // Budget automatico Performance = 20.000 (10.000 ind / 10.000 org), progetti = 1.000, org netta = 9.000
    expect(screen.getByTestId('performance-auto-budget')).toHaveTextContent('20.000,00');
    expect(screen.getByTestId('org-gross-total')).toHaveTextContent('10.000,00');
    expect(screen.getByTestId('org-projects-total')).toHaveTextContent('1.000,00');
    expect(screen.getByTestId('org-net-total')).toHaveTextContent('9.000,00');

    // Nessun bottone Applica e nessuna riga duplicata dentro Destinazioni per istituto (solo la riga manuale shifts + vincolo:tech)
    expect(screen.queryByTestId('apply-performance-2027')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('allocation-row')).toHaveLength(2);
    expect(getFund().annualData.riparto2027?.rows ?? []).toHaveLength(1);

    // Ma il saldo libero residuo nei KPI 2027 e nel riepilogo è già € 0,00 perché la Sezione 3 è inclusa automaticamente
    expect(screen.getByTestId('allocation-balance')).toHaveTextContent('0,00');

    // Inserendo direttamente il numero di partecipanti (es. 12) senza censire uno ad uno i dipendenti, Art. 48 si attiva (min 30%)
    fireEvent.change(screen.getByLabelText(/Numero di dipendenti che partecipano alla distribuzione del Fondo/i), {
      target: { value: '12' },
    });
    expect(screen.getByTestId('art48-module-2027')).toHaveTextContent(/Attivo \(12 dip\. · min 30%\)/i);
    expect(getFund().annualData.riparto2027?.performanceParticipants).toBe(12);

    // Passando a Fase 2 compaiono i campi Erogato / Risparmi dentro la Sezione 3 (N02, N01 netta e Progetto)
    fireEvent.click(screen.getByRole('button', { name: /Fase 2 · Distribuzione/i }));
    expect(screen.getByLabelText(/Effettivamente erogato · Perf\. individuale ordinaria N02/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Effettivamente erogato · Perf\. organizzativa netta/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Erogato progetto/i)).toBeInTheDocument();
  });

  it('applica il calcolo automatico ferie O16 da Personale in servizio e verifica il raccordo legge speciale', () => {
    const { getFund } = renderDistribuzione2027(fund => {
      fund.annualData.riparto2027 = {
        rows: [{ id: 'row-leave', institute: 'leave', source: 'variable' }],
      };
    });

    // Riga automatica legge speciale da costituzione (€ 5.000) presente e allineata
    expect(screen.getByText(/Allineato a costituzione/i)).toBeInTheDocument();

    // Sulla riga ferie O16 è disponibile l'importo calcolato dall'elenco personale (€ 100,00)
    const applyVacBtn = screen.getByRole('button', { name: /Applica calcolo automatico da Personale/i });
    fireEvent.click(applyVacBtn);
    expect(getFund().annualData.riparto2027?.rows?.find(r => r.id === 'row-leave')?.proposed).toBe(100);
  });
});
