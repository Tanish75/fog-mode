import crypto from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  GetSubscriptionAttributesCommand,
  ListSubscriptionsByTopicCommand,
  PublishCommand,
  SNSClient,
  SubscribeCommand,
  UnsubscribeCommand,
} from '@aws-sdk/client-sns';
import { AlertStatus, FogIntensity } from './types.js';
import { maskEmail } from './emailValidation.js';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sns = new SNSClient({});

const DELAYS_TABLE = process.env.DELAYS_TABLE || '';
const ALERTS_TABLE = process.env.ALERTS_TABLE || '';
const CONFIG_TABLE = process.env.CONFIG_TABLE || '';
const EVENTS_TABLE = process.env.EVENTS_TABLE || '';
const ALERT_TOPIC_ARN = process.env.ALERT_TOPIC_ARN || '';

const SIX_HOURS_SEC = 6 * 60 * 60;
const TWENTY_FOUR_HOURS_SEC = 24 * 60 * 60;
const ALERT_TTL_SEC = 18 * 60 * 60; // Auto-expire alerts after journey passes

export interface DelayRecord {
  trainNo: string;
  stationCode: string;
  delayMin: number;
  reportedAt: string;
  source: string;
  ttl: number;
}

export interface AlertRecord {
  alertId: string;
  trainA: string;
  trainB: string;
  changeStation: string;
  destination: string;
  thresholdMin: number;
  minutesNeeded: number;
  contact: string;
  contactMasked: string;
  status: AlertStatus;
  subscriptionArn?: string;
  lastState: string;
  lastSentAt?: string;
  lastTestSentAt?: string;
  active: boolean;
  createdAt: string;
  ttl: number;
}

export type AwsServiceTag = 'EventBridge' | 'Lambda' | 'DynamoDB' | 'SNS' | 'API Gateway';

export interface LiveEventRecord {
  eventGroup: string;
  eventId: string;
  timestamp: string;
  message: string;
  service: AwsServiceTag;
  ttl: number;
}

export async function getDelayRecord(
  trainNo: string,
  stationCode: string
): Promise<DelayRecord | null> {
  if (!DELAYS_TABLE) return null;
  const res = await ddb.send(
    new GetCommand({
      TableName: DELAYS_TABLE,
      Key: { trainNo, stationCode: stationCode.toUpperCase() },
    })
  );
  const item = res.Item as DelayRecord | undefined;
  if (!item) return null;
  if (item.ttl && item.ttl < Math.floor(Date.now() / 1000)) return null;
  return item;
}

export async function putDelayRecord(
  trainNo: string,
  stationCode: string,
  delayMin: number,
  source = 'simulated'
): Promise<DelayRecord> {
  const nowSec = Math.floor(Date.now() / 1000);
  const record: DelayRecord = {
    trainNo,
    stationCode: stationCode.toUpperCase(),
    delayMin,
    reportedAt: new Date().toISOString(),
    source,
    ttl: nowSec + SIX_HOURS_SEC,
  };
  if (DELAYS_TABLE) {
    await ddb.send(new PutCommand({ TableName: DELAYS_TABLE, Item: record }));
  }
  return record;
}

export async function getFogConfig(): Promise<{ intensity: FogIntensity; updatedAt: string }> {
  if (!CONFIG_TABLE) return { intensity: 'dense', updatedAt: new Date().toISOString() };
  const res = await ddb.send(
    new GetCommand({ TableName: CONFIG_TABLE, Key: { configKey: 'fog' } })
  );
  const item = res.Item as { intensity?: FogIntensity; updatedAt?: string } | undefined;
  return {
    intensity: item?.intensity || 'dense',
    updatedAt: item?.updatedAt || new Date().toISOString(),
  };
}

export async function setFogConfig(intensity: FogIntensity): Promise<{ intensity: FogIntensity; updatedAt: string }> {
  const updatedAt = new Date().toISOString();
  if (CONFIG_TABLE) {
    await ddb.send(
      new PutCommand({
        TableName: CONFIG_TABLE,
        Item: { configKey: 'fog', intensity, updatedAt },
      })
    );
  }
  return { intensity, updatedAt };
}

export async function checkAndIncrementIpRateLimit(ip: string, maxPerHour = 10): Promise<boolean> {
  if (!CONFIG_TABLE) return true;
  const hourBucket = new Date().toISOString().slice(0, 13);
  const key = `ratelimit#${ip}#${hourBucket}`;
  const res = await ddb.send(
    new GetCommand({ TableName: CONFIG_TABLE, Key: { configKey: key } })
  );
  const count = Number((res.Item as { count?: number } | undefined)?.count || 0);
  if (count >= maxPerHour) return false;

  await ddb.send(
    new PutCommand({
      TableName: CONFIG_TABLE,
      Item: {
        configKey: key,
        count: count + 1,
        ttl: Math.floor(Date.now() / 1000) + 7200,
      },
    })
  );
  return true;
}

