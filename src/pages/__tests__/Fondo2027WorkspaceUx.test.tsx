import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { FondoAccessorioDipendentePage } from '../FondoAccessorioDipendentePage';
import { AreaFondoSidebar } from '../../components/areaFondo/AreaFondoSidebar';
import { returnToArt23, takeArt23Return } from '../../components/art23Navigation';
import mockNormativeData from '../../../public/normativa.json';
import { createEmptyFundData } from '../../domain/emptyFund';
import { normalizeInput } from '../../application/input/inputNormalizer';
import { calculateFundCompletely } from '../../logic/calculation/fundEngine';
import type { NormativeData } from '../../domain';
import { overtimeFadKeys } from '../../domain/overtime2027';

vi.mock('../../hooks/useNormativeData', () => ({
  useNormativeData: () => ({
    data: mockNormativeData,
    isLoading: false,
  }),
}));

const mockDispatch = vi.fn();
const mockSaveState = vi.fn().mockResolvedValue({ success: true });
const mockPerformLocalCalculation = vi.fn();
const mockSetScopeAndTab = vi.fn();

let currentMockState: any = {};

vi.mock('../../contexts/AppContext', () => ({
  useAppContext: () => ({
    state: currentMockState,
    dispatch: mockDispatch,
    saveState: mockSaveState,
    performLocalCalculation: mockPerformLocalCalculation,
    setScopeAndTab: mockSetScopeAndTab,
  }),
}));

function setupCantello2027State(overLimit = false) {
  const fundData = createEmptyFundData(2027, 'Comune di Cantello');
  fundData.metadata = { snapshotStatus: 'OPEN' };
  const absent = { absent: true, source: 'Ricognizione', confirmed: true };
  fundData.annualData.tipologiaEnte = 'COMUNE' as any;
  fundData.annualData.entityClassification = {
    entityType: 'COMUNE',
    territorialContext: 'ORDINARY_REGIME',
  };
  fundData.annualData.hasDirigenza = false;
  fundData.annualData.numeroAbitanti = 4800;
  fundData.historicalData.manualPersonalFundLimit2016 = overLimit ? 50000 : 127528.68;
  fundData.historicalData.quadroStorico2016 = {
    scope: 'entity',
    perimeter: 'Comparto, EQ e Straordinario 2016',
    source: 'Relazione TF 2026 Modulo 1 riga 44',
  };
  fundData.historicalData.fondoPersonaleNonDirEQ2018_Art23 = 36871.16;
  fundData.historicalData.fondoEQ2018_Art23 = 50037.16;
  fundData.annualData.art33ManualDecision = 'APPLY';
  fundData.annualData.isArt23FteManualMode = true;
  fundData.annualData.manualDipendentiEquivalenti2018 = 13;
  fundData.annualData.manualDipendentiEquivalentiAnnoRif = 16;
  fundData.annualData.art33Evidence = {
    perimeter: 'Personale non dirigente e EQ in servizio',
    staff2027Period: 'Previsione 2027 da PIAO',
    staff2027Kind: 'forecast',
    fundSource: 'Relazione TF Modulo 1',
    staff2018Source: 'Conto annuale 2018',
    staff2027Source: 'PIAO 2026-2028',
  };
  fundData.annualData.aperturaFondo2027 = {
    source: 'external',
    stableAmount: 67115.09,
    actsVerified: true,
    confirmed: true,
    area: 'employees',
    outcome: 'favorable',
    determination: 'Det. R.G. n. 178/2026',
    review: 'Parere Revisore 2026',
    compartment60: { actAmount: 2054.16, included: 2054.16 },
  };
  fundData.annualData.risorseStabili2027 = {
    baseSubject: 67115.09,
    census: 16,
    ripartoStatus: 'nonRecipient',
    rows: {
      a: { included: 0, confirmed: true },
      c: { included: 0, confirmed: true },
      d: absent,
      e: absent,
      f: absent,
      g: absent,
    },
  };
  fundData.annualData.costituzione2027 = {
    split2018: { amount: 0, confirmed: true },
    split2021: { amount: 0, confirmed: true },
    resources: [],
    reductions: [],
  };
  fundData.annualData.fondoLavoroStraordinario = 4692.82;
  fundData.annualData.quadroRisorse2027 = {
    overtimeExcluded: 0,
    secretaryMode: 'entity',
    evidence: {
      dipendente: { confirmed: true },
      straordinario: { confirmed: true },
      eq: { confirmed: true },
      segretario: { confirmed: true },
    },
  };
  fundData.annualData.straordinario2027 = {
    stable: { confirmed: true, consolidated: false, ordinaryNet: false },
    savings: { origin: 2026, used: 0, confirmed: true },
  };
  fundData.fondoAccessorioDipendenteData.st_art60c2_CCNL2026_decurtazioneIndennitaComparto = 2054.16;
  fundData.fondoAccessorioDipendenteData.vn_art15c1m_art67c3e_risparmiStraordinario = 0;
  fundData.fondoAccessorioDipendenteData[overtimeFadKeys.stable] = 0;
  fundData.fondoElevateQualificazioniData = {
    ris_fondoPO2017: 67761.0,
    st_art16c2_retribuzionePosizione: 57596.85,
    va_art16c3_retribuzioneRisultato: 10164.15,
  };
  fundData.fondoSegretarioComunaleData = {
    st_art60c1_CCNL2024_retribuzionePosizioneClassi: 14796.8,
    va_art61c2_CCNL2024_retribuzioneRisultato10: 9800.0,
    segretarioDerogaMode: 'ordinario',
  };

  const calculationResult = calculateFundCompletely(
    normalizeInput(fundData),
    mockNormativeData as NormativeData
  );

  currentMockState = {
    currentUser: { id: 'u1', email: 'test@example.com' },
    currentEntity: { id: 'cantello', name: 'Comune di Cantello' },
    currentYear: 2027,
    hydratedSnapshotKey: 'cantello:2027',
    isYearSwitching: false,
    fundData,
    calculationResult,
  };
}

