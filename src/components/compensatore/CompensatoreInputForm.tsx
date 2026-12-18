import React from 'react';
import { Card } from '../shared/Card';
import { Input } from '../shared/Input';
import { Select } from '../shared/Select';
import {
  AreaCCNL,
  FaseContrattuale,
  TipoOrario,
  TipoPartTime,
  TipoStraordinario,
  TipoTurno,
  ModalitaRecuperoStraordinario,
  InputCompensatore,
  SezioneSpeciale,
} from '../../types/compensiTypes';
import {
  STIPENDI_TABELLARI,
  getMaxDifferenzialiPerArea,
} from '../../logic/compensiCalculations';
import { validateMonetaryData, normalizeMonetaryData } from '../../domain/monetaryBoundary';

interface CompensatoreInputFormProps {
  input: InputCompensatore;
  onChange: (updated: InputCompensatore) => void;
}

const OPZIONI_AREA = [
  { value: AreaCCNL.OPERATORE, label: 'Area Operatori (ex A)' },
  { value: AreaCCNL.OPERATORE_ESPERTO, label: 'Area Operatori Esperti (ex B)' },
  { value: AreaCCNL.ISTRUTTORE, label: 'Area Istruttori (ex C)' },
  { value: AreaCCNL.FUNZIONARIO_EQ, label: 'Area Funzionari e EQ (ex D)' },
];

const DEFAULT_POSIZIONE_PER_AREA: Record<AreaCCNL, string> = {
  [AreaCCNL.OPERATORE]: 'A1',
  [AreaCCNL.OPERATORE_ESPERTO]: 'B1',
  [AreaCCNL.ISTRUTTORE]: 'C1',
  [AreaCCNL.FUNZIONARIO_EQ]: 'D1',
};

const OPZIONI_SEZIONE_SPECIALE = [
  { value: SezioneSpeciale.NESSUNA, label: 'Nessuna sezione speciale' },
  { value: SezioneSpeciale.POLIZIA_LOCALE, label: 'Polizia Locale (Art. 96 CCNL 16.11.2022)' },
  { value: SezioneSpeciale.PERSONALE_EDUCATIVO, label: 'Personale Educativo (Art. 92 CCNL 16.11.2022)' },
  { value: SezioneSpeciale.ALBI_ORDINI_PROFESSIONALI, label: 'Iscritti Albi/Ordini (Art. 102 CCNL 16.11.2022)' },
  { value: SezioneSpeciale.SANITARIO_SOCIOSANITARIO, label: 'Profilo Sanitario/Sociale (Art. 106 CCNL 16.11.2022)' },
];

const OPZIONI_ORARIO = [
  { value: TipoOrario.ORE_36, label: '36 ore settimanali' },
  { value: TipoOrario.ORE_35, label: '35 ore settimanali (turni/multiperiodale)' },
  { value: TipoOrario.PART_TIME, label: 'Part-time' },
];

const OPZIONI_TIPO_PARTTIME = [
  { value: TipoPartTime.ORIZZONTALE, label: 'Orizzontale' },
  { value: TipoPartTime.VERTICALE, label: 'Verticale' },
  { value: TipoPartTime.MISTO, label: 'Misto' },
];

const OPZIONI_MODALITA_RECUPERO = [
  { value: ModalitaRecuperoStraordinario.PAGAMENTO, label: 'Pagamento integrale in busta paga' },
  { value: ModalitaRecuperoStraordinario.BANCA_ORE, label: 'Banca delle ore (Art. 33 CCNL 16.11.2022)' },
];

function getPosizioniPerArea(fase: FaseContrattuale, area: AreaCCNL) {
  const tabella = STIPENDI_TABELLARI[fase]?.[area] ?? {};
  return Object.entries(tabella).map(([pos, importo]) => ({
    value: pos,
    label: `${pos} (€ ${importo.toFixed(2).replace('.', ',')})`,
  }));
}

