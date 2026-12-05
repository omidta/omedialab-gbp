import { describe, expect, it } from 'vitest';
import { type EnvConfig, loadConfig, validateConfig } from '../../infra/lib/config.js';

const GBP_DEV = '186101267631';
const GBP_PRD = '657338239244';
const GBP_DEV_ZONE = 'Z06962302CBEF4N4QUX1E';
const GBP_PRD_ZONE = 'Z07232473PW4CSL9523X5';

const base: EnvConfig = {
  envName: 'dev',
  account: GBP_DEV,
  domainName: 'api.gbp.dev.app.omedia.co.nz',
  hostedZoneName: 'gbp.dev.app.omedia.co.nz',
  hostedZoneId: GBP_DEV_ZONE,
  dailyPlacesCap: 200,
  googleAuthMode: 'apiKey',
  gcpQuotaProject: 'test-project',
  publicApiReservedConcurrency: 10,
  wafRateLimitPer5Min: 100,
  alertEmail: 'alerts@omedia.co.nz',
  monthlyBudgetUsd: 20,
};

describe('validateConfig', () => {
  it('accepts a valid config', () => expect(validateConfig(base)).toEqual(base));
  it('accepts a domain equal to its zone', () =>
    expect(() => validateConfig({ ...base, domainName: 'gbp.dev.app.omedia.co.nz' })).not.toThrow());
  it('rejects a domain outside its hosted zone', () =>
    expect(() =>
      validateConfig({ ...base, domainName: 'api.gbp.app.omedia.co.nz', hostedZoneName: 'gbp.dev.app.omedia.co.nz' }),
    ).toThrow(/domainName/));
  it('rejects a domain that only shares a suffix with the zone', () =>
    expect(() => validateConfig({ ...base, domainName: 'xgbp.dev.app.omedia.co.nz' })).toThrow(/domainName/));
  it('rejects the placeholder account', () =>
    expect(() => validateConfig({ ...base, account: '000000000000' })).toThrow(/account/));
  it('rejects an account that is not 12 digits', () =>
    expect(() => validateConfig({ ...base, account: '12345' })).toThrow(/account/));
  it('rejects the placeholder zone id', () =>
    expect(() => validateConfig({ ...base, hostedZoneId: 'Z00000000000000000000' })).toThrow(/hostedZoneId/));
  it('rejects a malformed zone id', () =>
    expect(() => validateConfig({ ...base, hostedZoneId: 'not-a-zone' })).toThrow(/hostedZoneId/));
});

describe('loadConfig', () => {
  it('loads dev', () =>
    expect(loadConfig('dev')).toMatchObject({
      account: GBP_DEV,
      domainName: 'api.gbp.dev.app.omedia.co.nz',
      hostedZoneName: 'gbp.dev.app.omedia.co.nz',
      hostedZoneId: GBP_DEV_ZONE,
    }));
  it('loads prod', () =>
    expect(loadConfig('prod')).toMatchObject({
      account: GBP_PRD,
      domainName: 'api.gbp.app.omedia.co.nz',
      hostedZoneName: 'gbp.app.omedia.co.nz',
      hostedZoneId: GBP_PRD_ZONE,
    }));

  it('runs both environments without the firewall until there are more clients', () => {
    expect(loadConfig('dev').wafEnabled).toBe(false);
    expect(loadConfig('prod').wafEnabled).toBe(false);
  });

  it('keeps no detached web ACL once it has been removed', () => {
    expect(loadConfig('dev').retainWebAcl).toBeUndefined();
    expect(loadConfig('prod').retainWebAcl).toBeUndefined();
  });

  it("keeps Google calls inside the free monthly allowance (1,000 Place Details with reviews)", () => {
    // reviews bill at Place Details Enterprise + Atmosphere: 1,000 free calls a month, then USD 25 per 1,000.
    for (const env of ['dev', 'prod']) expect(loadConfig(env).dailyPlacesCap * 31).toBeLessThanOrEqual(1000);
  });
});