describe('FondoAccessorioDipendentePage 2027 — Workspace a 5 fasi, KPI Strip e Drawer', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it.each([
    ['apertura-stabile-2026', 'stabili'],
    ['risorse-stabili-2027', 'stabili'],
    ['variabili-decurtazioni-2027', 'variabili'],
    ['prospetto-costituzione-2027', 'verifica'],
  ])('apre la fase %s raggiunta da un’altra pagina', (target, phase) => {
    setupCantello2027State();
    returnToArt23('cantello:2027', target);

    const { unmount } = render(<FondoAccessorioDipendentePage />);

    expect(screen.getByTestId(`phase-tab-${phase}`)).toHaveAttribute('aria-current', 'step');
    expect(document.getElementById(target)?.closest('[hidden]')).toBeNull();
    expect(takeArt23Return('cantello:2027')).toBeUndefined();
    expect(mockDispatch).not.toHaveBeenCalled();

    unmount();
    render(<FondoAccessorioDipendentePage />);
    expect(screen.getByTestId('phase-tab-inquadramento')).toHaveAttribute('aria-current', 'step');
  });

  it('mostra KPI Strip sempre visibile, 5 fasi lineari con toggle Mostra tutto e nessuna vista duplicata', () => {
    setupCantello2027State(false);
    render(<FondoAccessorioDipendentePage />);

    // 1. KPI Strip presente con valori di sintesi
    const kpiStrip = screen.getByTestId('fondo-2027-kpi-strip');
    expect(kpiStrip).toHaveTextContent(/Fondo dopo le decurtazioni/i);
    expect(kpiStrip).toHaveTextContent(/Limite Art\. 23, c\. 2/i);
    expect(kpiStrip).toHaveTextContent(/Capacità Decreto PA/i);

    // 2. Navigazione a 5 fasi lineari
    expect(screen.getByTestId('phase-tab-inquadramento')).toBeInTheDocument();
    expect(screen.getByTestId('phase-tab-stabili')).toBeInTheDocument();
    expect(screen.getByTestId('phase-tab-variabili')).toBeInTheDocument();
    expect(screen.getByTestId('phase-tab-decurtazioni')).toBeInTheDocument();
    expect(screen.getByTestId('phase-tab-verifica')).toBeInTheDocument();

    // Fase 1 visibile, Fase 2 nascosta di default
    expect(document.getElementById('dati-ente-2027')?.closest('[hidden]')).toBeNull();
    expect(document.getElementById('apertura-stabile-2026')?.closest('[hidden]')).not.toBeNull();

    // Passaggio alla Fase 2 (Risorse Stabili)
    fireEvent.click(screen.getByTestId('phase-tab-stabili'));
    expect(document.getElementById('apertura-stabile-2026')?.closest('[hidden]')).toBeNull();
    expect(document.getElementById('dati-ente-2027')?.closest('[hidden]')).not.toBeNull();

    // Apertura e chiusura Drawer Istruttoria Decreto PA (con pannello d già aperto)
    fireEvent.click(screen.getByRole('button', { name: /Apri istruttoria Decreto PA/i }));
    const dl25Drawer = screen.getByTestId('dl25-drawer');
    expect(dl25Drawer).toBeInTheDocument();
    expect(within(dl25Drawer).getByTestId('stable-letter-d')).toHaveAttribute('open');
    fireEvent.click(within(dl25Drawer).getByRole('button', { name: /Chiudi pannello/i }));

    // Toggle Mostra tutto rende visibili tutte le fasi contemporaneamente
    fireEvent.click(screen.getByTestId('toggle-show-all-phases'));
    expect(document.getElementById('dati-ente-2027')?.closest('[hidden]')).toBeNull();
    expect(document.getElementById('prospetto-costituzione-2027')?.closest('[hidden]')).toBeNull();

    // Verifica tabella unificata nella Fase 5 senza la doppia tabella legacy
    expect(screen.queryByText(/Quadro delle risorse 2027 ai fini del limite/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Quadro unico delle risorse e verifica limite Art\. 23, c\. 2/i)
    ).toBeInTheDocument();
  });

  it('distingue visivamente lo stato di superamento limite Art. 23 (#FEF2F2 / #991B1B) e apre il Drawer Importa/AI/Excel', () => {
    setupCantello2027State(true);
    render(<FondoAccessorioDipendentePage />);

    const kpiStrip = screen.getByTestId('fondo-2027-kpi-strip');
    expect(within(kpiStrip).getByText(/Eccedenza/i)).toBeInTheDocument();

    const verdict = screen.getByTestId('art23-2027-verdict');
    expect(verdict.className).toContain('#FEF2F2');
    expect(verdict.className).toContain('#991B1B');

    // Apre il drawer Excel / AI (PDF e Descrizione)
    fireEvent.click(screen.getByTestId('open-workbook-drawer-btn'));
    const drawer = screen.getByTestId('workbook-2027-drawer');
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: /Compila da PDF \(AI\)/i })).toBeInTheDocument();
    expect(
      within(drawer).getByRole('button', { name: /Compila da descrizione \(AI\)/i })
    ).toBeInTheDocument();
  });

  it('mostra checklist cliccabile Art. 23 in caso incompleto e nasconde Raccolta dati in sidebar solo sul 2027', () => {
    setupCantello2027State(false);
    // Rende incompleto EQ (non ancora confermato sugli atti)
    currentMockState.fundData.fondoElevateQualificazioniData = {};
    if (currentMockState.fundData.annualData.quadroRisorse2027?.evidence) {
      currentMockState.fundData.annualData.quadroRisorse2027.evidence.eq = { confirmed: false };
    }
    currentMockState.calculationResult = calculateFundCompletely(
      normalizeInput(currentMockState.fundData),
      mockNormativeData as NormativeData
    );
    render(<FondoAccessorioDipendentePage />);

    const kpiStrip = screen.getByTestId('fondo-2027-kpi-strip');
    expect(within(kpiStrip).getByText(/Mancano/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('phase-tab-verifica'));
    const checklist = screen.getByTestId('art23-pending-checklist');
    expect(checklist).toHaveTextContent(/Elementi da completare/i);
    expect(within(checklist).getByRole('button', { name: /Elevate Qualificazioni/i })).toBeInTheDocument();

    cleanup();
    currentMockState.complianceChecks = [];
    currentMockState.activeTab = 'fondoDipendenti';
    currentMockState.currentYear = 2027;
    render(<AreaFondoSidebar />);
    expect(screen.queryByTestId('nav-raccolta-dati')).not.toBeInTheDocument();

    cleanup();
    currentMockState.currentYear = 2026;
    render(<AreaFondoSidebar />);
    expect(screen.getByTestId('nav-raccolta-dati')).toBeInTheDocument();
  });
});
