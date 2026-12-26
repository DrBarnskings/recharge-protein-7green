import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Activity,
  BarChart3,
  Globe,
  Layers,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Route,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ADMIN_EMAIL_ALLOWLIST,
  auth,
  db,
  DEFAULT_PROJECT_ID,
  ensureDefaultProject,
  fetchDashboardSnapshot,
  googleProvider,
  listProjects,
  type DashboardSnapshot,
  type DateRangePreset,
  type ProjectRecord,
} from '../analytics';
import {
  formatCompactCurrency,
  formatDuration,
  formatShortDate,
} from './formatters';
import { JourneyView } from './JourneyView';
import { ProjectsSdkView } from './ProjectsSdkView';
import { RealtimePanel } from './RealtimePanel';

type AdminTab = 'overview' | 'pages' | 'journeys' | 'attribution' | 'live' | 'projects';

const NAV_ITEMS: ReadonlyArray<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'pages', label: 'Pages & Events', icon: BarChart3 },
  { id: 'journeys', label: 'Visitor Journeys', icon: Route },
  { id: 'attribution', label: 'Attribution', icon: Globe },
  { id: 'live', label: 'Live Activity', icon: Activity },
  { id: 'projects', label: 'Projects & SDK', icon: Layers },
];

const RANGE_OPTIONS: ReadonlyArray<{ id: DateRangePreset; label: string }> = [
  { id: '7d', label: '7D' },
  { id: '14d', label: '14D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'all', label: 'All' },
];

class AdminErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0c0d0e] flex items-center justify-center p-6 text-[#FFF8E9]">
          <div className="max-w-md rounded-xl border border-white/10 bg-[#131416] p-6 text-center">
            <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-[#ff9ea5]" />
            <h1 className="font-display text-lg font-bold">Dashboard error</h1>
            <p className="mt-2 text-xs text-[#FFF8E9]/65">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-5 rounded-lg bg-[#8F171F] px-5 py-2 text-xs font-semibold text-[#FFF8E9] cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function KpiCard({
  label,
  value,
  subtext,
}: {
  label: string;
  value: string;
  subtext?: string;
}) {
  return (
    <div className="rounded-xl border border-white/8 bg-[#131416] p-4 sm:p-5">
      <p className="text-xs font-medium text-[#FFF8E9]/55">{label}</p>
      <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[#FFF8E9] sm:text-3xl">
        {value}
      </p>
      {subtext && <p className="mt-1 text-[11px] tabular-nums text-[#FFF8E9]/45">{subtext}</p>}
    </div>
  );
}

function AdminDashboardInner() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>(DEFAULT_PROJECT_ID);
  const [range, setRange] = useState<DateRangePreset>('30d');

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [journeyVisitorId, setJourneyVisitorId] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Analytics Admin | Seven Greens';
  }, []);

  // Auth readiness & role gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);

      if (!nextUser) {
        setIsAuthorized(false);
        setAuthReady(true);
        return;
      }

      const verified = nextUser.emailVerified;
      const isBootstrappedAdmin =
        verified && nextUser.email?.toLowerCase() === ADMIN_EMAIL_ALLOWLIST.toLowerCase();

      if (isBootstrappedAdmin) {
        setIsAuthorized(true);
        setAuthReady(true);
        // Ensure explicit owner record exists in Firestore /admins/{uid}
        try {
          const adminRef = doc(db, 'admins', nextUser.uid);
          const existingAdmin = await getDoc(adminRef);
          if (!existingAdmin.exists()) {
            await setDoc(adminRef, {
              email: nextUser.email?.toLowerCase() || ADMIN_EMAIL_ALLOWLIST,
              role: 'owner',
              createdAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal: verified email rule already grants owner access
        }
        return;
      }

      try {
        const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAuthorized(verified && adminDoc.exists());
      } catch {
        setIsAuthorized(false);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  const refreshProjects = useCallback(async () => {
    if (!isAuthorized) return;
    try {
      await ensureDefaultProject();
      const list = await listProjects();
      setProjects(list);
      if (list.length > 0 && !list.some((p) => p.projectId === activeProjectId)) {
        setActiveProjectId(list[0].projectId);
      }
    } catch {
      // Non-fatal fallback
    }
  }, [isAuthorized, activeProjectId]);

  const loadAnalytics = useCallback(async () => {
    if (!isAuthorized) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchDashboardSnapshot(activeProjectId, range);
      setSnapshot(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load analytics data.');
    } finally {
      setLoading(false);
    }
  }, [isAuthorized, activeProjectId, range]);

  useEffect(() => {
    if (isAuthorized) {
      void refreshProjects();
    }
  }, [isAuthorized, refreshProjects]);

  useEffect(() => {
    if (isAuthorized) {
      void loadAnalytics();
    }
  }, [isAuthorized, loadAnalytics]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Sign-in was cancelled or blocked by the browser.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSnapshot(null);
    setProjects([]);
  };

  const handleJumpToVisitor = (visitorId: string) => {
    setJourneyVisitorId(visitorId);
    setActiveTab('journeys');
  };

  // Loading auth gate
  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0d0e] text-[#FFF8E9]">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/15 border-t-[#D5AA58]" />
      </div>
    );
  }

  // Sign-in gate
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0d0e] px-4 text-[#FFF8E9]">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#131416] p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#8F171F]/25 text-[#D5AA58]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-[#FFF8E9]">
            Analytics Admin
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#FFF8E9]/65">
            Sign in with your authorized Google account to view real-time visitor analytics,
            journeys, attribution, and project settings.
          </p>

          {authError && (
            <p className="mt-4 rounded-lg bg-[#8F171F]/25 px-3 py-2 text-xs text-[#ff9ea5] ring-1 ring-[#e0525c]/40">
              {authError}
            </p>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#FFF8E9] px-5 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#f0e5cc] disabled:opacity-60 cursor-pointer"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>

          <a
            href="/"
            className="mt-5 block text-center text-xs text-[#FFF8E9]/45 transition-colors hover:text-[#FFF8E9]/80"
          >
            Return to storefront
          </a>
        </div>
      </div>
    );
  }

  // Unauthorized user gate
  if (!isAuthorized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0d0e] px-4 text-[#FFF8E9]">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#131416] p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#ff9ea5]" aria-hidden="true" />
          <h1 className="mt-4 font-display text-xl font-bold text-[#FFF8E9]">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-[#FFF8E9]/65">
            Signed in as <span className="font-medium text-[#FFF8E9]">{user.email}</span>, which
            is not authorized to access analytics data.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/15 px-5 text-xs font-semibold text-[#FFF8E9] hover:bg-white/5 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const chartData = (snapshot?.dailySeries ?? []).map((d) => ({
    ...d,
    label: formatShortDate(d.date),
    visitors: d.newVisitors + d.returningVisitors,
  }));

  return (
    <div className="min-h-screen bg-[#0c0d0e] text-[#FFF8E9] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-white/8 bg-[#101113] lg:flex">
        <div className="border-b border-white/8 px-5 py-4">
          <p className="font-display text-sm font-bold tracking-[0.06em] text-[#FFF8E9]">
            SEVEN GREENS
          </p>
          <p className="mt-0.5 text-xs text-[#FFF8E9]/45">Analytics Console</p>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Admin navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#8F171F]/30 text-[#FFF8E9]'
                    : 'text-[#FFF8E9]/62 hover:bg-white/[0.04] hover:text-[#FFF8E9]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/8 p-4">
          <p className="truncate text-xs text-[#FFF8E9]/60">{user.email}</p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <a href="/" className="text-xs text-[#D5AA58] hover:underline">
              Storefront
            </a>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 text-xs text-[#FFF8E9]/55 hover:text-[#FFF8E9] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-white/8 bg-[#0c0d0e]/95 px-4 py-3.5 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <select
              value={activeProjectId}
              onChange={(e) => setActiveProjectId(e.target.value)}
              aria-label="Select analytics project"
              className="rounded-lg border border-white/12 bg-[#131416] px-3 py-2 font-mono text-xs font-medium text-[#FFF8E9] focus:border-[#D5AA58] focus:outline-none"
            >
              {projects.length === 0 && (
                <option value={DEFAULT_PROJECT_ID}>{DEFAULT_PROJECT_ID}</option>
              )}
              {projects.map((p) => (
                <option key={p.projectId} value={p.projectId}>
                  {p.name} ({p.projectId})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1 rounded-lg bg-[#131416] p-1 border border-white/8"
              role="group"
              aria-label="Date range"
            >
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    range === opt.id
                      ? 'bg-[#8F171F] text-[#FFF8E9]'
                      : 'text-[#FFF8E9]/60 hover:text-[#FFF8E9]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void loadAnalytics()}
              disabled={loading}
              aria-label="Refresh analytics"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-[#131416] text-[#FFF8E9]/80 transition-colors hover:bg-white/5 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </header>

        {/* Mobile tab strip */}
        <nav
          aria-label="Mobile admin navigation"
          className="flex overflow-x-auto border-b border-white/8 bg-[#101113] px-3 py-2 lg:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  active ? 'bg-[#8F171F]/35 text-[#FFF8E9]' : 'text-[#FFF8E9]/60'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6">
          {loadError && (
            <div
              role="alert"
              className="rounded-xl border border-[#e0525c]/40 bg-[#8F171F]/20 px-4 py-3 text-xs text-[#ffb4b9]"
            >
              {loadError}
            </div>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-7">
                <KpiCard
                  label="Total Visitors"
                  value={String(snapshot?.totals.totalVisitors ?? 0)}
                />
                <KpiCard
                  label="Unique Visitors"
                  value={String(snapshot?.totals.uniqueVisitors ?? 0)}
                />
                <KpiCard
                  label="Returning"
                  value={String(snapshot?.totals.returningVisitors ?? 0)}
                />
                <KpiCard
                  label="Sessions"
                  value={String(snapshot?.totals.sessions ?? 0)}
                  subtext={`Avg ${formatDuration(snapshot?.totals.avgSessionDurationSeconds ?? 0)}`}
                />
                <KpiCard
                  label="Page Views"
                  value={String(snapshot?.totals.pageViews ?? 0)}
                />
                <KpiCard
                  label="Events"
                  value={String(snapshot?.totals.events ?? 0)}
                  subtext={`Bounce ${snapshot?.totals.bounceRate ?? 0}%`}
                />
                <KpiCard
                  label="Conversion Rate"
                  value={`${snapshot?.totals.conversionRate ?? 0}%`}
                  subtext={`${snapshot?.totals.conversions ?? 0} conv · ${formatCompactCurrency(
                    snapshot?.totals.conversionValue ?? 0
                  )}`}
                />
              </div>

              <div className="grid gap-6 xl:grid-cols-12">
                {/* Visitor & Activity Trends Chart */}
                <div className="xl:col-span-8 rounded-xl border border-white/8 bg-[#131416] p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-[#FFF8E9]">
                        Visitor & Activity Trends
                      </h2>
                      <p className="text-xs text-[#FFF8E9]/45">
                        Aggregated daily rollups for {activeProjectId}
                      </p>
                    </div>
                  </div>

                  <div className="h-72 w-full">
                    {chartData.length === 0 ? (
                      <div className="flex h-full items-center justify-center text-xs text-[#FFF8E9]/45">
                        No tracked activity yet for this date range.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                          <defs>
                            <linearGradient id="pvGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#8F171F" stopOpacity={0.5} />
                              <stop offset="95%" stopColor="#8F171F" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="evGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#12633E" stopOpacity={0.45} />
                              <stop offset="95%" stopColor="#12633E" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,248,233,0.06)" />
                          <XAxis
                            dataKey="label"
                            tick={{ fill: 'rgba(255,248,233,0.45)', fontSize: 11 }}
                            axisLine={{ stroke: 'rgba(255,248,233,0.08)' }}
                            tickLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fill: 'rgba(255,248,233,0.45)', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#131416',
                              border: '1px solid rgba(255,248,233,0.12)',
                              borderRadius: '8px',
                              fontSize: '12px',
                              color: '#FFF8E9',
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="events"
                            name="Events"
                            stroke="#43b87d"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#evGrad)"
                          />
                          <Area
                            type="monotone"
                            dataKey="pageViews"
                            name="Page Views"
                            stroke="#d94f59"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#pvGrad)"
                          />
                          <Area
                            type="monotone"
                            dataKey="sessions"
                            name="Sessions"
                            stroke="#D5AA58"
                            strokeWidth={1.75}
                            fillOpacity={0}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {/* Live Activity compact sidebar */}
                <div className="xl:col-span-4">
                  <RealtimePanel
                    projectId={activeProjectId}
                    compact
                    onSelectVisitor={handleJumpToVisitor}
                  />
                </div>
              </div>
            </>
          )}

          {/* PAGES & EVENTS TAB */}
          {activeTab === 'pages' && (
            <div className="space-y-6">
              {/* Top Pages */}
              <div className="rounded-xl border border-white/8 bg-[#131416] overflow-hidden">
                <div className="border-b border-white/8 px-5 py-4">
                  <h2 className="text-sm font-semibold text-[#FFF8E9]">Top Pages</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/8 text-[#FFF8E9]/50">
                      <tr>
                        <th className="px-5 py-3 font-medium">Page</th>
                        <th className="px-5 py-3 text-right font-medium">Views</th>
                        <th className="px-5 py-3 text-right font-medium">Unique Visitors</th>
                        <th className="px-5 py-3 text-right font-medium">Avg Time</th>
                        <th className="px-5 py-3 text-right font-medium">Exit Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/6">
                      {(snapshot?.topPages ?? []).length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-5 py-8 text-center text-[#FFF8E9]/45">
                            No page views recorded yet.
                          </td>
                        </tr>
                      )}
                      {(snapshot?.topPages ?? []).map((row) => (
                        <tr key={row.path} className="hover:bg-white/[0.025]">
                          <td className="px-5 py-3">
                            <p className="font-mono text-[#FFF8E9]">{row.path}</p>
                            <p className="text-[11px] text-[#FFF8E9]/45">{row.page}</p>
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums text-[#FFF8E9]">
                            {row.views}
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums text-[#FFF8E9]/80">
                            {row.uniqueVisitors}
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums text-[#FFF8E9]/80">
                            {formatDuration(row.avgTimeSeconds)}
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums text-[#FFF8E9]/80">
                            {row.exitRate}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Top Events Table + Chart */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7 rounded-xl border border-white/8 bg-[#131416] overflow-hidden">
                  <div className="border-b border-white/8 px-5 py-4">
                    <h2 className="text-sm font-semibold text-[#FFF8E9]">Top Events</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/8 text-[#FFF8E9]/50">
                        <tr>
                          <th className="px-5 py-3 font-medium">Event</th>
                          <th className="px-5 py-3 text-right font-medium">Count</th>
                          <th className="px-5 py-3 text-right font-medium">Unique Visitors</th>
                          <th className="px-5 py-3 text-right font-medium">Conv. Contribution</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {(snapshot?.topEvents ?? []).length === 0 && (
                          <tr>
                            <td colSpan={4} className="px-5 py-8 text-center text-[#FFF8E9]/45">
                              No events recorded yet.
                            </td>
                          </tr>
                        )}
                        {(snapshot?.topEvents ?? []).map((row) => (
                          <tr key={row.eventType} className="hover:bg-white/[0.025]">
                            <td className="px-5 py-3 font-mono text-[#D5AA58]">{row.eventType}</td>
                            <td className="px-5 py-3 text-right tabular-nums text-[#FFF8E9]">
                              {row.count}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums text-[#FFF8E9]/80">
                              {row.uniqueVisitors}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums text-[#43b87d]">
                              {row.conversionShare}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-xl border border-white/8 bg-[#131416] p-5">
                  <h2 className="mb-4 text-sm font-semibold text-[#FFF8E9]">Event Volume</h2>
                  <div className="h-64 w-full">
                    {(snapshot?.topEvents ?? []).length === 0 ? (
                      <div className="flex h-full items-center justify-center text-xs text-[#FFF8E9]/45">
                        Waiting for tracked interactions.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={(snapshot?.topEvents ?? []).slice(0, 7)}
                          layout="vertical"
                          margin={{ top: 0, right: 16, left: 20, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,248,233,0.06)" />
                          <XAxis
                            type="number"
                            allowDecimals={false}
                            tick={{ fill: 'rgba(255,248,233,0.45)', fontSize: 11 }}
                            axisLine={false}
                          />
                          <YAxis
                            type="category"
                            dataKey="eventType"
                            width={110}
                            tick={{ fill: 'rgba(255,248,233,0.7)', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#131416',
                              border: '1px solid rgba(255,248,233,0.12)',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <Bar dataKey="count" name="Events" fill="#12633E" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VISITOR JOURNEYS TAB */}
          {activeTab === 'journeys' && (
            <JourneyView
              projectId={activeProjectId}
              visitors={snapshot?.visitors ?? []}
              initialVisitorId={journeyVisitorId}
            />
          )}

          {/* ATTRIBUTION TAB */}
          {activeTab === 'attribution' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-white/8 bg-[#131416] overflow-hidden">
                <div className="border-b border-white/8 px-5 py-4">
                  <h2 className="text-sm font-semibold text-[#FFF8E9]">
                    Traffic Sources & Campaign Attribution
                  </h2>
                  <p className="mt-0.5 text-xs text-[#FFF8E9]/45">
                    Captured automatically from UTM parameters and external referrers.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/8 text-[#FFF8E9]/50">
                      <tr>
                        <th className="px-5 py-3 font-medium">Source</th>
                        <th className="px-5 py-3 font-medium">Medium</th>
                        <th className="px-5 py-3 font-medium">Campaign</th>
                        <th className="px-5 py-3 text-right font-medium">Visitors</th>
                        <th className="px-5 py-3 text-right font-medium">Sessions</th>
                        <th className="px-5 py-3 text-right font-medium">Engagement</th>
                        <th className="px-5 py-3 text-right font-medium">Conversions</th>
                        <th className="px-5 py-3 text-right font-medium">Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/6">
                      {(snapshot?.attribution ?? []).length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-5 py-8 text-center text-[#FFF8E9]/45">
                            No attribution data recorded yet.
                          </td>
                        </tr>
                      )}
                      {(snapshot?.attribution ?? []).map((row) => (
                        <tr key={row.key} className="hover:bg-white/[0.025]">
                          <td className="px-5 py-3 font-medium text-[#FFF8E9]">{row.source}</td>
                          <td className="px-5 py-3 text-[#FFF8E9]/70">{row.medium}</td>
                          <td className="px-5 py-3 font-mono text-[#D5AA58]">{row.campaign}</td>
                          <td className="px-5 py-3 text-right tabular-nums text-[#FFF8E9]">
                            {row.visitors}
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums text-[#FFF8E9]/80">
                            {row.sessions}
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums text-[#FFF8E9]/80">
                            {row.engagementRate}%
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums text-[#43b87d]">
                            {row.conversions} ({row.conversionRate}%)
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums text-[#FFF8E9]">
                            {formatCompactCurrency(row.conversionValue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-white/8 bg-[#131416] p-5">
                <h2 className="mb-4 text-sm font-semibold text-[#FFF8E9]">
                  Sessions by Source
                </h2>
                <div className="h-64 w-full">
                  {(snapshot?.attribution ?? []).length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-[#FFF8E9]/45">
                      No campaign traffic recorded yet.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={(snapshot?.attribution ?? []).slice(0, 8)}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,248,233,0.06)" />
                        <XAxis
                          dataKey="source"
                          tick={{ fill: 'rgba(255,248,233,0.65)', fontSize: 11 }}
                          axisLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fill: 'rgba(255,248,233,0.45)', fontSize: 11 }}
                          axisLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#131416',
                            border: '1px solid rgba(255,248,233,0.12)',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="sessions" name="Sessions" fill="#D5AA58" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="conversions" name="Conversions" fill="#12633E" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* LIVE FEED TAB */}
          {activeTab === 'live' && (
            <RealtimePanel
              projectId={activeProjectId}
              onSelectVisitor={handleJumpToVisitor}
            />
          )}

          {/* PROJECTS & SDK TAB */}
          {activeTab === 'projects' && (
            <ProjectsSdkView
              projects={projects}
              activeProjectId={activeProjectId}
              onSelectProject={setActiveProjectId}
              onProjectsChanged={() => void refreshProjects()}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  return (
    <AdminErrorBoundary>
      <AdminDashboardInner />
    </AdminErrorBoundary>
  );
}
