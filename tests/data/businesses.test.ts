import { ConditionalCheckFailedException, TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createBusiness,
  deleteBusiness,
  getByExternalId,
  getByPublicKey,
  getBusiness,
  rotatePublicKey,
  updateBusiness,
} from '../../src/data/businesses.js';
import type { Business } from '../../src/domain/types.js';

const ddb = mockClient(DynamoDBDocumentClient);

const existing: Business = {
  businessId: 'biz_EXISTING',
  publicKey: 'pk_existing000000000000000',
  consumerId: 'c1',
  externalId: 'ext-1',
  placeId: 'ChIJexisting123',
  plan: 'pro',
  status: 'active',
  sourcePreference: 'auto',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
};

beforeEach(() => {
  ddb.reset();
  process.env.BUSINESSES_TABLE = 'businesses';
});

describe('createBusiness', () => {
  it('writes the business and a uniqueness item in one transaction, both conditional', async () => {
    ddb.on(TransactWriteCommand).resolves({});
    const { business, created } = await createBusiness({
      consumerId: 'c1',
      externalId: 'ext-1',
      placeId: 'ChIJnew1234567',
      plan: 'free',
    });
    expect(created).toBe(true);
    expect(business).toMatchObject({
      consumerId: 'c1',
      externalId: 'ext-1',
      placeId: 'ChIJnew1234567',
      plan: 'free',
      status: 'active',
      sourcePreference: 'auto',
    });
    expect(business.businessId).toMatch(/^biz_/);
    expect(business.publicKey).toMatch(/^pk_[A-Za-z0-9]{24}$/);

    const items = ddb.commandCalls(TransactWriteCommand)[0]!.args[0].input.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[0]!.Put).toMatchObject({
      TableName: 'businesses',
      ConditionExpression: 'attribute_not_exists(pk)',
      Item: { pk: business.businessId, businessId: business.businessId },
    });
    expect(items[1]!.Put).toMatchObject({
      TableName: 'businesses',
      ConditionExpression: 'attribute_not_exists(pk)',
      Item: { pk: 'ext#c1#ext-1', businessId: business.businessId },
    });
  });

  it('returns the existing business unchanged when (consumerId, externalId) already exists', async () => {
    ddb.on(TransactWriteCommand).rejects(
      new TransactionCanceledException({
        message: 'cancelled',
        $metadata: {},
        CancellationReasons: [{ Code: 'None' }, { Code: 'ConditionalCheckFailed' }],
      }),
    );
    ddb.on(GetCommand, { Key: { pk: 'ext#c1#ext-1' } }).resolves({
      Item: { pk: 'ext#c1#ext-1', businessId: 'biz_EXISTING' },
    });
    ddb.on(GetCommand, { Key: { pk: 'biz_EXISTING' } }).resolves({
      Item: { pk: 'biz_EXISTING', ...existing },
    });

    const res = await createBusiness({
      consumerId: 'c1',
      externalId: 'ext-1',
      placeId: 'ChIJanother99',
      plan: 'free',
    });
    expect(res.created).toBe(false);
    // Review Focus 4: a retried POST must not reset a billed plan back to free.
    expect(res.business.plan).toBe('pro');
    expect(res.business.placeId).toBe('ChIJexisting123');
  });

  it('rethrows a cancelled transaction when no existing business can be found', async () => {
    ddb.on(TransactWriteCommand).rejects(
      new TransactionCanceledException({ message: 'conflict', $metadata: {} }),
    );
    ddb.on(GetCommand).resolves({});
    await expect(
      createBusiness({ consumerId: 'c1', externalId: 'x', placeId: 'ChIJ1234567890', plan: 'free' }),
    ).rejects.toThrow(/cancelled|conflict/i);
  });
});

