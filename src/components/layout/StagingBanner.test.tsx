import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { version } from '../../../package.json';
import { APP_NAME } from '../../constants';
import { StagingBanner } from './StagingBanner';

describe('Versione applicativa e ambiente di collaudo', () => {
  afterEach(cleanup);

  it('mostra la versione del pacchetto nell’app e sull’origine di collaudo', () => {
    render(<StagingBanner origin="https://entilocaliapp-staging.fpcgillombardia.workers.dev" />);

    expect(APP_NAME).toContain(`Versione ${version}`);
    expect(screen.getByText(`COLLAUDO ${version}`)).toBeVisible();
  });

  it('esclude le altre origini, anche se contengono il nome di staging', () => {
    render(<StagingBanner origin="https://entilocaliapp-staging.fpcgillombardia.workers.dev.example.org" />);

    expect(screen.queryByText(/COLLAUDO/)).not.toBeInTheDocument();
  });
});
