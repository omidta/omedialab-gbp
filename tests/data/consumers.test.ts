import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { getConsumerByKeyHash, putConsumer } from '../../src/data/consumers.js';

const ddb = mockClient(DynamoDBDocumentClient);

beforeEach(() => {
  ddb.reset();
  process.env.CONSUMERS_TABLE = 'consumers';
});

describe('consumers', () => {
  it('returns null for an unknown key hash', async () => {
    ddb.on(GetCommand).resolves({});
    expect(await getConsumerByKeyHash('deadbeef')).toBeNull();
    expect(ddb.commandCalls(GetCommand)[0]!.args[0].input).toMatchObject({
      TableName: 'consumers',
      Key: { pk: 'deadbeef' },
    });
  });

  it('returns the consumer for a known hash, defaulting returnUrls to []', async () => {
    ddb.on(GetCommand).resolves({
      Item: { pk: 'h1', consumerId: 'c1', name: 'profile-app', scopes: ['businesses:create'] },
    });
    expect(await getConsumerByKeyHash('h1')).toEqual({
      consumerId: 'c1',
      name: 'profile-app',
      scopes: ['businesses:create'],
      returnUrls: [],
    });
  });

  it('putConsumer stores the hash only, never a plaintext key, and refuses to overwrite', async () => {
    ddb.on(PutCommand).resolves({});
    await putConsumer({
      consumerId: 'c1',
      name: 'admin',
      keyHash: 'h1',
      scopes: ['admin'],
      returnUrls: ['https://app.example.com/done'],
    });
    const input = ddb.commandCalls(PutCommand)[0]!.args[0].input;
    expect(input.TableName).toBe('consumers');
    expect(input.ConditionExpression).toBe('attribute_not_exists(pk)');
    expect(input.Item).toMatchObject({ pk: 'h1', consumerId: 'c1', scopes: ['admin'] });
    expect(Object.keys(input.Item!)).not.toContain('apiKey');
  });
});
