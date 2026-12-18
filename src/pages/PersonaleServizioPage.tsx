// pages/PersonaleServizioPage.tsx
import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { Lock } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope, PersonaleServizioDettaglio, TipoMaggiorazione, AreaQualifica } from '../types';
import { Card } from '../components/shared/Card';
import { Input } from '../components/shared/Input';
import { Select } from '../components/shared/Select';
import { Button } from '../components/shared/Button';
import { TEXTS_UI, ALL_AREE_QUALIFICA, ALL_TIPI_MAGGIORAZIONE } from '../constants';
import { useNormativeData } from '../hooks/useNormativeData';

const NESSUNA_PEO_VALUE = ""; // Sentinel value for "Nessuna PEO"

import { formatCurrency } from '../utils/formatters.ts';
import { calculateAbsorbedProgression, calculateAbsorbedIndennitaComparto, calculateTotalDipendentiEquivalenti } from '../logic/accessory.ts';
import { resolvePersonnelUses2027 } from '../logic/distribution/personnelUses2027';
import { calculateAllowance2027 } from '../logic/distribution/uses2027';

const getPeoOptionsForArea = (area?: AreaQualifica, progressionEconomicValues?: any): { value: string; label: string }[] => {
  const baseOptions = [{ value: NESSUNA_PEO_VALUE, label: "Nessuna PEO" }];
  if (!area || !progressionEconomicValues) return baseOptions;
  const peoKeys = Object.keys(progressionEconomicValues[area] || {});
  return [...baseOptions, ...peoKeys.map(p => ({ value: p, label: p }))];
};

const getDifferenzialiOptionsForArea = (area?: AreaQualifica): { value: number; label: string }[] => {
  let maxDifferenziali = 6;
  if (area === AreaQualifica.OPERATORE || area === AreaQualifica.OPERATORE_ESPERTO || area === AreaQualifica.ISTRUTTORE) {
    maxDifferenziali = 5;
  }
  return Array.from({ length: maxDifferenziali + 1 }, (_, i) => ({ value: i, label: i.toString() }));
};

const getMaggiorazioniOptionsForArea = (area?: AreaQualifica): { value: string; label: string }[] => {
  if (!area || area === AreaQualifica.OPERATORE || area === AreaQualifica.OPERATORE_ESPERTO) {
    return ALL_TIPI_MAGGIORAZIONE.filter(m => m.value === TipoMaggiorazione.NESSUNA);
  }
  if (area === AreaQualifica.ISTRUTTORE) {
    return ALL_TIPI_MAGGIORAZIONE.filter(m =>
      m.value === TipoMaggiorazione.NESSUNA ||
      m.value === TipoMaggiorazione.EDUCATORE ||
      m.value === TipoMaggiorazione.POLIZIA_LOCALE ||
      m.value === TipoMaggiorazione.ISCRITTO_ALBI_ORDINI
    );
  }
  if (area === AreaQualifica.FUNZIONARIO_EQ) {
    return ALL_TIPI_MAGGIORAZIONE.filter(m =>
      m.value === TipoMaggiorazione.NESSUNA ||
      m.value === TipoMaggiorazione.ISCRITTO_ALBI_ORDINI
    );
  }
  return ALL_TIPI_MAGGIORAZIONE;
};

