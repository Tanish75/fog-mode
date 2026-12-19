import { StationItem, TrainIndexItem } from './types.js';

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[b.length];
}

export function searchTrainsFuzzy(
  trainsIndex: TrainIndexItem[],
  rawQuery: string,
  limit = 50
): TrainIndexItem[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return trainsIndex.slice(0, limit);

  const scored: { item: TrainIndexItem; score: number }[] = [];

  for (const t of trainsIndex) {
    const num = t.number.toLowerCase();
    const name = t.name.toLowerCase();
    const nameHi = (t.nameHi || '').toLowerCase();
    const stations = (t.stationNames || '').toLowerCase();

    if (num.startsWith(q)) {
      scored.push({ item: t, score: 0 });
      continue;
    }
    if (num.includes(q) || name.includes(q) || nameHi.includes(q)) {
      scored.push({ item: t, score: 1 });
      continue;
    }
    if (stations.includes(q) || t.fromCode.toLowerCase() === q || t.toCode.toLowerCase() === q) {
      scored.push({ item: t, score: 2 });
      continue;
    }

    // Fuzzy token check for misspellings like "rajdani" -> "rajdhani"
    if (q.length >= 4) {
      const tokens = name.split(/[\s-]+/);
      let bestDist = 99;
      for (const tok of tokens) {
        if (tok.length < 4) continue;
        const d = levenshtein(q, tok);
        if (d < bestDist) bestDist = d;
      }
      if (bestDist <= 2) {
        scored.push({ item: t, score: 3 + bestDist });
      }
    }
  }

  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, limit).map((s) => s.item);
}

export function searchStationsFuzzy(
  stations: StationItem[],
  rawQuery: string,
  limit = 50
): StationItem[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return stations.slice(0, limit);

  const scored: { item: StationItem; score: number }[] = [];
  for (const s of stations) {
    const code = s.code.toLowerCase();
    const name = s.name.toLowerCase();
    const nameHi = (s.nameHi || '').toLowerCase();

    if (code === q) {
      scored.push({ item: s, score: 0 });
    } else if (code.startsWith(q) || name.startsWith(q) || nameHi.startsWith(q)) {
      scored.push({ item: s, score: 1 });
    } else if (name.includes(q) || nameHi.includes(q)) {
      scored.push({ item: s, score: 2 });
    } else if (q.length >= 4 && levenshtein(q, name.split(' ')[0]) <= 2) {
      scored.push({ item: s, score: 3 });
    }
  }

  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, limit).map((s) => s.item);
}
