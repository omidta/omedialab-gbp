import { Logger } from '@aws-lambda-powertools/logger';
import { Metrics } from '@aws-lambda-powertools/metrics';
import { getSecret } from '@aws-lambda-powertools/parameters/secrets';
import { PlacesClient } from './google/places.js';
import type { GoogleAuthConfig } from './google/token.js';

export const logger = new Logger({ serviceName: 'gbp-reviews' });
export const metrics = new Metrics({ namespace: 'GbpReviews', serviceName: 'gbp-reviews' });

type Env = Record<string, string | undefined>;

function required(env: Env, name: string): string {
  const v = env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export async function googleAuthFromEnv(
  env: Env,
  secret: (id: string) => Promise<string>,
): Promise<GoogleAuthConfig> {
  const mode = required(env, 'GOOGLE_AUTH_MODE');
  if (mode === 'wif') {
    return {
      mode: 'wif',
      credentialConfig: JSON.parse(required(env, 'WIF_CREDENTIAL_CONFIG')) as object,
      quotaProject: required(env, 'GCP_QUOTA_PROJECT'),
    };
  }
  if (mode === 'apiKey') {
    const arn = required(env, 'PLACES_API_KEY_SECRET_ARN');
    return { mode: 'apiKey', apiKey: () => secret(arn) };
  }
  throw new Error(`Unknown GOOGLE_AUTH_MODE: ${mode}`);
}

/** Secrets Manager read, cached by Powertools for 5 minutes. */
export async function readSecret(id: string): Promise<string> {
  const v = await getSecret(id, { maxAge: 300 });
  if (typeof v !== 'string' || v === '') throw new Error('Secret is empty or not a string');
  return v;
}

let placesClient: Promise<PlacesClient> | undefined;
export function getPlacesClient(): Promise<PlacesClient> {
  placesClient ??= googleAuthFromEnv(process.env, readSecret).then((cfg) => new PlacesClient(cfg));
  placesClient.catch(() => (placesClient = undefined)); // retry config load on the next invocation
  return placesClient;
}

export const dailyPlacesCap = (): number => Number(process.env.DAILY_PLACES_CAP ?? 1000);

export function flushMetrics(): void {
  if (metrics.hasStoredMetrics()) metrics.publishStoredMetrics();
}