export const CompensatoreInputForm: React.FC<CompensatoreInputFormProps> = ({ input, onChange }) => {
  const update = (partial: Partial<InputCompensatore>) => {
    const next = { ...input, ...partial };
    if (!validateMonetaryData(next, 'compensatore').length) {
      onChange(normalizeMonetaryData(next, 'compensatore'));
    } else {
      onChange(next);
    }
  };

  const handleAreaChange = (newArea: AreaCCNL) => {
    const maxDiff = getMaxDifferenzialiPerArea(newArea);
    update({
      area: newArea,
      posizioneEconomica: DEFAULT_POSIZIONE_PER_AREA[newArea],
      numeroDifferenziali: Math.min(input.numeroDifferenziali, maxDiff),
      indennitaPosizioneEQ: newArea === AreaCCNL.FUNZIONARIO_EQ ? input.indennitaPosizioneEQ : undefined,
    });
  };

  const posizioniDisponibili = getPosizioniPerArea(input.faseContrattuale, input.area);
  const maxDifferenziali = getMaxDifferenzialiPerArea(input.area);

  const hasOpzionaliCompilati =
    input.sezioneSpeciale !== SezioneSpeciale.NESSUNA ||
    (input.ria ?? 0) > 0 ||
    (input.assegnoPersonaleNonRiassorbibile ?? 0) > 0 ||
    (input.assegnoPersonaleRiassorbibile ?? 0) > 0 ||
    (input.area === AreaCCNL.FUNZIONARIO_EQ && (input.indennitaPosizioneEQ ?? 0) > 0) ||
    (input.tipoOrario === TipoOrario.PART_TIME && (input.altriCompensiAccessoriMese ?? 0) > 0);

  return (
    <div className="space-y-4">
      {/* Blocco 1 — Decorrenza 2027 e Inquadramento */}
      <Card title="1. Decorrenza 2027 e Inquadramento" isCollapsible defaultCollapsed={false}>
        {/* Selettore rapido decorrenza 2027 */}
        <div className="mb-4">
          <span className="block text-xs font-medium text-slate-700 mb-2">
            Decorrenza CCNL 28.10.2026 (solo post 01.01.2027)
          </span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Decorrenza 2027">
            <button
              type="button"
              onClick={() => update({ faseContrattuale: FaseContrattuale.DAL_GEN_2027 })}
              className={`px-3 py-2 rounded-[6px] text-xs font-semibold border transition-colors text-center ${
                input.faseContrattuale === FaseContrattuale.DAL_GEN_2027
                  ? 'bg-[#C8102E] text-white border-[#C8102E]'
                  : 'bg-white text-slate-700 border-slate-300 hover:border-[#C8102E]/60'
              }`}
            >
              Gen – Giu 2027
            </button>
            <button
              type="button"
              onClick={() => update({ faseContrattuale: FaseContrattuale.DAL_LUG_2027 })}
              className={`px-3 py-2 rounded-[6px] text-xs font-semibold border transition-colors text-center ${
                input.faseContrattuale === FaseContrattuale.DAL_LUG_2027
                  ? 'bg-[#C8102E] text-white border-[#C8102E]'
                  : 'bg-white text-slate-700 border-slate-300 hover:border-[#C8102E]/60'
              }`}
            >
              Dal 1° Lug 2027
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Tabellari 2027 a regime dal 01.01.2027; dal 01.07.2027 aumenta l’indennità di comparto (rilevante per lavoro supplementare).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          <Select
            label="Area contrattuale"
            id="area"
            options={OPZIONI_AREA}
            value={input.area}
            onChange={(e) => handleAreaChange(e.target.value as AreaCCNL)}
          />
          <Select
            label="Posizione economica (ex PEO)"
            id="posizione"
            options={posizioniDisponibili}
            value={input.posizioneEconomica}
            onChange={(e) => update({ posizioneEconomica: e.target.value })}
          />
          <Input
            label={`N. nuovi differenziali (max ${maxDifferenziali})`}
            type="number"
            id="numDiff"
            value={input.numeroDifferenziali}
            onChange={(e) => {
              const parsed = parseInt(e.target.value, 10);
              const clamped = Number.isNaN(parsed)
                ? 0
                : Math.max(0, Math.min(maxDifferenziali, parsed));
              update({ numeroDifferenziali: clamped });
            }}
            min={0}
            max={maxDifferenziali}
            step={1}
            placeholder="0"
          />
          <Select
            label="Orario di lavoro"
            id="tipoOrario"
            options={OPZIONI_ORARIO}
            value={input.tipoOrario}
            onChange={(e) => update({ tipoOrario: e.target.value as TipoOrario })}
          />
          {input.tipoOrario === TipoOrario.PART_TIME && (
            <>
              <Input
                label="Percentuale part-time (%)"
                type="number"
                id="percPT"
                value={input.percentualePartTime ?? ''}
                onChange={(e) =>
                  update({
                    percentualePartTime:
                      e.target.value === '' ? undefined : parseFloat(e.target.value),
                  })
                }
                min={1}
                max={99}
                step={0.5}
                placeholder="Es. 50"
              />
              <Select
                label="Tipologia part-time (Art. 55)"
                id="tipoPT"
                options={OPZIONI_TIPO_PARTTIME}
                value={input.tipoPartTime ?? TipoPartTime.ORIZZONTALE}
                onChange={(e) => update({ tipoPartTime: e.target.value as TipoPartTime })}
              />
            </>
          )}
        </div>

        {/* Opzioni avanzate richiudibili */}
        <details className="mt-2 rounded-[8px] border border-slate-200 bg-[#F8F9FA] px-3 py-2.5">
          <summary className="cursor-pointer text-xs font-semibold text-slate-700 hover:text-[#C8102E] select-none flex items-center justify-between">
            <span>Voci aggiuntive e sezioni speciali (opzionale)</span>
            {hasOpzionaliCompilati && (
              <span className="px-2 py-0.5 rounded-[6px] bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-semibold">
                Attive
              </span>
            )}
          </summary>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            <Select
              label="Sezione Speciale (differenziali)"
              id="sezioneSpeciale"
              options={OPZIONI_SEZIONE_SPECIALE}
              value={input.sezioneSpeciale}
              onChange={(e) => update({ sezioneSpeciale: e.target.value as SezioneSpeciale })}
              containerClassName="sm:col-span-2"
            />
            <Input
              monetaryPath="ria"
              label="RIA mensile (€)"
              type="number"
              id="ria"
              value={input.ria ?? ''}
              onChange={(e) =>
                update({ ria: e.target.value === '' ? undefined : parseFloat(e.target.value) })
              }
              min={0}
              step={0.01}
              placeholder="0.00"
            />
            <Input
              monetaryPath="assegnoPersonaleNonRiassorbibile"
              label="Assegno Pers. Non Riassorbibile (€)"
              type="number"
              id="apnr"
              value={input.assegnoPersonaleNonRiassorbibile ?? ''}
              onChange={(e) =>
                update({
                  assegnoPersonaleNonRiassorbibile:
                    e.target.value === '' ? undefined : parseFloat(e.target.value),
                })
              }
              min={0}
              step={0.01}
              placeholder="0.00"
            />
            <Input
              monetaryPath="assegnoPersonaleRiassorbibile"
              label="Assegno Pers. Riassorbibile (€)"
              type="number"
              id="apr"
              value={input.assegnoPersonaleRiassorbibile ?? ''}
              onChange={(e) =>
                update({
                  assegnoPersonaleRiassorbibile:
                    e.target.value === '' ? undefined : parseFloat(e.target.value),
                })
              }
              min={0}
              step={0.01}
              placeholder="0.00"
            />
            {input.area === AreaCCNL.FUNZIONARIO_EQ && (
              <Input
                monetaryPath="indennitaPosizioneEQ"
                label="Posizione EQ mensile (€)"
                type="number"
                id="indennitaEQ"
                value={input.indennitaPosizioneEQ ?? ''}
                onChange={(e) =>
                  update({
                    indennitaPosizioneEQ:
                      e.target.value === '' ? undefined : parseFloat(e.target.value),
                  })
                }
                min={0}
                step={0.01}
                placeholder="0.00"
              />
            )}
            {input.tipoOrario === TipoOrario.PART_TIME && (
              <Input
                monetaryPath="altriCompensiAccessoriMese"
                label="Altri compensi accessori mese (€, per ROG)"
                type="number"
                id="altriAccessori"
                value={input.altriCompensiAccessoriMese ?? ''}
                onChange={(e) =>
                  update({
                    altriCompensiAccessoriMese:
                      e.target.value === '' ? undefined : parseFloat(e.target.value),
                  })
                }
                min={0}
                step={0.01}
                containerClassName="sm:col-span-2"
                placeholder="0.00"
              />
            )}
          </div>
        </details>
      </Card>

      {/* Blocco 2 — Straordinario / Supplementare e Riposo settimanale */}
      <Card
        title={
          input.tipoOrario === TipoOrario.PART_TIME
            ? '2. Lavoro Supplementare e Riposo Settimanale'
            : '2. Lavoro Straordinario e Riposo Settimanale'
        }
        isCollapsible
        defaultCollapsed={false}
      >
        {input.tipoOrario !== TipoOrario.PART_TIME ? (
          <div>
            <div className="text-xs text-slate-600 mb-3 bg-[#F8F9FA] border border-slate-200 p-2.5 rounded-[6px]">
              Straordinario (Art. 32 CCNL 16.11.2022): calcolato su <strong>RBO (con rateo 13ª)</strong>. In <strong>Banca delle ore</strong> le maggiorazioni vengono pagate subito e le ore base accantonate.
            </div>
            <Select
              label="Modalità di recupero straordinario"
              id="modalitaRecupero"
              options={OPZIONI_MODALITA_RECUPERO}
              value={input.modalitaRecuperoStraordinario}
              onChange={(e) =>
                update({
                  modalitaRecuperoStraordinario: e.target.value as ModalitaRecuperoStraordinario,
                })
              }
              containerClassName="mb-3"
            />
            <div className="grid grid-cols-2 gap-x-4">
              {(
                [
                  [TipoStraordinario.DIURNO, 'Diurno (+15%)'],
                  [TipoStraordinario.NOTTURNO, 'Notturno (+30%)'],
                  [TipoStraordinario.FESTIVO, 'Festivo (+30%)'],
                  [TipoStraordinario.FESTIVO_NOTTURNO, 'Festivo-Notturno (+50%)'],
                ] as [TipoStraordinario, string][]
              ).map(([tipo, label]) => (
                <Input
                  key={tipo}
                  label={label}
                  type="number"
                  id={`straord-${tipo}`}
                  value={input.orePerStraordinario[tipo] ?? ''}
                  onChange={(e) =>
                    update({
                      orePerStraordinario: {
                        ...input.orePerStraordinario,
                        [tipo]: e.target.value === '' ? undefined : parseFloat(e.target.value),
                      },
                    })
                  }
                  min={0}
                  step={0.5}
                  placeholder="0"
                />
              ))}
            </div>
          </div>
        ) : (
          <div>
            <div className="text-xs text-slate-600 mb-3 bg-[#F8F9FA] border border-slate-200 p-2.5 rounded-[6px]">
              Lavoro supplementare part-time (Art. 55 CCNL 23.02.2026): calcolato su <strong>ROG (inclusa 13ª e comparto)</strong>.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
              <Input
                label="Ore entro il 25% (+15%)"
                type="number"
                id="supplEntro25"
                value={input.oreSupplementariEntro25 ?? ''}
                onChange={(e) =>
                  update({
                    oreSupplementariEntro25:
                      e.target.value === '' ? undefined : parseFloat(e.target.value),
                  })
                }
                min={0}
                step={0.5}
                placeholder="0"
              />
              <Input
                label="Ore oltre il 25% (+25%)"
                type="number"
                id="supplOltre25"
                value={input.oreSupplementariOltre25 ?? ''}
                onChange={(e) =>
                  update({
                    oreSupplementariOltre25:
                      e.target.value === '' ? undefined : parseFloat(e.target.value),
                  })
                }
                min={0}
                step={0.5}
                placeholder="0"
              />
            </div>
          </div>
        )}

        {/* Riposo settimanale lavorato */}
        <div className="mt-2 pt-3 border-t border-slate-200">
          <Input
            label="Ore lavorate in giorno di riposo settimanale (+50%, Art. 26 CCNL 23.02.2026)"
            type="number"
            id="oreRiposoSettimanale"
            value={input.oreRiposoSettimanale ?? ''}
            onChange={(e) =>
              update({
                oreRiposoSettimanale:
                  e.target.value === '' ? undefined : parseFloat(e.target.value),
              })
            }
            min={0}
            step={0.5}
            placeholder="0"
            inputInfo="Calcolato su RB senza 13ª; spetta in aggiunta il riposo compensativo di almeno 24 ore consecutive."
          />
        </div>
      </Card>

      {/* Blocco 3 — Indennità di Turno */}
      <Card
        title="3. Indennità di Turno — Art. 25 CCNL 23.02.2026"
        isCollapsible
        defaultCollapsed={false}
      >
        <div className="text-xs text-slate-600 mb-3 bg-[#F8F9FA] border border-slate-200 p-2.5 rounded-[6px]">
          Maggiorazione oraria calcolata sulla <strong>retribuzione individuale oraria (RT, senza 13ª)</strong>.
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4">
          {(
            [
              [TipoTurno.DIURNO, 'Diurno (+10%)'],
              [TipoTurno.NOTTURNO, 'Notturno (+30%)'],
              [TipoTurno.FESTIVO, 'Festivo (+30%)'],
              [TipoTurno.FESTIVO_NOTTURNO, 'Festivo-Notturno (+50%)'],
              [TipoTurno.FESTIVO_INFRASETTIMANALE, 'Festivo Infras. (+100%)'],
            ] as [TipoTurno, string][]
          ).map(([tipo, label]) => (
            <Input
              key={tipo}
              label={label}
              type="number"
              id={`turno-${tipo}`}
              value={input.orePerTurno[tipo] ?? ''}
              onChange={(e) =>
                update({
                  orePerTurno: {
                    ...input.orePerTurno,
                    [tipo]: e.target.value === '' ? undefined : parseFloat(e.target.value),
                  },
                })
              }
              min={0}
              step={0.5}
              placeholder="0"
            />
          ))}
        </div>
      </Card>
    </div>
  );
};
