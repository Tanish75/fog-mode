export type FogIntensity = 'clear' | 'light' | 'dense';
export type VerdictStatus = 'SAFE' | 'TIGHT' | 'AT RISK' | 'MISSED';
export type AwsServiceTag = 'EventBridge' | 'Lambda' | 'DynamoDB' | 'SNS' | 'API Gateway';

export interface TrainIndexItem {
  number: string;
  name: string;
  nameHi?: string;
  fromCode: string;
  toCode: string;
}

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
  stops: TrainStop[];
}

export interface StationTrainItem {
  number: string;
  name: string;
  fromCode: string;
  toCode: string;
  arr: string;
  dep: string;
}

export interface NextTrainOption {
  number: string;
  name: string;
  departs: string;
  arrives: string;
  platform: string;
  status: 'ON TIME' | 'DELAYED';
  delayMin: number;
  canMake: boolean;
  verdictText: "You'd make it" | "You'd miss it";
  isRecommended: boolean;
}

export interface ConnectionCheckResponse {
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
  nextOptions: NextTrainOption[];
  recommendedTrain: NextTrainOption | null;
  dataFreshness: string;
  trainAStops: TrainStop[];
  trainAName: string;
  trainBName: string;
}

export interface LiveEventItem {
  eventId: string;
  timestamp: string;
  message: string;
  service: AwsServiceTag;
}

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE) {
    throw new Error('VITE_API_URL is not configured');
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const apiClient = {
  health: () =>
    request<{
      status: string;
      trainsLoaded: number;
      stationsLoaded: number;
      fogIntensity: FogIntensity;
      region: string;
    }>('/health'),

  searchTrains: (q: string, limit = 50) =>
    request<{ trains: TrainIndexItem[]; count: number; totalCatalog: number }>(
      `/trains/search?q=${encodeURIComponent(q)}&limit=${limit}`
    ),

  getTrain: (number: string) =>
    request<{ train: TrainRecord }>(`/trains/${encodeURIComponent(number)}`),

  searchStations: (q: string) =>
    request<{ stations: { code: string; name: string; nameHi?: string }[]; count: number }>(
      `/stations/search?q=${encodeURIComponent(q)}`
    ),

  getStationTrains: (code: string, after: string, toCode: string) =>
    request<{ trains: StationTrainItem[]; count: number }>(
      `/stations/${encodeURIComponent(code)}/trains?after=${encodeURIComponent(after)}&to=${encodeURIComponent(toCode)}`
    ),

  getDelay: (trainNo: string, stationCode: string) =>
    request<{ trainNo: string; stationCode: string; delayMin: number; reportedAt: string; source: string }>(
      `/delay/${encodeURIComponent(trainNo)}/${encodeURIComponent(stationCode)}`
    ),

  checkConnection: (body: {
    trainA: string;
    changeStation: string;
    trainB: string;
    destination: string;
    minutesNeeded: number;
    date: string;
  }) =>
    request<ConnectionCheckResponse>('/connection/check', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  createAlert: (body: {
    trainA: string;
    trainB: string;
    changeStation: string;
    destination: string;
    thresholdMin: number;
    minutesNeeded: number;
    contact: string;
  }) =>
    request<{
      alert: {
        alertId: string;
        contactMasked: string;
        status: 'PENDING_CONFIRMATION' | 'ACTIVE' | 'TRIGGERED' | 'EXPIRED' | 'UNSUBSCRIBED';
      };
      subscriptionStatus: string;
    }>('/alerts', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getAlertStatus: (alertId: string) =>
    request<{
      alert: {
        alertId: string;
        contactMasked: string;
        status: 'PENDING_CONFIRMATION' | 'ACTIVE' | 'TRIGGERED' | 'EXPIRED' | 'UNSUBSCRIBED';
      };
    }>(`/alerts/${encodeURIComponent(alertId)}`),

  sendTestAlert: (alertId: string) =>
    request<{ sent: boolean; messageId: string }>(`/alerts/${encodeURIComponent(alertId)}/test`, {
      method: 'POST',
    }),

  unsubscribeAlert: (alertId: string) =>
    request<{ unsubscribed: boolean }>(`/alerts/${encodeURIComponent(alertId)}/unsubscribe`),

  getFogConfig: () =>
    request<{ intensity: FogIntensity; updatedAt: string }>('/config/fog'),

  setFogConfig: (intensity: FogIntensity) =>
    request<{ intensity: FogIntensity; updatedAt: string }>('/config/fog', {
      method: 'PUT',
      body: JSON.stringify({ intensity }),
    }),

  getEvents: () => request<{ events: LiveEventItem[] }>('/events'),
};
