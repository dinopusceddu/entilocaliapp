import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FundLedgerEntry } from '../../domain';
import { createEmptyFundData } from '../../domain/emptyFund';
import { deriveCanonicalFundResult } from '../../logic/calculation/canonicalFundLedger';
import { Constitution2027Sections } from '../Constitution2027Sections';

const boundary = vi.hoisted(() => ({ state: {} as any, dispatch: undefined as any }));
vi.mock('../../contexts/AppContext', () => ({ useAppContext: () => boundary }));
afterEach(() => {
  cleanup();
  boundary.dispatch = undefined;
});

function renderReduction(delta: number, treatment: 'SUBJECT' | 'EXCLUDED', stale = false) {
  const fundData = createEmptyFundData(2027, 'Comune sintetico');
  fundData.annualData.costituzione2027 = {
    reductions: [{
      id: 'cut', target: 'ART37_VAR:resource', amount: 1000, absorbed: 0,
      title: 'Rettifica', act: 'Atto sintetico', reason: 'Rettifica stanziamento',
    }],
  };
  const target: FundLedgerEntry = {
    id: 'ART37_VAR:resource', amount: 6500, source: 'MANUAL', operation: 'ADDITION',
    component: 'VARIABLE', art23Treatment: treatment, status: 'VALID', competenceYear: 2027,
  };
  boundary.state = {
    fundData,
    calculationResult: {
      canonicalFund: deriveCanonicalFundResult([target, {
        ...target, id: 'ART37_CUT:cut', amount: 1000, operation: 'DEDUCTION', status: 'UNDETERMINED',
      }]),
      compliance: {
        art23c2: {
          delta, status: stale ? 'STALE' : 'UNDETERMINED', comparisonReady: false,
          review2027: { limitReady: true },
        },
      },
    },
  };
  render(<Constitution2027Sections />);
}

describe('Margine stimato con una decurtazione pendente', () => {
  it.each([
    [73500, 'SUBJECT', '74.500,00'],
    [-2000, 'SUBJECT', '-1.000,00'],
    [73500, 'EXCLUDED', '73.500,00'],
  ] as const)('proietta il margine da %s con una riduzione %s', (delta, treatment, expected) => {
    renderReduction(delta, treatment);
    expect(screen.getByText('Margine dopo la proposta € ' + expected + '.')).toBeInTheDocument();
  });

  it('omette la proiezione quando il calcolo del limite è obsoleto', () => {
    renderReduction(73500, 'SUBJECT', true);
    expect(screen.queryByText(/Margine dopo la proposta/)).not.toBeInTheDocument();
  });
});

