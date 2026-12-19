import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import {
  AlertCreateSchema,
  ConnectionCheckSchema,
  FogIntensitySchema,
} from '../lib/types.js';
import {
  ensureTimetableLoaded,
  getTrainDetails,
} from '../lib/timetableStore.js';
import {
  evaluateConnection,
  parseHHMM,
  resolveRelativeMinutes,
  validateConnectionInputs,
} from '../lib/connection.js';
import { searchStationsFuzzy, searchTrainsFuzzy } from '../lib/search.js';
import { normalizeAndValidateEmail } from '../lib/emailValidation.js';
import { computeSimulatedDelay } from '../lib/delayEngine.js';
import {
  checkAndIncrementIpRateLimit,
  countActiveAlertsForEmail,
  createAlert,
  deleteAndUnsubscribeAlert,
  getAlertById,
  getDelayRecord,
  getFogConfig,
  getRecentEvents,
  logLiveEvent,
  publishSnsNotification,
  putDelayRecord,
  setAlertStatusAndSub,
  setFogConfig,
  subscribeEmailWithFilter,
  syncSubscriptionConfirmation,
  updateAlertTestSent,
} from '../lib/dynamoRepo.js';

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
};

function json(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(body),
  };
}

export async function getOrComputeDelay(trainNo: string, stationCode: string) {
  const existing = await getDelayRecord(trainNo, stationCode);
  if (existing) return existing;
  const fog = await getFogConfig();
  const computed = computeSimulatedDelay(trainNo, stationCode, fog.intensity);
  return putDelayRecord(trainNo, stationCode, computed.delayMin, computed.source);
}

