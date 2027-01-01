import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changed, Status, useLoad } from './core';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../services/supabase', () => ({ supabase: { rpc } }));
vi.mock('../contexts/AppContext', () => ({ useAppContext: vi.fn() }));

const postgrestAbort = { code: '', message: 'AbortError: signal is aborted without reason' };
const success = { data: ['nuova risposta'], error: null };
const flush = () => act(async () => {});
const runRetry = () => act(async () => { vi.runOnlyPendingTimers(); });

beforeEach(() => {
  vi.useFakeTimers();
  rpc.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Letture Hub', () => {
  it.each([
    new DOMException('The operation was aborted.', 'AbortError'),
    postgrestAbort,
    'AbortError: The user aborted a request.',
  ])('ripete una lettura interrotta e conserva lo stato di caricamento (%j)', async (error) => {
    rpc.mockResolvedValueOnce({ data: null, error }).mockResolvedValueOnce(success);
    const { result } = renderHook(() => useLoad('account', {}, [] as string[]));
    await flush();
    expect(result.current).toEqual({ rows: [], loading: true, error: '' });
    expect(rpc).toHaveBeenCalledTimes(1);
    await runRetry();
    expect(result.current).toEqual({ rows: success.data, loading: false, error: '' });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('si ferma dopo un solo tentativo e permette la riprova manuale', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: postgrestAbort })
      .mockRejectedValueOnce(new DOMException('The user aborted a request.', 'AbortError'))
      .mockResolvedValueOnce(success);
    function View() {
      const { error, loading, rows } = useLoad('account', {}, [] as string[]);
      return <><Status {...{ error, loading }} />{rows.join()}</>;
    }
    render(<View />);
    await flush();
    await runRetry();
    await runRetry();
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('alert')).toHaveTextContent('La richiesta è stata interrotta.');
    expect(screen.queryByText(/AbortError|signal is aborted/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));
    await flush();
    expect(screen.getByText('nuova risposta')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(rpc).toHaveBeenCalledTimes(3);
  });

  it.each(['account', 'profile'])('per %s non ripete errori ordinari o scritture', async (op) => {
    rpc.mockResolvedValueOnce({ data: null, error: op === 'account' ? { message: 'Accesso riservato' } : postgrestAbort });
    const { result } = renderHook(() => useLoad(op, {}, null));
    await flush();
    await runRetry();
    expect(result.current).toEqual({ rows: null, loading: false,
      error: op === 'account' ? 'Accesso riservato' : 'La richiesta è stata interrotta. Riprova.' });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it.each(['unmount', 'refresh'])('annulla il tentativo programmato su %s', async (action) => {
    rpc.mockResolvedValueOnce({ data: null, error: postgrestAbort }).mockResolvedValueOnce(success);
    const { result, unmount } = renderHook(() => useLoad('account', {}, [] as string[]));
    await flush();
    if (action === 'unmount') unmount();
    else act(changed);
    await runRetry();
    expect(rpc).toHaveBeenCalledTimes(action === 'unmount' ? 1 : 2);
    if (action === 'refresh') expect(result.current).toEqual({ rows: success.data, error: '', loading: false });
  });

  it('ignora sia il catch sia il finally di una lettura superata', async () => {
    let rejectOld!: (reason: unknown) => void;
    rpc.mockImplementationOnce(() => new Promise((_, reject) => { rejectOld = reject; })).mockResolvedValueOnce(success);
    const { result } = renderHook(() => useLoad('account', {}, [] as string[]));
    act(changed);
    await flush();
    await act(async () => rejectOld(postgrestAbort));
    await runRetry();
    expect(result.current).toEqual({ rows: success.data, error: '', loading: false });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('non spegne il caricamento corrente quando termina prima una lettura superata', async () => {
    let finishOld!: (response: unknown) => void;
    let finishCurrent!: (response: unknown) => void;
    rpc.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
      .mockImplementationOnce(() => new Promise(resolve => { finishCurrent = resolve; }));
    const { result } = renderHook(() => useLoad('account', {}, [] as string[]));
    act(changed);
    await act(async () => finishOld({ data: ['vecchia risposta'], error: null }));
    expect(result.current).toEqual({ rows: [], error: '', loading: true });
    await act(async () => finishCurrent(success));
    expect(result.current).toEqual({ rows: success.data, error: '', loading: false });
  });
});