export async function countActiveAlertsForEmail(email: string): Promise<number> {
  if (!ALERTS_TABLE) return 0;
  const res = await ddb.send(
    new ScanCommand({
      TableName: ALERTS_TABLE,
      FilterExpression: 'contact = :e AND active = :t',
      ExpressionAttributeValues: { ':e': email, ':t': true },
    })
  );
  return (res.Items || []).length;
}

export async function createAlert(input: {
  trainA: string;
  trainB: string;
  changeStation: string;
  destination: string;
  thresholdMin: number;
  minutesNeeded: number;
  contact: string;
}): Promise<AlertRecord> {
  const nowSec = Math.floor(Date.now() / 1000);
  const alertId = crypto.randomUUID().slice(0, 8);
  const alert: AlertRecord = {
    alertId,
    ...input,
    contactMasked: maskEmail(input.contact),
    status: 'PENDING_CONFIRMATION',
    lastState: 'PENDING',
    active: true,
    createdAt: new Date().toISOString(),
    ttl: nowSec + ALERT_TTL_SEC,
  };
  if (ALERTS_TABLE) {
    await ddb.send(new PutCommand({ TableName: ALERTS_TABLE, Item: alert }));
  }
  return alert;
}

export async function getAlertById(alertId: string): Promise<AlertRecord | null> {
  if (!ALERTS_TABLE) return null;
  const res = await ddb.send(
    new GetCommand({ TableName: ALERTS_TABLE, Key: { alertId } })
  );
  return (res.Item as AlertRecord | undefined) || null;
}

export async function listActiveAlerts(): Promise<AlertRecord[]> {
  if (!ALERTS_TABLE) return [];
  const nowSec = Math.floor(Date.now() / 1000);
  const res = await ddb.send(
    new ScanCommand({
      TableName: ALERTS_TABLE,
      FilterExpression: 'active = :t',
      ExpressionAttributeValues: { ':t': true },
    })
  );
  return ((res.Items || []) as AlertRecord[]).filter((a) => !a.ttl || a.ttl > nowSec);
}

export async function setAlertStatusAndSub(
  alertId: string,
  status: AlertStatus,
  subscriptionArn?: string
): Promise<void> {
  if (!ALERTS_TABLE) return;
  await ddb.send(
    new UpdateCommand({
      TableName: ALERTS_TABLE,
      Key: { alertId },
      UpdateExpression: subscriptionArn
        ? 'SET #st = :s, subscriptionArn = :arn'
        : 'SET #st = :s',
      ExpressionAttributeNames: { '#st': 'status' },
      ExpressionAttributeValues: subscriptionArn
        ? { ':s': status, ':arn': subscriptionArn }
        : { ':s': status },
    })
  );
}

/**
 * Conditional DynamoDB write so concurrent DelayUpdater Lambdas cannot double-send.
 */
export async function tryClaimAlertDispatch(
  alertId: string,
  newState: string,
  prevLastSentAt?: string
): Promise<boolean> {
  if (!ALERTS_TABLE) return true;
  const nowIso = new Date().toISOString();
  try {
    await ddb.send(
      new UpdateCommand({
        TableName: ALERTS_TABLE,
        Key: { alertId },
        UpdateExpression: 'SET lastState = :ns, lastSentAt = :now, #st = :trig',
        ConditionExpression: prevLastSentAt
          ? 'lastSentAt = :prev'
          : 'attribute_not_exists(lastSentAt)',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: {
          ':ns': newState,
          ':now': nowIso,
          ':trig': 'TRIGGERED',
          ...(prevLastSentAt ? { ':prev': prevLastSentAt } : {}),
        },
      })
    );
    return true;
  } catch {
    return false;
  }
}

export async function updateAlertStateOnly(alertId: string, lastState: string): Promise<void> {
  if (!ALERTS_TABLE) return;
  await ddb.send(
    new UpdateCommand({
      TableName: ALERTS_TABLE,
      Key: { alertId },
      UpdateExpression: 'SET lastState = :s',
      ExpressionAttributeValues: { ':s': lastState },
    })
  );
}

export async function updateAlertTestSent(alertId: string): Promise<void> {
  if (!ALERTS_TABLE) return;
  await ddb.send(
    new UpdateCommand({
      TableName: ALERTS_TABLE,
      Key: { alertId },
      UpdateExpression: 'SET lastTestSentAt = :now',
      ExpressionAttributeValues: { ':now': new Date().toISOString() },
    })
  );
}