export async function handler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  const method = event.requestContext.http.method;
  const path = event.rawPath || '/';
  const qs = event.queryStringParameters || {};
  const sourceIp = event.requestContext.http.sourceIp || 'unknown';

  console.log(JSON.stringify({ level: 'info', method, path }));

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  try {
    if (method === 'GET' && path === '/health') {
      const { trainsIndex, stations } = await ensureTimetableLoaded();
      const fog = await getFogConfig();
      return json(200, {
        status: 'ok',
        service: 'fog-mode-api',
        trainsLoaded: trainsIndex.length,
        stationsLoaded: stations.length,
        fogIntensity: fog.intensity,
        region: process.env.AWS_REGION || 'ap-south-1',
        timestamp: new Date().toISOString(),
      });
    }

    if (method === 'GET' && path === '/trains/search') {
      const q = (qs.q || '').slice(0, 100);
      const limit = Math.min(50, Math.max(1, Number(qs.limit || 50)));
      const { trainsIndex } = await ensureTimetableLoaded();
      const matches = searchTrainsFuzzy(trainsIndex, q, limit);

      return json(200, {
        trains: matches.map(({ stationNames: _s, ...rest }) => rest),
        count: matches.length,
        totalCatalog: trainsIndex.length,
      });
    }

    const trainMatch = path.match(/^\/trains\/([^/]+)$/);
    if (method === 'GET' && trainMatch) {
      const num = decodeURIComponent(trainMatch[1]);
      const train = await getTrainDetails(num);
      if (!train) return json(404, { error: `Train ${num} not found` });
      return json(200, { train });
    }

    if (method === 'GET' && path === '/stations/search') {
      const q = (qs.q || '').slice(0, 100);
      const { stations } = await ensureTimetableLoaded();
      const matches = searchStationsFuzzy(stations, q, 50);
      return json(200, { stations: matches, count: matches.length });
    }

    const stTrainsMatch = path.match(/^\/stations\/([^/]+)\/trains$/);
    if (method === 'GET' && stTrainsMatch) {
      const code = decodeURIComponent(stTrainsMatch[1]).toUpperCase();
      const after = qs.after || '00:00';
      const toCode = (qs.to || '').trim().toUpperCase();
      const { stationTrains, trainsIndex } = await ensureTimetableLoaded();

      const stAlias: Record<string, string> = { VGLJ: 'JHS', PRYJ: 'ALD', DDU: 'MGS' };
      const rawEntries = stationTrains[code] || [];
      const entries = rawEntries.length > 0 ? rawEntries : (stAlias[code] ? stationTrains[stAlias[code]] || [] : []);
      const lookupCode = rawEntries.length > 0 ? code : (stAlias[code] || code);
      const indexMap = new Map(trainsIndex.map((t) => [t.number, t]));
      const afterMin = parseHHMM(after);

      const filtered: {
        number: string;
        name: string;
        fromCode: string;
        toCode: string;
        arr: string;
        dep: string;
      }[] = [];

      for (const entry of entries) {
        if (filtered.length >= 40) break;
        const meta = indexMap.get(entry.trainNo);
        if (!meta) continue;

        if (toCode) {
          const detail = await getTrainDetails(entry.trainNo);
          if (!detail) continue;
          const cIdx = detail.stops.findIndex((s) => s.code === lookupCode || s.code === code);
          const dIdx = detail.stops.findIndex((s) => s.code === toCode || (stAlias[toCode] && s.code === stAlias[toCode]));
          if (cIdx === -1 || dIdx === -1 || dIdx <= cIdx) continue;
        }

        const depRel = resolveRelativeMinutes(after, entry.dep);
        if (depRel - afterMin <= 14 * 60) {
          filtered.push({
            number: meta.number,
            name: meta.name,
            fromCode: meta.fromCode,
            toCode: meta.toCode,
            arr: entry.arr,
            dep: entry.dep,
          });
        }
      }

      filtered.sort(
        (a, b) => resolveRelativeMinutes(after, a.dep) - resolveRelativeMinutes(after, b.dep)
      );

      return json(200, { station: code, to: toCode || null, trains: filtered, count: filtered.length });
    }

    const delayMatch = path.match(/^\/delay\/([^/]+)\/([^/]+)$/);
    if (method === 'GET' && delayMatch) {
      const trainNo = decodeURIComponent(delayMatch[1]);
      const stationCode = decodeURIComponent(delayMatch[2]).toUpperCase();
      const record = await getOrComputeDelay(trainNo, stationCode);
      return json(200, record);
    }

    if (method === 'POST' && path === '/connection/check') {
      const parsed = ConnectionCheckSchema.safeParse(JSON.parse(event.body || '{}'));
      if (!parsed.success) {
        return json(400, { error: 'Invalid request body', details: parsed.error.flatten() });
      }
      const {
        trainA: noA,
        boardingStation,
        changeStation,
        trainB: noB,
        destination,
        minutesNeeded,
      } = parsed.data;
      const changeCode = changeStation.toUpperCase();
      const destCode = destination.toUpperCase();
      const boardCode = boardingStation?.toUpperCase();

      const [trainA, trainB, timetable] = await Promise.all([
        getTrainDetails(noA),
        getTrainDetails(noB),
        ensureTimetableLoaded(),
      ]);

      if (!trainA) return json(404, { error: `Train ${noA} not found` });
      if (!trainB) return json(404, { error: `Train ${noB} not found` });

      const validationErr = validateConnectionInputs({
        trainA,
        boardingStation: boardCode,
        changeStation: changeCode,
        trainB,
        destination: destCode,
      });
      if (validationErr) {
        return json(400, { error: validationErr });
      }

      const [delayARec, delayBRec] = await Promise.all([
        getOrComputeDelay(trainA.number, changeCode),
        getOrComputeDelay(trainB.number, changeCode),
      ]);

      const entries = (timetable.stationTrains[changeCode] || []).slice(0, 80);
      const candidates: {
        train: NonNullable<Awaited<ReturnType<typeof getTrainDetails>>>;
        depAtChange: string;
        arrAtDest: string;
        platform: string;
        delayMin: number;
      }[] = [];

      const bChange = trainB.stops.find((s) => s.code === changeCode)!;
      const bDest = trainB.stops.find((s) => s.code === destCode)!;
      candidates.push({
        train: trainB,
        depAtChange: bChange.dep,
        arrAtDest: bDest.arr,
        platform: bChange.platform || '01',
        delayMin: delayBRec.delayMin,
      });

      for (const e of entries) {
        if (e.trainNo === trainB.number || e.trainNo === trainA.number) continue;
        if (candidates.length >= 10) break;
        const det = await getTrainDetails(e.trainNo);
        if (!det) continue;
        const cIdx = det.stops.findIndex((s) => s.code === changeCode);
        const dIdx = det.stops.findIndex((s) => s.code === destCode);
        if (cIdx === -1 || dIdx === -1 || dIdx <= cIdx) continue;
        const dRec = await getOrComputeDelay(det.number, changeCode);
        candidates.push({
          train: det,
          depAtChange: det.stops[cIdx].dep,
          arrAtDest: det.stops[dIdx].arr,
          platform: det.stops[cIdx].platform || '02',
          delayMin: dRec.delayMin,
        });
      }

      const ageMins = Math.max(
        0,
        Math.floor((Date.now() - new Date(delayARec.reportedAt).getTime()) / 60000)
      );
      const isPatchy = ageMins >= 15;

      const checked = evaluateConnection({
        trainA,
        changeStation: changeCode,
        trainB,
        destination: destCode,
        minutesNeeded,
        delayA: delayARec.delayMin,
        delayB: delayBRec.delayMin,
        candidateTrains: candidates,
        isPatchy,
        dataFreshness: isPatchy
          ? `Patchy feed (${ageMins} min old), source: ${delayARec.source}`
          : `Updated ${ageMins === 0 ? 'just now' : `${ageMins} min ago`}, source: ${delayARec.source}`,
      });

      await logLiveEvent(
        `Checked ${trainA.number} → ${trainB.number} at ${changeCode}: ${checked.verdict} (${checked.marginMin >= 0 ? '+' : ''}${checked.marginMin} min margin)`,
        'API Gateway'
      );

      return json(200, {
        ...checked,
        trainAStops: trainA.stops,
        trainAName: trainA.name,
        trainBName: trainB.name,
      });
    }

    if (method === 'POST' && path === '/alerts') {
      const parsed = AlertCreateSchema.safeParse(JSON.parse(event.body || '{}'));
      if (!parsed.success) {
        return json(400, { error: 'Invalid alert request', details: parsed.error.flatten() });
      }

      const emailCheck = normalizeAndValidateEmail(parsed.data.contact);
      if (!emailCheck.valid) {
        return json(400, { error: emailCheck.error });
      }

      const allowedIp = await checkAndIncrementIpRateLimit(sourceIp, 10);
      if (!allowedIp) {
        return json(429, { error: 'Rate limit exceeded: max 10 alerts per hour per IP.' });
      }

      const activeForEmail = await countActiveAlertsForEmail(emailCheck.email);
      if (activeForEmail >= 3) {
        return json(429, { error: 'Maximum 3 active alerts allowed per email.' });
      }

      const alert = await createAlert({
        trainA: parsed.data.trainA,
        trainB: parsed.data.trainB,
        changeStation: parsed.data.changeStation.toUpperCase(),
        destination: parsed.data.destination.toUpperCase(),
        thresholdMin: parsed.data.thresholdMin,
        minutesNeeded: parsed.data.minutesNeeded,
        contact: emailCheck.email,
      });

      const sub = await subscribeEmailWithFilter(emailCheck.email, alert.alertId);
      if (sub.status !== alert.status || sub.subscriptionArn) {
        await setAlertStatusAndSub(alert.alertId, sub.status, sub.subscriptionArn);
        alert.status = sub.status;
        alert.subscriptionArn = sub.subscriptionArn;
      }

      await logLiveEvent(
        `Alert ${alert.alertId} created for ${alert.contactMasked} (${alert.trainA} → ${alert.trainB})`,
        'DynamoDB'
      );

      // Return masked contact only (never echo raw email in logs)
      const { contact: _raw, ...safeAlert } = alert;
      return json(201, {
        alert: safeAlert,
        subscriptionStatus: sub.status === 'ACTIVE' ? 'active' : 'confirmation-sent',
      });
    }

    const alertGetMatch = path.match(/^\/alerts\/([^/]+)$/);
    if (method === 'GET' && alertGetMatch) {
      const alertId = decodeURIComponent(alertGetMatch[1]);
      const found = await getAlertById(alertId);
      if (!found) return json(404, { error: 'Alert not found' });
      const synced = await syncSubscriptionConfirmation(found);
      const { contact: _raw, ...safeAlert } = synced;
      return json(200, { alert: safeAlert });
    }

    const alertTestMatch = path.match(/^\/alerts\/([^/]+)\/test$/);
    if (method === 'POST' && alertTestMatch) {
      const alertId = decodeURIComponent(alertTestMatch[1]);
      const found = await getAlertById(alertId);
      if (!found) return json(404, { error: 'Alert not found' });

      if (found.lastTestSentAt) {
        const elapsed = Date.now() - new Date(found.lastTestSentAt).getTime();
        if (elapsed < 60000) {
          const waitSec = Math.ceil((60000 - elapsed) / 1000);
          return json(429, { error: `Please wait ${waitSec}s before sending another test email.` });
        }
      }

      const synced = await syncSubscriptionConfirmation(found);
      if (synced.status === 'PENDING_CONFIRMATION') {
        return json(409, {
          error: 'Confirm the AWS SNS email in your inbox first (check spam folder too).',
        });
      }

      const host = event.headers.host || '';
      const unsubUrl = host ? `https://${host}/alerts/${alertId}/unsubscribe` : '';
      const body = [
        `Fog Mode Test Alert`,
        `Route: Train ${synced.trainA} -> Train ${synced.trainB} at ${synced.changeStation}`,
        `Threshold: ${synced.thresholdMin} min margin`,
        `Data source: Simulated feed`,
        unsubUrl ? `Unsubscribe: ${unsubUrl}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const messageId = await publishSnsNotification(
        `Fog Mode: test alert for ${synced.trainA} at ${synced.changeStation}`,
        body,
        alertId
      );
      await updateAlertTestSent(alertId);
      await logLiveEvent(`Test email dispatched for alert ${alertId}`, 'SNS');
      return json(200, { sent: true, messageId });
    }

    const alertUnsubMatch = path.match(/^\/alerts\/([^/]+)\/unsubscribe$/);
    if ((method === 'GET' || method === 'DELETE') && alertUnsubMatch) {
      const alertId = decodeURIComponent(alertUnsubMatch[1]);
      const found = await getAlertById(alertId);
      if (!found) return json(404, { error: 'Alert not found or already deleted' });
      await deleteAndUnsubscribeAlert(found);
      await logLiveEvent(`Alert ${alertId} unsubscribed and data deleted`, 'SNS');
      return json(200, { unsubscribed: true, alertId });
    }

    if (method === 'GET' && path === '/config/fog') {
      const cfg = await getFogConfig();
      return json(200, cfg);
    }

    if (method === 'PUT' && path === '/config/fog') {
      const body = JSON.parse(event.body || '{}');
      const parsed = FogIntensitySchema.safeParse(String(body.intensity || '').toLowerCase());
      if (!parsed.success) {
        return json(400, { error: 'intensity must be clear, light, or dense' });
      }
      const cfg = await setFogConfig(parsed.data);
      await logLiveEvent(`Fog intensity set to ${cfg.intensity}`, 'Lambda');
      return json(200, cfg);
    }

    if (method === 'GET' && path === '/events') {
      const events = await getRecentEvents(50);
      return json(200, { events });
    }

    return json(404, { error: `Route not found: ${method} ${path}` });
  } catch (err) {
    console.error(JSON.stringify({ level: 'error', msg: (err as Error).message }));
    return json(500, { error: (err as Error).message || 'Internal server error' });
  }
}
