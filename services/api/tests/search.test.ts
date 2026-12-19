import { describe, it, expect } from 'vitest';
import { searchStationsFuzzy, searchTrainsFuzzy } from '../src/lib/search.js';
import { StationItem, TrainIndexItem } from '../src/lib/types.js';

const BENCHMARK_TRAINS: TrainIndexItem[] = [
  { number: '12302', name: 'Howrah Rajdhani Express', nameHi: 'Howrah राजधानी Express', fromCode: 'NDLS', toCode: 'HWH', stationNames: 'New Delhi Kanpur' },
  { number: '12418', name: 'Prayagraj Express', fromCode: 'NDLS', toCode: 'ALD', stationNames: 'New Delhi Kanpur' },
  ...Array.from({ length: 1200 }, (_, i) => ({
    number: String(20000 + i),
    name: `Northern Passenger ${i}`,
    fromCode: 'NDLS',
    toCode: 'CNB',
    stationNames: 'New Delhi Kanpur',
  })),
];

const STATIONS: StationItem[] = [
  { code: 'CNB', name: 'KANPUR CENTRAL', nameHi: 'कानपुर सेंट्रल' },
  { code: 'NDLS', name: 'NEW DELHI', nameHi: 'नई दिल्ली' },
];

describe('search fuzzy & performance suite', () => {
  it('handles partial numbers, misspellings ("rajdani"), Hindi, English, and empty queries', () => {
    expect(searchTrainsFuzzy(BENCHMARK_TRAINS, '124', 50).some((t) => t.number === '12418')).toBe(true);
    expect(searchTrainsFuzzy(BENCHMARK_TRAINS, 'rajdani', 50)[0].number).toBe('12302');
    expect(searchTrainsFuzzy(BENCHMARK_TRAINS, 'राजधानी', 50)[0].number).toBe('12302');
    expect(searchTrainsFuzzy(BENCHMARK_TRAINS, '', 50).length).toBe(50);
    expect(searchStationsFuzzy(STATIONS, 'कानपुर', 50)[0].code).toBe('CNB');
    expect(searchStationsFuzzy(STATIONS, 'New Delhi', 50)[0].code).toBe('NDLS');
  });

  it('searches 1000+ trains in under 300ms warm', () => {
    const start = performance.now();
    const res = searchTrainsFuzzy(BENCHMARK_TRAINS, 'rajdani', 50);
    const elapsed = performance.now() - start;
    expect(res.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(300);
  });
});
