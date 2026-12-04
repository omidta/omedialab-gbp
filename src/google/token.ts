import { ExternalAccountClient } from 'google-auth-library';

export type GoogleAuthConfig =
  | { mode: 'wif'; credentialConfig: object; quotaProject: string }
  | { mode: 'apiKey'; apiKey: string | (() => Promise<string>) };

const REFRESH_MARGIN_MS = 5 * 60 * 1000;

type WifClient = NonNullable<ReturnType<typeof ExternalAccountClient.fromJSON>>;
interface WifState {
  client: WifClient;
  token?: string;
  expiresAt: number;
}

// Per-config state so each distinct credential config keeps its own client and token.
const wifStates = new WeakMap<object, WifState>();

async function wifToken(cfg: Extract<GoogleAuthConfig, { mode: 'wif' }>): Promise<string> {
  let state = wifStates.get(cfg);
  if (!state) {
    const client = ExternalAccountClient.fromJSON(cfg.credentialConfig as never);
    if (!client) throw new Error('Invalid Google external account credential config');
    state = { client, expiresAt: 0 };
    wifStates.set(cfg, state);
  }
  if (state.token && Date.now() < state.expiresAt - REFRESH_MARGIN_MS) return state.token;

  const res = await state.client.getAccessToken();
  if (!res.token) throw new Error('Google token exchange returned no access token');
  state.token = res.token;
  // Unknown expiry means never cache: refetch on the next call.
  state.expiresAt = state.client.credentials.expiry_date ?? 0;
  return res.token;
}

export async function getAuthHeaders(cfg: GoogleAuthConfig): Promise<Record<string, string>> {
  if (cfg.mode === 'apiKey') {
    // A function is resolved on every call, so a rotated secret is picked up without a cold start.
    const key = typeof cfg.apiKey === 'function' ? await cfg.apiKey() : cfg.apiKey;
    return { 'X-Goog-Api-Key': key };
  }
  return {
    Authorization: `Bearer ${await wifToken(cfg)}`,
    'X-Goog-User-Project': cfg.quotaProject,
  };
}
