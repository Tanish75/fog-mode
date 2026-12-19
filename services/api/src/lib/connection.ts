import { TrainRecord } from './types.js';

export type VerdictStatus = 'SAFE' | 'TIGHT' | 'AT RISK' | 'MISSED';

export interface NextTrainOption {
  number: string;
  name: string;
  departs: string;
  arrives: string;
  dayOffset: number;
  platform: string;
  status: 'ON TIME' | 'DELAYED';
  delayMin: number;
  canMake: boolean;
  verdictText: "You'd make it" | "You'd miss it";
  isRecommended: boolean;
}

export interface ConnectionCheckResult {
  verdict: VerdictStatus;
  marginMin: number;
  actualArrivalA: string;
  scheduledArrivalA: string;
  uncertaintyRange: string;
  confidence: 'high' | 'patchy';
  departureB: string;
  buffer: number;
  delayA: number;
  delayB: number;
  minutesNeeded: number;
  arrivalDayOffset: number;
  nextOptions: NextTrainOption[];
  recommendedTrain: NextTrainOption | null;
  dataFreshness: string;
}

const MINUTES_IN_DAY = 24 * 60;
const MAX_SAME_DAY_LAYOVER_MIN = 18 * 60;

export function parseHHMM(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    throw new Error(`Invalid 24h time: ${hhmm}`);
  }
  return h * 60 + m;
}