export async function subscribeEmailWithFilter(
  email: string,
  alertId: string
): Promise<{ status: AlertStatus; subscriptionArn?: string }> {
  if (!ALERT_TOPIC_ARN) return { status: 'PENDING_CONFIRMATION' };
  try {
    const res = await sns.send(
      new SubscribeCommand({
        TopicArn: ALERT_TOPIC_ARN,
        Protocol: 'email',
        Endpoint: email,
        ReturnSubscriptionArn: true,
        Attributes: {
          FilterPolicy: JSON.stringify({ alertId: [alertId] }),
        },
      })
    );
    const arn = res.SubscriptionArn;
    if (arn && !arn.includes('PendingConfirmation')) {
      return { status: 'ACTIVE', subscriptionArn: arn };
    }
    return { status: 'PENDING_CONFIRMATION', subscriptionArn: arn };
  } catch (err) {
    console.warn('SNS subscribe warning:', (err as Error).message);
    return { status: 'PENDING_CONFIRMATION' };
  }
}

export async function syncSubscriptionConfirmation(alert: AlertRecord): Promise<AlertRecord> {
  if (!ALERT_TOPIC_ARN || alert.status !== 'PENDING_CONFIRMATION') return alert;
  try {
    if (alert.subscriptionArn && !alert.subscriptionArn.includes('PendingConfirmation')) {
      const attrs = await sns.send(
        new GetSubscriptionAttributesCommand({ SubscriptionArn: alert.subscriptionArn })
      );
      if (attrs.Attributes?.PendingConfirmation === 'false') {
        await setAlertStatusAndSub(alert.alertId, 'ACTIVE', alert.subscriptionArn);
        return { ...alert, status: 'ACTIVE' };
      }
    }
    const list = await sns.send(new ListSubscriptionsByTopicCommand({ TopicArn: ALERT_TOPIC_ARN }));
    const match = (list.Subscriptions || []).find(
      (s) =>
        s.Endpoint?.toLowerCase() === alert.contact.toLowerCase() &&
        s.SubscriptionArn &&
        !s.SubscriptionArn.includes('PendingConfirmation')
    );
    if (match?.SubscriptionArn) {
      await setAlertStatusAndSub(alert.alertId, 'ACTIVE', match.SubscriptionArn);
      return { ...alert, status: 'ACTIVE', subscriptionArn: match.SubscriptionArn };
    }
  } catch (err) {
    console.warn('SNS confirmation poll warning:', (err as Error).message);
  }
  return alert;
}

export async function deleteAndUnsubscribeAlert(alert: AlertRecord): Promise<void> {
  if (
    alert.subscriptionArn &&
    !alert.subscriptionArn.includes('PendingConfirmation') &&
    alert.subscriptionArn.startsWith('arn:aws:sns:')
  ) {
    try {
      await sns.send(new UnsubscribeCommand({ SubscriptionArn: alert.subscriptionArn }));
    } catch (err) {
      console.warn('SNS unsubscribe warning:', (err as Error).message);
    }
  }
  if (ALERTS_TABLE) {
    await ddb.send(new DeleteCommand({ TableName: ALERTS_TABLE, Key: { alertId: alert.alertId } }));
  }
}

export async function publishSnsNotification(
  subject: string,
  message: string,
  alertId: string
): Promise<string | null> {
  if (!ALERT_TOPIC_ARN) return null;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await sns.send(
        new PublishCommand({
          TopicArn: ALERT_TOPIC_ARN,
          Subject: subject.slice(0, 100),
          Message: message,
          MessageAttributes: {
            alertId: { DataType: 'String', StringValue: alertId },
          },
        })
      );
      return res.MessageId || null;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 250 * 2 ** attempt));
    }
  }
  throw lastErr;
}

export async function logLiveEvent(
  message: string,
  service: AwsServiceTag
): Promise<LiveEventRecord> {
  const now = new Date();
  const timestamp = now.toISOString();
  const record: LiveEventRecord = {
    eventGroup: 'LIVE',
    eventId: `${timestamp}#${crypto.randomUUID().slice(0, 6)}`,
    timestamp,
    message,
    service,
    ttl: Math.floor(now.getTime() / 1000) + TWENTY_FOUR_HOURS_SEC,
  };
  if (EVENTS_TABLE) {
    await ddb.send(new PutCommand({ TableName: EVENTS_TABLE, Item: record }));
  }
  return record;
}

export async function getRecentEvents(limit = 50): Promise<LiveEventRecord[]> {
  if (!EVENTS_TABLE) return [];
  const res = await ddb.send(
    new QueryCommand({
      TableName: EVENTS_TABLE,
      KeyConditionExpression: 'eventGroup = :g',
      ExpressionAttributeValues: { ':g': 'LIVE' },
      ScanIndexForward: false,
      Limit: limit,
    })
  );
  return (res.Items || []) as LiveEventRecord[];
}
