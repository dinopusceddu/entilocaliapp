import {PrivacyGate,LinkFlow,isLink} from './hub/Access';
import { fondo2027SuspensionMessage, isFondo2027Suspended } from './application/fondo2027Availability';
import { appPath, appRelativePath } from './utils/appPaths';
import { ReturnToDocument2027 } from './components/Documents2027Section';
import React, { Suspense } from 'react';
import { AlertTriangle, Globe } from 'lucide-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { 
  getVisibleModules, 
  AppModule, 
  getAccessibleModuleOrFallback, 
  getModuleAccessInfo 
} from './application/registry/moduleRegistry';
import { NavigationScope } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MainLayout } from './components/layout/MainLayout';
import { StagingBanner } from './components/layout/StagingBanner';
import { LoadingSpinner } from './components/shared/LoadingSpinner';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { AppProvider, useAppContext } from './contexts/AppContext';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 3,
      staleTime: 5 * 60 * 1000,
    },
  },
});

const FONDO_PREVIEW_BASE = '/configurazione-fondo-preview';

export const isFondoPreviewPath = (pathname: string): boolean => {
  const route = appRelativePath(pathname);
  return route === FONDO_PREVIEW_BASE || route.startsWith(`${FONDO_PREVIEW_BASE}/`);
};

export const hasRecoverableWizardContext = (
  userId?: string,
  storage: Pick<Storage, 'getItem'> = window.localStorage
): boolean => {
  if (!userId) return false;
  try {
    const raw = storage.getItem(`fl_last_context_${userId}`);
    if (!raw) return false;
    const ctx = JSON.parse(raw);
    return !!ctx?.entityId;
  } catch (e) {
    return false;
  }
};

export const shouldDeferWizardAccessFallback = ({
  activeTab,
  pathname,
  hasEntity,
  isLoading = false,
  userId,
  storage = window.localStorage
}: {
  activeTab?: string;
  pathname: string;
  hasEntity: boolean;
  isLoading?: boolean;
  userId?: string;
  storage?: Pick<Storage, 'getItem'>;
}): boolean => {
  return activeTab === 'wizard2026Preview' &&
    isFondoPreviewPath(pathname) &&
    !hasEntity &&
    (isLoading || hasRecoverableWizardContext(userId, storage));
};

export const shouldSyncFondoPreviewRoute = ({
  pathname,
  activeTab,
  navigationScope
}: {
  pathname: string;
  activeTab?: string;
  navigationScope?: NavigationScope;
}): boolean => {
  return isFondoPreviewPath(pathname) &&
    (activeTab !== 'wizard2026Preview' || navigationScope !== NavigationScope.FONDO);
};

export const shouldReplaceWizardRoute = ({
  pathname,
  activeTab
}: {
  pathname: string;
  activeTab?: string;
}): boolean => {
  return activeTab === 'wizard2026Preview' && !isFondoPreviewPath(pathname);
};

