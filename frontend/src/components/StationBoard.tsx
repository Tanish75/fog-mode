interface StationBoardProps {
  stationName: string;
  stationCode: string;
  caption?: string;
}

/**
 * Signature Indian Railways yellow platform name board.
 */
export function StationBoard({ stationName, stationCode, caption }: StationBoardProps) {
  return (
    <div className="bg-railYellow border-2 border-ink rounded-[4px] px-4 py-3 text-center">
      {caption && (
        <span className="block font-sans text-[12px] font-semibold text-ink/80 mb-0.5">
          {caption}
        </span>
      )}
      <div className="font-display font-bold text-[32px] sm:text-[40px] leading-none uppercase tracking-[0.04em] text-ink">
        {stationName || 'Select station'}
      </div>
      <div className="font-sans font-semibold text-[12px] text-ink/85 mt-1 tabular-nums">
        {stationCode || '—'}
      </div>
    </div>
  );
}