describe('Risorse variabili 2027 e Decurtazioni 2027 separate + riferimenti documentali facoltativi', () => {
  it('separa Decurtazioni 2027 in una scheda distinta e nasconde perimetro e atti dietro flag facoltativi', () => {
    const fundData = createEmptyFundData(2027, 'Comune sintetico');
    fundData.annualData.risorseStabili2027 = {};
    fundData.annualData.costituzione2027 = {
      reductions: [{ id: 'cut-empty', amount: 500, absorbed: 0 }],
    };
    boundary.state = { fundData, calculationResult: undefined };

    render(<Constitution2027Sections />);

    const variabiliCard = document.getElementById('variabili-decurtazioni-2027') as HTMLDetailsElement;
    const decurtazioniCard = document.getElementById('decurtazioni-2027') as HTMLDetailsElement;
    expect(variabiliCard).not.toBeNull();
    expect(decurtazioniCard).not.toBeNull();
    expect(variabiliCard.contains(decurtazioniCard)).toBe(false);

    expect(within(variabiliCard).getByText('Risorse variabili 2027')).toBeInTheDocument();
    expect(within(decurtazioniCard).getByText('Decurtazioni 2027')).toBeInTheDocument();

    // Perimetro nascosto di default e collocato dopo i blocchi variabili
    expect(
      screen.queryByLabelText(/Ricognizione del perimetro 2027 e delle voci assenti/i)
    ).not.toBeInTheDocument();
    const perimeterToggle = within(variabiliCard).getByRole('checkbox', {
      name: /Vuoi introdurre i riferimenti documentali del perimetro 2027\?/i,
    }) as HTMLInputElement;
    const lastStatutoryBlock = document.getElementById('variabile-tipo-gioco')!;
    expect(
      Boolean(
        lastStatutoryBlock.compareDocumentPosition(perimeterToggle) & Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);

    fireEvent.click(perimeterToggle);
    expect(
      within(variabiliCard).getByLabelText(/Ricognizione del perimetro 2027 e delle voci assenti/i)
    ).toBeInTheDocument();

    // Atto della riduzione nascosto dietro flag quando vuoto
    expect(within(decurtazioniCard).queryByLabelText(/Atto della riduzione/i)).not.toBeInTheDocument();
    fireEvent.click(
      within(decurtazioniCard).getByRole('checkbox', {
        name: /Vuoi introdurre il riferimento documentale della riduzione\?/i,
      })
    );
    expect(within(decurtazioniCard).getByLabelText(/Atto della riduzione/i)).toBeInTheDocument();
  });

  it('mostra automaticamente Atto della riduzione quando già valorizzato', () => {
    renderReduction(73500, 'SUBJECT');
    const decurtazioniCard = document.getElementById('decurtazioni-2027') as HTMLDetailsElement;
    expect(within(decurtazioniCard).getByLabelText(/Atto della riduzione/i)).toBeInTheDocument();
  });
});

describe('Deroghe riparto 0,22% MS 2018 e 2021 (art. 23, cc. 8 e 9, CCNL 28.10.2026)', () => {
  function renderStatefulSplits(hasDirigenza: boolean | undefined) {
    const fundData = createEmptyFundData(2027, 'Comune sintetico');
    fundData.annualData.hasDirigenza = hasDirigenza;
    fundData.annualData.risorseStabili2027 = {};
    fundData.annualData.ccnl2024 = { ...fundData.annualData.ccnl2024, monteSalari2021: 1000000 };
    fundData.annualData.ccnlRecovery = { fondoRisorseDecentrate2024: 80000, risorseEQ2024: 20000 };
    fundData.annualData.costituzione2027 = {
      split2021: { amount: 2200 },
    };

    const Wrapper = () => {
      const [fundState, setFundState] = useState(fundData);
      boundary.state = { fundData: fundState, calculationResult: undefined };
      (boundary as any).dispatch = (action: any) => {
        if (action.type === 'UPDATE_ANNUAL_DATA') {
          setFundState(prev => ({
            ...prev,
            annualData: { ...prev.annualData, ...action.payload },
          }));
        }
      };
      return <Constitution2027Sections />;
    };

    render(<Wrapper />);
  }

  it('mostra nota di inapplicabilità senza checkbox per enti con dirigenza', () => {
    renderStatefulSplits(true);
    const split2021 = within(screen.getByTestId('split-2021'));
    expect(
      split2021.getByText(/Ente con dirigenza: si applica il riparto proporzionale ordinario/i)
    ).toBeInTheDocument();
    expect(
      split2021.queryByRole('checkbox', {
        name: /Applica deroga alla ripartizione proporzionale per le EQ/i,
      })
    ).not.toBeInTheDocument();
  });

  it('consente di attivare le deroghe art. 23, cc. 8 e 9 per ente senza dirigenza e mostra i calcoli e gli avvisi', () => {
    renderStatefulSplits(false);
    const split2021 = within(screen.getByTestId('split-2021'));

    const toggleC8 = split2021.getByRole('checkbox', {
      name: /Applica deroga alla ripartizione proporzionale per le EQ/i,
    });
    fireEvent.click(toggleC8);

    const eqInput = split2021.getByLabelText(/Quota destinata alle EQ in deroga \(€\)/i);
    fireEvent.change(eqInput, { target: { value: '2200' } });

    expect(split2021.getByTestId('split-values-2021')).toHaveTextContent(
      /Fondo € 0,00 · EQ € 2\.200,00 · In deroga art\. 23, c\. 8/i
    );
    expect(
      split2021.getByText(/non autorizza a presumere la sottrazione unilaterale dell’intera quota 0,22%/i)
    ).toBeInTheDocument();

    const toggleC9 = split2021.getByRole('checkbox', {
      name: /Applica anche la deroga alla contrattazione integrativa/i,
    });
    fireEvent.click(toggleC9);
    expect(
      split2021.getByText(/L’ente non ha mai stanziato in precedenza risorse/i)
    ).toBeInTheDocument();
    expect(split2021.getByTestId('split-values-2021')).toHaveTextContent(/In deroga art\. 23, cc\. 8 e 9/i);
  });
});

describe('Maschera disposizioni di legge e sincronizzazione con Distribuzione 2027', () => {
  function renderStatefulResources(initialData?: ReturnType<typeof createEmptyFundData>) {
    const fundData = initialData ?? createEmptyFundData(2027, 'Comune sintetico');
    fundData.annualData.risorseStabili2027 = fundData.annualData.risorseStabili2027 ?? {};
    fundData.annualData.costituzione2027 = fundData.annualData.costituzione2027 ?? {};
    let latestFund = fundData;

    const Wrapper = () => {
      const [fundState, setFundState] = useState(fundData);
      boundary.state = { fundData: fundState, calculationResult: undefined };
      (boundary as any).dispatch = (action: any) => {
        if (action.type === 'UPDATE_ANNUAL_DATA') {
          setFundState(prev => {
            const next = { ...prev, annualData: { ...prev.annualData, ...action.payload } };
            latestFund = next;
            return next;
          });
        }
      };
      return <Constitution2027Sections />;
    };

    render(<Wrapper />);
    return () => latestFund;
  }

  it('blocca la conferma dei rimborsi messi incompleti anche dopo la riapertura di una vecchia bozza', () => {
    const fund = createEmptyFundData(2027, 'Comune di Valchiara');
    fund.metadata = { snapshotStatus: 'OPEN' };
    fund.annualData.costituzione2027 = { resources: [{
      id: 'messi-valchiara', kind: 'messi', title: 'Rimborsi notifiche messi', amount: 300,
      amountStatus: 'allocated', confirmed: true,
    }] };
    const current = renderStatefulResources(fund);
    const card = within(screen.getByTestId('variable-resource-messi'));
    expect(card.getByText(/Incompleta · esclusa dal totale/)).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Conferma risorsa', hidden: true })).toBeDisabled();
    fireEvent.change(card.getByLabelText('Destinatari e vincolo di destinazione'), { target: { value: 'Messi notificatori' } });
    expect(card.getByRole('button', { name: 'Conferma risorsa', hidden: true })).toBeDisabled();
    fireEvent.change(card.getByLabelText('Periodo finanziato'), { target: { value: '2027' } });
    const confirm = card.getByRole('button', { name: 'Conferma risorsa', hidden: true });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(card.getByText('Confermata · inclusa nel totale')).toBeInTheDocument();
    fireEvent.change(card.getByLabelText('Periodo finanziato'), { target: { value: '   ' } });
    expect(current().annualData.costituzione2027?.resources?.[0].confirmed).toBe(false);
    expect(card.getByText(/Incompleta · esclusa dal totale/)).toBeInTheDocument();
  });

  it('mantiene libero il testo descrittivo e segnala l’importo precedente fino alla riconferma', () => {
    const fund = createEmptyFundData(2027, 'Valchiara');
    fund.metadata = { snapshotStatus: 'OPEN' };
    fund.annualData.costituzione2027 = { resources: [{
      id: 'a', kind: 'a', title: 'Risorsa per la performance', amount: 2500,
      amountStatus: 'allocated', confirmed: true,
    }] };
    const current = renderStatefulResources(fund);
    const card = within(screen.getByTestId('variable-resource-a'));
    const destination = card.getByLabelText('Destinatari o descrizione della destinazione');
    const restriction = card.getByLabelText('Applica un vincolo di destinazione');
    expect(restriction).not.toBeChecked();
    fireEvent.input(destination, { target: { value: 'Personale dipendente - performance' } });
    expect(current().annualData.costituzione2027?.resources?.[0]).toMatchObject({
      confirmed: false, destinationRestricted: false, reconfirmationAmount: 2500,
    });
    expect(card.getByText(/Modificata · da riconfermare.*2\.500,00/)).toBeInTheDocument();
    expect(screen.getByText(/2\.500,00 temporaneamente esclusi · da riconfermare/)).toBeInTheDocument();
    fireEvent.click(restriction);
    expect(current().annualData.costituzione2027?.resources?.[0]?.reconfirmationAmount).toBe(2500);
    const confirm = card.getByRole('button', { name: 'Conferma risorsa', hidden: true });
    expect(confirm).toBeEnabled();
    (destination as HTMLInputElement).value = '';
    fireEvent.input(destination);
    expect(confirm).toBeDisabled();
    expect(card.getByText(/Descrivi il vincolo di destinazione prima di confermare la voce/)).toBeInTheDocument();
    fireEvent.click(confirm);
    expect(current().annualData.costituzione2027?.resources?.[0]).toMatchObject({
      confirmed: false, destinationRestricted: true, destination: '',
    });
    fireEvent.input(destination, { target: { value: '   ' } });
    expect(confirm).toBeDisabled();
    fireEvent.input(destination, { target: { value: 'Personale dipendente - performance' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(current().annualData.costituzione2027?.resources?.[0]).toMatchObject({ confirmed: true, destinationRestricted: true });
    expect(card.queryByText(/Modificata · da riconfermare/)).not.toBeInTheDocument();
  });

  it('espone norma contrattuale CCNL 28.10.2026 e regime rispetto al limite art. 23, c. 2 su tutte le sezioni variabili', () => {
    renderStatefulResources();
    const card = document.getElementById('variabili-decurtazioni-2027')!;
    for (const refText of [
      /Art\. 37, comma 4, lett\. a\) e comma 5, CCNL 28\.10\.2026/i,
      /Art\. 37, comma 4, lett\. b\) e comma 5, CCNL 28\.10\.2026/i,
      /Art\. 37, comma 4, lett\. c\) e comma 5, CCNL 28\.10\.2026/i,
      /Art\. 37, comma 4, lett\. d\) e comma 5, CCNL 28\.10\.2026/i,
      /Art\. 37, comma 4, lett\. e\) e comma 5, CCNL 28\.10\.2026/i,
      /Art\. 37, comma 4, lett\. f\), CCNL 28\.10\.2026/i,
      /Art\. 37, comma 6, CCNL 28\.10\.2026 · Art\. 67, c\. 3, lett\. f\)/i,
      /Art\. 37, comma 6, CCNL 28\.10\.2026 · Art\. 67, c\. 3, lett\. g\)/i,
    ]) {
      expect(within(card).getByText(refText)).toBeInTheDocument();
    }
  });

  it('apre la modale con selettore multi-riga ricercabile (37 disposizioni + Altra voce), gestisce regime automatico e condizionato', () => {
    const getFund = renderStatefulResources();
    fireEvent.click(
      screen.getByRole('button', { name: /Aggiungi · Trattamenti previsti e finanziati da disposizioni di legge/i })
    );

    const dialog = screen.getByRole('dialog');
    const listbox = within(dialog).getByRole('listbox', { name: 'Elenco disposizioni di legge' });
    // 37 disposizioni + 1 opzione "Altra voce" = 38 option
    expect(within(listbox).getAllByRole('option')).toHaveLength(38);

    // Voce 8 (VERIFY): Art. 9 c. 6 D.L. 90/2014 -> mostra select precompilato prudenzialmente su SUBJECT + rif. RGS
    fireEvent.click(within(listbox).getByRole('option', { name: /8\. Compensi professionali dell'avvocatura interna in caso di compensazione/i }));
    expect((within(dialog).getByLabelText('Trattamento ai fini del limite') as HTMLSelectElement).value).toBe('SUBJECT');
    expect(within(dialog).getByText(/parere RGS n\. 257831 del 18\.12\.2018/i)).toBeInTheDocument();

    // Voce 14 (CONDITIONAL): Art. 43 Sponsorizzazioni -> mostra select da scegliere + Liguria n. 71/2026 + condizioni eterofinanziamento
    fireEvent.click(within(listbox).getByRole('option', { name: /14\. Risorse derivanti da contratti di sponsorizzazione/i }));
    expect((within(dialog).getByLabelText('Trattamento ai fini del limite') as HTMLSelectElement).value).toBe('');
    expect(within(dialog).getByText(/n\. 71\/2026\/PAR/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/Condizioni generali della Corte dei conti/i)).toBeInTheDocument();

    // Voce 33 (SUBJECT fissa): Art. 208 CdS Polizia Locale -> blocca su Inclusa automaticamente e nasconde il select
    fireEvent.click(within(listbox).getByRole('option', { name: /33\. Proventi del Codice della strada — Incentivi monetari/i }));
    expect(within(dialog).queryByLabelText('Trattamento ai fini del limite')).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Inclusa automaticamente nel limite/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/n\. 373\/2025\/PAR/i)).toBeInTheDocument();

    // Ricerca per parola chiave "IMU" -> filtra mantenendo il testo completo
    fireEvent.change(within(dialog).getByLabelText('Cerca disposizione di legge'), { target: { value: 'IMU' } });
    expect(within(listbox).getAllByRole('option')).toHaveLength(2); // Voce 9 IMU/TARI + Altra voce

    // Svuota ricerca e seleziona Voce 1 (EXCLUDED fissa): Art. 45 D.Lgs. 36/2023 -> nasconde select, imposta EXCLUDED
    fireEvent.change(within(dialog).getByLabelText('Cerca disposizione di legge'), { target: { value: '' } });
    fireEvent.click(within(listbox).getByRole('option', { name: /1\. Incentivi per funzioni tecniche relativi a lavori/i }));
    expect(within(dialog).queryByLabelText('Trattamento ai fini del limite')).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Esclusa automaticamente dal limite/i)).toBeInTheDocument();

    const amountInput = within(dialog).getByLabelText('Importo 2027 (€)');
    fireEvent.change(amountInput, { target: { value: '12500,50' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aggiungi voce' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getFund().annualData.costituzione2027?.resources).toEqual([
      expect.objectContaining({
        kind: 'e',
        statutoryCode: 'art45_dlgs36_2023',
        title: 'Incentivi per funzioni tecniche relativi a lavori, servizi e forniture',
        destination: 'Incentivi per funzioni tecniche relativi a lavori, servizi e forniture',
        reason: 'Art. 45, D.Lgs. 36/2023, come modificato dal D.Lgs. 209/2024 e dal D.L. 73/2025',
        duration: '2027',
        amount: 12500.5,
        amountStatus: 'allocated',
        treatment: 'EXCLUDED',
        confirmed: true,
      }),
    ]);

    // La scheda salvata non mostra un select troncato ma il riquadro leggibile con pulsante di modifica
    const card = screen.getByTestId('variable-resource-e');
    expect(within(card).getByRole('button', { name: 'Cambia disposizione di legge' })).toBeInTheDocument();
    expect(within(card).getByText(/Esclusa automaticamente dal limite art\. 23, c\. 2/i)).toBeInTheDocument();
  });

  it('supporta Altra voce richiedendo la specifica prima di confermare', () => {
    const getFund = renderStatefulResources();
    fireEvent.click(
      screen.getByRole('button', { name: /Aggiungi · Trattamenti previsti e finanziati da disposizioni di legge/i })
    );

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Altra voce' }));
    fireEvent.change(within(dialog).getByLabelText('Importo 2027 (€)'), { target: { value: '1800' } });

    const submit = within(dialog).getByRole('button', { name: 'Aggiungi voce' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    fireEvent.change(within(dialog).getByLabelText('Specifica della voce / risorsa'), {
      target: { value: 'Fondo speciale regionale protezione civile' },
    });
    fireEvent.change(within(dialog).getByLabelText('Fonte normativa'), {
      target: { value: 'L.R. 12/2026, art. 4' },
    });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);

    expect(getFund().annualData.costituzione2027?.resources).toEqual([
      expect.objectContaining({
        kind: 'e',
        statutoryCode: 'other',
        title: 'Fondo speciale regionale protezione civile',
        reason: 'L.R. 12/2026, art. 4',
        amount: 1800,
      }),
    ]);
  });

  it('sincronizza la modifica dell’importo della voce ex lett. e) con la riga corrispondente in riparto2027', () => {
    const fundData = createEmptyFundData(2027, 'Comune sintetico');
    fundData.annualData.risorseStabili2027 = {};
    fundData.annualData.costituzione2027 = {
      resources: [
        {
          id: 'stat-1',
          kind: 'e',
          statutoryCode: 'art1c1091_l145_2018',
          title: "Incentivi per il recupero dell'evasione IMU e TARI",
          destination: "Incentivi per il recupero dell'evasione IMU e TARI",
          reason: 'Art. 1, comma 1091, L. 145/2018',
          duration: '2027',
          amount: 4000,
          amountStatus: 'allocated',
          treatment: 'EXCLUDED',
          confirmed: true,
        },
      ],
    };
    fundData.annualData.riparto2027 = {
      rows: [
        {
          id: 'vincolo:ART37_VAR:stat-1',
          institute: 'statutory',
          source: 'ART37_VAR:stat-1',
          proposed: 4000,
        },
      ],
    };

    const getFund = renderStatefulResources(fundData);
    const card = screen.getByTestId('variable-resource-e');
    const amountInput = within(card).getByLabelText(/^Importo 2027/);
    fireEvent.change(amountInput, { target: { value: '5500' } });

    expect(getFund().annualData.costituzione2027?.resources?.[0].amount).toBe(5500);
    expect(getFund().annualData.riparto2027?.rows?.[0].proposed).toBe(5500);
  });
});

