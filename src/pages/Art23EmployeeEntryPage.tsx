// pages/Art23EmployeeEntryPage.tsx
import React from 'react';
import { useAppContext } from '../contexts/AppContext.tsx';
import { Art23EmployeeDetail } from '../types.ts';
import { Input } from '../components/shared/Input.tsx';
import { Button } from '../components/shared/Button.tsx';
import { TEXTS_UI } from '../constants.ts';
import { canConfirmArt33Payslips } from '../logic/shared/art33PersonnelReview';
import { hasCurrentPayslipConfirmation } from '../logic/shared/art23Fte';
import { ModalSurface } from '../components/shared/Modal';

interface EmployeeTableProps {
  yearType: '2018' | 'annoRif';
  title: string;
  employees: Art23EmployeeDetail[];
  onAdd: () => void;
  onUpdate: (id: string, field: keyof Art23EmployeeDetail, value: any) => void;
  onRemove: (id: string) => void;
  validationErrors: Record<string, string>;
  listKey: string;
  explicitPayslips?: boolean;
  linked?: ReadonlyMap<string, string>;
  disabled?: boolean;
}

const EmployeeDetailTable: React.FC<EmployeeTableProps> = ({ yearType, title, employees, onAdd, onUpdate, onRemove, validationErrors, listKey,
  explicitPayslips, linked, disabled }) => {
  return (
    <div className="mb-6">
      <h5 className="text-sm font-semibold text-slate-900 mb-3">{title}</h5>
      {employees.map((emp, index) => (
        <div key={emp.id} className="grid grid-cols-12 gap-x-3 gap-y-2 mb-2 p-3 border border-slate-200 rounded-[8px] items-end bg-white">
          <div className="col-span-12 sm:col-span-4 md:col-span-3 mb-0 flex flex-col justify-end pb-0.5">
            <span className="text-xs font-medium text-slate-700 mb-1">Dipendente</span>
            <div className="text-sm h-10 px-3 bg-[#F8F9FA] border border-slate-200 rounded-[6px] flex items-center text-slate-800 font-medium fp-tabular">
              {linked?.get(emp.id) ?? 'Dipendente ' + (index + 1)}
            </div>
          </div>
          <Input
            label="% Part-Time"
            type="number"
            id={`modal_pt_${yearType}_${index}`}
            value={emp.partTimePercentage ?? ''}
            disabled={disabled || linked?.has(emp.id)}
            onChange={(e) => onUpdate(emp.id, 'partTimePercentage', e.target.value === '' ? undefined : parseFloat(e.target.value))}
            min="1" max="100" step="0.01" placeholder="100"
            containerClassName="col-span-6 sm:col-span-3 md:col-span-3 mb-0"
            inputClassName="text-sm h-10 p-2" labelClassName="text-xs"
            aria-required="true"
            error={validationErrors[`fundData.annualData.${listKey}.${index}.partTimePercentage`]}
          />
          {yearType === 'annoRif' && (
            <Input
              label="Cedolini (su 12)"
              type="number"
              id={`modal_cedolini_${yearType}_${index}`}
              value={emp.cedoliniEmessi ?? ''}
              onChange={(e) => {
                const raw = e.target.value;
                const number = Number(raw);
                if (!explicitPayslips || raw === '' || (Number.isInteger(number) && number >= 1 && number <= 12)) {
                  onUpdate(emp.id, 'cedoliniEmessi', raw === '' ? undefined : number);
                }
              }}
              disabled={disabled} min="1" max="12" step="1" placeholder={explicitPayslips ? 'Da verificare' : '12'}
              containerClassName="col-span-6 sm:col-span-3 md:col-span-3 mb-0"
              inputClassName="text-sm h-10 p-2" labelClassName="text-xs"
              aria-required="true"
              error={validationErrors[`fundData.annualData.${listKey}.${index}.cedoliniEmessi`]}
            />
          )}
          {explicitPayslips && <label className="col-span-12 sm:col-span-3 flex items-center gap-2 text-xs text-slate-800">
            <input type="checkbox" checked={hasCurrentPayslipConfirmation(emp) ||
              (!linked?.has(emp.id) && emp.cedoliniConfermati == null && emp.cedoliniNumeroConfermato == null && canConfirmArt33Payslips(emp))}
              disabled={disabled || !canConfirmArt33Payslips(emp)}
              onChange={event => onUpdate(emp.id, 'cedoliniConfermati', event.target.checked)} />
            Cedolini verificati · {linked?.get(emp.id) ?? 'Dipendente ' + (index + 1)}
          </label>}
          <div className={`col-span-12 ${yearType === 'annoRif' ? 'sm:col-span-2 md:col-span-3' : 'sm:col-span-5 md:col-span-6'} flex justify-end items-end h-full`}>
            <Button variant="danger" size="sm" disabled={disabled || linked?.has(emp.id)} onClick={() => onRemove(emp.id)} className="py-1 px-2 text-xs h-10">
              {TEXTS_UI.remove}
            </Button>
          </div>
        </div>
      ))}
      <Button variant="secondary" size="md" disabled={disabled} onClick={onAdd}>
        {TEXTS_UI.add} Dipendente
      </Button>
    </div>
  );
};


interface Art23EmployeeEntryPageProps {
  onClose: () => void;
}

