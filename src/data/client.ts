import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

export function tableName(env: 'BUSINESSES_TABLE' | 'CONSUMERS_TABLE' | 'USAGE_TABLE'): string {
  const name = process.env[env];
  if (!name) throw new Error(`Missing environment variable ${env}`);
  return name;
}

export function errorName(err: unknown): string | undefined {
  return typeof err === 'object' && err !== null ? (err as { name?: string }).name : undefined;
}

export function stripPk<T extends { pk?: unknown }>(item: T): Omit<T, 'pk'> {
  const { pk: _pk, ...rest } = item;
  void _pk;
  return rest;
}
