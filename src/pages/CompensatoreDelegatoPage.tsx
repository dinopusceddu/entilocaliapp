import React, { useMemo, useState } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import {
  validateMonetaryData,
  validateMonetaryOutputTree,
  MonetaryBoundaryError,
} from '../domain/monetaryBoundary';
import { MonetaryDraftIssuesContext } from '../components/shared/MonetaryInput';
import { CompensatoreInputForm } from '../components/compensatore/CompensatoreInputForm';
import { CompensatoreRiepilogo } from '../components/compensatore/CompensatoreRiepilogo';
import { calcolaCompensatore } from '../logic/compensiCalculations';
import { Button } from '../components/shared/Button';
import { useAppContext } from '../contexts/AppContext';
import {
  InputCompensatore,
  RisultatoCompensatore,
  AreaCCNL,
  FaseContrattuale,
  TipoOrario,
  TipoStraordinario,
  TipoTurno,
  ModalitaRecuperoStraordinario,
  SezioneSpeciale,
} from '../types/compensiTypes';

const INPUT_INIZIALE: InputCompensatore = {
  annoRiferimento: 2027,
  meseRiferimento: 1,
  faseContrattuale: FaseContrattuale.DAL_GEN_2027,
  area: AreaCCNL.ISTRUTTORE,
  posizioneEconomica: 'C1',
  sezioneSpeciale: SezioneSpeciale.NESSUNA,
  numeroDifferenziali: 0,
  tipoOrario: TipoOrario.ORE_36,
  orePerStraordinario: {
    [TipoStraordinario.DIURNO]: undefined,
    [TipoStraordinario.NOTTURNO]: undefined,
    [TipoStraordinario.FESTIVO]: undefined,
    [TipoStraordinario.FESTIVO_NOTTURNO]: undefined,
  },
  modalitaRecuperoStraordinario: ModalitaRecuperoStraordinario.PAGAMENTO,
  oreRiposoSettimanale: undefined,
  orePerTurno: {
    [TipoTurno.DIURNO]: undefined,
    [TipoTurno.NOTTURNO]: undefined,
    [TipoTurno.FESTIVO]: undefined,
    [TipoTurno.FESTIVO_NOTTURNO]: undefined,
    [TipoTurno.FESTIVO_INFRASETTIMANALE]: undefined,
  },
};

const euro = (n: number) => `€ ${n.toFixed(2).replace('.', ',')}`;

