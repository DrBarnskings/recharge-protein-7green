export { Analytics, trackEvent } from './sdk';
export {
  registerAnalyticsProvider,
  createMetaPixelEventMap,
} from './providers';
export {
  db,
  auth,
  googleProvider,
  DEFAULT_PROJECT_ID,
  ADMIN_EMAIL_ALLOWLIST,
  OperationType,
  handleFirestoreError,
  testFirestoreConnection,
} from './firebase';
export {
  listProjects,
  upsertProject,
  ensureDefaultProject,
  fetchDashboardSnapshot,
  fetchVisitorJourney,
  subscribeToRealtimeEvents,
} from './queries';
export type {
  AnalyticsConfig,
  AnalyticsEventRecord,
  AnalyticsProvider,
  AttributionRow,
  ConversionRecord,
  DailyStatRecord,
  DashboardSnapshot,
  DateRangePreset,
  DebugLogEntry,
  DeviceType,
  EventAggregateRow,
  EventName,
  EventProperties,
  PageAggregateRow,
  ProjectRecord,
  QueuedEvent,
  SessionRecord,
  StandardEventName,
  VisitorRecord,
} from './types';
