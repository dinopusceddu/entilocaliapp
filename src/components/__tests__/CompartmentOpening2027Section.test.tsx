import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { FundOpening2027 } from '../../domain/fundOpening2027';
import { CompartmentOpening2027Section } from '../CompartmentOpening2027Section';

beforeEach(() => {
  cleanup();
});

function renderStateful(initial: FundOpening2027) {
  let latest: FundOpening2027 = initial;
  const Wrapper = () => {
    const [draft, setDraft] = useState<FundOpening2027>(initial);
    return (
      <CompartmentOpening2027Section
        draft={draft}
        onChange={(patch) => {
          setDraft((prev) => {
            const next = { ...prev, ...patch };
            latest = next;
            return next;
          });
        }}
      />
    );
  };
  render(<Wrapper />);
  return { getDraft: () => latest };
}

describe('CompartmentOpening2027Section - raccordo 2026–2027 e ARAN ID 37049', () => {
  it('applica il percorso rapido impostando automaticamente included, € 0 di riduzione 2027 e computo figurativo', () => {
    const { getDraft } = renderStateful({ source: 'external', stableAmount: 100000 });

    expect(
      screen.queryByRole('button', { name: /\+ Aggiungi gruppo del personale/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Parte stabile lorda 2026/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Nuova stabile netta \(€\)/i)
    ).not.toBeInTheDocument();

    const actInput = screen.getByLabelText(/Riduzione art\. 60 riportata nell’atto 2026 \(€\)/i);
    fireEvent.change(actInput, { target: { value: '3000' } });

    expect(getDraft().compartment60?.actAmount).toBe(3000);
    expect(getDraft().compartment60?.included).toBe(3000);
    expect(screen.getByTestId('art60-opening-additional')).toHaveTextContent(/€\s*0,00/);
    expect(screen.getByTestId('art60-opening-figurative')).toHaveTextContent(/€\s*3\.000,00/);
  });

  it('consente il ricalcolo puntuale con tempo pieno per Area e righe part-time nativo senza campi ridondanti', () => {
    const { getDraft } = renderStateful({ source: 'external', stableAmount: 100000 });

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Vuoi ricalcolare puntualmente lo scorporo dal personale in servizio al 1° gennaio 2026/i,
      })
    );

    expect(screen.queryByLabelText(/Presenza tra i destinatari/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Tipo di rapporto/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Il prospetto documenta l’intera platea/i)
    ).not.toBeInTheDocument();

    // 1 unità tempo pieno (o PT trasformato) in Istruttori = € 112,80
    fireEvent.change(screen.getByLabelText('Unità tempo pieno · Istruttori'), {
      target: { value: '1' },
    });

    // Riga 1 part-time nativo: Istruttori al 50%, 1 dipendente (= 0,5 unità -> € 56,40)
    fireEvent.click(screen.getByRole('button', { name: /\+ Aggiungi riga part-time nativo/i }));
    const rowsAfterFirst = screen.getAllByTestId('art60-native-pt-row');
    expect(rowsAfterFirst).toHaveLength(1);

    const r1 = within(rowsAfterFirst[0]);
    fireEvent.change(r1.getByLabelText('Area part-time nativo'), {
      target: { value: 'ISTRUTTORE' },
    });
    fireEvent.change(r1.getByLabelText('Percentuale part-time (%)'), {
      target: { value: '50' },
    });
    fireEvent.change(r1.getByLabelText('Numero dipendenti part-time'), {
      target: { value: '1' },
    });

    // Totale Istruttori: 1,5 unità * 112,80 = € 169,20
    expect(screen.getByTestId('art60-opening-analytic')).toHaveTextContent(/€\s*169,20/);

    fireEvent.click(
      screen.getByRole('button', {
        name: /Usa l’importo ricalcolato \(€\s*169,20\) come scorporo 2026/i,
      })
    );
    expect(getDraft().compartment60?.actAmount).toBe(169.2);
    expect(getDraft().compartment60?.included).toBe(169.2);

    // Riga 2 part-time nativo: Funzionari ed EQ all'80%, n. 2 (= 1,6 unità * 127,44 = € 203,904) -> totale € 373,10
    fireEvent.click(screen.getByRole('button', { name: /\+ Aggiungi riga part-time nativo/i }));
    const rowsAfterSecond = screen.getAllByTestId('art60-native-pt-row');
    expect(rowsAfterSecond).toHaveLength(2);

    const r2 = within(rowsAfterSecond[1]);
    fireEvent.change(r2.getByLabelText('Area part-time nativo'), {
      target: { value: 'FUNZIONARIO_EQ' },
    });
    fireEvent.change(r2.getByLabelText('Percentuale part-time (%)'), {
      target: { value: '80' },
    });
    fireEvent.change(r2.getByLabelText('Numero dipendenti part-time'), {
      target: { value: '2' },
    });

    expect(screen.getByTestId('art60-opening-analytic')).toHaveTextContent(/€\s*373,10/);
  });

  it('apre quadratura, rettifica e atto di rettifica solo dopo il clic sui rispettivi flag facoltativi', () => {
    renderStateful({ source: 'external', stableAmount: 100000 });

    expect(screen.queryByLabelText(/Parte stabile lorda 2026/i)).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Vuoi verificare la quadratura con lordo e decurtazioni dell’allegato 2026\?/i,
      })
    );
    expect(screen.getByLabelText(/Parte stabile lorda 2026/i)).toBeInTheDocument();

    expect(screen.queryByLabelText(/Nuova stabile netta \(€\)/i)).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Devi rettificare la Parte stabile certificata 2026 già registrata\?/i,
      })
    );
    expect(screen.getByLabelText(/Nuova stabile netta \(€\)/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Atto della rettifica/i)).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Vuoi introdurre gli estremi dell’atto di rettifica\?/i,
      })
    );
    expect(screen.getByLabelText(/Atto della rettifica/i)).toBeInTheDocument();
  });
});
