import { TrainStop } from '../api/client';

interface TrainATimelineProps {
  trainNumber: string;
  trainName: string;
  stops: TrainStop[];
  boardingCode: string;
  changeCode: string;
  delayA: number;
}

function addMins(hhmm: string, mins: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const total = ((h * 60 + m + mins) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function TrainATimeline({
  trainNumber,
  trainName,
  stops,
  boardingCode,
  changeCode,
  delayA,
}: TrainATimelineProps) {
  const startIdx = Math.max(0, stops.findIndex((s) => s.code === boardingCode));
  const endIdx = stops.findIndex((s) => s.code === changeCode);
  const slice = endIdx >= startIdx ? stops.slice(startIdx, endIdx + 1) : stops.slice(startIdx);
  // Keep compact if a long-distance train has many stops
  const visible = slice.length > 8 ? [slice[0], ...slice.slice(-5)] : slice;

  return (
    <section aria-label="Route timetable" className="bg-card border border-rule rounded-[6px] overflow-hidden">
      <div className="px-6 py-4 border-b border-rule flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="font-chip font-medium text-[12px] px-2 py-0.5 rounded-full bg-railBlue text-white">
            {trainNumber}
          </span>
          <h3 className="text-[16px] font-semibold text-ink">{trainName} timetable</h3>
        </div>
        <span className="text-[13px] font-semibold text-muted tabular-nums">
          {delayA > 0 ? `+${delayA} min late` : 'Running on time'}
        </span>
      </div>

      <ol className="divide-y divide-rule">
        {visible.map((stop, idx) => {
          const baseTime = idx === 0 ? stop.dep : stop.arr;
          const delayedTime = addMins(baseTime, delayA);
          const isChange = stop.code === changeCode;

          return (
            <li
              key={`${stop.code}-${idx}`}
              className={`px-6 py-3.5 flex items-center justify-between gap-4 ${
                isChange ? 'bg-railYellow text-ink' : 'bg-card text-ink'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span
                  className={`w-3 h-3 border-2 border-ink shrink-0 ${
                    isChange ? 'bg-ink' : 'bg-card'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold truncate">
                    {stop.station}{' '}
                    <span className="text-[13px] font-normal opacity-75">({stop.code})</span>
                  </div>
                  <div className="text-[12px] opacity-80">
                    Platform {stop.platform || '01'}
                    {isChange ? ' · Change station' : ''}
                  </div>
                </div>
              </div>

              <div className="text-right tabular-nums shrink-0">
                {delayA > 0 ? (
                  <div className="flex items-baseline gap-2 justify-end">
                    <span className="text-[13px] line-through opacity-65">{baseTime}</span>
                    <span className="text-[16px] font-semibold">{delayedTime}</span>
                  </div>
                ) : (
                  <span className="text-[16px] font-semibold">{baseTime}</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
