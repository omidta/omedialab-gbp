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
  /** Create the CloudFront web ACL (fixed ~USD 9/month). Defaults to true. Off in both envs until there are more clients. */
  wafEnabled?: boolean;
  /**
   * Keep a deployed web ACL, detached, for one deploy after turning `wafEnabled` off: WAF refuses to delete
   * an ACL that CloudFront still uses, so the distribution must drop it first. Remove it on the next deploy.
   */
  retainWebAcl?: boolean;
  alertEmail: string;
  monthlyBudgetUsd: number;
  /** Value of the `owner` tag. Defaults to `omedia`. */
  owner?: string;
  /** Bump to force CloudFront to re-read the origin-verify secret (see the rotation runbook). */
  originHeaderRevision?: number;
}

/** Rejects placeholder or inconsistent account and DNS values before CDK synthesizes anything. */
export function validateConfig(config: EnvConfig): EnvConfig {
  const { account, hostedZoneId, domainName, hostedZoneName } = config;
  if (!/^\d{12}$/.test(account) || /^0+$/.test(account)) {
    throw new Error(`Invalid account "${account}": expected a real 12-digit AWS account id`);
  }
  if (!/^Z[A-Z0-9]+$/.test(hostedZoneId) || /^Z0+$/.test(hostedZoneId)) {
    throw new Error(`Invalid hostedZoneId "${hostedZoneId}": expected a real Route 53 zone id`);
  }
  if (domainName !== hostedZoneName && !domainName.endsWith(`.${hostedZoneName}`)) {
    throw new Error(`Invalid domainName "${domainName}": must be inside hostedZoneName "${hostedZoneName}"`);
  }
  return config;
}

export function loadConfig(envName: string): EnvConfig {
  const raw = readFileSync(new URL(`../config/${envName}.json`, import.meta.url), 'utf8');
  return validateConfig({ envName, ...JSON.parse(raw) } as EnvConfig);
}
