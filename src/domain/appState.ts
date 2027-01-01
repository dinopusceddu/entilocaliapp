import React from 'react';
import { 
  User,
  Entity,
  FundData, 
  CalculationResult,
  NormativeData,
  PersonaleServizioDettaglio,
  Art33PersonnelChoice,
  UserRole, 
  NavigationScope 
} from './index';

export interface ComplianceCheck {
  id: string;
  descrizione: string;
  isCompliant: boolean;
  valoreAttuale?: string | number;
  limite?: string | number;
  messaggio: string;
  riferimentoNormativo: string;
  gravita: 'info' | 'warning' | 'error';
  relatedPage?: string;
  gruppo?: string;
}

export interface PageModule {
  id: string;
  name: string;
  component: React.FC;
  scope: NavigationScope;
  icon?: any;
}

export type CalculationRequestContext = Readonly<{
  entityId: string;
  year: number;
  contextEpoch: number;
  requestId: number;
}>;

export interface CalculationRuntimeState {
  contextEpoch: number;
  latestRequest?: CalculationRequestContext;
  postHydrationCalculationPending?: boolean;
}

export interface AppState {
  currentUser: User;
  contextRole?: UserRole;
  currentYear: number;
  entities: Entity[];
  currentEntity?: Entity;
  fundData: FundData;
  calculationResult?: CalculationResult;
  complianceChecks: ComplianceCheck[];
  isLoading: boolean;
  isNormativeDataLoading: boolean;
  normativeData?: NormativeData;
  error?: string;
  validationErrors: Record<string, string>;
  activeTab: string;
  navigationScope: NavigationScope;
  selectedArticleId?: string;
  selectedSchedaId?: string;
  selectedParereId?: string;
  isYearSwitching?: boolean;
  lastYearSwitchError?: string;
  snapshotBaseline?: import('./snapshot').SnapshotBaseline;
  hydratedSnapshotKey?: string | null;
  hasPendingDraft?: boolean;
  pendingDraftData?: FundData | null;
  pendingDraftSources?: Record<string, 'manual' | 'wizard2026' | 'system'>;
  pendingDraftMetadata?: any | null;
  localSources?: Record<string, 'manual' | 'wizard2026' | 'system'>;
  /** Runtime-only calculation correlation state. Never persisted inside fundData. */
  calculationRuntime?: CalculationRuntimeState;
}


