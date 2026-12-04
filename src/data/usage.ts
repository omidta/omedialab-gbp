import { BatchGetCommand, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, errorName, tableName } from './client.js';

const table = () => tableName('USAGE_TABLE');
const DAY_S = 86400;
const GLOBAL_SHARDS = 10;
const GLOBAL_CACHE_MS = 30_000;

const nowSec = () => Math.floor(Date.now() / 1000);
const isConditionFailure = (err: unknown) => errorName(err) === 'ConditionalCheckFailedException';

/** Atomic "add one unless at the limit". Returns false when the limit is reached. */
async function consume(pk: string, limit: number, ttlSeconds: number): Promise<boolean> {
  if (limit <= 0) return false;
  try {
    await ddb.send(
      new UpdateCommand({
        TableName: table(),
        Key: { pk },
        UpdateExpression: 'SET expiresAt = if_not_exists(expiresAt, :exp) ADD #c :one',
        ConditionExpression: 'attribute_not_exists(#c) OR #c < :limit',
        ExpressionAttributeNames: { '#c': 'count' },
        ExpressionAttributeValues: { ':one': 1, ':limit': limit, ':exp': nowSec() + ttlSeconds },
      }),
    );
    return true;
  } catch (err) {
    if (isConditionFailure(err)) return false;
    throw err;
  }
}

export const tryConsumeBusinessCall = (businessId: string, limit: number, month: string) =>
  consume(`${businessId}#${month}`, limit, 400 * DAY_S);

export async function refundBusinessCall(businessId: string, month: string): Promise<void> {
  try {
    await ddb.send(
      new UpdateCommand({
        TableName: table(),
        Key: { pk: `${businessId}#${month}` },
        UpdateExpression: 'ADD #c :minusOne',
        ConditionExpression: '#c > :zero',
        ExpressionAttributeNames: { '#c': 'count' },
        ExpressionAttributeValues: { ':minusOne': -1, ':zero': 0 },
      }),
    );
  } catch (err) {
    if (!isConditionFailure(err)) throw err;
  }
}

export async function getBusinessUsage(businessId: string, month: string): Promise<number> {
  const res = await ddb.send(
    new GetCommand({ TableName: table(), Key: { pk: `${businessId}#${month}` } }),
  );
  return (res.Item?.count as number | undefined) ?? 0;
}

export const tryConsumeSearch = (consumerId: string, limit: number, day: string) =>
  consume(`search#${consumerId}#${day}`, limit, 2 * DAY_S);

export async function incrementGlobal(day: string): Promise<void> {
  const shard = Math.floor(Math.random() * GLOBAL_SHARDS);
  await ddb.send(
    new UpdateCommand({
      TableName: table(),
      Key: { pk: `global#${day}#${shard}` },
      UpdateExpression: 'SET expiresAt = if_not_exists(expiresAt, :exp) ADD #c :one',
      ExpressionAttributeNames: { '#c': 'count' },
      ExpressionAttributeValues: { ':one': 1, ':exp': nowSec() + 2 * DAY_S },
    }),
  );
}

const globalCache = new Map<string, { value: number; at: number }>();
export const _resetGlobalCache = () => globalCache.clear();

/** Sum of the day's shards, cached 30 s per instance. The cap is therefore approximate by design. */
export async function getGlobalCount(day: string): Promise<number> {
  const hit = globalCache.get(day);
  if (hit && Date.now() - hit.at < GLOBAL_CACHE_MS) return hit.value;
  const tbl = table();
  const res = await ddb.send(
    new BatchGetCommand({
      RequestItems: {
        [tbl]: {
          Keys: Array.from({ length: GLOBAL_SHARDS }, (_, i) => ({ pk: `global#${day}#${i}` })),
        },
      },
    }),
  );
  const value = (res.Responses?.[tbl] ?? []).reduce((sum, i) => sum + ((i.count as number) ?? 0), 0);
  globalCache.set(day, { value, at: Date.now() });
  return value;
}
