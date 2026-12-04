import { parseArgs } from 'node:util';
import { deleteConsumerByKeyHash, putConsumer, SCOPES, type Scope } from '../src/data/consumers.js';
import { hashKey, newApiKey } from '../src/domain/ids.js';
import { ulid } from 'ulid';

export function parseScopes(raw: string): Scope[] {
  const scopes = raw.split(/[,\s]+/).filter(Boolean);
  const bad = scopes.filter((s) => !(SCOPES as readonly string[]).includes(s));
  if (scopes.length === 0 || bad.length > 0) {
    throw new Error(`Invalid scopes${bad.length ? `: ${bad.join(', ')}` : ''}. Allowed: ${SCOPES.join(', ')}`);
  }
  return scopes as Scope[];
}

/** Mints a consumer API key. Only the SHA-256 hash is stored; the plaintext is returned once. */
export async function createConsumer(
  input: { name: string; scopes: Scope[]; consumerId?: string },
  put: typeof putConsumer = putConsumer,
): Promise<{ consumerId: string; apiKey: string }> {
  const apiKey = newApiKey();
  // Pass an existing consumerId to rotate a key: businesses are tenant-keyed on it and must not be orphaned.
  const consumerId = input.consumerId ?? `con_${ulid()}`;
  await put({ consumerId, name: input.name, keyHash: hashKey(apiKey), scopes: input.scopes });
  return { consumerId, apiKey };
}

export async function revokeKey(
  key: string,
  del: typeof deleteConsumerByKeyHash = deleteConsumerByKeyHash,
): Promise<void> {
  await del(hashKey(key));
}

if (process.argv[1]?.endsWith('create-consumer.ts')) {
  const { values } = parseArgs({
    options: {
      name: { type: 'string' },
      scopes: { type: 'string' },
      'consumer-id': { type: 'string' },
      revoke: { type: 'string' },
    },
  });
  if (values.revoke) {
    await revokeKey(values.revoke);
    console.log('Key revoked (the authorizer may still accept it for up to 5 minutes).');
    process.exit(0);
  }
  if (!values.name || !values.scopes) {
    console.error(
      'Usage: tsx scripts/create-consumer.ts --name <name> --scopes <scope,scope> [--consumer-id <existing id, to rotate a key>]\n       tsx scripts/create-consumer.ts --revoke <old key>',
    );
    process.exit(1);
  }
  const { consumerId, apiKey } = await createConsumer({
    name: values.name,
    scopes: parseScopes(values.scopes),
    consumerId: values['consumer-id'],
  });
  console.log(`consumerId: ${consumerId}\napiKey (shown once, store it now): ${apiKey}`);
}
