import { readFileSync } from 'node:fs';

export interface EnvConfig {
  envName: string;
  account: string;
  domainName: string;
  hostedZoneName: string;
  hostedZoneId: string;
  dailyPlacesCap: number;
  googleAuthMode: 'wif' | 'apiKey';
  gcpQuotaProject: string;
  wifCredentialConfig?: object;
  publicApiReservedConcurrency: number;
  wafRateLimitPer5Min: number;
  alertEmail: string;
  monthlyBudgetUsd: number;
  /** Value of the `owner` tag. Defaults to `omedia`. */
  owner?: string;
  /** Bump to force CloudFront to re-read the origin-verify secret (see the rotation runbook). */
  originHeaderRevision?: number;
}

export function loadConfig(envName: string): EnvConfig {
  const raw = readFileSync(new URL(`../config/${envName}.json`, import.meta.url), 'utf8');
  return { envName, ...JSON.parse(raw) } as EnvConfig;
}
