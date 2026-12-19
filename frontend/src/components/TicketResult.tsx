import { ConnectionCheckResponse, VerdictStatus } from '../api/client';
import { BufferBar } from './BufferBar';

interface TicketResultProps {
  data: ConnectionCheckResponse;
  trainANo: string;
  trainBNo: string;
  lang: 'en' | 'hi';
}

const STAMP_STYLE: Record<VerdictStatus, string> = {
  SAFE: 'text-safeGreen border-safeGreen',
  TIGHT: 'text-[#8A5A00] border-[#8A5A00]',
  'AT RISK': 'text-[#C2410C] border-[#C2410C]',
  MISSED: 'text-stampRed border-stampRed',
};

function buildVerdict(data: ConnectionCheckResponse, trainBNo: string, lang: 'en' | 'hi') {
  if (lang === 'hi') {
    if (data.verdict === 'SAFE') return { text: `आपकी ${trainBNo} ट्रेन आराम से मिल जाएगी।`, mark: '' };
    if (data.verdict === 'TIGHT') return { text: `समय कम है, सिर्फ़ ${data.marginMin} मिनट अतिरिक्त हैं।`, mark: '' };
    if (data.verdict === 'AT RISK') return { text: `कनेक्शन ख़तरे में है, सिर्फ़ ${data.marginMin} मिनट बचे हैं।`, mark: '' };
    return { text: `आपकी ${trainBNo} ट्रेन ${Math.abs(data.marginMin)} मिनट से छूट सकती है।`, mark: '' };
  }
  if (data.verdict === 'SAFE') {
    return { text: `You will make Train ${trainBNo} with ${data.marginMin} minutes to spare.`, mark: 'make' };
  }
  if (data.verdict === 'TIGHT') {
    return { text: `Tight connection. You have ${data.marginMin} minutes of margin.`, mark: 'Tight' };
  }
  if (data.verdict === 'AT RISK') {
    return { text: `Your connection is at risk with ${data.marginMin} min left.`, mark: 'at risk' };
  }
  return { text: `You will miss Train ${trainBNo} by ${Math.abs(data.marginMin)} minutes.`, mark: 'miss' };
}

function renderMarked(text: string, mark: string) {
  if (!mark) return text;
  const idx = text.toLowerCase().indexOf(mark.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <span className="underline decoration-railYellow decoration-[6px] underline-offset-4">
        {text.slice(idx, idx + mark.length)}
      </span>
      {text.slice(idx + mark.length)}
    </>
  );
}

export function TicketResult({ data, trainANo, trainBNo, lang }: TicketResultProps) {
  const { text, mark } = buildVerdict(data, trainBNo, lang);

  return (
    <article
      aria-live="polite"
      className="bg-card border-[1.5px] border-ink rounded-[6px] ticket-shadow ticket-notched overflow-hidden"
    >
      <div className="p-6 pb-7">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[13px] font-medium text-muted block">
              {lang === 'hi' ? 'आपका कनेक्शन' : 'Your connection'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-muted tabular-nums">
                {data.dataFreshness}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-zebra border border-rule text-muted text-[11px] font-semibold">
                Simulated delay data
              </span>
              {data.confidence === 'patchy' && (
                <span className="px-2 py-0.5 rounded-full bg-railYellow text-ink text-[11px] font-semibold">
                  Patchy feed · conservative margin
                </span>
              )}
            </div>
          </div>

          <div
            key={data.verdict}
            className={`stamp-thud shrink-0 border-2 px-2.5 py-1 rounded-[4px] select-none ${STAMP_STYLE[data.verdict]}`}
          >
            <div className="border border-current px-2 py-0.5 font-display font-bold text-[20px] leading-none uppercase tracking-wider">
              {data.verdict}
            </div>
          </div>
        </div>

        <h2 className="font-sans font-extrabold text-[36px] sm:text-[44px] xl:text-[54px] leading-[1.06] tracking-tight text-ink mt-5">
          {renderMarked(text, mark)}
        </h2>
      </div>

      <div className="border-t-2 border-dashed border-rule mx-4" aria-hidden="true" />

      <div className="p-6 pt-6 bg-zebra/50 space-y-5">
        <div className="grid grid-cols-3 gap-4 tabular-nums items-stretch">
          <div className="flex flex-col justify-between">
            <span className="block text-[13px] text-muted">
              {lang === 'hi' ? `ट्रेन ${trainANo} पहुँचेगी` : `Train ${trainANo} arrives`}
            </span>
            <div>
              <span className="block text-[24px] sm:text-[28px] font-semibold text-ink leading-tight mt-1">
                {data.actualArrivalA}
              </span>
              {data.delayA > 0 ? (
                <span className="block text-[13px] text-muted">
                  <span className="line-through mr-1.5">{data.scheduledArrivalA}</span>
                  <span>({data.uncertaintyRange})</span>
                </span>
              ) : (
                <span className="block text-[13px] text-safeGreen">On schedule</span>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between">
            <span className="block text-[13px] text-muted">
              {lang === 'hi' ? `ट्रेन ${trainBNo} छूटेगी` : `Train ${trainBNo} leaves`}
            </span>
            <div>
              <span className="block text-[24px] sm:text-[28px] font-semibold text-ink leading-tight mt-1">
                {data.departureB}
              </span>
              <span className="block text-[13px] text-muted">
                {data.delayB > 0 ? `+${data.delayB}m delay` : 'Scheduled'}
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between">
            <span className="block text-[13px] text-muted">
              {lang === 'hi' ? 'आपको चाहिए' : 'You need'}
            </span>
            <div>
              <span className="block text-[24px] sm:text-[28px] font-semibold text-ink leading-tight mt-1">
                {data.minutesNeeded} min
              </span>
              <span className="block text-[13px] text-muted">Platform change</span>
            </div>
          </div>
        </div>

        <BufferBar
          bufferMin={data.buffer}
          minutesNeeded={data.minutesNeeded}
          marginMin={data.marginMin}
        />
      </div>
    </article>
  );
}