const AppContent: React.FC = () => {
  const {
    state,
    dispatch,
    restorePendingDraft,
    discardPendingDraft,
    persistence, reviewCurrentSnapshot, acceptReviewedSnapshot, discardRetainedDrafts, snapshotRecovery
  } = useAppContext();
  const { currentUser, activeTab, navigationScope, isLoading, fundData, currentEntity } = state;
  const { hasDirigenza } = fundData.annualData;
  const hasEntity = !!currentEntity;
  const isClosed = fundData.metadata?.snapshotStatus === 'CLOSED';
  const pendingDraftMatchesContext = !!state.pendingDraftData
    && typeof state.pendingDraftMetadata?.entityId === 'string'
    && state.pendingDraftMetadata.entityId === currentEntity?.id
    && typeof state.pendingDraftMetadata?.year === 'number'
    && state.pendingDraftMetadata.year === state.currentYear;
  const isPendingDraftRestoreBlocked = !pendingDraftMatchesContext;

  const accessOptions = React.useMemo(() => ({
    hasEntity,
    hasDirigenza
  }), [hasEntity, hasDirigenza]);

  const authorizedModules = React.useMemo(() => {
    return getVisibleModules(currentUser, accessOptions);
  }, [currentUser, accessOptions]);

  React.useEffect(() => {
    // [MOD-033] Alias /wizard-2026-preview rimosso — non più necessario

    const pathname = window.location.pathname;
    const is2027 = Number(state.currentYear) === 2027;

    if (is2027 && (activeTab === 'wizard2026Preview' || isFondoPreviewPath(appRelativePath(pathname)))) {
      if (isFondoPreviewPath(appRelativePath(pathname))) {
        window.history.replaceState(null, '', appPath('/'));
      }
      if (navigationScope !== NavigationScope.FONDO) {
        dispatch({ type: 'SET_NAVIGATION_SCOPE', payload: NavigationScope.FONDO });
      }
      dispatch({ type: 'SET_ACTIVE_TAB', payload: 'fondoDipendenti' });
      return;
    }

    if (shouldSyncFondoPreviewRoute({ pathname, activeTab, navigationScope })) {
      if (navigationScope !== NavigationScope.FONDO) {
        dispatch({ type: 'SET_NAVIGATION_SCOPE', payload: NavigationScope.FONDO });
      }
      if (activeTab !== 'wizard2026Preview') {
        dispatch({ type: 'SET_ACTIVE_TAB', payload: 'wizard2026Preview' });
      }
      return;
    } else if (!activeTab) {
      dispatch({ type: 'SET_ACTIVE_TAB', payload: 'dashboard' });
      return;
    } else if (activeTab !== 'dashboard') {
      const currentModule = authorizedModules.find(m => m.id === activeTab);
      const safeModule = getAccessibleModuleOrFallback(currentModule, currentUser, accessOptions);
      const deferWizardFallback = shouldDeferWizardAccessFallback({
        activeTab,
        pathname,
        hasEntity,
        isLoading,
        userId: currentUser?.id
      });

      if (!deferWizardFallback && safeModule.id !== activeTab) {
        console.warn(`Accesso non autorizzato o vincoli mancanti per: ${activeTab}. Redirect a fallback: ${safeModule.id}.`);
        dispatch({ type: 'SET_ACTIVE_TAB', payload: safeModule.id });
        return;
      }
    }

    if (shouldReplaceWizardRoute({ pathname, activeTab })) {
      window.history.replaceState(null, '', appPath('/configurazione-fondo-preview'));
    }
  }, [activeTab, navigationScope, authorizedModules, currentUser, accessOptions, dispatch, hasEntity, isLoading, state.currentYear]);

  const sidebarModules = React.useMemo(() => {
    return authorizedModules
      .filter((m: AppModule) => m.scope === navigationScope && m.id !== 'dashboard')
      .map((m: AppModule) => {
        const accessInfo = getModuleAccessInfo(m, currentUser, accessOptions);
        return {
          ...m,
          isDisabled: accessInfo.isDisabled,
          disabledReason: accessInfo.disabledReason
        };
      });
  }, [authorizedModules, navigationScope, currentUser, accessOptions]);

  const showSidebar = navigationScope !== NavigationScope.DASHBOARD && navigationScope !== NavigationScope.WIZARD;


  const activeModule = authorizedModules.find((mod: AppModule) => mod.id === activeTab);
  const [routeRevision,bumpRoute]=React.useReducer(n=>n+1,0);
  React.useEffect(()=>{const move=()=>bumpRoute();window.addEventListener('fl24-route',move);return()=>window.removeEventListener('fl24-route',move)},[]);
  React.useEffect(()=>{if(activeTab && !['feedback','feedbackAdmin','messages','notifications'].includes(activeTab))sessionStorage.setItem('fl24.last',activeTab)},[activeTab]);
  const ActiveComponent = getAccessibleModuleOrFallback(activeModule, currentUser, accessOptions).component;

  const persistenceNotice = (persistence.blocked || persistence.retained.length > 0) && (
    <section role="alert" className="border border-amber-400 bg-amber-50 text-slate-900 p-4">
      <p>{persistence.message || 'Sono presenti copie locali conservate per la revisione.'}</p>
      <p className="text-sm">Verifica le copie in questa sessione. Le bozze 2027 registrate da questo browser possono essere recuperate riaprendo la pratica.</p>
      {state.currentYear === 2027 && persistence.blocked && persistence.retained.length > 0 && (
        <p className="text-sm">Apri «Copia locale conservata» per ritrovare i dati inseriti. Consulta la versione server, confronta le due copie e riporta nella scheda della parte stabile le sole modifiche che vuoi conservare.</p>
      )}
      {persistence.blocked && <div className="flex flex-wrap gap-3 my-2">
        <button disabled={persistence.busy} onClick={() => void reviewCurrentSnapshot()} className="underline">Consulta la versione server</button>
        {persistence.review && <button disabled={persistence.busy} onClick={() => void acceptReviewedSnapshot()} className="underline">Usa la versione consultata, conserva la bozza</button>}
      </div>}
      {persistence.review && <details><summary>Versione server consultata (nessun merge automatico)</summary>
        <pre className="overflow-auto max-h-64 text-xs">{JSON.stringify(persistence.review.values, null, 2)}</pre></details>}
      {persistence.retained.map((draft, index) => <details key={index}>
        <summary>Copia locale conservata: annualità {draft.baseline.year}, ente {draft.baseline.entityId}</summary>
        <pre className="overflow-auto max-h-64 text-xs">{JSON.stringify(draft.values, null, 2)}</pre>
      </details>)}
      {persistence.retained.length > 0 && <button onClick={() => void discardRetainedDrafts()} className="underline mt-2">Elimina esplicitamente le copie conservate</button>}
    </section>
  );
  const recoveryNotice = snapshotRecovery && snapshotRecovery.copies.length > 0 && (
    <section aria-label="Bozze recuperabili" className="border border-amber-400 bg-amber-50 text-slate-900 p-4">
      <p className="font-semibold">Bozze recuperabili su questo browser</p>
      {snapshotRecovery.copies.map(copy => <details key={copy.id}>
        <summary>Bozza del {new Date(copy.updatedAt).toLocaleString('it-IT')}</summary>
        <pre className="overflow-auto max-h-64 text-xs">{JSON.stringify(copy.values, null, 2)}</pre>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={!snapshotRecovery.canRestore(copy)} onClick={() => snapshotRecovery.restore(copy.id)}
            className="underline disabled:opacity-50">Ripristina bozza recuperata</button>
          <button type="button" onClick={() => snapshotRecovery.discard(copy.id)} className="underline">Elimina questa copia</button>
        </div>
        {!snapshotRecovery.canRestore(copy) && <p className="text-sm">Per applicare la copia serve la stessa versione server e una pratica aperta senza altre modifiche da salvare.</p>}
      </details>)}
    </section>
  );

  if (isFondo2027Suspended(state.currentYear) && (activeTab === 'wizard2026Preview' ||
    (navigationScope === NavigationScope.FONDO && activeTab !== 'fondiEnti' && activeTab !== 'checklist'))) {
    return <MainLayout modules={sidebarModules} showSidebar={showSidebar}>
      <p role="status">{fondo2027SuspensionMessage}</p>
    </MainLayout>;
  }

  if (activeTab === 'wizard2026Preview') {
    if (Number(state.currentYear) === 2027) {
      return null;
    }
    return (<>
      {persistenceNotice}
      {recoveryNotice}
      <ErrorBoundary resetKey={activeTab}>
        {isLoading ? (
          <div className="flex justify-center items-center h-screen">
            <LoadingSpinner text="Caricamento applicazione..." />
          </div>
        ) : (
          <ActiveComponent key={routeRevision} />
        )}
      </ErrorBoundary>
    </>);
  }

  return (
    <MainLayout modules={sidebarModules} showSidebar={showSidebar}>
      {persistenceNotice}
      {recoveryNotice}
      {state.currentUser.role === 'ADMIN' && state.currentEntity && state.currentEntity.user_id !== state.currentUser.id && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 font-medium px-4 py-2 text-center text-sm flex items-center justify-center gap-2">
          <Globe className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
          <span>Vista amministratore globale: stai lavorando su un ente creato da un altro utente.</span>
        </div>
      )}
      {state.hasPendingDraft && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 text-xs sm:text-sm flex flex-col sm:flex-row items-center justify-between gap-3 z-50">
          <div className="flex items-center gap-2 text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>
              <strong>Bozza locale rilevata:</strong> Sono presenti modifiche locali salvate nel browser il <strong className="fp-tabular">{state.pendingDraftMetadata?.updatedAt}</strong> per l&apos;ente <strong>{state.pendingDraftMetadata?.entityName}</strong>.{' '}
              {isClosed
                ? 'La bozza non può essere applicata perché l’annualità è chiusa.'
                : !pendingDraftMatchesContext
                  ? 'La bozza appartiene a un altro contesto e non può essere applicata qui.'
                : 'Il salvataggio remoto non è al momento disponibile.'}
            </span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={restorePendingDraft}
              disabled={isPendingDraftRestoreBlocked}
              title={isClosed
                ? 'Ripristino non disponibile per un’annualità chiusa'
                : !pendingDraftMatchesContext
                  ? 'Ripristino non disponibile: la bozza appartiene a un altro contesto'
                  : undefined}
              className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-semibold rounded-[6px] transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPendingDraftRestoreBlocked ? 'Ripristino non disponibile' : 'Consulta la bozza precedente'}
            </button>
            <button
              onClick={discardPendingDraft}
              className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-[6px] transition-colors"
            >
              Scarta
            </button>
          </div>
        </div>
      )}
      <ErrorBoundary resetKey={activeTab}>
        {isLoading ? (
          <div className="flex justify-center items-center h-full">
            <LoadingSpinner text="Caricamento applicazione..." />
          </div>
        ) : (
          <>
            <ReturnToDocument2027 />
            <ActiveComponent key={routeRevision} />
          </>
        )}
      </ErrorBoundary>
    </MainLayout>
  );
};

const AuthWrapper: React.FC = () => {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <LoadingSpinner text="Caricamento sessione..." />
      </div>
    );
  }

  if(isLink)return <LinkFlow/>;
  if (!session) {
    return <AuthPage />;
  }

  return (
    <PrivacyGate key={session.user.id}><AppProvider>
      <AppContent />
    </AppProvider></PrivacyGate>
  );
};

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <StagingBanner origin={window.location.origin} />
      <QueryClientProvider client={queryClient}>
        <Suspense fallback={
          <div className="flex h-screen items-center justify-center">
            <LoadingSpinner text="Caricamento applicazione..." />
          </div>
        }>
          <AuthProvider>
            <AuthWrapper />
          </AuthProvider>
        </Suspense>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;
