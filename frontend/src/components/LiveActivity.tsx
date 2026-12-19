import { LiveEventItem } from '../api/client';

interface LiveActivityProps {
  events: LiveEventItem[];
  loading: boolean;
  onRefresh: () => void;
}

const SERVICE_BADGE: Record<LiveEventItem['service'], string> = {
  EventBridge: 'bg-railYellow text-ink',
  Lambda: 'bg-railBlue text-white',
  DynamoDB: 'bg-zebra border border-ink text-ink',
  SNS: 'bg-stampRed text-white',
  'API Gateway': 'bg-safeGreen text-white',
};

function formatTimeHHMM(iso: string) {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return '--:--';
  }
}

export function LiveActivity({ events, loading, onRefresh }: LiveActivityProps) {
  return (
    <section
      aria-label="Live activity log"
      className="bg-card border-[1.5px] border-ink rounded-[6px] overflow-hidden"
    >
      <div className="px-5 py-3.5 bg-railBlue text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h3 className="font-display font-bold text-[20px] leading-none uppercase tracking-wide">
            LIVE ACTIVITY
          </h3>
          <span className="text-[12px] text-white/80">
            Real DynamoDB &amp; EventBridge events
          </span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="text-[12px] font-semibold px-3 py-1 rounded-[4px] bg-white/15 hover:bg-white/25 transition-colors"
        >
          Refresh
        </button>
      </div>

      {loading && events.length === 0 ? (
        <div className="p-4 space-y-2" aria-busy="true">
          <div className="h-8 bg-zebra animate-pulse rounded-[4px]" />
          <div className="h-8 bg-zebra animate-pulse rounded-[4px]" />
        </div>
      ) : events.length === 0 ? (
        <div className="p-5 text-[14px] text-muted">
          No live events recorded yet. Check a connection or wait for the 1-minute EventBridge sweep.
        </div>
      ) : (
        <ul className="divide-y divide-rule max-h-64 overflow-y-auto">
          {events.slice(0, 15).map((ev) => (
            <li
              key={ev.eventId}
              className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[14px] odd:bg-card even:bg-zebra"
            >
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-semibold tabular-nums text-muted shrink-0">
                  {formatTimeHHMM(ev.timestamp)}
                </span>
                <span className="text-ink truncate">{ev.message}</span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                  SERVICE_BADGE[ev.service]
                }`}
              >
                {ev.service}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