export const PersonaleServizioPage: React.FC = () => {
  const { state, dispatch, setScopeAndTab } = useAppContext();
  const { data: normativeData } = useNormativeData();
  const [isConfirmModalOpen, setConfirmModalOpen] = useState(false);
  const [employeeIdToDelete, setEmployeeIdToDelete] = useState<string | null>(null);

  const { dettagli: employees, isManualMode: storedManualMode, manualProgressioni, manualIndennita, manualDipendentiEquivalenti } = state.fundData.personaleServizio;
  const { personaleAnnoRifPerArt23: art23SourceEmployees, annoRiferimento } = state.fundData.annualData;
  const employeeList = employees || [];
  const isClosed = state.fundData?.metadata?.snapshotStatus === 'CLOSED';
  const is2027 = annoRiferimento === 2027;
  const guidedUses = is2027 && !!state.fundData.annualData.costituzione2027;
  const isManualMode = !guidedUses && storedManualMode;
  const personnel2027 = useMemo(() => (guidedUses || is2027) ? resolvePersonnelUses2027(employees) : undefined, [guidedUses, is2027, employees]);

  const handleOpenConfirmModal = useCallback((id: string) => {
    if (isClosed) return;
    setEmployeeIdToDelete(id);
    setConfirmModalOpen(true);
  }, [isClosed]);

  const handleConfirmDelete = useCallback(() => {
    if (isClosed) {
      setConfirmModalOpen(false);
      setEmployeeIdToDelete(null);
      return;
    }
    if (employeeIdToDelete) {
      dispatch({ type: 'REMOVE_PERSONALE_SERVIZIO_DETTAGLIO', payload: { id: employeeIdToDelete } });
    }
    setConfirmModalOpen(false);
    setEmployeeIdToDelete(null);
  }, [dispatch, employeeIdToDelete, isClosed]);

  const handleCancelDelete = useCallback(() => {
    setConfirmModalOpen(false);
    setEmployeeIdToDelete(null);
  }, []);

  const handleSyncFromArt23 = useCallback(() => {
    if (isClosed) return;
    const sourceList = art23SourceEmployees || [];

    if (sourceList.length === 0) {
      alert("Nessun dato del personale trovato nella sezione Art. 23. Inserire i dati lì prima di sincronizzare.");
      return;
    }

    if (employeeList.length > 0 && !window.confirm("Questa operazione sovrascriverà l'elenco corrente con i dati del calcolo Art. 23. Continuare?")) {
      return;
    }

    const newTargetList: PersonaleServizioDettaglio[] = sourceList.map(sourceEmp => {
      const isFullYear = (sourceEmp.cedoliniEmessi === undefined || sourceEmp.cedoliniEmessi >= 12);
      return {
        id: crypto.randomUUID(),
        partTimePercentage: sourceEmp.partTimePercentage,
        fullYearService: isFullYear,
        assunzioneDate: undefined,
        cessazioneDate: undefined,
        livelloPeoStoriche: undefined,
        numeroDifferenziali: 0,
        tipoMaggiorazione: TipoMaggiorazione.NESSUNA,
        areaQualifica: undefined,
      };
    });

    dispatch({ type: 'SET_PERSONALE_SERVIZIO_DETTAGLI', payload: newTargetList });
    alert("Sincronizzazione completata con successo!");
  }, [dispatch, art23SourceEmployees, employeeList, isClosed]);

  const handleUpdateEmployee = useCallback((id: string, field: keyof PersonaleServizioDettaglio, value: any) => {
    if (isClosed) return;
    const changes: Partial<PersonaleServizioDettaglio> = { [field]: value };
    dispatch({ type: 'UPDATE_PERSONALE_SERVIZIO_DETTAGLIO', payload: { id, changes } });
  }, [dispatch, isClosed]);

  const handleAddEmployee = useCallback(() => {
    if (isClosed) return;
    const newEmployee: PersonaleServizioDettaglio = {
      id: crypto.randomUUID(),
      fullYearService: true,
      partTimePercentage: 100,
      numeroDifferenziali: 0,
      tipoMaggiorazione: TipoMaggiorazione.NESSUNA,
      livelloPeoStoriche: undefined,
    };
    dispatch({ type: 'ADD_PERSONALE_SERVIZIO_DETTAGLIO', payload: newEmployee });
  }, [dispatch, isClosed]);

  const handleToggleManualMode = useCallback((enabled: boolean) => {
    if (isClosed) return;
    dispatch({
      type: 'UPDATE_PERSONALE_SERVIZIO_MANUAL_MODE',
      payload: { isManualMode: enabled }
    });
  }, [dispatch, isClosed]);

  const handleUpdateManualField = useCallback((field: 'manualProgressioni' | 'manualIndennita' | 'manualDipendentiEquivalenti', value: string) => {
    if (isClosed) return;
    const numValue = value === '' ? undefined : Number(value);
    dispatch({
      type: 'UPDATE_PERSONALE_SERVIZIO_MANUAL_MODE',
      payload: { isManualMode: true, [field]: numValue }
    });
  }, [dispatch, isClosed]);

  const totalAbsorbedProgression = useMemo(() => {
    if (!normativeData) return 0;
    return calculateAbsorbedProgression(employeeList, annoRiferimento, normativeData as any);
  }, [employeeList, annoRiferimento, normativeData]);

  const totalAbsorbedIndennitaComparto = useMemo(() => {
    if (!normativeData) return 0;
    return calculateAbsorbedIndennitaComparto(employeeList, annoRiferimento, normativeData as any);
  }, [employeeList, annoRiferimento, normativeData]);

  const totalDipendentiEquivalenti = useMemo(() => {
    return calculateTotalDipendentiEquivalenti(employeeList, annoRiferimento);
  }, [employeeList, annoRiferimento]);

  useEffect(() => {
    if (isClosed || guidedUses) return;
    const usedProg = isManualMode ? (manualProgressioni || 0) : totalAbsorbedProgression;
    const usedInd = isManualMode ? (manualIndennita || 0) : totalAbsorbedIndennitaComparto;

    dispatch({
      type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA',
      payload: {
        u_diffProgressioniStoriche: usedProg,
        u_indennitaComparto: usedInd,
      }
    });
  }, [isClosed, guidedUses, isManualMode, manualProgressioni, manualIndennita, totalAbsorbedProgression, totalAbsorbedIndennitaComparto, dispatch]);

  const displayProgression = personnel2027 ? personnel2027.progressionIssues.length ? undefined : personnel2027.progression
    : isManualMode ? (manualProgressioni || 0) : totalAbsorbedProgression;
  const displayIndennita = personnel2027 ? personnel2027.allowanceIssues.length ? undefined : calculateAllowance2027(personnel2027.allowanceCohorts).annual
    : isManualMode ? (manualIndennita || 0) : totalAbsorbedIndennitaComparto;
  const totalAbsorbed = displayProgression == null || displayIndennita == null ? undefined : displayProgression + displayIndennita;

  if (!normativeData) return <div>Caricamento...</div>;

  return (
    <div className="space-y-6 pb-20"> {/* Added padding-bottom to avoid overlap with sticky bar */}
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight fp-tabular">
          Personale in servizio nel {annoRiferimento}
        </h2>
        <p className="text-[13px] text-slate-600 mt-0.5">
          Anagrafica operativa e parametri individuali per progressioni, indennità di comparto e indennità feriale.
        </p>
      </div>

      {isClosed && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-[8px] text-amber-900 text-[13px] font-medium flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" strokeWidth={1.75} />
          <span>Annualità Chiusa (Sola Lettura): I dati del personale in servizio non possono essere modificati.</span>
        </div>
      )}

      {guidedUses ? <Card title="Elenco del personale e calcoli automatici 2027">
        <p className="text-[13.5px] text-slate-700">
          L’elenco alimenta il calcolo automatico 2027 di <strong>differenziali storici e già attribuiti</strong> (tabelle aggiornate del modulo Arretrati e Cedolino),{' '}
          <strong>indennità di comparto</strong> (con incremento dal 1° luglio 2027) e <strong>indennità giornaliera durante le ferie (art. 30, c. 1-bis)</strong>.
          Puoi sempre scegliere in Distribuzione tra calcolo automatico da elenco o inserimento manuale dell’importo.
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-[13.5px] text-slate-800"><input type="checkbox" className="accent-[#C8102E]" checked={!!storedManualMode} disabled={isClosed}
            onChange={event => handleToggleManualMode(event.target.checked)} /> Usa il dato manuale del personale equivalente (FTE)</label>
          <button
            type="button"
            className="text-[13px] font-semibold text-[#C8102E] hover:text-[#9E0B22] underline"
            onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'distribuzioneRisorse')}
          >
            Torna a Distribuzione delle risorse
          </button>
        </div>
        {storedManualMode && <Input label="Personale equivalente 2027 (FTE)" type="number" step="0.01"
          value={manualDipendentiEquivalenti ?? ''} disabled={isClosed} onChange={event => handleUpdateManualField('manualDipendentiEquivalenti', event.target.value)} />}
      </Card>
        : <Card title="Modalità di Inserimento">
        <div className="space-y-4">
          <div className="flex items-center p-3.5 bg-[#F8F9FA] rounded-[8px] border border-slate-200">
            <input
              type="checkbox"
              id="manualModeToggle"
              checked={isManualMode}
              disabled={isClosed}
              onChange={(e) => handleToggleManualMode(e.target.checked)}
              className={`h-4 w-4 accent-[#C8102E] border-slate-300 rounded-[4px] ${isClosed ? 'cursor-not-allowed opacity-60' : ''}`}
            />
            <div className="ml-3">
              <label htmlFor="manualModeToggle" className="text-[13.5px] font-semibold text-slate-900">
                Abilita Inserimento Manuale Risorse
              </label>
              <p className="text-xs text-slate-600">
                Se abilitato, potrai inserire manualmente i totali per indennità e progressioni, sovrascrivendo i calcoli automatici basati sull'elenco dipendenti.
              </p>
            </div>
          </div>

          {isManualMode && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input monetaryPath="manualProgressioni"
                label="Totale Progressioni Economiche Assorbite (€)"
                type="number"
                id="manualProgressioni"
                value={manualProgressioni ?? ''}
                disabled={isClosed}
                onChange={(e) => handleUpdateManualField('manualProgressioni', e.target.value)}
                placeholder="Inserisci totale progressioni..."
              />
              <Input monetaryPath="manualIndennita"
                label="Totale Indennità di Comparto Assorbita (€)"
                type="number"
                id="manualIndennita"
                value={manualIndennita ?? ''}
                disabled={isClosed}
                onChange={(e) => handleUpdateManualField('manualIndennita', e.target.value)}
                placeholder="Inserisci totale indennità..."
              />
              <div className="md:col-span-2 p-3.5 bg-[#F8F9FA] rounded-[8px] border border-slate-200">
                <Input
                  label={`Personale Equivalente Anno ${annoRiferimento} (FTE)`}
                  type="number"
                  id="manualDipendentiEquivalenti"
                  value={manualDipendentiEquivalenti ?? ''}
                  disabled={isClosed}
                  onChange={(e) => handleUpdateManualField('manualDipendentiEquivalenti', e.target.value)}
                  placeholder="Inserisci personale equivalente..."
                  step="0.01"
                />
                <p className="mt-2 text-xs text-slate-600 leading-relaxed fp-tabular">
                  <strong>Nota sul calcolo:</strong> Il personale va calcolato per testa, rapportato al part-time ed al numero di cedolini erogati nell'anno.
                  Esempio: un dipendente part-time al 70% (0,7) che ha lavorato 8 mesi vale: (1 * 0,7) / 12 * 8 = <strong>0,47</strong>.
                </p>
              </div>
            </div>
          )}
        </div>
      </Card>}

      <Card title={`Elenco Personale Dipendente Anno ${annoRiferimento}`} className={isManualMode ? "opacity-60 pointer-events-none" : ""}>
        <div className="flex flex-wrap justify-between items-center gap-4 mb-4 p-3.5 bg-[#F8F9FA] border border-slate-200 rounded-[8px]">
          <p className="text-[13px] text-slate-600 flex-1 min-w-[200px]">
            {isManualMode
              ? "L'elenco dipendenti è disabilitato in modalità manuale."
              : "Gestisci l'elenco dei dipendenti per l'anno di riferimento. Puoi partire sincronizzando i dati dal calcolo Art. 23."
            }
          </p>
          {!isManualMode && (
            <Button variant="secondary" onClick={handleSyncFromArt23} disabled={isClosed}>
              Sincronizza con dati Art. 23
            </Button>
          )}
        </div>

        {employeeList.map((employee, index) => {
          const peoOptions = getPeoOptionsForArea(employee.areaQualifica, normativeData.progression_economic_values);
          const differenzialiOptions = getDifferenzialiOptionsForArea(employee.areaQualifica);
          const maggiorazioniOptions = getMaggiorazioniOptionsForArea(employee.areaQualifica);
          const isMaggiorazioneDisabled = employee.areaQualifica === AreaQualifica.OPERATORE || employee.areaQualifica === AreaQualifica.OPERATORE_ESPERTO;

          return (
            <Card
              key={employee.id}
              title={`Dipendente ${index + 1}`}
              className="mb-4 bg-white"
              isCollapsible
              defaultCollapsed={employeeList.length > 1} // Collapse if more than 1 employee
            >
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-0">
                <Select
                  label="Area/Qualifica"
                  id={`area_qualifica_${employee.id}`}
                  options={ALL_AREE_QUALIFICA}
                  value={employee.areaQualifica ?? ''}
                  onChange={(e) => handleUpdateEmployee(employee.id, 'areaQualifica', e.target.value)}
                  placeholder="Seleziona area..."
                  containerClassName="mb-3"
                  disabled={isClosed}
                />
                <Input
                  label="% Part-Time"
                  type="number"
                  id={`pt_${employee.id}`}
                  value={employee.partTimePercentage ?? ''}
                  onChange={(e) => handleUpdateEmployee(employee.id, 'partTimePercentage', e.target.value)}
                  min="1" max="100" step="0.01" placeholder="100"
                  containerClassName="mb-3"
                  disabled={isClosed}
                />
                <div className="flex items-center col-span-full md:col-span-1 mb-3 mt-2 md:mt-7">
                  <input
                    type="checkbox"
                    id={`fullYear_${employee.id}`}
                    checked={employee.fullYearService}
                    disabled={isClosed}
                    onChange={(e) => handleUpdateEmployee(employee.id, 'fullYearService', e.target.checked)}
                    className={`h-4 w-4 accent-[#C8102E] border-slate-300 rounded-[4px] ${isClosed ? 'cursor-not-allowed opacity-60' : ''}`}
                  />
                  <label htmlFor={`fullYear_${employee.id}`} className="ml-2 text-[13.5px] text-slate-900">
                    In servizio tutto l'anno?
                  </label>
                </div>

                {!employee.fullYearService && (
                  <>
                    <Input
                      label="Data Assunzione"
                      type="date"
                      id={`assunzione_${employee.id}`}
                      value={employee.assunzioneDate ?? ''}
                      onChange={(e) => handleUpdateEmployee(employee.id, 'assunzioneDate', e.target.value)}
                      containerClassName="mb-3"
                      disabled={isClosed}
                    />
                    <Input
                      label="Data Cessazione"
                      type="date"
                      id={`cessazione_${employee.id}`}
                      value={employee.cessazioneDate ?? ''}
                      onChange={(e) => handleUpdateEmployee(employee.id, 'cessazioneDate', e.target.value)}
                      containerClassName="mb-3"
                      disabled={isClosed}
                    />
                  </>
                )}

                <Select
                  label="Livello PEO Storiche"
                  id={`livelloPeo_${employee.id}`}
                  options={peoOptions}
                  value={employee.livelloPeoStoriche ?? NESSUNA_PEO_VALUE}
                  onChange={(e) => handleUpdateEmployee(employee.id, 'livelloPeoStoriche', e.target.value)}
                  placeholder="Seleziona livello..."
                  containerClassName="mb-3 col-span-full sm:col-span-1"
                  disabled={isClosed || !employee.areaQualifica}
                />
                <Select
                  label={guidedUses ? 'Differenziali già attribuiti entro il 2026' : 'Numero Differenziali'}
                  id={`numDiff_${employee.id}`}
                  options={differenzialiOptions}
                  value={employee.numeroDifferenziali ?? '0'}
                  onChange={(e) => handleUpdateEmployee(employee.id, 'numeroDifferenziali', e.target.value)}
                  placeholder="Seleziona n° diff..."
                  containerClassName="mb-3 col-span-full sm:col-span-1"
                  disabled={isClosed || !employee.areaQualifica}
                />
                <Select
                  label="Tipo Maggiorazione Specifiche"
                  id={`maggiorazione_${employee.id}`}
                  options={maggiorazioniOptions}
                  value={employee.tipoMaggiorazione ?? TipoMaggiorazione.NESSUNA}
                  onChange={(e) => handleUpdateEmployee(employee.id, 'tipoMaggiorazione', e.target.value)}
                  placeholder="Seleziona maggiorazione..."
                  containerClassName="mb-3 col-span-full sm:col-span-1"
                  disabled={isClosed || !employee.areaQualifica || isMaggiorazioneDisabled}
                />
              </div>
              {guidedUses && <div className="grid gap-2 text-[13px] text-slate-800 sm:grid-cols-2">
                <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#C8102E]" checked={!!employee.compartmentOutsideFund} disabled={isClosed}
                  onChange={event => handleUpdateEmployee(employee.id, 'compartmentOutsideFund', event.target.checked)} /> Indennità di comparto non a carico del Fondo</label>
                <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#C8102E]" checked={!!employee.progressionOutsideFund} disabled={isClosed}
                  onChange={event => handleUpdateEmployee(employee.id, 'progressionOutsideFund', event.target.checked)} /> Progressioni e differenziali non a carico del Fondo</label>
              </div>}
              {is2027 && (() => {
                const vacPreview = personnel2027?.vacationByEmployee[employee.id];
                return (
                  <div className="mt-4 rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-3.5 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-900">
                      Indennità giornaliera durante le ferie 2027 (Art. 30, c. 1-bis, CCNL 28.10.2026 · O16)
                    </p>
                    <p className="text-xs text-slate-600 fp-tabular">
                      Inserisci la somma 2026 delle tre indennità ammesse (turno + servizio esterno + condizioni di lavoro) e i giorni di ferie 2027. Spetta se il quoziente (÷ 312) è almeno € 3,00/giorno (€ 936,00/anno).
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <Input
                        label="Somma 2026 indennità turno + esterno + condizioni lavoro (€)"
                        type="number"
                        id={`prevAllowances_${employee.id}`}
                        monetaryPath="previousYearAllowancesTotal"
                        step="0.01"
                        min="0"
                        value={employee.previousYearAllowancesTotal ?? ''}
                        onChange={(e) => handleUpdateEmployee(employee.id, 'previousYearAllowancesTotal', e.target.value === '' ? undefined : Number(e.target.value))}
                        placeholder="Es. 1560"
                        containerClassName="mb-0"
                        disabled={isClosed}
                      />
                      <Input
                        label="Giornate di ferie 2027"
                        type="number"
                        id={`vacationDays_${employee.id}`}
                        step="1"
                        min="0"
                        value={employee.vacationDays2027 ?? ''}
                        onChange={(e) => handleUpdateEmployee(employee.id, 'vacationDays2027', e.target.value === '' ? undefined : Number(e.target.value))}
                        placeholder="Es. 28"
                        containerClassName="mb-0"
                        disabled={isClosed}
                      />
                    </div>
                    {vacPreview && (
                      <p className="text-xs text-slate-800 fp-tabular" data-testid={`employee-vacation-preview-${employee.id}`}>
                        Valore giornaliero: <strong>{formatCurrency(vacPreview.dailyAmount)}</strong> ·{' '}
                        <span className={vacPreview.eligible ? 'text-emerald-800 font-semibold' : 'text-amber-900 font-semibold'}>
                          {vacPreview.eligible ? 'Soglia ≥ € 3,00 raggiunta' : 'Soglia € 3,00 non raggiunta (€ 0,00)'}
                        </span>{' '}
                        · Spettanza 2027: <strong>{formatCurrency(vacPreview.amount)}</strong>
                      </p>
                    )}
                  </div>
                );
              })()}
              <div className="mt-4 flex justify-end">
                <Button variant="danger" size="sm" onClick={() => handleOpenConfirmModal(employee.id)} disabled={isClosed}>
                  {TEXTS_UI.remove} Dipendente
                </Button>
              </div>
            </Card>
          );
        })}

        <div className="mt-5">
          <Button variant="primary" onClick={handleAddEmployee} disabled={isClosed}>
            {TEXTS_UI.add} Dipendente
          </Button>
        </div>
      </Card>

      <Card title="Riepilogo Risorse Assorbite" className="mt-6">
        <div className="divide-y divide-slate-100">
          <div className="flex justify-between items-center py-2.5 text-[13.5px]">
            <span className="text-slate-600">Progressioni Economiche Assorbite</span>
            <span className="font-semibold text-slate-900 fp-tabular">{displayProgression == null ? 'Da completare' : formatCurrency(displayProgression)}</span>
          </div>
          <div className="flex justify-between items-center py-2.5 text-[13.5px]">
            <span className="text-slate-600">Indennità di Comparto Assorbita</span>
            <span className="font-semibold text-slate-900 fp-tabular">{displayIndennita == null ? 'Da completare' : formatCurrency(displayIndennita)}</span>
          </div>
          {is2027 && personnel2027 && (
            <div className="flex justify-between items-center py-2.5 text-[13.5px]">
              <span className="text-slate-600 fp-tabular">
                Indennità giornaliera ferie 2027 (O16 · {personnel2027.vacationEligibleCount}/{personnel2027.vacationEvaluatedCount} sopra soglia)
              </span>
              <span className="font-semibold text-slate-900 fp-tabular" data-testid="personnel-vacation-total">
                {formatCurrency(personnel2027.vacationTotal)}
              </span>
            </div>
          )}
          <div className="flex justify-between items-center py-2.5 text-[13.5px]">
            <span className="text-slate-600">Personale Equivalente (FTE) {isManualMode ? "(Manuale)" : "(Calcolato)"}</span>
            <span className="font-semibold text-slate-900 fp-tabular">{storedManualMode ? (manualDipendentiEquivalenti || 0) : totalDipendentiEquivalenti.toFixed(2)}</span>
          </div>
          <div className="flex justify-between items-center pt-3.5 mt-1">
            <span className="font-bold text-slate-900 text-sm">TOTALE RISORSE ASSORBITE</span>
            <span className="text-lg font-bold text-[#C8102E] fp-tabular">{totalAbsorbed == null ? 'Da completare' : formatCurrency(totalAbsorbed)}</span>
          </div>
        </div>
      </Card>

      {isConfirmModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-50 flex justify-center items-center"
          aria-labelledby="confirm-modal-title"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-[8px] border border-slate-200 p-6 w-full max-w-md mx-4">
            <h3 id="confirm-modal-title" className="text-base font-bold text-slate-900">Conferma Eliminazione</h3>
            <p className="mt-2 text-[13.5px] text-slate-600">
              Sei sicuro di voler eliminare definitivamente questo dipendente? L'azione non può essere annullata.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <Button variant="secondary" onClick={handleCancelDelete}>
                Annulla
              </Button>
              <Button variant="danger" onClick={handleConfirmDelete}>
                Conferma Eliminazione
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
