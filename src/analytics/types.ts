import type { Timestamp } from 'firebase/firestore';

export type DeviceType = 'mobile' | 'tablet' | 'desktop';

export type StandardEventName =
  | 'page_view'
  | 'button_click'
  | 'link_click'
  | 'form_start'
  | 'form_submit'
  | 'search'
  | 'product_view'
  | 'vendor_view'
  | 'add_to_cart'
  | 'remove_from_cart'
  | 'checkout_start'
  | 'purchase'
  | 'login'
  | 'signup'
  | 'logout'
  | 'custom_event';

export type EventName = StandardEventName | (string & {});

export type EventProperties = Record<string, string | number | boolean | null | undefined>;

export interface UtmAttribution {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmTerm: string;
  utmContent: string;
}

export interface AnalyticsConfig {
  projectId: string;
  debug?: boolean;
  batchSize?: number;
  flushIntervalMs?: number;
  sessionTimeoutMs?: number;
  autoPageViews?: boolean;
  autoInteractions?: boolean;
  excludePaths?: string[];
  conversionEvents?: string[];
}

export interface QueuedEvent {
  projectId: string;
  visitorId: string;
  sessionId: string;
  eventId: string;
  eventType: string;
  clientTimestamp: number;
  page: string;
  path: string;
  referrer: string;
  device: DeviceType;
  browser: string;
  screenSize: string;
  label?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  isConversion: boolean;
  conversionValue: number;
  currency: string;
  properties: Record<string, string | number | boolean>;
  isNewSession: boolean;
  isNewVisitor: boolean;
  isReturningVisitor: boolean;
  sessionDurationSeconds: number;
}

export interface AnalyticsProvider {
  name: string;
  init?(config: AnalyticsConfig): void;
  track(event: QueuedEvent): void | Promise<void>;
}

// -----------------------------------------------------------------------------
// Firestore Dashboard Read Models
// -----------------------------------------------------------------------------
export interface ProjectRecord {
  projectId: string;
  name: string;
  domain?: string;
  retentionDays?: number;
  metaPixelEnabled?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface VisitorRecord {
  id: string;
  projectId: string;
  visitorId: string;
  shortCode: string;
  firstSeenAt?: Timestamp | null;
  lastSeenAt?: Timestamp | null;
  isReturning: boolean;
  sessionCount: number;
  pageViewCount: number;
  eventCount: number;
  conversionCount: number;
  firstLandingPage: string;
  firstReferrer: string;
  firstUtmSource?: string;
  firstUtmMedium?: string;
  firstUtmCampaign?: string;
  lastDevice: DeviceType;
  lastBrowser: string;
  lastScreenSize: string;
}

export interface SessionRecord {
  id: string;
  projectId: string;
  visitorId: string;
  sessionId: string;
  startedAt?: Timestamp | null;
  lastActivityAt?: Timestamp | null;
  durationSeconds: number;
  entryPage: string;
  exitPage: string;
  pagesVisited: string[];
  pageViewCount: number;
  eventCount: number;
  conversionCount: number;
  isBounce: boolean;
  referrer: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  device: DeviceType;
  browser: string;
  screenSize: string;
}

export interface AnalyticsEventRecord {
  id: string;
  projectId: string;
  visitorId: string;
  sessionId: string;
  eventId: string;
  eventType: string;
  timestamp?: Timestamp | null;
  clientTimestamp: number;
  page: string;
  path: string;
  referrer: string;
  device: DeviceType;
  browser: string;
  screenSize: string;
  label?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  isConversion: boolean;
  properties: Record<string, string | number | boolean>;
}

export interface ConversionRecord {
  id: string;
  projectId: string;
  visitorId: string;
  sessionId: string;
  eventId: string;
  eventType: string;
  timestamp?: Timestamp | null;
  path: string;
  value: number;
  currency: string;
  source: string;
  medium?: string;
  campaign?: string;
  label?: string;
  properties: Record<string, string | number | boolean>;
}

export interface DailyStatRecord {
  id: string;
  projectId: string;
  date: string;
  pageViews: number;
  events: number;
  sessions: number;
  newVisitors: number;
  returningVisitors: number;
  conversions: number;
  conversionValue: number;
  bounces: number;
  totalDurationSeconds: number;
}

export interface PageAggregateRow {
  path: string;
  page: string;
  views: number;
  uniqueVisitors: number;
  avgTimeSeconds: number;
  exitRate: number;
}

export interface EventAggregateRow {
  eventType: string;
  count: number;
  uniqueVisitors: number;
  conversions: number;
  conversionShare: number;
}

export interface AttributionRow {
  key: string;
  source: string;
  medium: string;
  campaign: string;
  visitors: number;
  sessions: number;
  engagedSessions: number;
  engagementRate: number;
  conversions: number;
  conversionRate: number;
  conversionValue: number;
}

export interface DashboardSnapshot {
  dailySeries: DailyStatRecord[];
  totals: {
    totalVisitors: number;
    uniqueVisitors: number;
    returningVisitors: number;
    sessions: number;
    pageViews: number;
    events: number;
    conversions: number;
    conversionValue: number;
    conversionRate: number;
    avgSessionDurationSeconds: number;
    bounceRate: number;
  };
  topPages: PageAggregateRow[];
  topEvents: EventAggregateRow[];
  attribution: AttributionRow[];
  visitors: VisitorRecord[];
  sessions: SessionRecord[];
  conversions: ConversionRecord[];
}

export type DateRangePreset = '7d' | '14d' | '30d' | '90d' | 'all';

export interface DebugLogEntry {
  id: string;
  timestamp: number;
  type: 'queued' | 'flush_start' | 'flush_success' | 'flush_error' | 'retry' | 'deduped' | 'info';
  message: string;
  payload?: unknown;
}
