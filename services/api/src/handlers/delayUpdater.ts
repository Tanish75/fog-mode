import { computeSimulatedDelay } from '../lib/delayEngine.js';
import { evaluateConnection } from '../lib/connection.js';
import { getTrainDetails } from '../lib/timetableStore.js';
import {
  getFogConfig,
  listActiveAlerts,
  logLiveEvent,
  publishSnsNotification,
  putDelayRecord,
  syncSubscriptionConfirmation,
  tryClaimAlertDispatch,
  updateAlertStateOnly,
} from '../lib/dynamoRepo.js';

const MONITORED_CORRIDOR_TRAINS = [
  { trainNo: '12418', stationCode: 'CNB' },
  { trainNo: '12302', stationCode: 'PRYJ' },
  { trainNo: '12420', stationCode: 'CNB' },
  { trainNo: '12004', stationCode: 'CNB' },
  { trainNo: '12002', stationCode: 'VGLJ' },
  { trainNo: '22436', stationCode: 'CNB' },
];

const SEVERITY_ORDER: Record<string, number> = {
  PENDING: -1,
  SAFE: 0,
  TIGHT: 1,
  'AT RISK': 2,
  MISSED: 3,
};

const COOLDOWN_MS = 10 * 60 * 1000;

export async function handler() {
  const fog = await getFogConfig();
  const minuteTick = Math.floor(Date.now() / 60000);
  const alerts = await listActiveAlerts();

  const targets = new Map<string, { trainNo: string; stationCode: string }>();
  for (const item of MONITORED_CORRIDOR_TRAINS) {
    targets.set(`${item.trainNo}:${item.stationCode}`, item);
  }
  for (const a of alerts) {
    targets.set(`${a.trainA}:${a.changeStation}`, {
      trainNo: a.trainA,
      stationCode: a.changeStation,
    });
  }

  const latestDelays = new Map<string, number>();
  for (const t of targets.values()) {
    const computed = computeSimulatedDelay(t.trainNo, t.stationCode, fog.intensity, minuteTick);
    await putDelayRecord(t.trainNo, t.stationCode, computed.delayMin, 'simulated');
    latestDelays.set(`${t.trainNo}:${t.stationCode}`, computed.delayMin);
  }

  await logLiveEvent(
    `Delay sweep (${fog.intensity} fog): updated ${targets.size} corridor trains (12418: +${latestDelays.get('12418:CNB') ?? 0}m)`,
    'EventBridge'
  );

  let snsSent = 0;
  for (const rawAlert of alerts) {
    const alert = await syncSubscriptionConfirmation(rawAlert);
    if (alert.status !== 'ACTIVE' && alert.status !== 'TRIGGERED') continue;

    const [trainA, trainB] = await Promise.all([
      getTrainDetails(alert.trainA),
      getTrainDetails(alert.trainB),
    ]);
    if (!trainA || !trainB) continue;

    const delayA = latestDelays.get(`${alert.trainA}:${alert.changeStation}`) ?? 0;
    const bChange = trainB.stops.find((s) => s.code === alert.changeStation);
    const bDest = trainB.stops.find((s) => s.code === alert.destination);
    if (!bChange || !bDest) continue;

    const isPatchy = minuteTick % 5 === 0;
    const evalRes = evaluateConnection({
      trainA,
      changeStation: alert.changeStation,
      trainB,
      destination: alert.destination,
      minutesNeeded: alert.minutesNeeded,
      delayA,
      isPatchy,
      candidateTrains: [
        {
          train: trainB,
          depAtChange: bChange.dep,
          arrAtDest: bDest.arr,
          platform: bChange.platform || '01',
          delayMin: 0,
        },
      ],
    });

    const worsened =
      (SEVERITY_ORDER[evalRes.verdict] ?? 0) > (SEVERITY_ORDER[alert.lastState] ?? -1);
    const belowThreshold = evalRes.marginMin < alert.thresholdMin;
    const inCooldown =
      Boolean(alert.lastSentAt) &&
      Date.now() - new Date(alert.lastSentAt!).getTime() < COOLDOWN_MS;

    if (isPatchy && evalRes.verdict === 'TIGHT' && alert.lastState === 'SAFE') {
      await logLiveEvent(
        `Patchy feed for ${alert.trainA} at ${alert.changeStation} — holding SNS alert for confirmation`,
        'Lambda'
      );
      continue;
    }

    if ((belowThreshold || worsened) && worsened && !inCooldown) {
      const claimed = await tryClaimAlertDispatch(
        alert.alertId,
        evalRes.verdict,
        alert.lastSentAt
      );
      if (!claimed) continue;

      const nextLine = evalRes.recommendedTrain
        ? `Next option: ${evalRes.recommendedTrain.number} ${evalRes.recommendedTrain.name} at ${evalRes.recommendedTrain.departs}, Platform ${evalRes.recommendedTrain.platform}.`
        : 'Check the live board for onward trains.';

      const msg = [
        `Fog Mode Alert: Train ${trainA.number} (${trainA.name}) is ${delayA} min late.`,
        `Expected arrival at ${alert.changeStation}: ${evalRes.actualArrivalA} (window ${evalRes.uncertaintyRange}).`,
        `Connection: ${trainB.number} (${trainB.name}) — ${evalRes.verdict} (${evalRes.marginMin} min margin).`,
        nextLine,
        `Updated: ${new Date().toISOString()} | Source: Simulated feed`,
      ].join('\n');

      await publishSnsNotification(
        `Fog Mode: you may miss your connection at ${alert.changeStation}`,
        msg,
        alert.alertId
      );
      await logLiveEvent(`Alert sent for ${alert.trainA} → ${alert.trainB}: ${evalRes.verdict}`, 'SNS');
      snsSent++;
    } else if (evalRes.verdict !== alert.lastState) {
      await updateAlertStateOnly(alert.alertId, evalRes.verdict);
      await logLiveEvent(
        `Verdict changed for ${alert.trainA}: ${alert.lastState} to ${evalRes.verdict}`,
        'Lambda'
      );
    }
  }

  return { updatedTrains: targets.size, alertsEvaluated: alerts.length, snsSent };
}