export const Art23EmployeeEntryPage: React.FC<Art23EmployeeEntryPageProps> = ({ onClose }) => {
  const { state, dispatch, persistence } = useAppContext();
  const { annualData } = state.fundData;
  const { validationErrors } = state;
  const guided = annualData.annoRiferimento === 2027;
  const disabled = guided && (state.fundData.metadata?.snapshotStatus !== 'OPEN' || !!persistence?.blocked
    || state.hydratedSnapshotKey !== state.currentEntity?.id + ':2027');
  const currentLabels = new Map((state.fundData.personaleServizio?.dettagli ?? []).map(row => [row.id, row.sigla?.trim()]));
  const linked = new Map((annualData.art33PersonnelReview ?? []).flatMap(row => row.detailId
    ? [[row.detailId, currentLabels.get(row.id) || row.label] as const] : []));

  const handleEmployeeDetailChange = (yearType: '2018' | 'annoRif', id: string, field: keyof Art23EmployeeDetail, value: any) => {
    if (disabled) return;
    const listKey = yearType === '2018' ? 'personale2018PerArt23' : 'personaleAnnoRifPerArt23';
    const employeeList = annualData[listKey] || [];
    const index = employeeList.findIndex(e => e.id === id);
    if (index === -1) return;

    let processedValue = value;
    if (field === 'partTimePercentage' || field === 'cedoliniEmessi') {
      processedValue = value === '' ? undefined : (field === 'partTimePercentage' ? parseFloat(value) : parseInt(value));
    }
    const updatedEmployee = { ...employeeList[index], [field]: processedValue };
    if (guided && yearType === 'annoRif') {
      if (field === 'cedoliniConfermati') {
        updatedEmployee.cedoliniConfermati = value === true && canConfirmArt33Payslips(updatedEmployee);
        updatedEmployee.cedoliniNumeroConfermato = updatedEmployee.cedoliniConfermati ? updatedEmployee.cedoliniEmessi : undefined;
      } else if (field === 'partTimePercentage' || field === 'cedoliniEmessi') {
        updatedEmployee.cedoliniConfermati = false;
        updatedEmployee.cedoliniNumeroConfermato = undefined;
      }
    }
    dispatch({ type: 'UPDATE_ART23_EMPLOYEE_DETAIL', payload: { yearType, detail: updatedEmployee } });
  };

  const addEmployeeDetail = (yearType: '2018' | 'annoRif') => {
    if (disabled) return;
    const newDetail: Art23EmployeeDetail = { id: crypto.randomUUID(), partTimePercentage: 100 };
    if (yearType === 'annoRif') {
      if (guided) newDetail.cedoliniConfermati = false;
      else newDetail.cedoliniEmessi = 12;
    }
    dispatch({ type: 'ADD_ART23_EMPLOYEE_DETAIL', payload: { yearType, detail: newDetail } });
  };

  const removeEmployeeDetail = (yearType: '2018' | 'annoRif', id: string) => {
    if (disabled || (guided && yearType === 'annoRif' && linked.has(id))) return;
    dispatch({ type: 'REMOVE_ART23_EMPLOYEE_DETAIL', payload: { yearType, id } });
  };

  return (
    <ModalSurface onClose={onClose} aria-labelledby="modal-title" className="z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-[#F8F9FA] border border-slate-200 rounded-[8px] flex flex-col overflow-hidden">
        <div className="p-5 bg-white border-b border-slate-200">
          <h2 id="modal-title" className="text-lg font-bold text-slate-900">Gestione Personale per Calcolo Art. 23 c.2</h2>
          <p className="text-sm text-slate-600 mt-0.5">Inserisci i dettagli del personale in servizio al 31.12.2018 e nell&apos;anno di riferimento.</p>
        </div>
        <div className="flex-grow overflow-y-auto p-5">
          <EmployeeDetailTable
            yearType="2018"
            title="Personale in servizio al 31.12.2018"
            employees={annualData.personale2018PerArt23 ?? []}
            disabled={disabled}
            onAdd={() => addEmployeeDetail('2018')}
            onUpdate={(id, field, value) => handleEmployeeDetailChange('2018', id, field, value)}
            onRemove={(id) => removeEmployeeDetail('2018', id)}
            validationErrors={validationErrors}
            listKey="personale2018PerArt23"
          />
          <hr className="my-5 border-t border-slate-200" />
          {guided && <p className="mb-3 text-sm text-slate-700">Verifica i cedolini utili sul prospetto paghe prima di confermarli. Per le righe collegate puoi aggiornare orario e platea dalla precompilazione. Per conteggi frazionati usa un prospetto aggregato ponderato.</p>}
          <EmployeeDetailTable
            yearType="annoRif"
            title={`Personale in servizio Anno ${annualData.annoRiferimento} (previsto da PIAO)`}
            employees={annualData.personaleAnnoRifPerArt23 ?? []}
            disabled={disabled}
            explicitPayslips={guided}
            linked={guided ? linked : undefined}
            onAdd={() => addEmployeeDetail('annoRif')}
            onUpdate={(id, field, value) => handleEmployeeDetailChange('annoRif', id, field, value)}
            onRemove={(id) => removeEmployeeDetail('annoRif', id)}
            validationErrors={validationErrors}
            listKey="personaleAnnoRifPerArt23"
          />
        </div>
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex justify-end">
          <Button onClick={onClose} variant="primary" size="md">
            Conferma e Chiudi
          </Button>
        </div>
      </div>
    </ModalSurface>
  );
};
