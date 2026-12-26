import { useEffect, useState } from 'react';
import { ArrowDown, Search, User } from 'lucide-react';
import {
  fetchVisitorJourney,
  type AnalyticsEventRecord,
  type VisitorRecord,
} from '../analytics';
import { formatEventSummary, formatRelativeTime, formatTimeDelta } from './formatters';

interface JourneyViewProps {
  projectId: string;
  visitors: VisitorRecord[];
  initialVisitorId?: string | null;
}

export function JourneyView({ projectId, visitors, initialVisitorId }: JourneyViewProps) {
  const [search, setSearch] = useState('');
  const [selectedVisitorId, setSelectedVisitorId] = useState<string | null>(
    initialVisitorId || visitors[0]?.visitorId || null
  );
  const [events, setEvents] = useState<AnalyticsEventRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialVisitorId) {
      setSelectedVisitorId(initialVisitorId);
    } else if (!selectedVisitorId && visitors.length > 0) {
      setSelectedVisitorId(visitors[0].visitorId);
    }
  }, [initialVisitorId, visitors, selectedVisitorId]);

  useEffect(() => {
    if (!selectedVisitorId) {
      setEvents([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchVisitorJourney(projectId, selectedVisitorId)
      .then((records) => {
        if (!cancelled) {
          setEvents(records);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load visitor journey.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, selectedVisitorId]);

  const filteredVisitors = visitors.filter((v) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      v.shortCode.toLowerCase().includes(q) ||
      v.visitorId.toLowerCase().includes(q) ||
      v.firstLandingPage.toLowerCase().includes(q) ||
      (v.firstUtmSource || '').toLowerCase().includes(q)
    );
  });

  const selectedVisitor = visitors.find((v) => v.visitorId === selectedVisitorId) ?? null;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Anonymous visitor selector */}
      <div className="lg:col-span-4 rounded-xl border border-white/8 bg-[#131416] flex flex-col max-h-[680px]">
        <div className="border-b border-white/8 p-4">
          <h3 className="text-sm font-semibold text-[#FFF8E9]">Anonymous Visitors</h3>
          <div className="relative mt-3">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#FFF8E9]/40"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, landing page, source"
              className="w-full rounded-lg border border-white/10 bg-[#0d0e10] py-2 pl-9 pr-3 text-xs text-[#FFF8E9] placeholder:text-[#FFF8E9]/35 focus:border-[#D5AA58] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 divide-y divide-white/6 overflow-y-auto">
          {filteredVisitors.length === 0 && (
            <div className="p-6 text-center text-xs text-[#FFF8E9]/50">
              No visitors match your filter yet.
            </div>
          )}

          {filteredVisitors.map((visitor) => {
            const active = visitor.visitorId === selectedVisitorId;
            return (
              <button
                key={visitor.id}
                type="button"
                onClick={() => setSelectedVisitorId(visitor.visitorId)}
                className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                  active ? 'bg-[#8F171F]/25' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#D5AA58]">
                    Visitor {visitor.shortCode}
                  </span>
                  <span className="text-[11px] tabular-nums text-[#FFF8E9]/45">
                    {formatRelativeTime(visitor.lastSeenAt)}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-[#FFF8E9]/78">
                  {visitor.firstLandingPage} · {visitor.lastDevice} · {visitor.lastBrowser}
                </p>
                <p className="mt-1 text-[11px] tabular-nums text-[#FFF8E9]/50">
                  {visitor.sessionCount} sessions · {visitor.eventCount} events
                  {visitor.conversionCount > 0 ? (
                    <span className="text-[#43b87d]"> · {visitor.conversionCount} conv</span>
                  ) : null}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Chronological Journey Timeline */}
      <div className="lg:col-span-8 rounded-xl border border-white/8 bg-[#131416]">
        <div className="border-b border-white/8 px-5 py-4">
          {selectedVisitor ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D5AA58]/15 text-[#D5AA58]">
                  <User className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-mono text-sm font-semibold text-[#FFF8E9]">
                    Visitor {selectedVisitor.shortCode}
                    <span className="ml-2 font-sans text-xs font-normal text-[#FFF8E9]/55">
                      {selectedVisitor.isReturning ? 'Returning visitor' : 'First-time visitor'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#FFF8E9]/55">
                    {selectedVisitor.lastDevice} · {selectedVisitor.lastBrowser} ·{' '}
                    {selectedVisitor.lastScreenSize} · Source:{' '}
                    {selectedVisitor.firstUtmSource || selectedVisitor.firstReferrer || 'direct'}
                  </p>
                </div>
              </div>
              <span className="text-xs tabular-nums text-[#FFF8E9]/55">
                {events.length} tracked step{events.length === 1 ? '' : 's'}
              </span>
            </div>
          ) : (
            <h3 className="text-sm font-semibold text-[#FFF8E9]">Visitor Journey</h3>
          )}
        </div>

        <div className="p-5">
          {!selectedVisitorId && (
            <p className="py-12 text-center text-sm text-[#FFF8E9]/50">
              Select an anonymous visitor to inspect their step-by-step timeline.
            </p>
          )}

          {loading && (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-lg bg-white/5" />
              ))}
            </div>
          )}

          {!loading && error && (
            <p className="py-8 text-center text-xs text-[#ff9ea5]">{error}</p>
          )}

          {!loading && !error && selectedVisitorId && events.length === 0 && (
            <p className="py-12 text-center text-sm text-[#FFF8E9]/50">
              No raw events found for this visitor yet.
            </p>
          )}

          {!loading && !error && events.length > 0 && (
            <ol className="space-y-1">
              {events.map((event, idx) => {
                const currentMs = event.timestamp?.toMillis?.() ?? event.clientTimestamp;
                const prevMs =
                  idx > 0
                    ? events[idx - 1].timestamp?.toMillis?.() ?? events[idx - 1].clientTimestamp
                    : 0;

                return (
                  <li key={event.id}>
                    {idx > 0 && (
                      <div className="flex items-center gap-2 py-1 pl-4 text-[11px] font-mono text-[#FFF8E9]/40">
                        <ArrowDown className="h-3 w-3" aria-hidden="true" />
                        <span className="tabular-nums">{formatTimeDelta(prevMs, currentMs)}</span>
                      </div>
                    )}

                    <div
                      className={`rounded-lg border px-4 py-3 ${
                        event.isConversion
                          ? 'border-[#12633E]/60 bg-[#12633E]/12'
                          : 'border-white/8 bg-[#0d0e10]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-[#FFF8E9]">
                            {idx === 0 ? 'Landing: ' : ''}
                            {formatEventSummary(event)}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#FFF8E9]/50">
                            {event.eventType} · {event.path}
                          </p>
                        </div>
                        <span className="font-mono text-xs tabular-nums text-[#FFF8E9]/55">
                          {new Date(currentMs).toLocaleTimeString('en-GB', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </div>

                      {Object.keys(event.properties || {}).length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#FFF8E9]/60">
                          {Object.entries(event.properties).map(([k, v]) => (
                            <span key={k}>
                              <span className="text-[#FFF8E9]/40">{k}:</span> {String(v)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
