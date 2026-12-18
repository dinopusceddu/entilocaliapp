import { describe, expect, it } from 'vitest';
import { fundLabel, fundMessage } from '../fundMessages';
import { resolveChecklist } from '../../logic/cabina/resolveChecklist';

describe('Rilievi istruttori del Fondo', () => {
  it('conserva il codice per il collegamento alla pratica e presenta la richiesta in italiano', () => {
    const code = 'CCNL2026-022-MS2021-MISSING';
    const [item] = resolveChecklist({ canonicalFund: { missingPrerequisites: [code], warnings: [] } });
    expect(item.code).toBe(code);
    expect(item.message).toMatch(/monte salari 2021.*0,22%/);
    expect(item.userMessage).toBe(item.message);
  });
  it.each([
    ['DIRIGENZA_RESOURCE_DETAIL_MISSING', 'Fondo della dirigenza'],
    ['HISTORICAL_2016_MISSING:fondoStraordinario', 'lavoro straordinario'],
    ['CCNL_RECOVERY_REQUEST_EXCEEDS_RESIDUAL:CCNL_014:2025', '0,14% per il 2025'],
    ['PRIOR_DL25_STOCK_PROVENANCE_MISSING', 'atto'],
    ['ART33_EQ2018_MISSING', 'posizioni organizzative'],
    ['PNRR_STABLE_2016_MISSING', 'parte stabile'],
  ])('spiega %s senza mostrare il codice', (code, term) => {
    expect(fundMessage(code)).toContain(term);
    expect(fundMessage(code)).not.toContain('_');
  });
  it('mantiene inalterati i riferimenti agli atti e distingue gli esiti', () => {
    const text = 'Acquisire la determinazione n. 12/2027 e il relativo allegato A.';
    expect(fundMessage(text)).toBe(text);
    expect(['VALID', 'INVALID', 'MISSING', 'UNDETERMINED', 'REQUIRES_REVIEW', 'AUDITOR'].map(fundLabel))
      .toEqual(['Determinato', 'Dati da rettificare', 'Dato mancante', 'Da completare', 'Da verificare', 'Revisore']);
    expect(fundMessage('NEW_CODE_UNKNOWN')).not.toContain('_');
  });
});
