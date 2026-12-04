import { DeleteCommand, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, tableName } from './client.js';

export const SCOPES = [
  'businesses:create',
  'businesses:read',
  'businesses:billing',
  'places:search',
  'admin',
] as const;
export type Scope = (typeof SCOPES)[number];

export interface Consumer {
  consumerId: string;
  name: string;
  scopes: Scope[];
  returnUrls: string[];
}

const table = () => tableName('CONSUMERS_TABLE');

export async function getConsumerByKeyHash(hash: string): Promise<Consumer | null> {
  const res = await ddb.send(new GetCommand({ TableName: table(), Key: { pk: hash } }));
  const item = res.Item;
  if (!item) return null;
  return {
    consumerId: item.consumerId as string,
    name: item.name as string,
    scopes: (item.scopes as Scope[]) ?? [],
    returnUrls: (item.returnUrls as string[] | undefined) ?? [],
  };
}

/** Stores only the SHA-256 hash of the API key (as the partition key). */
export async function putConsumer(input: {
  consumerId: string;
  name: string;
  keyHash: string;
  scopes: Scope[];
  returnUrls?: string[];
}): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: table(),
      Item: {
        pk: input.keyHash,
        consumerId: input.consumerId,
        name: input.name,
        scopes: input.scopes,
        returnUrls: input.returnUrls ?? [],
        createdAt: new Date().toISOString(),
      },
      ConditionExpression: 'attribute_not_exists(pk)',
    }),
  );
}

/** Revokes an API key. The authorizer caches lookups for up to 5 minutes, so it can stay usable that long. */
export async function deleteConsumerByKeyHash(hash: string): Promise<void> {
  await ddb.send(new DeleteCommand({ TableName: table(), Key: { pk: hash } }));
}
