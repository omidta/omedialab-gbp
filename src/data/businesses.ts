import { GetCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { newBusinessId, newPublicKey } from '../domain/ids.js';
import type { Business, PlanName } from '../domain/types.js';
import { ddb, errorName, stripPk, tableName } from './client.js';

const table = () => tableName('BUSINESSES_TABLE');
const extKey = (consumerId: string, externalId: string) => `ext#${consumerId}#${externalId}`;
const toBusiness = (item: Record<string, unknown>): Business =>
  stripPk(item as { pk?: unknown }) as unknown as Business;

export async function getBusiness(id: string): Promise<Business | null> {
  const res = await ddb.send(new GetCommand({ TableName: table(), Key: { pk: id } }));
  return res.Item ? toBusiness(res.Item) : null;
}

export async function getByPublicKey(publicKey: string): Promise<Business | null> {
  const res = await ddb.send(
    new QueryCommand({
      TableName: table(),
      IndexName: 'publicKey-index',
      KeyConditionExpression: 'publicKey = :pk',
      ExpressionAttributeValues: { ':pk': publicKey },
      Limit: 1,
    }),
  );
  const item = res.Items?.[0];
  return item ? toBusiness(item) : null;
}

/**
 * Resolves through the uniqueness item (strongly consistent) rather than a GSI,
 * so an idempotent retry always sees the business its first attempt created.
 */
export async function getByExternalId(
  consumerId: string,
  externalId: string,
): Promise<Business | null> {
  const ext = await ddb.send(
    new GetCommand({
      TableName: table(),
      Key: { pk: extKey(consumerId, externalId) },
      ConsistentRead: true,
    }),
  );
  const businessId = ext.Item?.businessId as string | undefined;
  return businessId ? getBusiness(businessId) : null;
}

export async function createBusiness(input: {
  consumerId: string;
  externalId: string;
  placeId: string;
  plan: PlanName;
}): Promise<{ business: Business; created: boolean }> {
  const now = new Date().toISOString();
  const business: Business = {
    businessId: newBusinessId(),
    publicKey: newPublicKey(),
    consumerId: input.consumerId,
    externalId: input.externalId,
    placeId: input.placeId,
    plan: input.plan,
    status: 'active',
    sourcePreference: 'auto',
    createdAt: now,
    updatedAt: now,
  };
  try {
    await ddb.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: table(),
              Item: { pk: business.businessId, ...business },
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
          {
            Put: {
              TableName: table(),
              Item: {
                pk: extKey(input.consumerId, input.externalId),
                businessId: business.businessId,
                consumerId: input.consumerId,
              },
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
        ],
      }),
    );
    return { business, created: true };
  } catch (err) {
    if (errorName(err) !== 'TransactionCanceledException') throw err;
    const existing = await getByExternalId(input.consumerId, input.externalId);
    if (!existing) throw err;
    return { business: existing, created: false };
  }
}

export async function updateBusiness(
  id: string,
  patch: Partial<Pick<Business, 'plan' | 'status' | 'placeId' | 'allowedOrigins'>>,
): Promise<Business> {
  const names: Record<string, string> = { '#updatedAt': 'updatedAt' };
  const values: Record<string, unknown> = { ':updatedAt': new Date().toISOString() };
  const sets = ['#updatedAt = :updatedAt'];
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    names[`#${key}`] = key;
    values[`:${key}`] = value;
    sets.push(`#${key} = :${key}`);
  }
  const res = await ddb.send(
    new UpdateCommand({
      TableName: table(),
      Key: { pk: id },
      UpdateExpression: `SET ${sets.join(', ')}`,
      ConditionExpression: 'attribute_exists(pk)',
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: 'ALL_NEW',
    }),
  );
  return toBusiness(res.Attributes!);
}

export async function deleteBusiness(id: string): Promise<void> {
  const business = await getBusiness(id);
  if (!business) return;
  await ddb.send(
    new TransactWriteCommand({
      TransactItems: [
        { Delete: { TableName: table(), Key: { pk: id } } },
        {
          Delete: {
            TableName: table(),
            Key: { pk: extKey(business.consumerId, business.externalId) },
          },
        },
      ],
    }),
  );
}

export async function rotatePublicKey(id: string): Promise<string> {
  const key = newPublicKey();
  await ddb.send(
    new UpdateCommand({
      TableName: table(),
      Key: { pk: id },
      UpdateExpression: 'SET publicKey = :k, updatedAt = :u',
      ConditionExpression: 'attribute_exists(pk)',
      ExpressionAttributeValues: { ':k': key, ':u': new Date().toISOString() },
    }),
  );
  return key;
}
