import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RicercaNormativaPage } from '../RicercaNormativaPage';
import { IndiceAnaliticoPage } from '../IndiceAnaliticoPage';
import { RaccoltaPage } from '../RaccoltaPage';
import { PareriAranPage } from '../PareriAranPage';
import { NormativaHomePage } from '../NormativaHomePage';

const mockCtx = vi.hoisted(() => ({
  state: {
    selectedArticleId: undefined as string | undefined,
    selectedSchedaId: undefined as string | undefined,
    selectedParereId: undefined as string | undefined,
  },
  dispatch: vi.fn(),
}));

vi.mock('../../../contexts/AppContext', () => ({
  useAppContext: () => mockCtx,
}));

beforeEach(() => {
  cleanup();
  sessionStorage.clear();
  mockCtx.state.selectedArticleId = undefined;
  mockCtx.state.selectedSchedaId = undefined;
  mockCtx.state.selectedParereId = undefined;
  mockCtx.dispatch.mockClear();
});

describe('Pacchetto 1 — Fix & UX Normativa', () => {
  it('RicercaNormativaPage supporta filtri articolo/aran, caratteri regex speciali e multi-parola', () => {
    render(<RicercaNormativaPage />);

    const input = screen.getByRole('searchbox', { name: /Cerca in tutta la normativa/i });
    const select = screen.getByRole('combobox', { name: /Tipo di documento/i });
    const submitBtn = screen.getByRole('button', { name: 'Cerca' });

    // Filtro Solo Raccolta Sistematica ('articolo')
    fireEvent.change(input, { target: { value: 'ferie' } });
    fireEvent.change(select, { target: { value: 'articolo' } });
    fireEvent.click(submitBtn);
    expect(screen.getAllByText('CCNL').length).toBeGreaterThan(0);

    // Filtro Solo Pareri ARAN ('aran') su un parere 2026 sincronizzato (#39101)
    fireEvent.change(input, { target: { value: '39101' } });
    fireEvent.change(select, { target: { value: 'aran' } });
    fireEvent.click(submitBtn);
    expect(screen.getByText(/Parere ARAN #39101/i)).toBeInTheDocument();

    // Query con caratteri speciali regex: nessun crash
    fireEvent.change(input, { target: { value: '(art. 38)' } });
    fireEvent.change(select, { target: { value: 'all' } });
    fireEvent.click(submitBtn);
    expect(screen.getByText(/risultati trovati/i)).toBeInTheDocument();

    // Query multi-parola con ordine invertito
    fireEvent.change(input, { target: { value: 'ferie indennità' } });
    fireEvent.click(submitBtn);
    expect(screen.getAllByText(/Indennità durante le ferie/i).length).toBeGreaterThan(0);
  });

  it('IndiceAnaliticoPage mostra titoli reali delle schede, fonti CCNL e barra alfabetica A-Z', () => {
    render(<IndiceAnaliticoPage />);

    // Barra alfabetica presente
    const nav = screen.getByRole('navigation', { name: /Salta alla lettera/i });
    expect(nav).toBeInTheDocument();

    // Nessuno slug grezzo troncato
    expect(screen.queryByText(/Scheda congedo obbligatorio di maternit a/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Scheda aspettative motivi/i)).not.toBeInTheDocument();

    // Titoli reali e fonti CCNL presenti (via descriviVoce)
    expect(
      screen.getAllByText(/Aspettative per motivi personali, familiari e di studio/i).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/CCNL Funzioni Locali 28\.10\.2026|CCNL 23\.2\.2026/).length
    ).toBeGreaterThan(0);
  });

  it('RaccoltaPage non mostra " - " finale e visualizza le Schede Guida collegate in ArticoloViewer', () => {
    render(<RaccoltaPage />);

    // Sidebar senza "- " finale sull'Art. 1
    const art1Buttons = screen.getAllByRole('button', { name: /Art\. 1.*Campo di applicazione/i });
    expect(art1Buttons.length).toBeGreaterThan(0);
    expect(art1Buttons[0].textContent).not.toMatch(/-\s*$/);

    // Filtri sidebar presenti
    const sidebarSearch = screen.getByRole('searchbox', { name: /Filtra articoli nella raccolta/i });
    expect(sidebarSearch).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Filtra per fonte CCNL/i })).toBeInTheDocument();

    // Seleziona Art. 42 (Permessi brevi) dalla ricerca sidebar e verifica Schede Guida collegate
    fireEvent.change(sidebarSearch, { target: { value: 'Permessi brevi' } });
    fireEvent.click(
      screen.getByRole('button', { name: /Art\. 42 CCNL 16\.11\.2022 Permessi brevi/i })
    );
    expect(screen.getByText(/Schede Guida al Contratto collegate/i)).toBeInTheDocument();
    const primaSchedaBtn = screen.getByRole('button', { name: 'Permessi brevi' });
    fireEvent.click(primaSchedaBtn);
    expect(mockCtx.dispatch).toHaveBeenCalledWith({
      type: 'SET_ACTIVE_TAB',
      payload: 'guidaContratto',
    });
  });

  it('PareriAranPage pagina a 25 elementi, include i nuovi pareri 2026 e mostra link a Guida/CCNL', () => {
    render(<PareriAranPage />);

    expect(screen.getByText(/visualizzati 25 di/i)).toBeInTheDocument();
    const mostraAltriBtn = screen.getByRole('button', { name: /Mostra altri 25 pareri/i });
    expect(mostraAltriBtn).toBeInTheDocument();

    // Con ordinamento "Più recenti" i pareri 2026 appaiono subito in cima
    const parere39101Links = screen.getAllByRole('button', {
      name: /Guida: Retribuzione di posizione degli incarichi di Elevata Qualificazione/i,
    });
    expect(parere39101Links.length).toBeGreaterThan(0);
    fireEvent.click(parere39101Links[0]);
    expect(mockCtx.dispatch).toHaveBeenCalledWith({
      type: 'SET_SELECTED_SCHEDA',
      payload: 'scheda-retribuzione-di-posizione-eq',
    });
  });

  it('NormativaHomePage espone ricerca rapida in hero e strip Novità CCNL 28.10.2026', () => {
    render(<NormativaHomePage />);

    const heroSearch = screen.getByRole('searchbox', {
      name: /Cerca in tutta la normativa dalla home/i,
    });
    fireEvent.change(heroSearch, { target: { value: 'indennità ferie' } });
    fireEvent.submit(heroSearch.closest('form')!);
    expect(sessionStorage.getItem('normativa_pending_search_query')).toBe('indennità ferie');
    expect(mockCtx.dispatch).toHaveBeenCalledWith({
      type: 'SET_ACTIVE_TAB',
      payload: 'ricercaNormativa',
    });

    fireEvent.click(screen.getByRole('button', { name: /Indennità durante le ferie/i }));
    expect(mockCtx.dispatch).toHaveBeenCalledWith({
      type: 'SET_SELECTED_SCHEDA',
      payload: 'scheda-indennita-durante-le-ferie',
    });
  });
});
