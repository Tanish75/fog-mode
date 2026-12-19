interface BufferBarProps {
  bufferMin: number;
  minutesNeeded: number;
  marginMin: number;
}

export function BufferBar({ bufferMin, minutesNeeded, marginMin }: BufferBarProps) {
  const isNegative = marginMin < 0;
  const totalScale = Math.max(
    minutesNeeded + Math.max(0, marginMin),
    Math.abs(marginMin) + minutesNeeded,
    40
  );
  const needPct = Math.min(100, Math.round((minutesNeeded / totalScale) * 100));
  const sparePct = Math.min(
    100 - needPct,
    Math.round((Math.max(0, marginMin) / totalScale) * 100)
  );
  const deficitPct = Math.min(
    100,
    Math.round((Math.abs(Math.min(0, marginMin)) / totalScale) * 100)
  );

  const caption = isNegative
    ? `You are short by ${Math.abs(marginMin)} minutes to walk across platforms.`
    : marginMin <= 4
      ? `Only ${marginMin} minutes of breathing room after your ${minutesNeeded}-minute platform walk.`
      : `You have ${marginMin} spare minutes after your ${minutesNeeded}-minute platform walk.`;

  return (
    <div className="space-y-2">
      <div className="h-3 w-full bg-paper border border-rule rounded-[2px] overflow-hidden flex">
        {isNegative ? (
          <div
            className="h-full red-hatch transition-all duration-[400ms] ease-out"
            style={{ width: `${Math.min(100, Math.max(15, needPct + deficitPct))}%` }}
          />
        ) : (
          <>
            <div
              className="h-full bg-railYellow transition-all duration-[400ms] ease-out"
              style={{ width: `${needPct}%` }}
              title={`Time needed: ${minutesNeeded} min`}
            />
            <div
              className="h-full bg-safeGreen transition-all duration-[400ms] ease-out"
              style={{ width: `${sparePct}%` }}
              title={`Spare buffer: ${marginMin} min`}
            />
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted tabular-nums">
        <span>{caption}</span>
        <span>
          Gap {bufferMin} min · Need {minutesNeeded} min
        </span>
      </div>
    </div>
  );
}
