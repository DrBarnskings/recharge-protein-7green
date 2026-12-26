import { useEffect, useState } from 'react';
import { Activity, Monitor, Smartphone, Tablet } from 'lucide-react';
import { subscribeToRealtimeEvents, type AnalyticsEventRecord } from '../analytics';
import { formatEventSummary, formatRelativeTime, visitorCode } from './formatters';

interface RealtimePanelProps {
  projectId: string;
  compact?: boolean;
  onSelectVisitor?: (visitorId: string) => void;
}

function DeviceIcon({ device }: { device: AnalyticsEventRecord['device'] }) {
  if (device === 'mobile') return <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />;
  if (device === 'tablet') return <Tablet className="h-3.5 w-3.5" aria-hidden="true" />;
  return <Monitor className="h-3.5 w-3.5" aria-hidden="true" />;
}

export function RealtimePanel({ projectId, compact = false, onSelectVisitor }: RealtimePanelProps) {
  const [events, setEvents] = useState<AnalyticsEventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);

    const unsubscribe = subscribeToRealtimeEvents(
      projectId,
      (records) => {
        setEvents(records);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [projectId]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const eventTypes = Array.from(new Set(events.map((e) => e.eventType))).sort();
  const visible = (filterType === 'all' ? events : events.filter((e) => e.eventType === filterType)).slice(
    0,
    compact ? 10 : 25
  );

  return (
    <div className="flex flex-col rounded-xl border border-white/8 bg-[#131416]">
      <div className="flex items-center justify-between gap-3 border-b border-white/8 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#43b87d]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#FFF8E9]">Real-Time Activity</h3>
        </div>

        {!compact && eventTypes.length > 0 && (
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            aria-label="Filter live events"
            className="rounded-lg border border-white/10 bg-[#0d0e10] px-2.5 py-1.5 text-xs text-[#FFF8E9] focus:border-[#D5AA58] focus:outline-none"
          >
            <option value="all">All events</option>
            {eventTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="divide-y divide-white/6">
        {loading && (
          <div className="space-y-3 p-4">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-11 animate-pulse rounded-lg bg-white/5" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="p-4 text-xs text-[#ff9ea5]">
            Unable to stream live events right now. Ensure Firestore indexes are deployed for{' '}
            <code className="text-[#FFF8E9]">events</code>.
          </div>
        )}

        {!loading && !error && visible.length === 0 && (
          <div className="p-6 text-center text-xs text-[#FFF8E9]/50">
            No live events recorded for <span className="font-medium text-[#FFF8E9]/80">{projectId}</span> yet.
            Visit the storefront to see events stream in real time.
          </div>
        )}

        {!loading &&
          !error &&
          visible.map((event) => {
            const isExpanded = expandedId === event.id;
            return (
              <div
                key={event.id}
                className="px-4 py-3 transition-colors hover:bg-white/[0.025]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      {onSelectVisitor ? (
                        <button
                          type="button"
                          onClick={() => onSelectVisitor(event.visitorId)}
                          className="font-mono font-semibold text-[#D5AA58] hover:underline cursor-pointer"
                        >
                          Visitor {visitorCode(event.visitorId)}
                        </button>
                      ) : (
                        <span className="font-mono font-semibold text-[#D5AA58]">
                          Visitor {visitorCode(event.visitorId)}
                        </span>
                      )}
                      {event.isConversion && (
                        <span className="text-[11px] font-semibold text-[#43b87d]">
                          · Conversion
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-sm text-[#FFF8E9]/90">
                      {formatEventSummary(event)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1 text-[11px] text-[#FFF8E9]/50 tabular-nums">
                    <span>{formatRelativeTime(event.timestamp, event.clientTimestamp, nowMs)}</span>
                    <span className="inline-flex items-center gap-1">
                      <DeviceIcon device={event.device} />
                      <span>{event.browser}</span>
                    </span>
                  </div>
                </div>

                {!compact && (
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-[#FFF8E9]/45">
                    <span className="font-mono">{event.eventType}</span>
                    <span>·</span>
                    <span>{event.screenSize}</span>
                    {Object.keys(event.properties || {}).length > 0 && (
                      <>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : event.id)}
                          className="text-[#D5AA58] hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'Hide properties' : 'View properties'}
                        </button>
                      </>
                    )}
                  </div>
                )}

                {!compact && isExpanded && (
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-[#0d0e10] p-3 font-mono text-[11px] text-[#FFF8E9]/75 border border-white/8">
                    {JSON.stringify(event.properties, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
}
