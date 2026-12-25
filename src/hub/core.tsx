import { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope as Scope } from '../types';
import { accessEmailFeedback, authErrorMessage } from '../utils/authFeedback';
import './hub.css';
export const changed = () => window.dispatchEvent(new Event('fl24'));
export const err = (e: unknown) => String((e as Error)?.message || 'Operazione non riuscita. Riprova.');
export async function hub<T = any>(op: string, p: object = {}): Promise<T> {
  const { data, error } = await supabase.rpc('fl24_hub', { op, p });
  if (error) throw error;
  if (['readAll', 'mark', 'role', 'open', 'ticket', 'reply', 'send', 'profile'].includes(op)) changed();
  return data;
}
export async function access(op: string, p: object) {
  const { data, error } = await supabase.functions.invoke('fl-access', { body: { ...p, op } });
  if (error) throw Error('Servizio temporaneamente non disponibile. Riprova.');
  if (typeof data?.message !== 'string' || typeof data?.ok !== 'boolean') {
    if (op === 'apply') throw Error(authErrorMessage(undefined, 'registration'));
    if (op === 'recover') throw Error(authErrorMessage(undefined, 'recovery'));
    throw Error('Operazione non riuscita. Riprova.');
  }
  changed();
  if (!data.ok) throw Error(data.message);
  return accessEmailFeedback(op, data.message);
}
export function useLoad<T>(op: string, p: object, initial: T) {
  const [rows, set] = useState<T>(initial),
    [error, fail] = useState(''),
    [loading, busy] = useState(true);
  const key = JSON.stringify(p);
  useEffect(() => {
    let seq = 0,
      live = true;
    const refresh = async () => {
      const id = ++seq;
      try {
        const data = await hub<T>(op, JSON.parse(key));
        if (live && id === seq) {
          set(data ?? initial);
          fail('');
        }
      } catch (e) {
        if (live) fail(err(e));
      } finally {
        if (live) busy(false);
      }
    };
    refresh();
    window.addEventListener('fl24', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      live = false;
      window.removeEventListener('fl24', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [op, key]);
  return { rows, error, loading };
}
export function useAction() {
  const [busy, wait] = useState(false),
    [message, say] = useState('');
  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    wait(true);
    say('');
    try {
      const r = await fn();
      say(typeof r === 'string' ? r : 'Operazione completata.');
    } catch (e) {
      say(err(e));
    } finally {
      wait(false);
    }
  }
  return {
    run,
    busy,
    notice: message ? (
      <p role="status" className="p-3 bg-amber-50 rounded-lg">
        {message}
      </p>
    ) : null,
  };
}
export const date = (s: string) =>
  new Date(s).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Rome' });
export function useGo() {
  const { setScopeAndTab } = useAppContext();
  return (route: string) => {
    const [key, id] = route.split('/');
    const scope = ['userManagement', 'adminPareri'].includes(key)
      ? Scope.ADMIN
      : ['documents', 'missing', 'sync', 'pdf', 'biblioteca'].includes(key)
        ? Scope.NORMATIVA
        : Scope.COMUNICAZIONI;
    const tab = scope === Scope.NORMATIVA ? 'biblioteca' : key === 'sent' ? 'messages' : key;
    if (scope === Scope.NORMATIVA)
      sessionStorage.setItem(
        'library.open',
        JSON.stringify({
          mode: key === 'biblioteca' ? 2 : 3,
          queue: key,
          section: key === 'pdf' ? 3 : key === 'sync' ? 4 : 2,
        }),
      );
    sessionStorage.setItem('fl24.route', JSON.stringify({ key, id }));
    setScopeAndTab(scope, tab);
    window.dispatchEvent(new Event('fl24-route'));
    window.scrollTo(0, 0);
  };
}
export function route() {
  return JSON.parse(sessionStorage.getItem('fl24.route') || '{}');
}
export function Status({ error, loading }: { error: string; loading: boolean }) {
  return error ? (
    <p role="alert">
      Caricamento non riuscito. {error} <button onClick={changed}>Riprova</button>
    </p>
  ) : loading ? (
    <p>Caricamento…</p>
  ) : null;
}
export function Options({ values }: { values: string[] }) {
  return (
    <>
      {values.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </>
  );
}