export type AppAction =
  | { type: 'SNAPSHOT_WRITE_CONFIRMED'; payload: { baseline: import('./snapshot').SnapshotBaseline; clearSources: boolean } }
  | { type: 'SET_USER'; payload: User }
  | { type: 'SET_CURRENT_YEAR'; payload: number }
  | { type: 'SET_NAVIGATION_SCOPE'; payload: NavigationScope }
  | { type: 'UPDATE_HISTORICAL_DATA'; payload: any }
  | { type: 'UPDATE_ANNUAL_DATA'; payload: any }
  | { type: 'ADD_PROVENTO_SPECIFICO'; payload: any }
  | { type: 'UPDATE_PROVENTO_SPECIFICO'; payload: { index: number; provento: any } }
  | { type: 'REMOVE_PROVENTO_SPECIFICO'; payload: number }
  | { type: 'CALCULATE_FUND_START'; payload: { requestContext: CalculationRequestContext } }
  | { type: 'CALCULATE_FUND_SUCCESS'; payload: { requestContext: CalculationRequestContext; result: CalculationResult; checks: ComplianceCheck[] } }
  | { type: 'CALCULATE_FUND_ERROR'; payload: { requestContext: CalculationRequestContext; error: string } }
  | { type: 'CALCULATE_FUND_VALIDATION_FAILED'; payload: { requestContext: CalculationRequestContext; errors: Record<string, string> } }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_NORMATIVE_DATA_LOADING'; payload: boolean }
  | { type: 'SET_NORMATIVE_DATA'; payload: NormativeData }
  | { type: 'SET_ERROR'; payload: string | undefined }
  | { type: 'SET_VALIDATION_ERRORS'; payload: Record<string, string> }
  | { type: 'SET_ACTIVE_TAB'; payload: string }
  | { type: 'ADD_ART23_EMPLOYEE_DETAIL'; payload: { yearType: '2018' | 'annoRif'; detail: any } }
  | { type: 'UPDATE_ART23_EMPLOYEE_DETAIL'; payload: { yearType: '2018' | 'annoRif'; detail: any } }
  | { type: 'REMOVE_ART23_EMPLOYEE_DETAIL'; payload: { yearType: '2018' | 'annoRif'; id: string } }
  | { type: 'RECONCILE_ART33_PERSONNEL_2027'; payload: {
    scope: string; userId: string; basis: string; choices: Art33PersonnelChoice[]; newIds: Record<string, string>;
  } }
  | { type: 'ADD_PERSONALE_SERVIZIO_DETTAGLIO'; payload: any }
  | { type: 'UPDATE_PERSONALE_SERVIZIO_DETTAGLIO'; payload: { id: string; changes: any } }
  | { type: 'REMOVE_PERSONALE_SERVIZIO_DETTAGLIO'; payload: { id: string } }
  | { type: 'SET_PERSONALE_SERVIZIO_DETTAGLI'; payload: any[] }
  | { type: 'UPDATE_PERSONALE_SERVIZIO_LOTTO'; payload: { scope: string; userId: string } & (
    { operation: 'append'; rows: PersonaleServizioDettaglio[] } | { operation: 'undo'; ids: string[] }
  ) }
  | { type: 'UPDATE_PERSONALE_SERVIZIO_MANUAL_MODE'; payload: { isManualMode: boolean; manualProgressioni?: number; manualIndennita?: number } }
  | { type: 'UPDATE_SIMULATORE_INPUT'; payload: any }
  | { type: 'UPDATE_SIMULATORE_RISULTATI'; payload: any | undefined }
  | { type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA'; payload: any; meta?: { source: 'manual' | 'wizard2026' | 'system' } }
  | { type: 'UPDATE_FONDO_ELEVATE_QUALIFICAZIONI_DATA'; payload: any; meta?: { source: 'manual' | 'wizard2026' | 'system' } }
  | { type: 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA'; payload: any; meta?: { source: 'manual' | 'wizard2026' | 'system' } }
  | { type: 'UPDATE_FONDO_DIRIGENZA_DATA'; payload: any }
  | { type: 'UPDATE_CALCOLATO_INCREMENTO_PNRR3'; payload: number | undefined }
  | { type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA'; payload: any }
  | { type: 'UPDATE_EMPLOYEE_COUNT'; payload: { category: any; count?: number } }
  | { type: 'LOAD_STATE_FROM_DB'; payload: Partial<AppState>; meta?: { scheduleFundCalculation?: boolean; approvedReplacement?: boolean } }
  | { type: 'SET_ENTITIES'; payload: Entity[] }
  | { type: 'SET_CURRENT_ENTITY'; payload: Entity }
  | { type: 'UPDATE_ENTITY_NAME'; payload: string }
  | { type: 'SET_SELECTED_ARTICLE'; payload: string | undefined }
  | { type: 'SET_SELECTED_SCHEDA'; payload: string | undefined }
  | { type: 'SET_SELECTED_PARERE_ARAN'; payload: string | undefined }
  | { type: 'IMPORT_FUND_DATA'; payload: any }
  | { type: 'RESTORE_SNAPSHOT_RECOVERY'; payload: { values: FundData; sources?: AppState['localSources'] } }
  | { type: 'IMPORT_DATI_GENERALI_CSV'; payload: Partial<FundData> }
  | { type: 'SET_YEAR_SWITCHING'; payload: boolean }
  | { type: 'SET_YEAR_SWITCH_ERROR'; payload: string | undefined }
  | { type: 'SET_PENDING_DRAFT'; payload: { fundData: FundData; sources: Record<string, 'manual' | 'wizard2026' | 'system'>; metadata: any } }
  | { type: 'CLEAR_PENDING_DRAFT' }
  | { type: 'UPDATE_LOCAL_SOURCES'; payload: Record<string, 'manual' | 'wizard2026' | 'system'> };

