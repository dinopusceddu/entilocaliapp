import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Center } from './Center';

const { go, changed } = vi.hoisted(() => ({ go: vi.fn(), changed: vi.fn() }));
vi.mock('../services/supabase', () => ({ supabase: {} }));
vi.mock('../contexts/AppContext', () => ({
  useAppContext: () => ({ state: { currentUser: { id: 'regional-admin' } } }),
}));
vi.mock('./Access', () => ({ Profile: () => null }));
vi.mock('./core', () => ({
  go,
  changed,
  useGo: () => go,
  useLoad: () => ({ rows: {
    aranDrafts: 2, aranReviews: 0, documents: 3, pdf: 5, userManagement: 6,
    feedbackAdmin: 80, missing: 347, sync: 1, messages: 2, notifications: 3,
  } }),
}));

afterEach(cleanup);

it('raggruppa le voci e limita il badge senza sommare le anomalie tecniche', () => {
  const { container } = render(<Center />);
  const bell = screen.getByRole('button', { name: 'Centro notifiche · 101' });
  expect(within(bell).getByText('99+').classList.contains('whitespace-nowrap')).toBe(true);
  const dialog = container.querySelector('dialog')!;
  dialog.showModal = () => dialog.setAttribute('open', '');
  dialog.close = () => dialog.removeAttribute('open');
  fireEvent.click(bell);
  const approval = within(screen.getByRole('region', { name: 'Da approvare / pubblicare' }));
  const diagnostics = within(screen.getByRole('region', { name: 'Diagnostica / anomalie' }));
  const personal = within(screen.getByRole('region', { name: 'Comunicazioni personali' }));
  expect(diagnostics.getByRole('button', { name: /Originali da verificare/ })).toBeTruthy();
  expect(personal.getByRole('button', { name: /Messaggi/ })).toBeTruthy();
  fireEvent.click(approval.getByRole('button', { name: /Nuovi pareri ARAN/ }));
  expect(go).toHaveBeenCalledWith('adminPareri/draft');
});
