import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createEmptyFundData } from '../../domain/emptyFund';
import {
  Fondo2027DecretoPaSummaryCard,
  Fondo2027EntityInfoCard,
  Fondo2027QuickNavBar,
} from '../Fondo2027QuickNavAndEntityCard';

beforeEach(() => {
  cleanup();
  Element.prototype.scrollIntoView = vi.fn();
});

describe('Fondo2027QuickNavBar, Fondo2027EntityInfoCard e Decreto PA', () => {
  it('apre automaticamente il riquadro bersaglio al clic sulla barra rapida e mostra Decreto PA solo quando idoneo', () => {
    const { rerender } = render(
      <div>
        <Fondo2027QuickNavBar dl25Eligible={true} />
        <details id="quadro-storico-2016">
          <summary>Limite storico 2016</summary>
          <p>Contenuto 2016</p>
        </details>
        <details id="decreto-pa-2027">
          <summary>Decreto PA</summary>
          <p>Contenuto DL 25</p>
        </details>
      </div>
    );

    expect(screen.getByRole('button', { name: 'Decreto PA' })).toBeInTheDocument();

    const histDetails = document.getElementById('quadro-storico-2016') as HTMLDetailsElement;
    expect(histDetails.open).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Limite 2016' }));
    expect(histDetails.open).toBe(true);

    const paDetails = document.getElementById('decreto-pa-2027') as HTMLDetailsElement;
    expect(paDetails.open).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Decreto PA' }));
    expect(paDetails.open).toBe(true);

    // Ente non idoneo al Decreto PA: il pulsante sparisce dalla barra
    rerender(<Fondo2027QuickNavBar dl25Eligible={false} />);
    expect(screen.queryByRole('button', { name: 'Decreto PA' })).not.toBeInTheDocument();
  });

  it('mostra Nome ente, Annualità 2027, Tipologia ente, Presenza di dirigenza e stato Decreto PA', () => {
    const fund = createEmptyFundData(2027);
    const onUpdate = vi.fn();

    render(
      <Fondo2027EntityInfoCard
        entityName="Città di Peschiera Borromeo"
        year={2027}
        annualData={fund.annualData}
        effectiveEntityType="COMUNE"
        dl25Eligible={true}
        disabled={false}
        onUpdateAnnualData={onUpdate}
      />
    );

    expect(screen.getByText('Città di Peschiera Borromeo')).toBeInTheDocument();
    expect(screen.getByText('2027')).toBeInTheDocument();
    expect(screen.getByLabelText(/Tipologia di ente/i)).toHaveValue('COMUNE');
    expect(
      screen.getByText(/Decreto PA \(D\.L\. 25\/2025\) attivo per questa tipologia/i)
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Presenza di dirigenza/i), {
      target: { value: 'true' },
    });
    expect(onUpdate).toHaveBeenCalledWith({ hasDirigenza: true });
  });

  it('renderizza la sintesi Decreto PA (D.L. 25/2025) per Comuni e Province', () => {
    const fund = createEmptyFundData(2027);
    fund.annualData.entityClassification = { entityType: 'PROVINCIA', territorialContext: 'ORDINARY_REGIME' };
    fund.annualData.dl25 = {
      stipendiTabellari2023NonDirigenti: 1_000_000,
      fondoStabile2025Certificato: 400_000,
      budgetEq2025: 30_000,
    };

    render(
      <Fondo2027DecretoPaSummaryCard
        annualData={fund.annualData}
        fad={fund.fondoAccessorioDipendenteData}
      />
    );

    expect(
      screen.getByText(/Verifica incremento Decreto PA \(D\.L\. 25\/2025\)/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Soglia 48% stipendi 2023/i)).toBeInTheDocument();
  });

  it('attiva risorseStabili2027 e apre entrambi i riquadri se istruttoria Decreto PA non è ancora montata', () => {
    const fund = createEmptyFundData(2027);
    fund.annualData.entityClassification = { entityType: 'COMUNE', territorialContext: 'ORDINARY_REGIME' };
    const onActivateSpy = vi.fn();

    const Wrapper: React.FC = () => {
      const [annualData, setAnnualData] = useState(fund.annualData);
      const isActive = annualData.risorseStabili2027 != null;

      return (
        <div>
          <Fondo2027DecretoPaSummaryCard
            annualData={annualData}
            fad={fund.fondoAccessorioDipendenteData}
            disabled={false}
            onActivateStable2027={() => {
              onActivateSpy();
              setAnnualData((prev) => ({
                ...prev,
                risorseStabili2027: prev.risorseStabili2027 ?? {},
              }));
            }}
          />
          <details id="risorse-stabili-2027">
            <summary>Risorse stabili 2027</summary>
            {isActive && (
              <details id="istruttoria-dl25-2027">
                <summary>d) Stanziamento D.L. 25/2025</summary>
                <p>Pannello istruttoria</p>
              </details>
            )}
          </details>
        </div>
      );
    };

    render(<Wrapper />);

    expect(document.getElementById('istruttoria-dl25-2027')).toBeNull();
    const stableDetails = document.getElementById('risorse-stabili-2027') as HTMLDetailsElement;
    expect(stableDetails.open).toBe(false);

    fireEvent.click(
      screen.getByRole('button', { name: /Compila o modifica l’istruttoria Decreto PA/i })
    );

    expect(onActivateSpy).toHaveBeenCalledTimes(1);
    const dl25Details = document.getElementById('istruttoria-dl25-2027') as HTMLDetailsElement;
    expect(dl25Details).not.toBeNull();
    expect(dl25Details.open).toBe(true);
    expect(stableDetails.open).toBe(true);
  });

  it('con pratica chiusa (disabled=true) e istruttoria assente non attiva risorseStabili2027 e apre risorse-stabili-2027', () => {
    const fund = createEmptyFundData(2027);
    fund.annualData.entityClassification = { entityType: 'COMUNE', territorialContext: 'ORDINARY_REGIME' };
    const onActivateSpy = vi.fn();

    render(
      <div>
        <Fondo2027DecretoPaSummaryCard
          annualData={fund.annualData}
          fad={fund.fondoAccessorioDipendenteData}
          disabled={true}
          onActivateStable2027={onActivateSpy}
        />
        <details id="risorse-stabili-2027">
          <summary>Risorse stabili 2027</summary>
        </details>
      </div>
    );

    const stableDetails = document.getElementById('risorse-stabili-2027') as HTMLDetailsElement;
    expect(stableDetails.open).toBe(false);

    fireEvent.click(
      screen.getByRole('button', { name: /Compila o modifica l’istruttoria Decreto PA/i })
    );

    expect(onActivateSpy).not.toHaveBeenCalled();
    expect(stableDetails.open).toBe(true);
  });

  it('mostra Numero abitanti e badge D.L. 19/2026 solo per Comuni fino a 3.000 abitanti', () => {
    const fund = createEmptyFundData(2027);
    fund.annualData.numeroAbitanti = 2500;
    const onUpdate = vi.fn();

    const { rerender } = render(
      <Fondo2027EntityInfoCard
        entityName="Piccolo Comune"
        year={2027}
        annualData={fund.annualData}
        effectiveEntityType="COMUNE"
        dl25Eligible={true}
        disabled={false}
        onUpdateAnnualData={onUpdate}
      />
    );

    const abitInput = screen.getByLabelText(/Numero abitanti/i) as HTMLInputElement;
    expect(abitInput).toHaveValue(2500);
    expect(
      screen.getByText(/Deroga Segretario D\.L\. 19\/2026 \(Comune ≤ 3\.000 ab\.\)/i)
    ).toBeInTheDocument();

    fireEvent.change(abitInput, { target: { value: '2800' } });
    expect(onUpdate).toHaveBeenCalledWith({ numeroAbitanti: 2800 });

    rerender(
      <Fondo2027EntityInfoCard
        entityName="Provincia Test"
        year={2027}
        annualData={fund.annualData}
        effectiveEntityType="PROVINCIA"
        dl25Eligible={true}
        disabled={false}
        onUpdateAnnualData={onUpdate}
      />
    );

    expect(screen.queryByLabelText(/Numero abitanti/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Deroga Segretario D\.L\. 19\/2026/i)
    ).not.toBeInTheDocument();
  });
});
