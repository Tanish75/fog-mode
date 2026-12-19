import { NextTrainOption } from '../api/client';

interface DepartureBoardProps {
  title: string;
  changeCode: string;
  destinationCode: string;
  options: NextTrainOption[];
  loading: boolean;
}

export function DepartureBoard({
  title,
  changeCode,
  destinationCode,
  options,
  loading,
}: DepartureBoardProps) {
  return (
    <section aria-label={title} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[18px] font-semibold text-ink">
          {title} ({changeCode} to {destinationCode})
        </h3>
        <span className="text-[13px] text-muted">24h IST</span>
      </div>

      <div className="hidden md:block bg-card border border-rule rounded-[6px] overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-2.5" aria-busy="true">
            <div className="h-10 bg-zebra animate-pulse rounded-[4px]" />
            <div className="h-10 bg-zebra animate-pulse rounded-[4px]" />
            <div className="h-10 bg-zebra animate-pulse rounded-[4px]" />
          </div>
        ) : options.length === 0 ? (
          <div className="p-6 text-[15px] text-muted">
            No onward trains left on this route today.
          </div>
        ) : (
          <table className="w-full border-collapse text-left tabular-nums">
            <thead>
              <tr className="bg-railBlue text-white font-display uppercase tracking-wide text-[14px] h-11">
                <th className="px-4 font-semibold">Train</th>
                <th className="px-4 font-semibold">Departs</th>
                <th className="px-4 font-semibold">Platform</th>
                <th className="px-4 font-semibold text-right">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-[15px]">
              {options.map((row) => (
                <tr
                  key={row.number}
                  className={`h-14 even:bg-zebra ${
                    row.isRecommended ? 'border-l-4 border-l-railYellow' : ''
                  }`}
                >
                  <td className="px-4">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-chip font-medium text-[13px] px-2.5 py-0.5 rounded-full bg-paper border border-rule text-ink">
                        {row.number}
                      </span>
                      <span className="font-semibold text-ink">{row.name}</span>
                      {row.isRecommended && (
                        <span className="px-2 py-0.5 rounded-full bg-railYellow text-ink text-[12px] font-semibold">
                          Best option
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 font-semibold text-ink">{row.departs}</td>
                  <td className="px-4 text-muted">PF {row.platform}</td>
                  <td className="px-4 text-right">
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-[13px] font-semibold ${
                        row.canMake
                          ? 'bg-[#E3F3EA] text-safeGreen'
                          : 'bg-[#FBE9E7] text-stampRed'
                      }`}
                    >
                      {row.verdictText}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="md:hidden space-y-3 tabular-nums">
        {loading ? (
          <div className="bg-card border border-rule rounded-[6px] p-4 space-y-2.5">
            <div className="h-12 bg-zebra animate-pulse rounded-[4px]" />
            <div className="h-12 bg-zebra animate-pulse rounded-[4px]" />
          </div>
        ) : options.length === 0 ? (
          <div className="bg-card border border-rule rounded-[6px] p-4 text-[14px] text-muted">
            No onward trains left on this route today.
          </div>
        ) : (
          options.map((row) => (
            <div
              key={row.number}
              className={`bg-card border border-rule rounded-[6px] p-4 space-y-2 ${
                row.isRecommended ? 'border-l-4 border-l-railYellow' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-chip font-medium text-[12px] px-2 py-0.5 rounded-full bg-paper border border-rule text-ink shrink-0">
                    {row.number}
                  </span>
                  <span className="font-semibold text-[15px] text-ink truncate">
                    {row.name}
                  </span>
                </div>
                {row.isRecommended && (
                  <span className="px-2 py-0.5 rounded-full bg-railYellow text-ink text-[11px] font-semibold shrink-0">
                    Best option
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between text-[14px]">
                <span className="text-muted">
                  Departs <strong className="text-ink">{row.departs}</strong> · PF {row.platform}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${
                    row.canMake
                      ? 'bg-[#E3F3EA] text-safeGreen'
                      : 'bg-[#FBE9E7] text-stampRed'
                  }`}
                >
                  {row.verdictText}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
