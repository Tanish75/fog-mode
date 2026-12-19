import { FogIntensity } from './types.js';

const FOG_SCALE: Record<FogIntensity, number> = {
  clear: 0.25,
  light: 0.75,
  dense: 1.4,
};

const FOG_CORRIDORS = new Set(['NDLS', 'DLI', 'ANVT', 'CNB', 'LKO', 'PRYJ', 'ALD', 'AGC', 'GZB', 'PNBE', 'BSB']);

export interface ComputedDelay {
  trainNo: string;
  stationCode: string;
  delayMin: number;
  reportedAt: string;
  source: 'simulated';
}

/**
 * Deterministic per-train simulated delay engine scaled by corridor & fog intensity.
 * Isolated behind getDelay() so a live rail feed provider can replace it cleanly.
 */
export function computeSimulatedDelay(
  trainNo: string,
  stationCode: string,
  intensity: FogIntensity,
  minuteTick = 0
): ComputedDelay {
  let hash = 0;
  const key = `${trainNo}:${stationCode}`;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) % 997;
  }

  const corridorBoost = FOG_CORRIDORS.has(stationCode.toUpperCase()) ? 14 : 4;
  const base = (hash % 28) + corridorBoost; // 18..41 min on fog corridors
  const randomWalk =
    intensity === 'dense'
      ? (minuteTick % 6) * 4
      : intensity === 'light'
        ? (minuteTick % 4) * 2
        : 0;

  const delayMin = Math.min(180, Math.round(base * FOG_SCALE[intensity] + randomWalk));
  return {
    trainNo,
    stationCode: stationCode.toUpperCase(),
    delayMin,
    reportedAt: new Date().toISOString(),
    source: 'simulated',
  };
}
