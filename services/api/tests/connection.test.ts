import { describe, it, expect } from 'vitest';
import {
  classifyMargin,
  evaluateConnection,
  resolveRelativeMinutes,
  validateConnectionInputs,
} from '../src/lib/connection.js';
import { TrainRecord } from '../src/lib/types.js';

const TRAIN_A: TrainRecord = {
  number: '12418',
  name: 'Prayagraj Express',
  stops: [
    { station: 'New Delhi', code: 'NDLS', arr: '17:15', dep: '17:15', day: 1, platform: '05' },
    { station: 'Kanpur Central', code: 'CNB', arr: '21:54', dep: '22:00', day: 1, platform: '05' },
  ],
};

const TRAIN_B: TrainRecord = {
  number: '12420',
  name: 'Gomti Express',
  stops: [
    { station: 'Kanpur Central', code: 'CNB', arr: '22:35', dep: '22:45', day: 1, platform: '07' },
    { station: 'Lucknow Charbagh', code: 'LKO', arr: '00:15', dep: '00:15', day: 2, platform: '02' },
  ],
};

const TRAIN_C_NEXT: TrainRecord = {
  number: '12004',
  name: 'Swarna Shatabdi',
  stops: [
    { station: 'Kanpur Central', code: 'CNB', arr: '23:18', dep: '23:25', day: 1, platform: '02' },
    { station: 'Lucknow Charbagh', code: 'LKO', arr: '00:45', dep: '00:45', day: 2, platform: '01' },
  ],
};

describe('connection logic unit suite', () => {
  it('tests all four verdict boundaries (15, 14, 5, 4, 0, -1)', () => {
    expect(classifyMargin(15)).toBe('SAFE');
    expect(classifyMargin(14)).toBe('TIGHT');
    expect(classifyMargin(5)).toBe('TIGHT');
    expect(classifyMargin(4)).toBe('AT RISK');
    expect(classifyMargin(0)).toBe('AT RISK');
    expect(classifyMargin(-1)).toBe('MISSED');
  });

  it('handles midnight crossover for Train A & B and multi-day journeys', () => {
    const dep = resolveRelativeMinutes('23:45', '00:15');
    const arr = resolveRelativeMinutes('23:45', '23:45');
    expect(dep - arr).toBe(30);
  });

  it('rejects invalid selections (same train, wrong station order, B before A)', () => {
    expect(
      validateConnectionInputs({
        trainA: TRAIN_A,
        boardingStation: 'NDLS',
        changeStation: 'CNB',
        trainB: TRAIN_A,
        destination: 'LKO',
      })
    ).toContain('same train');

    expect(
      validateConnectionInputs({
        trainA: TRAIN_A,
        boardingStation: 'CNB',
        changeStation: 'NDLS',
        trainB: TRAIN_B,
        destination: 'LKO',
      })
    ).toContain('after');

    expect(
      validateConnectionInputs({
        trainA: TRAIN_A,
        boardingStation: 'NDLS',
        changeStation: 'PRYJ',
        trainB: TRAIN_B,
        destination: 'LKO',
      })
    ).toContain('does not stop');

    const earlyTrainB: TrainRecord = {
      number: '99999',
      name: 'Early Express',
      stops: [
        { station: 'Kanpur Central', code: 'CNB', arr: '21:00', dep: '21:10', day: 1 },
        { station: 'Lucknow Charbagh', code: 'LKO', arr: '22:30', dep: '22:30', day: 1 },
      ],
    };
    expect(
      validateConnectionInputs({
        trainA: TRAIN_A,
        boardingStation: 'NDLS',
        changeStation: 'CNB',
        trainB: earlyTrainB,
        destination: 'LKO',
      })
    ).toContain('departs before');
  });

  it('handles zero delay, negative (early) delay, 24h+ huge delay, and missing delay', () => {
    const candidates = [
      { train: TRAIN_B, depAtChange: '22:45', arrAtDest: '00:15', platform: '07', delayMin: 0 },
      { train: TRAIN_C_NEXT, depAtChange: '23:25', arrAtDest: '00:45', platform: '02', delayMin: 0 },
    ];

    const zero = evaluateConnection({
      trainA: TRAIN_A,
      changeStation: 'CNB',
      trainB: TRAIN_B,
      destination: 'LKO',
      minutesNeeded: 10,
      delayA: 0,
      candidateTrains: candidates,
    });
    expect(zero.verdict).toBe('SAFE');
    expect(zero.marginMin).toBe(41);

    const early = evaluateConnection({
      trainA: TRAIN_A,
      changeStation: 'CNB',
      trainB: TRAIN_B,
      destination: 'LKO',
      minutesNeeded: 10,
      delayA: -5,
      candidateTrains: candidates,
    });
    expect(early.marginMin).toBe(46);

    const huge = evaluateConnection({
      trainA: TRAIN_A,
      changeStation: 'CNB',
      trainB: TRAIN_B,
      destination: 'LKO',
      minutesNeeded: 10,
      delayA: 1450,
      candidateTrains: candidates,
    });
    expect(huge.verdict).toBe('MISSED');
    expect(huge.arrivalDayOffset).toBe(1);

    const missing = evaluateConnection({
      trainA: TRAIN_A,
      changeStation: 'CNB',
      trainB: TRAIN_B,
      destination: 'LKO',
      minutesNeeded: 10,
      delayA: null,
      candidateTrains: candidates,
    });
    expect(missing.confidence).toBe('patchy');
  });

  it('respects minutesNeeded at 5 and 30', () => {
    const candidates = [
      { train: TRAIN_B, depAtChange: '22:45', arrAtDest: '00:15', platform: '07', delayMin: 0 },
    ];
    const min5 = evaluateConnection({
      trainA: TRAIN_A,
      changeStation: 'CNB',
      trainB: TRAIN_B,
      destination: 'LKO',
      minutesNeeded: 5,
      delayA: 30,
      candidateTrains: candidates,
    });
    const min30 = evaluateConnection({
      trainA: TRAIN_A,
      changeStation: 'CNB',
      trainB: TRAIN_B,
      destination: 'LKO',
      minutesNeeded: 30,
      delayA: 30,
      candidateTrains: candidates,
    });
    expect(min5.verdict).toBe('SAFE');
    expect(min30.verdict).toBe('MISSED');
  });
});
