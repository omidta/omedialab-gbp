import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { BatchGetCommand, DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  _resetGlobalCache,
  getBusinessUsage,
  getGlobalCount,
  incrementGlobal,
  refundBusinessCall,
  tryConsumeBusinessCall,
  tryConsumeSearch,
} from '../../src/data/usage.js';

const ddb = mockClient(DynamoDBDocumentClient);
const failed = () => new ConditionalCheckFailedException({ message: 'x', $metadata: {} });

beforeEach(() => {
  ddb.reset();
  _resetGlobalCache();
  process.env.USAGE_TABLE = 'usage';
});
afterEach(() => vi.useRealTimers());

describe('tryConsumeBusinessCall', () => {
  it('sends the exact conditional ADD with a 13-month-ish TTL', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T00:00:00Z'));
    ddb.on(UpdateCommand).resolves({});
    expect(await tryConsumeBusinessCall('biz_1', 200, '2026-12')).toBe(true);
    const input = ddb.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(input.TableName).toBe('usage');
    expect(input.Key).toEqual({ pk: 'biz_1#2026-12' });
    expect(input.ConditionExpression).toBe('attribute_not_exists(#c) OR #c < :limit');
    expect(input.UpdateExpression).toContain('ADD #c :one');
    expect(input.ExpressionAttributeValues).toMatchObject({ ':one': 1, ':limit': 200 });
    const nowSec = Math.floor(Date.now() / 1000);
    const exp = input.ExpressionAttributeValues![':exp'] as number;
    expect(exp - nowSec).toBeGreaterThanOrEqual(13 * 28 * 86400);
    expect(exp - nowSec).toBeLessThanOrEqual(14 * 31 * 86400);
  });

  it('returns false on ConditionalCheckFailedException and rethrows other errors', async () => {
    ddb.on(UpdateCommand).rejects(failed());
    expect(await tryConsumeBusinessCall('biz_1', 200, '2026-12')).toBe(false);
    ddb.on(UpdateCommand).rejects(new Error('throttled'));
    await expect(tryConsumeBusinessCall('biz_1', 200, '2026-12')).rejects.toThrow('throttled');
  });

  it('never exceeds the limit when two requests race at the boundary (Review Focus 1)', async () => {
    // Faithful stand-in for DynamoDB's atomic conditional ADD, driven by the request's own params.
    let count = 0;
    ddb.on(UpdateCommand).callsFake(async (input) => {
      const limit = input.ExpressionAttributeValues[':limit'] as number;
      if (!(count < limit)) throw failed();
      count += 1;
      return {};
    });
    const results = await Promise.all([
      tryConsumeBusinessCall('biz_1', 1, '2026-12'),
      tryConsumeBusinessCall('biz_1', 1, '2026-12'),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(count).toBe(1);
  });

  it('refuses without calling DynamoDB when the limit is zero', async () => {
    expect(await tryConsumeBusinessCall('biz_1', 0, '2026-12')).toBe(false);
    expect(ddb.commandCalls(UpdateCommand)).toHaveLength(0);
  });
});

describe('refundBusinessCall', () => {
  it('decrements, but never below zero', async () => {
    ddb.on(UpdateCommand).resolves({});
    await refundBusinessCall('biz_1', '2026-12');
    const input = ddb.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(input.Key).toEqual({ pk: 'biz_1#2026-12' });
    expect(input.UpdateExpression).toContain('ADD #c :minusOne');
    expect(input.ConditionExpression).toBe('#c > :zero');
  });

  it('ignores a failed floor condition', async () => {
    ddb.on(UpdateCommand).rejects(failed());
    await expect(refundBusinessCall('biz_1', '2026-12')).resolves.toBeUndefined();
  });
});

describe('getBusinessUsage', () => {
  it('returns 0 when missing and the count when present', async () => {
    ddb.on(GetCommand).resolves({});
    expect(await getBusinessUsage('biz_1', '2026-12')).toBe(0);
    ddb.on(GetCommand).resolves({ Item: { pk: 'biz_1#2026-12', count: 17 } });
    expect(await getBusinessUsage('biz_1', '2026-12')).toBe(17);
  });
});

describe('tryConsumeSearch', () => {
  it('uses the daily search key with a 2 day TTL and the same conditional ADD', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T00:00:00Z'));
    ddb.on(UpdateCommand).resolves({});
    expect(await tryConsumeSearch('c1', 500, '2026-12-03')).toBe(true);
    const input = ddb.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(input.Key).toEqual({ pk: 'search#c1#2026-12-03' });
    expect(input.ConditionExpression).toBe('attribute_not_exists(#c) OR #c < :limit');
    expect(input.ExpressionAttributeValues![':exp']).toBe(Math.floor(Date.now() / 1000) + 2 * 86400);
    ddb.on(UpdateCommand).rejects(failed());
    expect(await tryConsumeSearch('c1', 500, '2026-12-03')).toBe(false);
  });
});

describe('global counter', () => {
  it('incrementGlobal adds to one of 10 shards', async () => {
    ddb.on(UpdateCommand).resolves({});
    await incrementGlobal('2026-12-03');
    const input = ddb.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(input.Key!.pk).toMatch(/^global#2026-12-03#[0-9]$/);
    expect(input.UpdateExpression).toContain('ADD #c :one');
  });

  it('getGlobalCount sums 10 shards and caches for 30 seconds', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T00:00:00Z'));
    ddb.on(BatchGetCommand).resolves({
      Responses: {
        usage: [
          { pk: 'global#2026-12-03#0', count: 5 },
          { pk: 'global#2026-12-03#7', count: 3 },
        ],
      },
    });
    expect(await getGlobalCount('2026-12-03')).toBe(8);
    const keys = ddb.commandCalls(BatchGetCommand)[0]!.args[0].input.RequestItems!.usage!.Keys!;
    expect(keys).toHaveLength(10);
    expect(keys[9]).toEqual({ pk: 'global#2026-12-03#9' });

    vi.setSystemTime(Date.now() + 29_000);
    expect(await getGlobalCount('2026-12-03')).toBe(8);
    expect(ddb.commandCalls(BatchGetCommand)).toHaveLength(1);

    vi.setSystemTime(Date.now() + 2_000);
    await getGlobalCount('2026-12-03');
    expect(ddb.commandCalls(BatchGetCommand)).toHaveLength(2);
  });
});
