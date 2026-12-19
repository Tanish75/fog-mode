import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { StationItem, StationTrainEntry, TrainIndexItem, TrainRecord } from './types.js';

const s3 = new S3Client({});
const BUCKET = process.env.TIMETABLE_BUCKET || '';

let cachedTrainsIndex: TrainIndexItem[] | null = null;
let cachedStations: StationItem[] | null = null;
let cachedStationTrains: Record<string, StationTrainEntry[]> | null = null;
const trainCache = new Map<string, TrainRecord>();

async function readJsonFromS3<T>(key: string): Promise<T> {
  const res = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
  const body = await res.Body?.transformToString();
  if (!body) throw new Error(`Empty S3 object: ${key}`);
  return JSON.parse(body) as T;
}

export async function ensureTimetableLoaded(): Promise<{
  trainsIndex: TrainIndexItem[];
  stations: StationItem[];
  stationTrains: Record<string, StationTrainEntry[]>;
}> {
  if (cachedTrainsIndex && cachedStations && cachedStationTrains) {
    return {
      trainsIndex: cachedTrainsIndex,
      stations: cachedStations,
      stationTrains: cachedStationTrains,
    };
  }

  const [trainsIndex, stations, stationTrains] = await Promise.all([
    readJsonFromS3<TrainIndexItem[]>('trains-index.json'),
    readJsonFromS3<StationItem[]>('stations.json'),
    readJsonFromS3<Record<string, StationTrainEntry[]>>('station-trains.json'),
  ]);

  cachedTrainsIndex = trainsIndex;
  cachedStations = stations;
  cachedStationTrains = stationTrains;

  console.log(
    JSON.stringify({
      level: 'info',
      msg: 'Timetable cache initialized from S3',
      trainsLoaded: trainsIndex.length,
      stationsLoaded: stations.length,
    })
  );

  return { trainsIndex, stations, stationTrains };
}

export async function getTrainDetails(trainNo: string): Promise<TrainRecord | null> {
  const clean = trainNo.trim();
  if (trainCache.has(clean)) return trainCache.get(clean)!;
  try {
    const train = await readJsonFromS3<TrainRecord>(`trains/${clean}.json`);
    if (trainCache.size > 500) {
      const firstKey = trainCache.keys().next().value;
      if (firstKey) trainCache.delete(firstKey);
    }
    trainCache.set(clean, train);
    return train;
  } catch {
    return null;
  }
}