describe('lookups', () => {
  it('getBusiness returns null when missing and strips the pk', async () => {
    ddb.on(GetCommand).resolves({});
    expect(await getBusiness('biz_x')).toBeNull();
    ddb.on(GetCommand).resolves({ Item: { pk: 'biz_EXISTING', ...existing } });
    expect(await getBusiness('biz_EXISTING')).toEqual(existing);
  });

  it('getByPublicKey queries the publicKey-index GSI', async () => {
    ddb.on(QueryCommand).resolves({ Items: [{ pk: existing.businessId, ...existing }] });
    expect(await getByPublicKey(existing.publicKey)).toEqual(existing);
    const input = ddb.commandCalls(QueryCommand)[0]!.args[0].input;
    expect(input).toMatchObject({
      TableName: 'businesses',
      IndexName: 'publicKey-index',
      ExpressionAttributeValues: { ':pk': existing.publicKey },
    });
    ddb.on(QueryCommand).resolves({ Items: [] });
    expect(await getByPublicKey('pk_nope')).toBeNull();
  });

  it('getByExternalId resolves through the strongly consistent uniqueness item', async () => {
    ddb.on(GetCommand, { Key: { pk: 'ext#c1#ext-1' } }).resolves({
      Item: { pk: 'ext#c1#ext-1', businessId: 'biz_EXISTING' },
    });
    ddb.on(GetCommand, { Key: { pk: 'biz_EXISTING' } }).resolves({ Item: { pk: 'biz_EXISTING', ...existing } });
    expect(await getByExternalId('c1', 'ext-1')).toEqual(existing);
    expect(ddb.commandCalls(GetCommand)[0]!.args[0].input.ConsistentRead).toBe(true);
  });

  it('getByExternalId returns null for an unknown pair', async () => {
    ddb.on(GetCommand).resolves({});
    expect(await getByExternalId('c1', 'nope')).toBeNull();
  });
});

describe('updateBusiness', () => {
  it('sets only the patched fields plus updatedAt, and requires the item to exist', async () => {
    ddb.on(UpdateCommand).resolves({ Attributes: { pk: existing.businessId, ...existing, plan: 'growth' } });
    const out = await updateBusiness('biz_EXISTING', { plan: 'growth', allowedOrigins: undefined });
    expect(out.plan).toBe('growth');
    const input = ddb.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(input.Key).toEqual({ pk: 'biz_EXISTING' });
    expect(input.ConditionExpression).toBe('attribute_exists(pk)');
    expect(input.ReturnValues).toBe('ALL_NEW');
    expect(Object.values(input.ExpressionAttributeNames!).sort()).toEqual(['plan', 'updatedAt']);
  });
});

describe('deleteBusiness', () => {
  it('deletes the business and its uniqueness item together', async () => {
    ddb.on(GetCommand).resolves({ Item: { pk: existing.businessId, ...existing } });
    ddb.on(TransactWriteCommand).resolves({});
    await deleteBusiness('biz_EXISTING');
    const items = ddb.commandCalls(TransactWriteCommand)[0]!.args[0].input.TransactItems!;
    expect(items.map((i) => i.Delete?.Key)).toEqual([{ pk: 'biz_EXISTING' }, { pk: 'ext#c1#ext-1' }]);
  });

  it('is a no-op for an unknown business', async () => {
    ddb.on(GetCommand).resolves({});
    await deleteBusiness('biz_none');
    expect(ddb.commandCalls(TransactWriteCommand)).toHaveLength(0);
    expect(ddb.commandCalls(DeleteCommand)).toHaveLength(0);
  });
});

describe('rotatePublicKey', () => {
  it('sets a new public key and returns it', async () => {
    ddb.on(UpdateCommand).resolves({});
    const key = await rotatePublicKey('biz_EXISTING');
    expect(key).toMatch(/^pk_[A-Za-z0-9]{24}$/);
    const input = ddb.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(input.ExpressionAttributeValues).toMatchObject({ ':k': key });
    expect(input.ConditionExpression).toBe('attribute_exists(pk)');
  });

  it('propagates a missing business', async () => {
    ddb.on(UpdateCommand).rejects(new ConditionalCheckFailedException({ message: 'x', $metadata: {} }));
    await expect(rotatePublicKey('biz_none')).rejects.toBeInstanceOf(ConditionalCheckFailedException);
  });
});
