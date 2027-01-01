import { APP_VERSION } from '../../constants';

const STAGING_ORIGIN = 'https://entilocaliapp-staging.fpcgillombardia.workers.dev';

export function StagingBanner({ origin }: { origin: string }) {
  if (origin !== STAGING_ORIGIN) return null;

  return (
    <div className="staging-banner flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-900 px-4 py-2 text-center text-sm text-white print:hidden">
      <strong className="tracking-wide">COLLAUDO {APP_VERSION}</strong>
      <span>Usare solo dati dimostrativi</span>
    </div>
  );
}
