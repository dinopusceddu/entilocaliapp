import React, { useState } from 'react';
import { Copy, Check, Printer, Download } from 'lucide-react';
import {
  FaseContrattuale,
  InputCompensatore,
  RigaRiepilogo,
  RisultatoCompensatore,
} from '../../types/compensiTypes';
import { PARAMETRI_CCNL } from '../../logic/compensiCalculations';

interface CompensatoreRiepilogoProps {
  input: InputCompensatore;
  risultato: RisultatoCompensatore;
  onExportPdf: () => void;
  onExportCsv: () => void;
  onCopySummary: () => Promise<boolean> | boolean;
}

const euro = (n: number) => `€ ${n.toFixed(2).replace('.', ',')}`;
const perc = (n: number) => `${(n * 100).toFixed(0)}%`;

const TabellaVoci: React.FC<{ titolo: string; righe: RigaRiepilogo[] }> = ({ titolo, righe }) => {
  if (righe.length === 0) return null;
  const totale = righe.reduce((acc, r) => acc + r.totale, 0);

  return (
    <div className="mb-5">
      <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2 px-1">
        {titolo}
      </h3>
      <div className="overflow-x-auto rounded-[8px] border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-[#F8F9FA] border-b border-slate-200 text-slate-700">
              <th className="px-4 py-2 text-left text-xs font-semibold">Voce</th>
              <th className="px-4 py-2 text-left text-xs font-semibold">Rif. normativo</th>
              <th className="px-4 py-2 text-right text-xs font-semibold">Ore</th>
              <th className="px-4 py-2 text-right text-xs font-semibold">Base/h</th>
              <th className="px-4 py-2 text-right text-xs font-semibold">Magg.</th>
              <th className="px-4 py-2 text-right text-xs font-semibold">Totale</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {righe.map((riga, i) => (
              <tr key={i} className="hover:bg-[#F8F9FA] transition-colors">
                <td className="px-4 py-2.5 font-medium text-slate-900">
                  {riga.voce}
                  {riga.note && (
                    <p className="text-xs text-amber-800 mt-0.5 font-normal">{riga.note}</p>
                  )}
                </td>
                <td className="px-4 py-2.5 text-slate-500 text-xs">{riga.riferimentoNormativo}</td>
                <td className="px-4 py-2.5 text-right fp-tabular">{riga.ore.toFixed(1)}</td>
                <td className="px-4 py-2.5 text-right fp-tabular">{euro(riga.valoreOrario)}</td>
                <td className="px-4 py-2.5 text-right fp-tabular">
                  {perc(riga.maggiorazionePercentuale)}
                </td>
                <td className="px-4 py-2.5 text-right fp-tabular font-semibold text-slate-900">
                  {euro(riga.totale)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-[#F8F9FA] border-t border-slate-200 font-semibold">
              <td className="px-4 py-2.5 text-slate-900" colSpan={5}>
                Subtotale {titolo}
              </td>
              <td className="px-4 py-2.5 text-right fp-tabular font-bold text-[#C8102E]">{euro(totale)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

export const CompensatoreRiepilogo: React.FC<CompensatoreRiepilogoProps> = ({
  input,
  risultato,
  onExportPdf,
  onExportCsv,
  onCopySummary,
}) => {
  const [copied, setCopied] = useState(false);
  const { retribuzioniBase: rb } = risultato;

  const hasRighe =
    risultato.righeStrordinario.length > 0 ||
    risultato.righeRiposoSettimanale.length > 0 ||
    risultato.righeSupplementare.length > 0 ||
    risultato.righeTurni.length > 0;

  const handleCopy = async () => {
    const ok = await onCopySummary();
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div id="compensatore-riepilogo-print-area" className="space-y-5">
      {/* Export buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <span className="text-xs font-medium text-slate-600">
          Decorrenza applicata:{' '}
          <strong className="text-slate-900">
            {input.faseContrattuale === FaseContrattuale.DAL_LUG_2027
              ? 'Dal 1° luglio 2027 (CCNL 28.10.2026 a regime + Tab. C comparto)'
              : '1° gennaio – 30 giugno 2027 (CCNL 28.10.2026 a regime)'}
          </strong>
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[6px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiato' : 'Copia riepilogo'}</span>
          </button>
          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[6px] bg-[#C8102E] text-white hover:bg-[#9E0B22] transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Stampa / PDF</span>
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            disabled={!hasRighe}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[6px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Esporta CSV</span>
          </button>
        </div>
      </div>

      {/* Base retributiva e Tariffe orarie 2027 */}
      <div className="bg-white border border-slate-200 rounded-[8px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2.5 border-b border-slate-200">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Tariffe Orarie CCNL 28.10.2026 — Inquadramento {input.posizioneEconomica}
          </h3>
          <span className="text-xs font-semibold fp-tabular bg-[#F8F9FA] border border-slate-200 text-slate-700 px-2 py-0.5 rounded-[6px]">
            Divisore {rb.divisoreOrario.toFixed(2)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs text-slate-500">Tabellare 2027</p>
            <p className="text-base font-bold text-slate-900 fp-tabular">{euro(rb.stipendioTabellare)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Ex-PEO + Diff.</p>
            <p className="text-base font-bold text-slate-900 fp-tabular">{euro(rb.differenzialiAcquisiti)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Comparto Tab. C</p>
            <p className="text-base font-bold text-slate-900 fp-tabular">{euro(rb.indennitaComparto)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Globale di fatto</p>
            <p className="text-base font-bold text-slate-900 fp-tabular">{euro(rb.retribuzioneGlobaleDiFatto)}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
          <div className="bg-[#F8F9FA] border border-slate-200 rounded-[6px] p-2.5">
            <p className="text-xs text-slate-600">Straord. (RBO + 13ª)</p>
            <p className="text-base font-bold text-[#C8102E] fp-tabular">{euro(rb.rbo)}/h</p>
          </div>
          <div className="bg-[#F8F9FA] border border-slate-200 rounded-[6px] p-2.5">
            <p className="text-xs text-slate-600">Riposo sett. (RB)</p>
            <p className="text-base font-bold text-[#C8102E] fp-tabular">{euro(rb.rbArt26)}/h</p>
          </div>
          <div className="bg-[#F8F9FA] border border-slate-200 rounded-[6px] p-2.5">
            <p className="text-xs text-slate-600">Turni (RT)</p>
            <p className="text-base font-bold text-[#C8102E] fp-tabular">{euro(rb.rt)}/h</p>
          </div>
          <div className="bg-[#F8F9FA] border border-slate-200 rounded-[6px] p-2.5">
            <p className="text-xs text-slate-600">Suppl. PT (ROG)</p>
            <p className="text-base font-bold text-[#C8102E] fp-tabular">{euro(rb.rog)}/h</p>
          </div>
        </div>
      </div>

      {/* Avvisi operativi */}
      {risultato.avvisi.length > 0 && (
        <div className="space-y-2">
          {risultato.avvisi.map((msg, idx) => (
            <div
              key={idx}
              className="bg-amber-50 border border-amber-200 rounded-[6px] px-4 py-3 text-xs text-amber-900"
            >
              ⚠️ {msg}
            </div>
          ))}
        </div>
      )}

      {/* Tabelle voci o stato guida iniziale */}
      {hasRighe ? (
        <>
          <TabellaVoci
            titolo="Straordinario — Art. 32 CCNL 16.11.2022"
            righe={risultato.righeStrordinario}
          />
          <TabellaVoci
            titolo="Riposo settimanale lavorato — Art. 26 CCNL 23.02.2026"
            righe={risultato.righeRiposoSettimanale}
          />
          <TabellaVoci
            titolo="Lavoro Supplementare — Art. 55 CCNL 23.02.2026"
            righe={risultato.righeSupplementare}
          />
          <TabellaVoci
            titolo="Indennità di Turno — Art. 25 CCNL 23.02.2026"
            righe={risultato.righeTurni}
          />
        </>
      ) : (
        <div className="rounded-[8px] border border-dashed border-slate-300 bg-[#F8F9FA] px-6 py-8 text-center">
          <p className="text-sm font-semibold text-slate-900">
            Tariffe orarie pronte. Inserisci le ore nel modulo per vedere subito gli importi.
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Il calcolo si aggiorna in tempo reale al variare di decorrenza, area, posizione, ore e modalità di recupero.
          </p>
        </div>
      )}

      {/* Nota Banca Ore */}
      {risultato.noteBancaOre && (
        <div className="bg-amber-50 border border-amber-200 rounded-[8px] p-4 text-xs text-amber-900">
          <p className="font-semibold mb-1">ℹ️ Banca delle Ore (Art. 33 CCNL 16.11.2022)</p>
          <p>{risultato.noteBancaOre}</p>
        </div>
      )}

      {/* Totale complessivo */}
      <div className="border border-slate-200 border-l-4 border-l-[#C8102E] rounded-[8px] p-5 bg-[#FDF2F4]">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
              Totale Lordo da Liquidare
            </p>
            <p
              data-testid="totale-complessivo-straordinari"
              className="text-3xl font-bold text-[#C8102E] fp-tabular mt-1"
            >
              {euro(risultato.totaleComplessivo)}
            </p>
          </div>
          <div className="text-xs space-y-1 sm:text-right">
            {risultato.totaleStrordinario > 0 && (
              <p>
                <span className="text-slate-600">Straordinario (liquidato):</span>{' '}
                <span className="fp-tabular font-semibold text-slate-900">{euro(risultato.totaleStrordinario)}</span>
              </p>
            )}
            {risultato.totaleAccantonatoBancaOre > 0 && (
              <p className="text-amber-900">
                <span>Accantonato Banca Ore ({risultato.oreAccantonateBancaOre.toFixed(1)}h):</span>{' '}
                <span className="fp-tabular font-semibold">
                  {euro(risultato.totaleAccantonatoBancaOre)}
                </span>
              </p>
            )}
            {risultato.totaleRiposoSettimanale > 0 && (
              <p>
                <span className="text-slate-600">Riposo settimanale (+50%):</span>{' '}
                <span className="fp-tabular font-semibold text-slate-900">
                  {euro(risultato.totaleRiposoSettimanale)}
                </span>
              </p>
            )}
            {risultato.totaleSupplementare > 0 && (
              <p>
                <span className="text-slate-600">Supplementare PT:</span>{' '}
                <span className="fp-tabular font-semibold text-slate-900">
                  {euro(risultato.totaleSupplementare)}
                </span>
              </p>
            )}
            {risultato.totaleTurni > 0 && (
              <p>
                <span className="text-slate-600">Turni:</span>{' '}
                <span className="fp-tabular font-semibold text-slate-900">{euro(risultato.totaleTurni)}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Parametri applicati */}
      <details className="group print:hidden">
        <summary className="cursor-pointer text-xs font-semibold text-slate-600 hover:text-[#C8102E] select-none">
          Parametri contrattuali applicati (CCNL 28.10.2026 / 23.02.2026 / 16.11.2022)
        </summary>
        <div className="mt-2 bg-[#F8F9FA] rounded-[8px] border border-slate-200 p-4 text-xs text-slate-600 grid grid-cols-1 sm:grid-cols-2 gap-2 fp-tabular">
          <div>
            <strong>Divisore 36h / PT</strong>: {PARAMETRI_CCNL.divisoreOrdinario36h} (Art. 73 c.2 CCNL 16.11.2022)
          </div>
          <div>
            <strong>Divisore 35h</strong>: {PARAMETRI_CCNL.divisoreOrdinario35h.toFixed(2)} (Art. 73 c.2 CCNL 16.11.2022)
          </div>
          <div>
            <strong>Straord. diurno / nott. / fest. / fest-nott.</strong>: +15% / +30% / +30% / +50% su RBO
          </div>
          <div>
            <strong>Riposo settimanale</strong>: +{(PARAMETRI_CCNL.riposoSettimanale * 100).toFixed(0)}% su RB senza 13ª (Art. 26 CCNL 23.02.2026)
          </div>
          <div>
            <strong>Supplementare PT</strong>: +15% entro 25% / +25% oltre 25% su ROG (Art. 55 CCNL 23.02.2026)
          </div>
          <div>
            <strong>Turni</strong>: +10% diurno · +30% nott./fest. · +50% fest-nott. · +100% fest. infras. su RT (Art. 25 CCNL 23.02.2026)
          </div>
        </div>
      </details>
    </div>
  );
};