describe('Maschera Decurtazioni 2027 inline (fattispecie D.01-D.15 senza campi superflui)', () => {
  function renderStatefulReductions() {
    const fundData = createEmptyFundData(2027, 'Comune sintetico');
    fundData.annualData.risorseStabili2027 = {};
    fundData.annualData.costituzione2027 = {};
    let latestFund = fundData;

    const stableEntry: FundLedgerEntry = {
      id: 'ART37_BASE',
      amount: 100000,
      source: 'MANUAL',
      operation: 'ADDITION',
      component: 'STABLE',
      art23Treatment: 'SUBJECT',
      status: 'VALID',
      competenceYear: 2027,
      provenance: { description: 'Base stabile 2026' },
    };
    const varEntry: FundLedgerEntry = {
      id: 'ART37_VAR:v1',
      amount: 6000,
      source: 'MANUAL',
      operation: 'ADDITION',
      component: 'VARIABLE',
      art23Treatment: 'SUBJECT',
      status: 'VALID',
      competenceYear: 2027,
      provenance: { description: 'Stanziamento autonomo bilancio' },
    };

    const Wrapper = () => {
      const [fundState, setFundState] = useState(fundData);
      boundary.state = {
        fundData: fundState,
        calculationResult: {
          canonicalFund: deriveCanonicalFundResult([stableEntry, varEntry]),
          compliance: {
            art23c2: { delta: 10000, status: 'VALID', comparisonReady: true, review2027: { limitReady: true } },
          },
        },
      };
      (boundary as any).dispatch = (action: any) => {
        if (action.type === 'UPDATE_ANNUAL_DATA') {
          setFundState(prev => {
            const next = { ...prev, annualData: { ...prev.annualData, ...action.payload } };
            latestFund = next;
            return next;
          });
        }
      };
      return <Constitution2027Sections />;
    };

    render(<Wrapper />);
    return () => latestFund;
  }

  it('integra il selettore inline in Decurtazioni 2027 senza modale, chiede solo i campi utili su D.03 (senza Risorsa interessata), D.09, D.15, D.01 e consente la modifica inline', () => {
    const getFund = renderStatefulReductions();
    const decurtazioniCard = document.getElementById('decurtazioni-2027')!;
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const panel = within(decurtazioniCard).getByTestId('fund-reduction-panel');
    expect(within(panel).getByRole('tab', { name: /Decurtazioni e trasferimenti 2027 \(10\)/i })).toBeInTheDocument();
    expect(within(panel).getByRole('tab', { name: /Storiche o gestite in altra scheda \(5\)/i })).toBeInTheDocument();

    const listbox = within(panel).getByRole('listbox', { name: 'Tipologia di decurtazione' });
    expect(within(listbox).getAllByRole('option')).toHaveLength(10);

    // D.09: Piano di recupero -> mostra Risorsa interessata, Quota di recupero 2027 (€) e Anno di conclusione, senza Titolo libero
    fireEvent.click(within(listbox).getByRole('option', { name: /D\.09 · Decurtazione per recupero/i }));
    expect(within(panel).getByLabelText('Risorsa interessata')).toBeInTheDocument();
    expect(within(panel).getByLabelText('Quota di recupero 2027 (€)')).toBeInTheDocument();
    expect(within(panel).getByLabelText('Anno di conclusione')).toBeInTheDocument();
    expect(within(panel).queryByLabelText('Titolo giuridico / descrizione')).not.toBeInTheDocument();

    // D.15: Altre decurtazioni -> chiede Titolo giuridico / descrizione (campo singolo) e Risorsa interessata
    fireEvent.click(within(listbox).getByRole('option', { name: /D\.15 · Altre decurtazioni/i }));
    expect(within(panel).getByLabelText('Risorsa interessata')).toBeInTheDocument();
    expect(within(panel).getByLabelText('Titolo giuridico / descrizione')).toBeInTheDocument();

    // Tab Storiche: D.01 -> mostra avviso anti-doppia sottrazione e Quota già assorbita
    fireEvent.click(within(panel).getByRole('tab', { name: /Storiche o gestite in altra scheda/i }));
    expect(within(listbox).getAllByRole('option')).toHaveLength(5);
    fireEvent.click(within(listbox).getByRole('option', { name: /D\.01 · Decurtazione permanente/i }));
    expect(within(panel).getByText(/già incorporate nella parte stabile 2026 consolidata/i)).toBeInTheDocument();
    expect(within(panel).getByLabelText('Quota già assorbita nel consolidato 2026 (€)')).toBeInTheDocument();

    // Torna alle operative e seleziona D.03 (Rispetto del limite 2016): NON mostra Risorsa interessata né campi superflui
    fireEvent.click(within(panel).getByRole('tab', { name: /Decurtazioni e trasferimenti 2027/i }));
    fireEvent.click(within(listbox).getByRole('option', { name: /D\.03 · Decurtazione per rispetto del limite/i }));
    expect(within(panel).getByText(/RGS F00P · Risorse soggette al tetto art\. 23, c\. 2/i)).toBeInTheDocument();
    expect(within(panel).queryByLabelText('Risorsa interessata')).not.toBeInTheDocument();
    expect(within(panel).queryByLabelText('Titolo giuridico / descrizione')).not.toBeInTheDocument();
    expect(within(panel).queryByLabelText('Quota già assorbita nel consolidato 2026 (€)')).not.toBeInTheDocument();

    fireEvent.change(within(panel).getByLabelText('Importo della decurtazione (€)'), { target: { value: '1000' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Aggiungi decurtazione' }));

    expect(getFund().annualData.costituzione2027?.reductions).toEqual([
      expect.objectContaining({
        code: 'D.03',
        target: undefined,
        amount: 1000,
        absorbed: 0,
        title: 'Decurtazione per rispetto del limite del trattamento accessorio',
        reason: 'Art. 23, comma 2, D.Lgs. 75/2017',
        confirmed: true,
      }),
    ]);

    const savedCard = within(decurtazioniCard).getByTestId('fund-reduction');
    expect(within(savedCard).getByText(/Risorse soggette al tetto art\. 23, c\. 2 \(RGS F00P\)/i)).toBeInTheDocument();
    expect(within(decurtazioniCard).getByText(/Cosa non va inserito tra le decurtazioni/i)).toBeInTheDocument();

    // Modifica inline della voce salvata
    fireEvent.click(within(savedCard).getByRole('button', { name: 'Modifica' }));
    expect(within(panel).queryByLabelText('Risorsa interessata')).not.toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText('Importo della decurtazione (€)'), { target: { value: '1500' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Salva modifica' }));

    expect(getFund().annualData.costituzione2027?.reductions).toEqual([
      expect.objectContaining({
        code: 'D.03',
        target: undefined,
        amount: 1500,
        confirmed: true,
      }),
    ]);
  });

  it('integra la conferma del Fondo dipendenti dentro Prospetto di costituzione 2027 mantenendo #risorse2027-dipendente e i riferimenti facoltativi', () => {
    const fundData = createEmptyFundData(2027, 'Comune sintetico');
    fundData.metadata = { snapshotStatus: 'OPEN' };
    const dispatch = vi.fn();
    boundary.state = { fundData, calculationResult: undefined };
    boundary.dispatch = dispatch;

    render(<Constitution2027Sections />);

    const prospetto = document.getElementById('prospetto-costituzione-2027') as HTMLDetailsElement;
    const conferma = document.getElementById('risorse2027-dipendente');
    expect(prospetto).not.toBeNull();
    expect(conferma).not.toBeNull();
    expect(prospetto.contains(conferma)).toBe(true);
    expect(
      within(conferma!).getByRole('heading', {
        name: /Conferma del Fondo dipendenti per la verifica del limite art\. 23, c\. 2/i,
      })
    ).toBeInTheDocument();
    expect(within(conferma!).getByText('Da confermare')).toBeInTheDocument();

    // Riferimenti documentali nascosti finché non si spunta il flag facoltativo
    expect(within(conferma!).queryByLabelText(/Atto e riferimento · Fondo dipendenti/i)).not.toBeInTheDocument();
    fireEvent.click(
      within(conferma!).getByRole('checkbox', {
        name: /Vuoi introdurre i riferimenti documentali e note del Fondo dipendenti\?/i,
      })
    );
    expect(within(conferma!).getByLabelText(/Atto e riferimento · Fondo dipendenti/i)).toBeInTheDocument();

    fireEvent.click(
      within(conferma!).getByRole('checkbox', {
        name: /Ho verificato sugli atti le quote indicate, compresi gli eventuali zeri/i,
      })
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: 'UPDATE_ANNUAL_DATA',
      payload: {
        quadroRisorse2027: {
          evidence: {
            dipendente: { confirmed: true },
          },
        },
      },
    });

    fireEvent.click(
      within(conferma!).getByRole('checkbox', {
        name: /Importi previsionali, da verificare a consuntivo/i,
      })
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: 'UPDATE_ANNUAL_DATA',
      payload: {
        quadroRisorse2027: {
          evidence: {
            dipendente: { forecast: true },
          },
        },
      },
    });
  });

  it('mostra in Decurtazioni 2027 la card automatica generata dal Fondo EQ, aggiorna i totali e segnala D.08 contro la doppia sottrazione', () => {
    const fundData = createEmptyFundData(2027, 'Comune sintetico');
    fundData.metadata = { snapshotStatus: 'OPEN' };
    fundData.annualData.costituzione2027 = {};
    fundData.fondoElevateQualificazioniData.ris_incrementoConRiduzioneFondoDipendenti = 10000;
    boundary.state = { fundData, calculationResult: undefined };
    boundary.dispatch = vi.fn();

    render(<Constitution2027Sections />);

    const decurtazioniCard = document.getElementById('decurtazioni-2027')!;
    const autoCard = within(decurtazioniCard).getByTestId('auto-eq-reduction-card');
    expect(autoCard).toHaveTextContent('D.08 · Decurtazione per incremento delle risorse destinate alle EQ');
    expect(autoCard).toHaveTextContent('Automatica da Fondo EQ');
    expect(autoCard).toHaveTextContent('€ -10.000,00');
    expect(within(autoCard).getByRole('button', { name: 'Modifica in Fondo EQ' })).toBeInTheDocument();

    // Totali riepilogativi di Decurtazioni 2027 includono la riduzione automatica EQ nella parte stabile
    expect(within(decurtazioniCard).getByText(/Parte stabile:/i).parentElement).toHaveTextContent('€ -10.000,00');
    expect(within(decurtazioniCard).getByText(/Totale decurtazioni:/i).parentElement).toHaveTextContent('€ -10.000,00');

    // Nel selettore D.08 è nella tab "Storiche o gestite in altra scheda (5)" e mostra l'alert anti-duplicazione
    const panel = within(decurtazioniCard).getByTestId('fund-reduction-panel');
    fireEvent.click(within(panel).getByRole('tab', { name: /Storiche o gestite in altra scheda \(5\)/i }));
    const listbox = within(panel).getByRole('listbox', { name: 'Tipologia di decurtazione' });
    fireEvent.click(within(listbox).getByRole('option', { name: /D\.08 · Decurtazione per incremento delle risorse destinate alle EQ/i }));
    expect(within(panel).getByTestId('panel-d08-duplication-alert')).toHaveTextContent('10.000,00');
  });
});


describe('Rettifica di un atto di costituzione già registrato', () => {
  it('allows complete input before save then keeps the previous act in a justified revision', async () => {
    const initial = createEmptyFundData(2027, 'Comune sintetico');
    initial.metadata = { ...initial.metadata, snapshotStatus: 'OPEN' };
    initial.annualData.costituzione2027 = { adoption: 'adopted', enactedTotal: 100000 };
    initial.annualData.documentMetadata = { numeroDetermina: '14', dataDetermina: '2027-04-15' };
    (boundary as any).saveState = vi.fn(async () => ({ success: true }));
    const Wrapper = () => {
      const [fund, setFund] = useState(initial);
      boundary.state = { fundData: fund, calculationResult: undefined, hydratedSnapshotKey: 'test:2027' };
      boundary.dispatch = (action: any) => {
        if (action.type === 'UPDATE_ANNUAL_DATA') setFund(prev => ({ ...prev, annualData: { ...prev.annualData, ...action.payload } }));
      };
      return <Constitution2027Sections sectionMode="prospectus" defaultOpen />;
    };
    render(<Wrapper />);
    const section = document.getElementById('atto-costituzione-2027')!;
    fireEvent.click(within(section).getByText('Modifica i dati della determina'));
    fireEvent.click(within(section).getByText(/Aggiungi riferimento documentale.*Estremi dell/));
    const input = within(section).getByLabelText(/Estremi dell’atto di costituzione/);
    fireEvent.change(input, { target: { value: 'D' } });
    expect(input).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'Determina 14/2027' } });
    fireEvent.change(within(section).getByLabelText('Motivazione della rettifica'), { target: { value: 'Riduzione stanziamento' } });
    expect(within(section).getByText('Avvia rettifica')).toBeDisabled();
    fireEvent.click(within(section).getByText('Salva prospetto di costituzione'));
    await waitFor(() => expect(within(section).getByText(/Atto registrato: Determina 14/)).toBeInTheDocument());
    expect(within(section).getByLabelText('Stato dell’atto')).toBeDisabled();
    fireEvent.change(within(section).getByLabelText('Motivazione della rettifica'), { target: { value: 'Riduzione stanziamento' } });
    fireEvent.click(within(section).getByText('Avvia rettifica'));
    expect(within(section).getByLabelText('Stato dell’atto')).toHaveValue('draft');
    expect(boundary.state.fundData.annualData.costituzione2027.revisionHistory[0]).toMatchObject({
      act: 'Determina 14/2027', total: 100000, reason: 'Riduzione stanziamento', numeroDetermina: '14', dataDetermina: '2027-04-15',
    });
    expect(boundary.state.fundData.annualData.documentMetadata.numeroDetermina).toBeUndefined();
    expect(within(section).getByText(/Rettifica avviata il/)).toBeInTheDocument();
  });
});
