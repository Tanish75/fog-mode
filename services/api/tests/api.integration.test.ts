import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';

const { mockPublish } = vi.hoisted(() => ({
  mockPublish: vi.fn(async () => 'sns-msg-123'),
}));

vi.mock('../src/lib/timetableStore.js', () => {
  const trainA = {
    number: '12418',
    name: 'Prayagraj Express',
    nameHi: 'प्रयागराज एक्सप्रेस',
    stops: [
      { station: 'New Delhi', code: 'NDLS', arr: '17:15', dep: '17:15', day: 1, platform: '05' },
      { station: 'Kanpur Central', code: 'CNB', arr: '21:54', dep: '22:00', day: 1, platform: '05' },
    ],
  };
  const trainB = {
    number: '12420',
    name: 'Gomti Express',
    stops: [
      { station: 'Kanpur Central', code: 'CNB', arr: '22:35', dep: '22:45', day: 1, platform: '07' },
      { station: 'Lucknow Charbagh', code: 'LKO', arr: '00:15', dep: '00:15', day: 2, platform: '02' },
    ],
  };
  return {
    ensureTimetableLoaded: vi.fn(async () => ({
      trainsIndex: [
        { number: '12418', name: 'Prayagraj Express', nameHi: 'प्रयागराज', fromCode: 'NDLS', toCode: 'CNB', stationNames: 'New Delhi Kanpur' },
        { number: '12420', name: 'Gomti Express', fromCode: 'CNB', toCode: 'LKO', stationNames: 'Kanpur Lucknow' },
      ],
      stations: [
        { code: 'NDLS', name: 'New Delhi', nameHi: 'नई दिल्ली' },
        { code: 'CNB', name: 'Kanpur Central', nameHi: 'कानपुर सेंट्रल' },
        { code: 'LKO', name: 'Lucknow Charbagh', nameHi: 'लखनऊ' },
      ],
      stationTrains: {
        CNB: [{ trainNo: '12420', arr: '22:35', dep: '22:45' }],
      },
    })),
    getTrainDetails: vi.fn(async (no: string) =>
      no === '12418' ? trainA : no === '12420' ? trainB : null
    ),
  };
});

let fogState = 'dense';

vi.mock('../src/lib/dynamoRepo.js', () => ({
  getDelayRecord: vi.fn(async () => null),
  putDelayRecord: vi.fn(async (trainNo: string, stationCode: string, delayMin: number) => ({
    trainNo,
    stationCode,
    delayMin,
    reportedAt: new Date().toISOString(),
    source: 'simulated',
    ttl: 9999999999,
  })),
  getFogConfig: vi.fn(async () => ({ intensity: fogState, updatedAt: new Date().toISOString() })),
  setFogConfig: vi.fn(async (intensity: string) => {
    fogState = intensity;
    return { intensity, updatedAt: new Date().toISOString() };
  }),
  checkAndIncrementIpRateLimit: vi.fn(async () => true),
  countActiveAlertsForEmail: vi.fn(async () => 0),
  createAlert: vi.fn(async (input: { contact: string } & Record<string, unknown>) => ({
    alertId: 'alrt1234',
    ...input,
    contactMasked: `${input.contact[0]}***@${input.contact.split('@')[1]}`,
    status: 'PENDING_CONFIRMATION',
    lastState: 'PENDING',
    active: true,
    createdAt: new Date().toISOString(),
    ttl: 9999999999,
  })),
  getAlertById: vi.fn(async (id: string) =>
    id === 'alrt1234'
      ? {
          alertId: 'alrt1234',
          trainA: '12418',
          trainB: '12420',
          changeStation: 'CNB',
          destination: 'LKO',
          thresholdMin: 10,
          minutesNeeded: 10,
          contact: 't@example.com',
          contactMasked: 't***@example.com',
          status: 'ACTIVE',
          lastState: 'PENDING',
          active: true,
          createdAt: new Date().toISOString(),
          ttl: 9999999999,
        }
      : null
  ),
  listActiveAlerts: vi.fn(async () => [
    {
      alertId: 'alrt1234',
      trainA: '12418',
      trainB: '12420',
      changeStation: 'CNB',
      destination: 'LKO',
      thresholdMin: 10,
      minutesNeeded: 10,
      contact: 't@example.com',
      contactMasked: 't***@example.com',
      status: 'ACTIVE',
      lastState: 'SAFE',
      active: true,
      createdAt: new Date().toISOString(),
      ttl: 9999999999,
    },
  ]),
  setAlertStatusAndSub: vi.fn(async () => {}),
  subscribeEmailWithFilter: vi.fn(async () => ({ status: 'PENDING_CONFIRMATION', subscriptionArn: 'pending' })),
  syncSubscriptionConfirmation: vi.fn(async (a: unknown) => a),
  tryClaimAlertDispatch: vi.fn(async () => true),
  updateAlertStateOnly: vi.fn(async () => {}),
  updateAlertTestSent: vi.fn(async () => {}),
  deleteAndUnsubscribeAlert: vi.fn(async () => {}),
  publishSnsNotification: mockPublish,
  logLiveEvent: vi.fn(async (message: string, service: string) => ({
    eventGroup: 'LIVE',
    eventId: '1',
    timestamp: new Date().toISOString(),
    message,
    service,
    ttl: 9999999999,
  })),
  getRecentEvents: vi.fn(async () => [
    { eventGroup: 'LIVE', eventId: '1', timestamp: new Date().toISOString(), message: 'Delay sweep', service: 'EventBridge', ttl: 999 },
  ]),
}));

