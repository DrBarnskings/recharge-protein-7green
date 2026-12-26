import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, DEFAULT_PROJECT_ID, handleFirestoreError, OperationType } from './firebase';
import type {
  AnalyticsEventRecord,
  AttributionRow,
  ConversionRecord,
  DailyStatRecord,
  DashboardSnapshot,
  DateRangePreset,
  EventAggregateRow,
  PageAggregateRow,
  ProjectRecord,
  SessionRecord,
  VisitorRecord,
} from './types';
import { isValidProjectId, toDateKey, truncate } from './validation';

function getStartDateString(range: DateRangePreset): string | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 7 : range === '14d' ? 14 : range === '30d' ? 30 : 90;
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - (days - 1));
  return toDateKey(date);
}

function buildDateBuckets(range: DateRangePreset): string[] {
  const days = range === '7d' ? 7 : range === '14d' ? 14 : range === '30d' ? 30 : range === '90d' ? 90 : 0;
  if (days === 0) return [];
  const buckets: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    buckets.push(toDateKey(d));
  }
  return buckets;
}

export async function listProjects(): Promise<ProjectRecord[]> {
  if (!auth.currentUser) return [];
  const path = 'projects';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ProjectRecord)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertProject(input: {
  projectId: string;
  name: string;
  domain?: string;
  retentionDays?: number;
  metaPixelEnabled?: boolean;
}): Promise<ProjectRecord> {
  if (!auth.currentUser) {
    throw new Error('Authentication required to manage projects.');
  }
  const cleanId = input.projectId.trim().toLowerCase();
  if (!isValidProjectId(cleanId)) {
    throw new Error('Project ID must be 2–64 lowercase letters, numbers, hyphens, or underscores.');
  }
  const path = `projects/${cleanId}`;
  const payload = {
    projectId: cleanId,
    name: truncate(input.name.trim() || cleanId, 80),
    domain: truncate(input.domain?.trim() || '', 180),
    retentionDays: Math.min(3650, Math.max(7, Number(input.retentionDays || 90))),
    metaPixelEnabled: Boolean(input.metaPixelEnabled),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'projects', cleanId), payload, { merge: false });
    return {
      projectId: cleanId,
      name: payload.name,
      domain: payload.domain,
      retentionDays: payload.retentionDays,
      metaPixelEnabled: payload.metaPixelEnabled,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureDefaultProject(): Promise<void> {
  if (!auth.currentUser) return;
  const projects = await listProjects();
  const hasDefault = projects.some((p) => p.projectId === DEFAULT_PROJECT_ID);
  if (!hasDefault) {
    try {
      await upsertProject({
        projectId: DEFAULT_PROJECT_ID,
        name: 'Seven Greens reCharge',
        domain: 'https://recharge-protein-7green.vercel.app',
        retentionDays: 90,
        metaPixelEnabled: false,
      });
    } catch {
      // Ignore duplicate race if created concurrently
    }
  }
}

export async function fetchDashboardSnapshot(
  projectId: string,
  range: DateRangePreset
): Promise<DashboardSnapshot> {
  if (!auth.currentUser) {
    throw new Error('Authentication required to read analytics.');
  }

  const startDate = getStartDateString(range);
  const maxDailyDocs = range === 'all' ? 120 : range === '90d' ? 90 : 35;

  // 1. Fetch pre-aggregated daily stats
  let dailyDocs: DailyStatRecord[] = [];
  try {
    const q = startDate
      ? query(
          collection(db, 'dailyStats'),
          where('projectId', '==', projectId),
          where('date', '>=', startDate),
          orderBy('date', 'desc'),
          limit(maxDailyDocs)
        )
      : query(
          collection(db, 'dailyStats'),
          where('projectId', '==', projectId),
          orderBy('date', 'desc'),
          limit(maxDailyDocs)
        );
    const snap = await getDocs(q);
    dailyDocs = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DailyStatRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'dailyStats');
  }

  // 2. Fetch recent visitors & sessions (bounded queries for unique counts, bounce, avg duration)
  let visitors: VisitorRecord[] = [];
  try {
    const q = query(
      collection(db, 'visitors'),
      where('projectId', '==', projectId),
      orderBy('lastSeenAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    visitors = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<VisitorRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'visitors');
  }

  let sessions: SessionRecord[] = [];
  try {
    const q = query(
      collection(db, 'sessions'),
      where('projectId', '==', projectId),
      orderBy('startedAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    sessions = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SessionRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sessions');
  }

  let conversions: ConversionRecord[] = [];
  try {
    const q = query(
      collection(db, 'conversions'),
      where('projectId', '==', projectId),
      orderBy('timestamp', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    conversions = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ConversionRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'conversions');
  }

  // 3. Roll up daily subcollections (pages, events, sources) for active date docs
  const pageMap = new Map<string, { page: string; path: string; views: number; time: number; exits: number; visitors: Set<string> }>();
  const eventMap = new Map<string, { eventType: string; count: number; conversions: number; visitors: Set<string> }>();
  const sourceMap = new Map<string, { source: string; medium: string; campaign: string; sessions: number; visitors: number; engagedSessions: number; conversions: number; conversionValue: number }>();

  const subReads = dailyDocs.slice(0, 30).map(async (stat) => {
    const [pagesSnap, eventsSnap, sourcesSnap] = await Promise.all([
      getDocs(query(collection(db, 'dailyStats', stat.id, 'pages'), limit(30))),
      getDocs(query(collection(db, 'dailyStats', stat.id, 'events'), limit(40))),
      getDocs(query(collection(db, 'dailyStats', stat.id, 'sources'), limit(30))),
    ]);

    pagesSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const path = String(data.path || '/');
      const existing = pageMap.get(path) ?? {
        page: String(data.page || path),
        path,
        views: 0,
        time: 0,
        exits: 0,
        visitors: new Set<string>(),
      };
      existing.views += Number(data.views || 0);
      existing.time += Number(data.totalTimeSeconds || 0);
      existing.exits += Number(data.exits || 0);
      pageMap.set(path, existing);
    });

    eventsSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const evType = String(data.eventType || 'custom_event');
      const existing = eventMap.get(evType) ?? {
        eventType: evType,
        count: 0,
        conversions: 0,
        visitors: new Set<string>(),
      };
      existing.count += Number(data.count || 0);
      existing.conversions += Number(data.conversions || 0);
      eventMap.set(evType, existing);
    });

    sourcesSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const source = String(data.source || 'direct');
      const medium = String(data.medium || 'none');
      const campaign = String(data.campaign || 'none');
      const key = `${source}|${medium}|${campaign}`;
      const existing = sourceMap.get(key) ?? {
        source,
        medium,
        campaign,
        sessions: 0,
        visitors: 0,
        engagedSessions: 0,
        conversions: 0,
        conversionValue: 0,
      };
      existing.sessions += Number(data.sessions || 0);
      existing.visitors += Number(data.visitors || 0);
      existing.engagedSessions += Number(data.engagedSessions || 0);
      existing.conversions += Number(data.conversions || 0);
      existing.conversionValue += Number(data.conversionValue || 0);
      sourceMap.set(key, existing);
    });
  });

  await Promise.all(subReads);

  // Enrich unique visitors per page from session logs
  for (const s of sessions) {
    const visited = Array.isArray(s.pagesVisited) ? s.pagesVisited : [s.entryPage];
    for (const p of visited) {
      const entry = pageMap.get(p);
      if (entry) {
        entry.visitors.add(s.visitorId);
      }
    }
  }

  // Enrich unique visitors per event from bounded recent events stream
  try {
    const recentEventsSnap = await getDocs(
      query(
        collection(db, 'events'),
        where('projectId', '==', projectId),
        orderBy('timestamp', 'desc'),
        limit(200)
      )
    );
    recentEventsSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const evType = String(data.eventType || '');
      const vid = String(data.visitorId || '');
      if (evType && vid) {
        const existing = eventMap.get(evType);
        if (existing) {
          existing.visitors.add(vid);
        }
      }
    });
  } catch {
    // Non-fatal: aggregate event counts remain available from dailyStats
  }

  // Filter sessions & visitors inside active date range for duration/bounce precision
  const startMs = startDate ? new Date(`${startDate}T00:00:00.000Z`).getTime() : 0;
  const scopedSessions = sessions.filter((s) => {
    if (!startMs) return true;
    const ts = s.startedAt?.toMillis?.() ?? 0;
    return ts >= startMs;
  });

  const totalDuration = scopedSessions.reduce((sum, s) => sum + Number(s.durationSeconds || 0), 0);
  const avgSessionDurationSeconds =
    scopedSessions.length > 0 ? Math.round(totalDuration / scopedSessions.length) : 0;
  const bouncedCount = scopedSessions.filter((s) => s.isBounce).length;
  const bounceRate =
    scopedSessions.length > 0
      ? Math.round((bouncedCount / scopedSessions.length) * 1000) / 10
      : 0;

  // Build ordered daily series filling zero days for smooth charts
  const dailyByDate = new Map(dailyDocs.map((d) => [d.date, d]));
  const buckets = buildDateBuckets(range);
  const dailySeries: DailyStatRecord[] =
    buckets.length > 0
      ? buckets.map(
          (date) =>
            dailyByDate.get(date) ?? {
              id: `${projectId}__${date}`,
              projectId,
              date,
              pageViews: 0,
              events: 0,
              sessions: 0,
              newVisitors: 0,
              returningVisitors: 0,
              conversions: 0,
              conversionValue: 0,
              bounces: 0,
              totalDurationSeconds: 0,
            }
        )
      : [...dailyDocs].sort((a, b) => a.date.localeCompare(b.date));

  // Sum aggregate totals
  let pageViews = 0;
  let events = 0;
  let totalSessions = 0;
  let newVisitors = 0;
  let returningVisitors = 0;
  let totalConversions = 0;
  let conversionValue = 0;

  for (const d of dailySeries) {
    pageViews += Number(d.pageViews || 0);
    events += Number(d.events || 0);
    totalSessions += Number(d.sessions || 0);
    newVisitors += Number(d.newVisitors || 0);
    returningVisitors += Number(d.returningVisitors || 0);
    totalConversions += Number(d.conversions || 0);
    conversionValue += Number(d.conversionValue || 0);
  }

  const scopedUniqueVisitors = new Set(scopedSessions.map((s) => s.visitorId)).size;
  const totalVisitors = Math.max(newVisitors + returningVisitors, scopedUniqueVisitors);
  const uniqueVisitors = Math.max(scopedUniqueVisitors, newVisitors);
  const conversionRate =
    totalSessions > 0 ? Math.round((totalConversions / totalSessions) * 1000) / 10 : 0;

  const topPages: PageAggregateRow[] = Array.from(pageMap.values())
    .map((p) => ({
      path: p.path,
      page: p.page,
      views: p.views,
      uniqueVisitors: p.visitors.size || (p.views > 0 ? 1 : 0),
      avgTimeSeconds: p.exits > 0 ? Math.round(p.time / p.exits) : avgSessionDurationSeconds,
      exitRate: p.views > 0 ? Math.min(100, Math.round((p.exits / p.views) * 1000) / 10) : 0,
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 20);

  const topEvents: EventAggregateRow[] = Array.from(eventMap.values())
    .map((ev) => ({
      eventType: ev.eventType,
      count: ev.count,
      uniqueVisitors: ev.visitors.size,
      conversions: ev.conversions,
      conversionShare:
        totalConversions > 0 ? Math.round((ev.conversions / totalConversions) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 25);

  const attribution: AttributionRow[] = Array.from(sourceMap.entries())
    .map(([key, row]) => ({
      key,
      source: row.source,
      medium: row.medium,
      campaign: row.campaign,
      visitors: row.visitors,
      sessions: row.sessions,
      engagedSessions: row.engagedSessions,
      engagementRate:
        row.sessions > 0 ? Math.round((row.engagedSessions / row.sessions) * 1000) / 10 : 0,
      conversions: row.conversions,
      conversionRate:
        row.sessions > 0 ? Math.round((row.conversions / row.sessions) * 1000) / 10 : 0,
      conversionValue: row.conversionValue,
    }))
    .sort((a, b) => b.sessions - a.sessions || b.conversions - a.conversions)
    .slice(0, 20);

  return {
    dailySeries,
    totals: {
      totalVisitors,
      uniqueVisitors,
      returningVisitors,
      sessions: totalSessions,
      pageViews,
      events,
      conversions: totalConversions,
      conversionValue,
      conversionRate,
      avgSessionDurationSeconds,
      bounceRate,
    },
    topPages,
    topEvents,
    attribution,
    visitors,
    sessions,
    conversions,
  };
}

export async function fetchVisitorJourney(
  projectId: string,
  visitorId: string
): Promise<AnalyticsEventRecord[]> {
  if (!auth.currentUser) return [];
  const path = 'events';
  try {
    const q = query(
      collection(db, path),
      where('projectId', '==', projectId),
      where('visitorId', '==', visitorId),
      orderBy('timestamp', 'asc'),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AnalyticsEventRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToRealtimeEvents(
  projectId: string,
  onData: (events: AnalyticsEventRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'events';
  const q = query(
    collection(db, path),
    where('projectId', '==', projectId),
    orderBy('timestamp', 'desc'),
    limit(25)
  );

  return onSnapshot(
    q,
    (snap) => {
      const records = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AnalyticsEventRecord, 'id'>),
      }));
      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
