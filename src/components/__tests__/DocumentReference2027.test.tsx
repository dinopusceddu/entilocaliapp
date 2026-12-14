import { confirmationAfterEdit } from '../../domain/documentReferences2027';
import { render, screen, fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createEmptyFundData } from '../../domain/emptyFund';
import { DocumentReference2027, PracticeReferences } from '../DocumentReference2027';

it('riusa numero, data e protocollo solo nella pratica corrente', () => {
  const data = createEmptyFundData(2027);
  const act = 'Bilancio\n— Riferimento documentale —\nNumero: 12\nData: 2027-01-02\nProtocollo: 88';
  data.annualData.aperturaFondo2027 = { source: 'external', determination: act, review: act };
  const change = vi.fn();
  const view = (fund: typeof data) => <PracticeReferences data={fund}>
    <DocumentReference2027 label="Fonte" onChange={change} />
  </PracticeReferences>;
  const { container, rerender } = render(view(data));
  expect(container.querySelector('details')?.open).toBe(false);
  fireEvent.click(container.querySelector('summary')!);
  const select = screen.getByLabelText(/Usa atto già registrato/);
  expect(select.querySelectorAll('option')).toHaveLength(2);
  fireEvent.change(select, { target: { value: '0' } });
  expect(change).toHaveBeenCalledWith(act);
  rerender(view(createEmptyFundData(2027)));
  expect(screen.queryByLabelText(/Usa atto già registrato/)).toBeNull();
});

it('conserva la conferma solo per modifiche documentali', () => {
  expect(confirmationAfterEdit({ act: 'Delibera 1' }, true)).toBe(true);
  expect(confirmationAfterEdit({ source: '' }, true)).toBe(true);
  expect(confirmationAfterEdit({ source: 'Bilancio', amount: 0 }, true)).toBe(false);
  expect(confirmationAfterEdit({}, true)).toBe(false);
});