function scaricaCsv(risultato: RisultatoCompensatore) {
  const header = 'Voce;Rif. Normativo;Ore;Valore Orario (€);Maggiorazione;Totale Liquidato (€)\n';
  const allRighe = [
    ...risultato.righeStrordinario,
    ...risultato.righeRiposoSettimanale,
    ...risultato.righeSupplementare,
    ...risultato.righeTurni,
  ];
  const rows = allRighe
    .map(
      (r) =>
        `"${r.voce}";"${r.riferimentoNormativo}";${r.ore.toFixed(1)};${r.valoreOrario.toFixed(2)};${(r.maggiorazionePercentuale * 100).toFixed(0)}%;${r.totale.toFixed(2)}`
    )
    .join('\n');
  const bancaLine =
    risultato.totaleAccantonatoBancaOre > 0
      ? `\n"ACCANTONATO BANCA ORE";"${risultato.oreAccantonateBancaOre.toFixed(1)} ore";"";"";"";"${risultato.totaleAccantonatoBancaOre.toFixed(2)}"`
      : '';
  const footer = `\n"TOTALE DA LIQUIDARE";"";"";"";"";"${risultato.totaleComplessivo.toFixed(2)}"\n`;

  const blob = new Blob(['\uFEFF' + header + rows + bancaLine + footer], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `straordinari_2027_${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function buildSummaryText(input: InputCompensatore, risultato: RisultatoCompensatore): string {
  const faseLabel =
    input.faseContrattuale === FaseContrattuale.DAL_LUG_2027
      ? 'Dal 1° luglio 2027'
      : 'Gennaio – Giugno 2027';
  const allRighe = [
    ...risultato.righeStrordinario,
    ...risultato.righeRiposoSettimanale,
    ...risultato.righeSupplementare,
    ...risultato.righeTurni,
  ];
  const lines = [
    `Calcolo Compensi 2027 (CCNL 28.10.2026) — ${faseLabel}`,
    `Profilo: ${input.posizioneEconomica} · RBO ${euro(risultato.retribuzioniBase.rbo)}/h · RB Art.26 ${euro(risultato.retribuzioniBase.rbArt26)}/h · RT ${euro(risultato.retribuzioniBase.rt)}/h · ROG ${euro(risultato.retribuzioniBase.rog)}/h`,
    '',
    ...allRighe.map(
      (r) =>
        `- ${r.voce}: ${r.ore.toFixed(1)}h × base ${euro(r.valoreOrario)} (+${(r.maggiorazionePercentuale * 100).toFixed(0)}%) = ${euro(r.totale)}`
    ),
  ];
  if (risultato.totaleAccantonatoBancaOre > 0) {
    lines.push(
      `- Accantonato Banca Ore: ${risultato.oreAccantonateBancaOre.toFixed(1)}h (valore teorico ${euro(risultato.totaleAccantonatoBancaOre)})`
    );
  }
  lines.push('', `Totale lordo da liquidare: ${euro(risultato.totaleComplessivo)}`);
  return lines.join('\n');
}

export const CompensatoreDelegatoPage: React.FC = () => {
  const { dispatch } = useAppContext();
  const monetaryDraftIssues = React.useContext(MonetaryDraftIssuesContext);
  const [input, setInput] = useState<InputCompensatore>(INPUT_INIZIALE);

  const { risultato, errore } = useMemo<{
    risultato: RisultatoCompensatore | null;
    errore: string | null;
  }>(() => {
    try {
      if (monetaryDraftIssues.length) {
        throw new MonetaryBoundaryError(monetaryDraftIssues);
      }
      const issues = validateMonetaryData(input, 'compensatore');
      if (issues.length) {
        throw new MonetaryBoundaryError(issues);
      }
      if (!input.posizioneEconomica) {
        return {
          risultato: null,
          errore: 'Seleziona la posizione economica per visualizzare il calcolo.',
        };
      }
      const res = calcolaCompensatore(input);
      const outputIssues = validateMonetaryOutputTree(res);
      if (outputIssues.length) {
        throw new MonetaryBoundaryError(outputIssues);
      }
      if (res.retribuzioniBase.stipendioTabellare === 0) {
        return {
          risultato: null,
          errore: 'Posizione economica non compatibile con l’area selezionata.',
        };
      }
      return { risultato: res, errore: null };
    } catch (e) {
      return {
        risultato: null,
        errore:
          e instanceof MonetaryBoundaryError
            ? e.message
            : 'Errore durante il calcolo. Verifica i dati inseriti.',
      };
    }
  }, [input, monetaryDraftIssues]);

  const handleReset = () => {
    setInput(INPUT_INIZIALE);
  };

  const handlePrint = () => {
    document.body.classList.add('printing-compensatore-riepilogo');
    const cleanup = () => {
      document.body.classList.remove('printing-compensatore-riepilogo');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1000);
  };

  const handleCopySummary = async (): Promise<boolean> => {
    if (!risultato || !navigator?.clipboard?.writeText) return false;
    try {
      await navigator.clipboard.writeText(buildSummaryText(input, risultato));
      return true;
    } catch {
      return false;
    }
  };

  return (
    <div className="w-full max-w-[1400px] mx-auto py-6 px-4 space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-5 print:hidden">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] text-[11px] font-semibold uppercase tracking-wider">
                CCNL 28.10.2026 · Solo decorrenza dal 01.01.2027
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Calcolo rapido straordinari, riposo settimanale e turni
            </h1>
            <p className="text-slate-600 mt-1 max-w-2xl text-sm">
              Verifica immediata in tempo reale delle tariffe orarie e dei compensi dal 1° gennaio 2027 (tabellari CCNL 28.10.2026 a regime).
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={handleReset} leftIcon={<RotateCcw className="w-3.5 h-3.5" />}>
            Ripristina dati
          </Button>
        </div>

        {/* Riquadro normativo sintetico */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { art: 'Art. 32 CCNL 16.11.2022', desc: 'Straordinario (+13ª)', dettaglio: 'Su RBO · Banca ore Art. 33' },
            { art: 'Art. 26 CCNL 23.02.2026', desc: 'Riposo settimanale +50%', dettaglio: 'Su RB senza 13ª + 24h riposo' },
            { art: 'Art. 55 CCNL 23.02.2026', desc: 'Lavoro Supplementare PT', dettaglio: 'Su ROG + Comparto Tab. C' },
            { art: 'Art. 25 CCNL 23.02.2026', desc: 'Indennità di Turno', dettaglio: 'Su RT senza 13ª' },
          ].map((item) => (
            <div key={item.art} className="bg-[#F8F9FA] border border-slate-200 rounded-[8px] px-3.5 py-2.5 flex items-center gap-3">
              <div className="w-7 h-7 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] flex items-center justify-center text-xs font-bold shrink-0">
                §
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#C8102E] truncate">{item.art}</p>
                <p className="text-xs font-semibold text-slate-900 truncate">{item.desc}</p>
                <p className="text-[11px] text-slate-500 truncate">{item.dettaglio}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Layout a due colonne */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* Colonna sin: Input */}
        <div className="lg:col-span-2 space-y-4 print:hidden">
          <CompensatoreInputForm input={input} onChange={setInput} />
          {errore && (
            <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] p-4 text-sm text-[#991B1B] flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errore}</span>
            </div>
          )}
        </div>

        {/* Colonna dx: Riepilogo Live */}
        <div id="riepilogo-compensi" className="lg:col-span-3 lg:sticky lg:top-4">
          {risultato ? (
            <CompensatoreRiepilogo
              input={input}
              risultato={risultato}
              onExportPdf={handlePrint}
              onExportCsv={() => scaricaCsv(risultato)}
              onCopySummary={handleCopySummary}
            />
          ) : (
            <div className="min-h-[300px] flex flex-col items-center justify-center text-center p-10 bg-[#F8F9FA] rounded-[8px] border border-dashed border-slate-300">
              <p className="text-base font-semibold text-slate-900 mb-1">Dati incompleti</p>
              <p className="text-sm text-slate-500">
                Correggi o completa l’inquadramento a sinistra per aggiornare il calcolo.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Rimando al modulo avanzato + disclaimer */}
      <div className="space-y-3 print:hidden">
        <div className="bg-[#F8F9FA] border border-slate-200 rounded-[8px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
          <span>
            Ti serve il calcolo degli <strong>arretrati 2025–2026</strong> o la simulazione completa del <strong>cedolino mensile</strong>?
          </span>
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_ACTIVE_TAB', payload: 'simulatoreCcnl20252027' })}
            className="font-semibold text-[#C8102E] hover:text-[#9E0B22] hover:underline"
          >
            Apri Arretrati, Costo Orario e Cedolino 2025-2027 →
          </button>
        </div>

        <div className="bg-[#F8F9FA] border border-slate-200 rounded-[8px] p-4 text-xs text-slate-600">
          <p className="font-semibold text-slate-900 mb-1">Nota informativa</p>
          <p>
            I calcoli applicano esclusivamente le tabelle a regime dal 1° gennaio 2027 del CCNL Funzioni Locali 28.10.2026 e l’incremento dell’indennità di comparto (Tabella C) dal 1° luglio 2027. Per eventuali periodi pregressi 2025–2026 utilizzare l’apposito simulatore.
          </p>
        </div>
      </div>
    </div>
  );
};