import { handler } from '../src/handlers/api.js';
import { handler as delayUpdaterHandler } from '../src/handlers/delayUpdater.js';

function makeEvent(method: string, rawPath: string, query?: Record<string, string>, body?: unknown): APIGatewayProxyEventV2 {
  return {
    version: '2.0',
    routeKey: `${method} ${rawPath}`,
    rawPath,
    rawQueryString: '',
    headers: {},
    queryStringParameters: query,
    requestContext: {
      accountId: '123',
      apiId: 'api',
      domainName: 'localhost',
      domainPrefix: 'api',
      http: { method, path: rawPath, protocol: 'HTTP/1.1', sourceIp: '127.0.0.1', userAgent: 'vitest' },
      requestId: 'req-1',
      routeKey: `${method} ${rawPath}`,
      stage: '$default',
      time: '',
      timeEpoch: Date.now(),
    },
    body: body ? JSON.stringify(body) : undefined,
    isBase64Encoded: false,
  };
}

describe('API integration & edge-case tests', () => {
  beforeEach(() => {
    mockPublish.mockClear();
  });

  it('GET /health & /events', async () => {
    const h = (await handler(makeEvent('GET', '/health'))) as { statusCode: number };
    expect(h.statusCode).toBe(200);
    const ev = (await handler(makeEvent('GET', '/events'))) as { statusCode: number };
    expect(ev.statusCode).toBe(200);
  });

  it('GET /trains/search handles valid, oversized, special chars, and unknown trains', async () => {
    const ok = (await handler(makeEvent('GET', '/trains/search', { q: 'prayagraj' }))) as { statusCode: number; body: string };
    expect(ok.statusCode).toBe(200);
    const big = (await handler(makeEvent('GET', '/trains/search', { q: 'x'.repeat(250) }))) as { statusCode: number };
    expect(big.statusCode).toBe(200);
    const special = (await handler(makeEvent('GET', '/trains/search', { q: '@#$%^&*' }))) as { statusCode: number };
    expect(special.statusCode).toBe(200);
    const unknown = (await handler(makeEvent('GET', '/trains/00000'))) as { statusCode: number };
    expect(unknown.statusCode).toBe(404);
  });

  it('GET /stations/search handles Hindi query', async () => {
    const res = (await handler(makeEvent('GET', '/stations/search', { q: 'कानपुर' }))) as { statusCode: number; body: string };
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).stations[0].code).toBe('CNB');
  });

  it('POST /connection/check validates missing params & same train', async () => {
    const bad = (await handler(makeEvent('POST', '/connection/check', undefined, { trainA: '12418' }))) as { statusCode: number };
    expect(bad.statusCode).toBe(400);
    const same = (await handler(makeEvent('POST', '/connection/check', undefined, {
      trainA: '12418',
      changeStation: 'CNB',
      trainB: '12418',
      destination: 'LKO',
      minutesNeeded: 10,
    }))) as { statusCode: number };
    expect(same.statusCode).toBe(400);
  });

  it('rejects disposable email on POST /alerts and triggers SNS on dense fog sweep', async () => {
    const disp = (await handler(makeEvent('POST', '/alerts', undefined, {
      trainA: '12418',
      trainB: '12420',
      changeStation: 'CNB',
      destination: 'LKO',
      thresholdMin: 10,
      minutesNeeded: 10,
      contact: 'fake@mailinator.com',
    }))) as { statusCode: number };
    expect(disp.statusCode).toBe(400);

    const created = (await handler(makeEvent('POST', '/alerts', undefined, {
      trainA: '12418',
      trainB: '12420',
      changeStation: 'CNB',
      destination: 'LKO',
      thresholdMin: 10,
      minutesNeeded: 10,
      contact: 'TestUser@gmail.com',
    }))) as { statusCode: number; body: string };
    expect(created.statusCode).toBe(201);
    expect(JSON.parse(created.body).alert.contactMasked).toBe('t***@gmail.com');

    await handler(makeEvent('PUT', '/config/fog', undefined, { intensity: 'dense' }));
    const sweep = await delayUpdaterHandler();
    expect(sweep.updatedTrains).toBeGreaterThan(0);
    expect(mockPublish).toHaveBeenCalled();
  });
});
