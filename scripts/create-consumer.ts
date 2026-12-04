import { parseArgs } from 'node:util';
import { putConsumer, SCOPES, type Scope } from '../src/data/consumers.js';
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
  input: { name: string; scopes: Scope[] },
  put: typeof putConsumer = putConsumer,
): Promise<{ consumerId: string; apiKey: string }> {
  const apiKey = newApiKey();
  const consumerId = `con_${ulid()}`;
  await put({ consumerId, name: input.name, keyHash: hashKey(apiKey), scopes: input.scopes });
  return { consumerId, apiKey };
}

if (process.argv[1]?.endsWith('create-consumer.ts')) {
  const { values } = parseArgs({ options: { name: { type: 'string' }, scopes: { type: 'string' } } });
  if (!values.name || !values.scopes) {
    console.error('Usage: tsx scripts/create-consumer.ts --name <name> --scopes <scope,scope>');
    process.exit(1);
  }
  const { consumerId, apiKey } = await createConsumer({
    name: values.name,
    scopes: parseScopes(values.scopes),
  });
  console.log(`consumerId: ${consumerId}\napiKey (shown once, store it now): ${apiKey}`);
}
