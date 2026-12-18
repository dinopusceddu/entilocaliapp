import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GuidaPage } from '../GuidaPage';
import { NavigationScope } from '../../../types';

const mockCtx = vi.hoisted(() => ({
  state: { selectedSchedaId: undefined as string | undefined },
  dispatch: vi.fn(),
}));

vi.mock('../../../contexts/AppContext', () => ({
  useAppContext: () => mockCtx,
}));

beforeEach(() => {
  cleanup();
  mockCtx.state.selectedSchedaId = undefined;
  mockCtx.dispatch.mockClear();
});

describe('GuidaPage UX e navigazione 2ª edizione', () => {
  it('mostra l’Introduzione aggiornata al CCNL 28.10.2026 e il contatore delle 59 schede', () => {
    render(<GuidaPage />);
    expect(screen.getByText(/59 di 59 schede/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Introduzione' })).toBeInTheDocument();
    expect(screen.getByText(/Il 28 ottobre 2026 la FP CGIL ha sottoscritto/i)).toBeInTheDocument();
  });

  it('filtra le schede con la ricerca live e con i chip per profilo/novità', () => {
    render(<GuidaPage />);

    // Chip filter EQ
    fireEvent.click(screen.getByRole('button', { name: 'EQ' }));
    expect(screen.getByRole('button', { name: 'Incarichi di Elevata Qualificazione' })).toBeInTheDocument();

    // Reset chip + live search
    fireEvent.click(screen.getByRole('button', { name: 'Tutti' }));
    const searchInput = screen.getByRole('searchbox', { name: /Cerca nella guida/i });
    fireEvent.change(searchInput, { target: { value: '936 euro' } });
    const ferieBtn = screen.getByRole('button', { name: 'Indennità durante le ferie' });
    expect(ferieBtn).toBeInTheDocument();

    // Open matched scheda and verify table & jump-pills render
    fireEvent.click(ferieBtn);
    expect(screen.getByRole('heading', { name: 'Indennità durante le ferie' })).toBeInTheDocument();
    expect(screen.getByText('€ 13,46')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Indice della scheda' })).toBeInTheDocument();
  });

  it('permette la navigazione tramite rinvio inline ad altra scheda e apertura articoli CCNL', () => {
    render(<GuidaPage />);

    // Vai a Trattamento di trasferta (ha "vedi scheda «Buono pasto»" e "Può essere negato? No...")
    const searchInput = screen.getByRole('searchbox', { name: /Cerca nella guida/i });
    fireEvent.change(searchInput, { target: { value: 'Trattamento di trasferta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Trattamento di trasferta' }));

    expect(screen.getByText('Diritto non negabile')).toBeInTheDocument();

    // Click sul rinvio inline a Buono pasto
    const linkBuonoPasto = screen.getByRole('button', { name: /«Buono pasto»/i });
    fireEvent.click(linkBuonoPasto);
    expect(screen.getByRole('heading', { name: 'Buono pasto' })).toBeInTheDocument();

    // Espandi articoli raccolta collegati e clicca un articolo
    const artToggle = screen.getByRole('button', { name: /Articoli raccolta collegati/i });
    fireEvent.click(artToggle);
    const firstArticleBtn = screen.getAllByRole('button', { name: /^Art\.\s+\d+/ })[0];
    fireEvent.click(firstArticleBtn);
    expect(mockCtx.dispatch).toHaveBeenCalledWith({
      type: 'SET_NAVIGATION_SCOPE',
      payload: NavigationScope.NORMATIVA,
    });
    expect(mockCtx.dispatch).toHaveBeenCalledWith({
      type: 'SET_ACTIVE_TAB',
      payload: 'raccoltaSistematica',
    });
  });

  it('apre la modale con i crediti editoriali e l’avvertenza ARAN', () => {
    render(<GuidaPage />);
    fireEvent.click(screen.getByRole('button', { name: /Crediti e ARAN/i }));
    expect(screen.getByText(/Seconda edizione – Novembre 2026/i)).toBeInTheDocument();
    expect(screen.getByText(/Avvertenza per la consultazione dei pareri ARAN/i)).toBeInTheDocument();
    expect(screen.getByText(/interpretazioni di parte datoriale/i)).toBeInTheDocument();
  });
});
