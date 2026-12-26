import {
  arrayUnion,
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, testFirestoreConnection } from './firebase';
import { dispatchToProviders, initProviders, registerAnalyticsProvider } from './providers';
import type {
  AnalyticsConfig,
  AnalyticsProvider,
  DebugLogEntry,
  DeviceType,
  EventName,
  EventProperties,
  QueuedEvent,
  UtmAttribution,
} from './types';
import {
  generateId,
  isValidProjectId,
  LIMITS,
  normalizePath,
  parseSourceFromReferrer,
  sanitizeConversionValue,
  sanitizeEventType,
  sanitizeProperties,
  toDateKey,
  toSafeSlug,
  toVisitorShortCode,
  truncate,
} from './validation';

const DEFAULT_CONVERSION_EVENTS = [
  'purchase',
  'order_submit',
  'whatsapp_order_click',
  'signup',
];

const IMMEDIATE_FLUSH_EVENTS = new Set([
  'purchase',
  'checkout_start',
  'form_submit',
  'signup',
  'order_submit',
  'whatsapp_order_click',
]);

const VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year
const DEDUPE_WINDOW_MS = 500;
const MAX_RETRIES = 3;

function readCookie(name: string): string | null {
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

function writeCookie(name: string, value: string, maxAgeSeconds: number): void {
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`;
  } catch {
    // Ignore cookie access errors in restricted environments
  }
}

function safeGetStorage(store: 'local' | 'session', key: string): string | null {
  try {
    const target = store === 'local' ? window.localStorage : window.sessionStorage;
    return target.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(store: 'local' | 'session', key: string, value: string): void {
  try {
    const target = store === 'local' ? window.localStorage : window.sessionStorage;
    target.setItem(key, value);
  } catch {
    // Ignore quota or privacy mode errors
  }
}

function detectDevice(): DeviceType {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  if (/ipad|tablet/.test(ua) || (width >= 768 && width <= 1024 && 'ontouchstart' in window)) {
    return 'tablet';
  }
  if (/mobi|android|iphone|ipod/.test(ua) || width < 768) {
    return 'mobile';
  }
  return 'desktop';
}

function detectBrowser(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\//i.test(ua) || /Opera/i.test(ua)) return 'Opera';
  if (/SamsungBrowser/i.test(ua)) return 'Samsung Internet';
  if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) return 'Chrome';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  return 'Other';
}

function getScreenSize(): string {
  if (typeof window === 'undefined') return '0x0';
  return truncate(`${window.screen?.width || window.innerWidth}x${window.screen?.height || window.innerHeight}`, LIMITS.screenSize);
}

function captureUtmParams(): UtmAttribution {
  if (typeof window === 'undefined') {
    return { utmSource: '', utmMedium: '', utmCampaign: '', utmTerm: '', utmContent: '' };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    utmSource: truncate(params.get('utm_source') || '', LIMITS.utmSource),
    utmMedium: truncate(params.get('utm_medium') || '', LIMITS.utmMedium),
    utmCampaign: truncate(params.get('utm_campaign') || '', LIMITS.utmCampaign),
    utmTerm: truncate(params.get('utm_term') || '', LIMITS.utmTerm),
    utmContent: truncate(params.get('utm_content') || '', LIMITS.utmContent),
  };
}

class AnalyticsEngine {
  private config: Required<
    Pick<
      AnalyticsConfig,
      | 'projectId'
      | 'debug'
      | 'batchSize'
      | 'flushIntervalMs'
      | 'sessionTimeoutMs'
      | 'autoPageViews'
      | 'autoInteractions'
    >
  > & {
    excludePaths: string[];
    conversionEvents: Set<string>;
  } | null = null;

  private initialized = false;
  private visitorId = '';
  private sessionId = '';
  private sessionStartedAtMs = 0;
  private isNewVisitor = false;
  private isReturningVisitor = false;
  private pendingNewVisitorFlag = false;
  private pendingNewSessionFlag = false;
  private lastKnownPath = '';
  private lastTrackedPageAtMs = 0;
  private sessionReferrer = '';
  private sessionUtm: UtmAttribution = {
    utmSource: '',
    utmMedium: '',
    utmCampaign: '',
    utmTerm: '',
    utmContent: '',
  };

  private queue: QueuedEvent[] = [];
  private debugLogs: DebugLogEntry[] = [];
  private flushTimer: number | null = null;
  private isFlushing = false;
  private lastEventSignature = '';
  private lastEventSignatureAtMs = 0;
  private retryCount = 0;

  private cleanupFns: Array<() => void> = [];

  public init(options: AnalyticsConfig): void {
    if (typeof window === 'undefined') return;

    const cleanProjectId = options.projectId.trim().toLowerCase();
    if (!isValidProjectId(cleanProjectId)) {
      console.error(`[Analytics] Invalid projectId "${options.projectId}". Use lowercase letters, numbers, hyphens, or underscores.`);
      return;
    }

    if (this.initialized && this.config?.projectId === cleanProjectId) {
      return;
    }

    this.destroy();

    this.config = {
      projectId: cleanProjectId,
      debug: Boolean(options.debug),
      batchSize: Math.max(1, Math.min(options.batchSize ?? 6, 20)),
      flushIntervalMs: Math.max(1000, options.flushIntervalMs ?? 4000),
      sessionTimeoutMs: Math.max(60000, options.sessionTimeoutMs ?? 30 * 60 * 1000),
      autoPageViews: options.autoPageViews ?? true,
      autoInteractions: options.autoInteractions ?? true,
      excludePaths: options.excludePaths ?? ['/admin'],
      conversionEvents: new Set(options.conversionEvents ?? DEFAULT_CONVERSION_EVENTS),
    };

    initProviders(options);
    this.initIdentity();
    this.attachListeners();
    void testFirestoreConnection();

    this.initialized = true;
    this.logDebug('info', `Analytics initialized for project "${cleanProjectId}"`, {
      visitorId: this.visitorId,
      sessionId: this.sessionId,
      isNewVisitor: this.isNewVisitor,
      isReturningVisitor: this.isReturningVisitor,
      utm: this.sessionUtm,
    });

    if (this.config.autoPageViews && !this.isExcludedPath(window.location.pathname)) {
      this.trackPageView();
    }
  }

  public registerProvider(provider: AnalyticsProvider): void {
    registerAnalyticsProvider(provider);
  }

  public track(eventName: EventName, properties?: EventProperties): void {
    if (!this.initialized || !this.config || typeof window === 'undefined') return;

    const currentPath = normalizePath(window.location.pathname);
    if (this.isExcludedPath(currentPath)) return;

    this.refreshSessionIfExpired();

    const eventType = sanitizeEventType(String(eventName));
    const now = Date.now();
    const cleanProps = sanitizeProperties(properties);
    const label =
      typeof properties?.label === 'string'
        ? truncate(properties.label, LIMITS.label)
        : typeof properties?.productName === 'string'
          ? truncate(properties.productName, LIMITS.label)
          : undefined;

    // Deduplicate rapid accidental duplicate events (500ms window)
    const signature = `${eventType}|${currentPath}|${label || ''}`;
    if (signature === this.lastEventSignature && now - this.lastEventSignatureAtMs < DEDUPE_WINDOW_MS) {
      this.logDebug('deduped', `Skipped duplicate event "${eventType}"`, { signature });
      return;
    }
    this.lastEventSignature = signature;
    this.lastEventSignatureAtMs = now;

    const isConversion = this.config.conversionEvents.has(eventType);
    const conversionValue = isConversion ? sanitizeConversionValue(properties?.value ?? properties?.price) : 0;
    const currency =
      typeof properties?.currency === 'string'
        ? truncate(properties.currency.toUpperCase(), LIMITS.currency)
        : 'NGN';

    const sessionDurationSeconds = Math.min(
      86400,
      Math.max(0, Math.round((now - this.sessionStartedAtMs) / 1000))
    );

    const queued: QueuedEvent = {
      projectId: this.config.projectId,
      visitorId: this.visitorId,
      sessionId: this.sessionId,
      eventId: generateId('evt'),
      eventType,
      clientTimestamp: now,
      page: truncate(document.title || currentPath, LIMITS.page),
      path: currentPath,
      referrer: truncate(this.sessionReferrer, LIMITS.referrer),
      device: detectDevice(),
      browser: truncate(detectBrowser(), LIMITS.browser),
      screenSize: getScreenSize(),
      ...(label ? { label } : {}),
      ...(this.sessionUtm.utmSource ? { utmSource: this.sessionUtm.utmSource } : {}),
      ...(this.sessionUtm.utmMedium ? { utmMedium: this.sessionUtm.utmMedium } : {}),
      ...(this.sessionUtm.utmCampaign ? { utmCampaign: this.sessionUtm.utmCampaign } : {}),
      ...(this.sessionUtm.utmTerm ? { utmTerm: this.sessionUtm.utmTerm } : {}),
      ...(this.sessionUtm.utmContent ? { utmContent: this.sessionUtm.utmContent } : {}),
      isConversion,
      conversionValue,
      currency,
      properties: cleanProps,
      isNewSession: this.pendingNewSessionFlag,
      isNewVisitor: this.pendingNewVisitorFlag,
      isReturningVisitor: this.isReturningVisitor,
      sessionDurationSeconds,
    };

    // Consume one-time session/visitor initialization flags on first queued event
    this.pendingNewSessionFlag = false;
    this.pendingNewVisitorFlag = false;

    safeSetStorage('session', this.storageKey('last_activity'), String(now));
    this.queue.push(queued);

    // Fan out to optional external provider adapters (e.g. Meta Pixel later)
    dispatchToProviders(queued);

    this.logDebug('queued', `Queued "${eventType}" (${this.queue.length} in queue)`, queued);

    if (IMMEDIATE_FLUSH_EVENTS.has(eventType) || this.queue.length >= this.config.batchSize) {
      void this.flush();
    } else {
      this.scheduleFlush();
    }
  }

  public trackPageView(customPath?: string, customTitle?: string): void {
    if (!this.initialized || !this.config || typeof window === 'undefined') return;
    const path = normalizePath(customPath ?? window.location.pathname);
    if (this.isExcludedPath(path)) return;

    const now = Date.now();
    const prevPath = this.lastKnownPath;
    const prevDurationSeconds =
      prevPath && this.lastTrackedPageAtMs > 0
        ? Math.min(3600, Math.max(0, Math.round((now - this.lastTrackedPageAtMs) / 1000)))
        : 0;

    this.lastKnownPath = path;
    this.lastTrackedPageAtMs = now;

    this.track('page_view', {
      pageTitle: truncate(customTitle ?? document.title, LIMITS.page),
      path,
      ...(prevPath && prevPath !== path ? { previousPath: prevPath, timeOnPreviousPage: prevDurationSeconds } : {}),
    });
  }

  public async flush(): Promise<void> {
    if (!this.config || this.isFlushing || this.queue.length === 0) return;

    this.clearFlushTimer();
    this.isFlushing = true;

    const batchEvents = this.queue.splice(0, 15);
    this.logDebug('flush_start', `Flushing ${batchEvents.length} event(s) to Firestore...`);

    try {
      await this.commitBatchToFirestore(batchEvents);
      this.retryCount = 0;
      this.logDebug('flush_success', `Committed ${batchEvents.length} event(s) to Firestore.`);
    } catch (error) {
      this.retryCount += 1;
      this.logDebug('flush_error', 'Failed to commit analytics batch to Firestore.', error);

      if (this.retryCount <= MAX_RETRIES) {
        // Put events back at the front for exponential-backoff retry
        this.queue.unshift(...batchEvents);
        const delayMs = Math.min(15000, 1200 * 2 ** (this.retryCount - 1));
        this.logDebug('retry', `Retry ${this.retryCount}/${MAX_RETRIES} scheduled in ${delayMs}ms`);
        this.flushTimer = window.setTimeout(() => {
          this.flushTimer = null;
          void this.flush();
        }, delayMs);
      }
    } finally {
      this.isFlushing = false;
      if (this.queue.length > 0 && this.retryCount === 0) {
        this.scheduleFlush();
      }
    }
  }

  public getDebugState(): {
    projectId: string | null;
    visitorId: string;
    sessionId: string;
    queueLength: number;
    isReturningVisitor: boolean;
    logs: DebugLogEntry[];
  } {
    return {
      projectId: this.config?.projectId ?? null,
      visitorId: this.visitorId,
      sessionId: this.sessionId,
      queueLength: this.queue.length,
      isReturningVisitor: this.isReturningVisitor,
      logs: [...this.debugLogs],
    };
  }

  public destroy(): void {
    this.clearFlushTimer();
    for (const cleanup of this.cleanupFns) {
      try {
        cleanup();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.cleanupFns = [];
    this.initialized = false;
  }

  private storageKey(suffix: string): string {
    const pid = this.config?.projectId ?? 'default';
    return `sg_analytics_${pid}_${suffix}`;
  }

  private isExcludedPath(pathname: string): boolean {
    if (!this.config) return true;
    const normalized = normalizePath(pathname);
    return this.config.excludePaths.some(
      (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
    );
  }

  private initIdentity(): void {
    if (!this.config) return;
    const cookieName = `sg_vid_${this.config.projectId.replace(/[^a-z0-9]/g, '')}`;
    const existingVisitor =
      readCookie(cookieName) || safeGetStorage('local', this.storageKey('visitor_id'));

    if (existingVisitor && existingVisitor.length >= 6) {
      this.visitorId = truncate(existingVisitor, LIMITS.visitorId);
      this.isNewVisitor = false;
      this.isReturningVisitor = true;
    } else {
      this.visitorId = generateId('vis');
      this.isNewVisitor = true;
      this.isReturningVisitor = false;
      this.pendingNewVisitorFlag = true;
    }

    writeCookie(cookieName, this.visitorId, VISITOR_COOKIE_MAX_AGE);
    safeSetStorage('local', this.storageKey('visitor_id'), this.visitorId);

    this.startOrResumeSession();
  }

  private startOrResumeSession(): void {
    if (!this.config) return;
    const now = Date.now();
    const savedSession = safeGetStorage('session', this.storageKey('session_id'));
    const savedStart = Number(safeGetStorage('session', this.storageKey('session_start')) || 0);
    const savedLast = Number(safeGetStorage('session', this.storageKey('last_activity')) || 0);

    const isFresh =
      !savedSession ||
      !savedLast ||
      now - savedLast > this.config.sessionTimeoutMs;

    if (isFresh) {
      this.sessionId = generateId('ses');
      this.sessionStartedAtMs = now;
      this.pendingNewSessionFlag = true;

      // Capture fresh referrer & UTM parameters at session start
      const rawRef = document.referrer || '';
      const sameOrigin = rawRef.startsWith(window.location.origin);
      this.sessionReferrer = sameOrigin ? '' : truncate(rawRef, LIMITS.referrer);
      this.sessionUtm = captureUtmParams();

      safeSetStorage('session', this.storageKey('session_id'), this.sessionId);
      safeSetStorage('session', this.storageKey('session_start'), String(now));
      safeSetStorage('session', this.storageKey('last_activity'), String(now));
      safeSetStorage('session', this.storageKey('referrer'), this.sessionReferrer);
      safeSetStorage('session', this.storageKey('utm'), JSON.stringify(this.sessionUtm));
    } else {
      this.sessionId = truncate(savedSession, LIMITS.sessionId);
      this.sessionStartedAtMs = savedStart > 0 ? savedStart : now;
      this.pendingNewSessionFlag = false;
      this.sessionReferrer = safeGetStorage('session', this.storageKey('referrer')) || '';
      try {
        const parsedUtm = JSON.parse(safeGetStorage('session', this.storageKey('utm')) || '{}');
        this.sessionUtm = {
          utmSource: truncate(parsedUtm.utmSource || '', LIMITS.utmSource),
          utmMedium: truncate(parsedUtm.utmMedium || '', LIMITS.utmMedium),
          utmCampaign: truncate(parsedUtm.utmCampaign || '', LIMITS.utmCampaign),
          utmTerm: truncate(parsedUtm.utmTerm || '', LIMITS.utmTerm),
          utmContent: truncate(parsedUtm.utmContent || '', LIMITS.utmContent),
        };
      } catch {
        this.sessionUtm = captureUtmParams();
      }
    }
  }

  private refreshSessionIfExpired(): void {
    if (!this.config) return;
    const savedLast = Number(safeGetStorage('session', this.storageKey('last_activity')) || 0);
    if (savedLast > 0 && Date.now() - savedLast > this.config.sessionTimeoutMs) {
      this.startOrResumeSession();
    }
  }

  private attachListeners(): void {
    if (!this.config) return;

    // 1. Flush queue before visitor leaves or backgrounds the tab
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void this.flush();
      }
    };
    const onPageHide = () => {
      void this.flush();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    this.cleanupFns.push(() => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    });

    // 2. SPA history navigation interception (React/Vite/Next-friendly, no reloads)
    if (this.config.autoPageViews) {
      let lastHref = window.location.pathname;
      const checkRouteChange = () => {
        const nextPath = normalizePath(window.location.pathname);
        if (nextPath !== lastHref) {
          lastHref = nextPath;
          if (!this.isExcludedPath(nextPath)) {
            this.trackPageView(nextPath);
          }
        }
      };

      const origPush = window.history.pushState.bind(window.history);
      const origReplace = window.history.replaceState.bind(window.history);

      window.history.pushState = (...args: Parameters<History['pushState']>) => {
        origPush(...args);
        checkRouteChange();
      };
      window.history.replaceState = (...args: Parameters<History['replaceState']>) => {
        origReplace(...args);
        checkRouteChange();
      };

      window.addEventListener('popstate', checkRouteChange);

      this.cleanupFns.push(() => {
        window.history.pushState = origPush;
        window.history.replaceState = origReplace;
        window.removeEventListener('popstate', checkRouteChange);
      });
    }

    // 3. Optional declarative data-analytics-event / data-analytics-label delegation
    if (this.config.autoInteractions) {
      const onClick = (event: MouseEvent) => {
        const target = event.target as HTMLElement | null;
        if (!target) return;
        const trackedEl = target.closest<HTMLElement>('[data-analytics-event]');
        if (!trackedEl) return;

        const eventName = trackedEl.dataset.analyticsEvent;
        if (!eventName) return;

        const label =
          trackedEl.dataset.analyticsLabel ||
          trackedEl.getAttribute('aria-label') ||
          trackedEl.textContent?.trim().slice(0, 80) ||
          '';

        const extra: EventProperties = {
          ...(label ? { label } : {}),
          element: trackedEl.tagName.toLowerCase(),
        };

        if (trackedEl.dataset.analyticsValue) {
          extra.value = sanitizeConversionValue(trackedEl.dataset.analyticsValue);
        }
        if (trackedEl.dataset.analyticsProductId) {
          extra.productId = truncate(trackedEl.dataset.analyticsProductId, 64);
        }

        this.track(eventName, extra);
      };

      document.addEventListener('click', onClick, { capture: true, passive: true });
      this.cleanupFns.push(() => {
        document.removeEventListener('click', onClick, { capture: true });
      });
    }
  }

  private scheduleFlush(): void {
    if (!this.config || this.flushTimer !== null) return;
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, this.config.flushIntervalMs);
  }

  private clearFlushTimer(): void {
    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
  }

  private logDebug(type: DebugLogEntry['type'], message: string, payload?: unknown): void {
    if (!this.config?.debug) return;
    const entry: DebugLogEntry = {
      id: generateId('dbg'),
      timestamp: Date.now(),
      type,
      message,
      payload,
    };
    this.debugLogs.unshift(entry);
    if (this.debugLogs.length > 60) {
      this.debugLogs.pop();
    }
    const prefix = `[SevenGreens Analytics:${this.config.projectId}]`;
    if (type === 'flush_error') {
      console.error(prefix, message, payload ?? '');
    } else {
      console.info(prefix, message, payload ?? '');
    }
  }

  private async commitBatchToFirestore(events: QueuedEvent[]): Promise<void> {
    if (!this.config || events.length === 0) return;

    const projectId = this.config.projectId;
    const dateKey = toDateKey();
    const statKey = `${projectId}__${dateKey}`;
    const visitorKey = `${projectId}__${this.visitorId}`;
    const sessionKey = `${projectId}__${this.sessionId}`;

    let pageViewDelta = 0;
    let eventDelta = events.length;
    let conversionDelta = 0;
    let conversionValueDelta = 0;
    let newSessionDelta = 0;
    let newVisitorDelta = 0;
    let returningVisitorDelta = 0;
    let maxDuration = 0;

    const uniquePaths = new Set<string>();
    const pageDeltas = new Map<string, { page: string; path: string; views: number; time: number; exits: number }>();
    const eventDeltas = new Map<string, { eventType: string; count: number; conversions: number }>();

    const firstEvent = events[0];
    const lastEvent = events[events.length - 1];

    const batch = writeBatch(db);

    for (const evt of events) {
      if (evt.isNewSession) {
        newSessionDelta += 1;
        if (evt.isNewVisitor) newVisitorDelta += 1;
        else if (evt.isReturningVisitor) returningVisitorDelta += 1;
      }
      if (evt.eventType === 'page_view') {
        pageViewDelta += 1;
        uniquePaths.add(evt.path);
        const pageKey = toSafeSlug(evt.path === '/' ? 'home' : evt.path, 'home', 80);
        const existingPage = pageDeltas.get(pageKey) ?? {
          page: evt.page,
          path: evt.path,
          views: 0,
          time: 0,
          exits: 0,
        };
        existingPage.views += 1;
        pageDeltas.set(pageKey, existingPage);

        const timeOnPrev = Number(evt.properties.timeOnPreviousPage || 0);
        const prevPath = typeof evt.properties.previousPath === 'string' ? evt.properties.previousPath : '';
        if (prevPath && timeOnPrev > 0) {
          const prevKey = toSafeSlug(prevPath === '/' ? 'home' : prevPath, 'home', 80);
          const prevAgg = pageDeltas.get(prevKey) ?? {
            page: prevPath,
            path: prevPath,
            views: 0,
            time: 0,
            exits: 0,
          };
          prevAgg.time += Math.min(3600, timeOnPrev);
          prevAgg.exits += 1;
          pageDeltas.set(prevKey, prevAgg);
        }
      }

      if (evt.isConversion) {
        conversionDelta += 1;
        conversionValueDelta += evt.conversionValue;
      }

      maxDuration = Math.max(maxDuration, evt.sessionDurationSeconds);

      const evAgg = eventDeltas.get(evt.eventType) ?? {
        eventType: evt.eventType,
        count: 0,
        conversions: 0,
      };
      evAgg.count += 1;
      if (evt.isConversion) evAgg.conversions += 1;
      eventDeltas.set(evt.eventType, evAgg);

      // 1. Write raw immutable event document
      const eventDoc: Record<string, unknown> = {
        projectId: evt.projectId,
        visitorId: evt.visitorId,
        sessionId: evt.sessionId,
        eventId: evt.eventId,
        eventType: evt.eventType,
        timestamp: serverTimestamp(),
        clientTimestamp: evt.clientTimestamp,
        page: evt.page,
        path: evt.path,
        referrer: evt.referrer,
        device: evt.device,
        browser: evt.browser,
        screenSize: evt.screenSize,
        isConversion: evt.isConversion,
        properties: evt.properties,
      };
      if (evt.label) eventDoc.label = evt.label;
      if (evt.utmSource) eventDoc.utmSource = evt.utmSource;
      if (evt.utmMedium) eventDoc.utmMedium = evt.utmMedium;
      if (evt.utmCampaign) eventDoc.utmCampaign = evt.utmCampaign;
      if (evt.utmTerm) eventDoc.utmTerm = evt.utmTerm;
      if (evt.utmContent) eventDoc.utmContent = evt.utmContent;

      batch.set(doc(db, 'events', evt.eventId), eventDoc);

      // 2. Write dedicated conversion document for fast attribution reporting
      if (evt.isConversion) {
        const source = evt.utmSource || parseSourceFromReferrer(evt.referrer);
        const convDoc: Record<string, unknown> = {
          projectId: evt.projectId,
          visitorId: evt.visitorId,
          sessionId: evt.sessionId,
          eventId: evt.eventId,
          eventType: evt.eventType,
          timestamp: serverTimestamp(),
          path: evt.path,
          value: evt.conversionValue,
          currency: evt.currency,
          source,
          properties: evt.properties,
        };
        if (evt.utmMedium) convDoc.medium = evt.utmMedium;
        if (evt.utmCampaign) convDoc.campaign = evt.utmCampaign;
        if (evt.label) convDoc.label = evt.label;

        batch.set(doc(db, 'conversions', evt.eventId), convDoc);
      }
    }

    // 3. Daily aggregate rollup document (ultra-low dashboard read cost)
    const dailyStatRef = doc(db, 'dailyStats', statKey);
    batch.set(
      dailyStatRef,
      {
        projectId,
        date: dateKey,
        pageViews: increment(pageViewDelta),
        events: increment(eventDelta),
        sessions: increment(newSessionDelta),
        newVisitors: increment(newVisitorDelta),
        returningVisitors: increment(returningVisitorDelta),
        conversions: increment(conversionDelta),
        conversionValue: increment(conversionValueDelta),
        bounces: increment(0),
        totalDurationSeconds: increment(0),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    // 4. Daily per-page subcollection rollups
    for (const [pageKey, agg] of pageDeltas.entries()) {
      batch.set(
        doc(db, 'dailyStats', statKey, 'pages', pageKey),
        {
          projectId,
          date: dateKey,
          page: agg.page,
          path: agg.path,
          views: increment(agg.views),
          totalTimeSeconds: increment(agg.time),
          exits: increment(agg.exits),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    // 5. Daily per-event subcollection rollups
    for (const [evType, agg] of eventDeltas.entries()) {
      batch.set(
        doc(db, 'dailyStats', statKey, 'events', evType),
        {
          projectId,
          date: dateKey,
          eventType: agg.eventType,
          count: increment(agg.count),
          conversions: increment(agg.conversions),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    // 6. Daily traffic attribution rollup
    const source = this.sessionUtm.utmSource || parseSourceFromReferrer(this.sessionReferrer);
    const medium = this.sessionUtm.utmMedium || (source === 'direct' ? 'none' : 'referral');
    const campaign = this.sessionUtm.utmCampaign || 'none';
    const sourceKey = toSafeSlug(`${source}__${medium}__${campaign}`, 'direct_none_none', 96);

    batch.set(
      doc(db, 'dailyStats', statKey, 'sources', sourceKey),
      {
        projectId,
        date: dateKey,
        source,
        medium,
        campaign,
        sessions: increment(newSessionDelta),
        visitors: increment(newVisitorDelta + returningVisitorDelta),
        engagedSessions: increment(eventDelta > 1 || pageViewDelta > 1 || conversionDelta > 0 ? newSessionDelta : 0),
        conversions: increment(conversionDelta),
        conversionValue: increment(conversionValueDelta),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    await batch.commit();

    // 7. Update anonymous visitor profile (create once, then monotonic counter updates)
    const visitorRef = doc(db, 'visitors', visitorKey);
    const visitorCreatedFlag = safeGetStorage('local', this.storageKey('visitor_doc_created'));

    const writeVisitorCreate = async () => {
      const payload: Record<string, unknown> = {
        projectId,
        visitorId: this.visitorId,
        shortCode: toVisitorShortCode(this.visitorId),
        firstSeenAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
        isReturning: this.isReturningVisitor,
        sessionCount: 1,
        pageViewCount: pageViewDelta,
        eventCount: eventDelta,
        conversionCount: conversionDelta,
        firstLandingPage: firstEvent.path,
        firstReferrer: this.sessionReferrer,
        lastDevice: lastEvent.device,
        lastBrowser: lastEvent.browser,
        lastScreenSize: lastEvent.screenSize,
      };
      if (this.sessionUtm.utmSource) payload.firstUtmSource = this.sessionUtm.utmSource;
      if (this.sessionUtm.utmMedium) payload.firstUtmMedium = this.sessionUtm.utmMedium;
      if (this.sessionUtm.utmCampaign) payload.firstUtmCampaign = this.sessionUtm.utmCampaign;
      if (this.sessionUtm.utmTerm) payload.firstUtmTerm = this.sessionUtm.utmTerm;
      if (this.sessionUtm.utmContent) payload.firstUtmContent = this.sessionUtm.utmContent;

      await setDoc(visitorRef, payload);
      safeSetStorage('local', this.storageKey('visitor_doc_created'), '1');
    };

    if (!visitorCreatedFlag) {
      try {
        await writeVisitorCreate();
      } catch {
        // Fallback if doc already existed from another tab
        await updateDoc(visitorRef, {
          lastSeenAt: serverTimestamp(),
          isReturning: true,
          sessionCount: increment(newSessionDelta > 0 ? 1 : 0),
          pageViewCount: increment(pageViewDelta),
          eventCount: increment(eventDelta),
          conversionCount: increment(conversionDelta),
          lastDevice: lastEvent.device,
          lastBrowser: lastEvent.browser,
          lastScreenSize: lastEvent.screenSize,
        });
        safeSetStorage('local', this.storageKey('visitor_doc_created'), '1');
      }
    } else {
      try {
        await updateDoc(visitorRef, {
          lastSeenAt: serverTimestamp(),
          isReturning: this.isReturningVisitor || newSessionDelta > 0,
          sessionCount: increment(newSessionDelta > 0 ? 1 : 0),
          pageViewCount: increment(pageViewDelta),
          eventCount: increment(eventDelta),
          conversionCount: increment(conversionDelta),
          lastDevice: lastEvent.device,
          lastBrowser: lastEvent.browser,
          lastScreenSize: lastEvent.screenSize,
        });
      } catch {
        await writeVisitorCreate();
      }
    }

    // 8. Update session aggregate (create once, then duration/pages/counter updates)
    const sessionRef = doc(db, 'sessions', sessionKey);
    const sessionCreatedFlag = safeGetStorage('session', this.storageKey('session_doc_created'));
    const pagesArray = Array.from(uniquePaths);
    const isBounce = pageViewDelta <= 1 && eventDelta <= 1 && conversionDelta === 0 && maxDuration < 15;

    const writeSessionCreate = async () => {
      const payload: Record<string, unknown> = {
        projectId,
        visitorId: this.visitorId,
        sessionId: this.sessionId,
        startedAt: serverTimestamp(),
        lastActivityAt: serverTimestamp(),
        durationSeconds: maxDuration,
        entryPage: firstEvent.path,
        exitPage: lastEvent.path,
        pagesVisited: pagesArray.length > 0 ? pagesArray.slice(0, LIMITS.pagesVisited) : [firstEvent.path],
        pageViewCount: pageViewDelta,
        eventCount: eventDelta,
        conversionCount: conversionDelta,
        isBounce,
        referrer: this.sessionReferrer,
        device: lastEvent.device,
        browser: lastEvent.browser,
        screenSize: lastEvent.screenSize,
      };
      if (this.sessionUtm.utmSource) payload.utmSource = this.sessionUtm.utmSource;
      if (this.sessionUtm.utmMedium) payload.utmMedium = this.sessionUtm.utmMedium;
      if (this.sessionUtm.utmCampaign) payload.utmCampaign = this.sessionUtm.utmCampaign;
      if (this.sessionUtm.utmTerm) payload.utmTerm = this.sessionUtm.utmTerm;
      if (this.sessionUtm.utmContent) payload.utmContent = this.sessionUtm.utmContent;

      await setDoc(sessionRef, payload);
      safeSetStorage('session', this.storageKey('session_doc_created'), '1');
    };

    if (!sessionCreatedFlag) {
      try {
        await writeSessionCreate();
      } catch {
        const updatePayload: Record<string, unknown> = {
          lastActivityAt: serverTimestamp(),
          durationSeconds: maxDuration,
          exitPage: lastEvent.path,
          pageViewCount: increment(pageViewDelta),
          eventCount: increment(eventDelta),
          conversionCount: increment(conversionDelta),
          isBounce: false,
        };
        if (pagesArray.length > 0) {
          updatePayload.pagesVisited = arrayUnion(...pagesArray.slice(0, 10));
        }
        await updateDoc(sessionRef, updatePayload);
        safeSetStorage('session', this.storageKey('session_doc_created'), '1');
      }
    } else {
      try {
        const updatePayload: Record<string, unknown> = {
          lastActivityAt: serverTimestamp(),
          durationSeconds: maxDuration,
          exitPage: lastEvent.path,
          pageViewCount: increment(pageViewDelta),
          eventCount: increment(eventDelta),
          conversionCount: increment(conversionDelta),
          isBounce: false,
        };
        if (pagesArray.length > 0) {
          updatePayload.pagesVisited = arrayUnion(...pagesArray.slice(0, 10));
        }
        await updateDoc(sessionRef, updatePayload);
      } catch {
        await writeSessionCreate();
      }
    }
  }
}

export const Analytics = new AnalyticsEngine();

export function trackEvent(eventName: EventName, properties?: EventProperties): void {
  Analytics.track(eventName, properties);
}