export function formatHHMM(totalMinutes: number): string {
  const wrapped = ((totalMinutes % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function resolveRelativeMinutes(anchorHHMM: string, targetHHMM: string): number {
  const anchor = parseHHMM(anchorHHMM);
  let target = parseHHMM(targetHHMM);
  if (target < anchor) {
    target += MINUTES_IN_DAY;
  }
  return target;
}

export function classifyMargin(marginMin: number): VerdictStatus {
  if (marginMin >= 15) return 'SAFE';
  if (marginMin >= 5) return 'TIGHT';
  if (marginMin >= 0) return 'AT RISK';
  return 'MISSED';
}

export function validateConnectionInputs(params: {
  trainA: TrainRecord;
  boardingStation?: string;
  changeStation: string;
  trainB: TrainRecord;
  destination: string;
}): string | null {
  const { trainA, boardingStation, changeStation, trainB, destination } = params;
  if (trainA.number === trainB.number) {
    return 'Train A and Train B cannot be the same train.';
  }

  const cIdxA = trainA.stops.findIndex((s) => s.code === changeStation);
  if (cIdxA === -1) return `Train ${trainA.number} does not stop at ${changeStation}.`;

  if (boardingStation) {
    const bIdxA = trainA.stops.findIndex((s) => s.code === boardingStation);
    if (bIdxA === -1) return `Train ${trainA.number} does not stop at ${boardingStation}.`;
    if (cIdxA <= bIdxA) {
      return `Change station ${changeStation} must come after boarding station ${boardingStation}.`;
    }
  }

  const cIdxB = trainB.stops.findIndex((s) => s.code === changeStation);
  const dIdxB = trainB.stops.findIndex((s) => s.code === destination);
  if (cIdxB === -1) return `Train ${trainB.number} does not stop at ${changeStation}.`;
  if (dIdxB === -1 || dIdxB <= cIdxB) {
    return `Train ${trainB.number} does not continue from ${changeStation} to ${destination}.`;
  }

  const arrAMin = parseHHMM(trainA.stops[cIdxA].arr);
  const depBRel = resolveRelativeMinutes(trainA.stops[cIdxA].arr, trainB.stops[cIdxB].dep);
  const gap = depBRel - arrAMin;
  if (gap <= 0 || gap > MAX_SAME_DAY_LAYOVER_MIN) {
    return `Train ${trainB.number} (${trainB.stops[cIdxB].dep}) departs before Train ${trainA.number} arrives at ${changeStation} (${trainA.stops[cIdxA].arr}).`;
  }

  return null;
}

export function evaluateConnection(params: {
  trainA: TrainRecord;
  changeStation: string;
  trainB: TrainRecord;
  destination: string;
  minutesNeeded: number;
  delayA: number | null | undefined;
  delayB?: number | null | undefined;
  candidateTrains: {
    train: TrainRecord;
    depAtChange: string;
    arrAtDest: string;
    platform: string;
    delayMin: number;
  }[];
  dataFreshness?: string;
  isPatchy?: boolean;
}): ConnectionCheckResult {
  const {
    trainA,
    changeStation,
    trainB,
    minutesNeeded,
    candidateTrains,
    dataFreshness = 'Updated just now, source: simulated',
  } = params;

  const missingDelay = params.delayA === null || params.delayA === undefined;
  const delayA = missingDelay ? 0 : params.delayA!;
  const delayB = params.delayB ?? 0;
  const isPatchy = Boolean(params.isPatchy || missingDelay);

  const stopAChange = trainA.stops.find((s) => s.code === changeStation);
  const stopBChange = trainB.stops.find((s) => s.code === changeStation);
  if (!stopAChange || !stopBChange) {
    throw new Error(`Both trains must stop at ${changeStation}`);
  }

  const schedArrAMin = parseHHMM(stopAChange.arr);
  const actualArrivalAMin = schedArrAMin + delayA;
  const schedDepBMin = resolveRelativeMinutes(stopAChange.arr, stopBChange.dep);
  const actualDepBMin = schedDepBMin + delayB;

  const buffer = actualDepBMin - actualArrivalAMin;
  const uncertaintyPenalty = isPatchy ? 6 : 0;
  const marginMin = buffer - minutesNeeded - uncertaintyPenalty;
  const verdict = classifyMargin(marginMin);

  const arrivalDayOffset = Math.floor(actualArrivalAMin / MINUTES_IN_DAY);
  const spreadLow = isPatchy ? 4 : 2;
  const spreadHigh = isPatchy ? 14 : 5;
  const uncertaintyRange = `${formatHHMM(actualArrivalAMin - spreadLow)}–${formatHHMM(actualArrivalAMin + spreadHigh)}`;
  const confidence: 'high' | 'patchy' = isPatchy ? 'patchy' : 'high';

  const earliestBoardableMin = actualArrivalAMin + minutesNeeded;

  const options: NextTrainOption[] = candidateTrains
    .map((c) => {
      // Shift by arrivalDayOffset if Train A is delayed >24h
      let depRel = resolveRelativeMinutes(stopAChange.arr, c.depAtChange) + c.delayMin;
      while (depRel < earliestBoardableMin && arrivalDayOffset > 0) {
        depRel += MINUTES_IN_DAY;
      }
      const canMake = depRel >= earliestBoardableMin;
      const dayOffset = Math.floor(depRel / MINUTES_IN_DAY);
      return {
        number: c.train.number,
        name: c.train.name,
        departs: formatHHMM(depRel),
        arrives: formatHHMM(resolveRelativeMinutes(c.depAtChange, c.arrAtDest) + c.delayMin),
        dayOffset,
        platform: c.platform || '01',
        status: (c.delayMin > 5 ? 'DELAYED' : 'ON TIME') as 'ON TIME' | 'DELAYED',
        delayMin: c.delayMin,
        canMake,
        verdictText: (canMake ? "You'd make it" : "You'd miss it") as
          | "You'd make it"
          | "You'd miss it",
        isRecommended: false,
        _sort: depRel,
      };
    })
    .filter((o) => o._sort >= schedArrAMin - 15)
    .sort((a, b) => a._sort - b._sort)
    .slice(0, 12)
    .map(({ _sort, ...rest }) => rest);

  const firstFeasibleIdx = options.findIndex((o) =>
    verdict === 'MISSED' ? o.canMake && o.number !== trainB.number : o.canMake
  );
  let recommendedTrain: NextTrainOption | null = null;
  if (firstFeasibleIdx !== -1) {
    options[firstFeasibleIdx] = { ...options[firstFeasibleIdx], isRecommended: true };
    recommendedTrain = options[firstFeasibleIdx];
  }

  return {
    verdict,
    marginMin,
    actualArrivalA: formatHHMM(actualArrivalAMin),
    scheduledArrivalA: stopAChange.arr,
    uncertaintyRange,
    confidence,
    departureB: formatHHMM(actualDepBMin),
    buffer,
    delayA,
    delayB,
    minutesNeeded,
    arrivalDayOffset,
    nextOptions: options,
    recommendedTrain,
    dataFreshness,
  };
}
