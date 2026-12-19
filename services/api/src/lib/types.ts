import { z } from 'zod';

export const FogIntensitySchema = z.enum(['clear', 'light', 'dense']);
export type FogIntensity = z.infer<typeof FogIntensitySchema>;

export const ConnectionCheckSchema = z.object({
  trainA: z.string().min(1).max(10),
  boardingStation: z.string().min(1).max(10).optional(),
  changeStation: z.string().min(1).max(10),
  trainB: z.string().min(1).max(10),
  destination: z.string().min(1).max(10),
  minutesNeeded: z.number().int().min(1).max(120).default(10),
  date: z.string().optional(),
});

export const AlertCreateSchema = z.object({
  trainA: z.string().min(1).max(10),
  trainB: z.string().min(1).max(10),
  changeStation: z.string().min(1).max(10),
  destination: z.string().min(1).max(10).default('LKO'),
  thresholdMin: z.number().int().min(0).max(120),
  minutesNeeded: z.number().int().min(1).max(120).default(10),
  contact: z.string().min(3).max(120),
  date: z.string().optional(),
});

export type AlertStatus =
  | 'PENDING_CONFIRMATION'
  | 'ACTIVE'
  | 'TRIGGERED'
  | 'EXPIRED'
  | 'UNSUBSCRIBED';

export interface TrainStop {
  station: string;
  code: string;
  arr: string;
  dep: string;
  day: number;
  platform?: string;
}

export interface TrainRecord {
  number: string;
  name: string;
  nameHi?: string;
  autoHi?: boolean;
  stops: TrainStop[];
}

export interface TrainIndexItem {
  number: string;
  name: string;
  nameHi?: string;
  autoHi?: boolean;
  fromCode: string;
  toCode: string;
  stationNames?: string;
}

export interface StationItem {
  code: string;
  name: string;
  nameHi?: string;
  autoHi?: boolean;
}

export interface StationTrainEntry {
  trainNo: string;
  arr: string;
  dep: string;
}
