# AWS account policy, part 1: migration and GBP repo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move GBP reviews out of the shared `omedia-saas-*` accounts into its own `omedia-gbp-dev` / `omedia-gbp-prd` accounts under the new organisation layout, retire root and temporary IAM users, and update the GBP repo to deploy there with PR-based approval.

**Architecture:** Spec section 9 steps 1–6 plus the GBP part of step 8. Tasks 1–6 are live AWS operations (no code; each ends with a read-back check). Tasks 7–9 are GBP repo changes under TDD. Task 10 repoints GitHub and runs the first deploy. Part 2 (the `omidta/omedia-aws` repo: organisation CDK app, guardrails, `@omidta/cdk-standards`, reusable workflows, `new-product` workflow, the `omedia-aws-platform` skill) gets its own plan in that repo once it exists.

**Tech Stack:** AWS Organizations, IAM Identity Center, IAM, STS, Route 53, Service Quotas, CloudFormation, AWS CDK 2 CLI; TypeScript, Vitest, `yaml` (dev dependency, already installed), GitHub Actions, `gh`.

**Spec:** `docs/superpowers/specs/2026-12-04-aws-account-policy-design.md`

## Global Constraints

- Account names `omedia-<product>-<env>`, `env` is `dev` or `prd`. New accounts: `omedia-gbp-dev`, `omedia-gbp-prd`.
- Account emails `aws+<product>-<env>@omedia.co.nz`; shared account `aws+shared@omedia.co.nz`.
- OUs: `Shared`, `Workloads-Prod`, `Workloads-Dev`, `Suspended`. Organisation `o-sd6rgq7185`, management account `169011968117`.
- `omedia-saas-prd` (477192333456) becomes `omedia-shared` and keeps zone `app.omedia.co.nz` (`Z0621646F80GECFWB5OO`). `omedia-saas-dev` (074109576808) is emptied and closed.
- Zones: `gbp.app.omedia.co.nz` in `omedia-gbp-prd`, `gbp.dev.app.omedia.co.nz` in `omedia-gbp-dev`, each delegated by an NS record in `app.omedia.co.nz`. API domains `api.gbp.app.omedia.co.nz` (prd), `api.gbp.dev.app.omedia.co.nz` (dev).
- Regions: `ap-southeast-2` (workloads, Identity Center home), `us-east-1` (CloudFront certificate and WAF only).
- Roles per product account: `github-deploy` (may only `sts:AssumeRole` on `arn:aws:iam::<acct>:role/cdk-hnb659fds-*`), `github-diff` (may only `sts:AssumeRole` on `arn:aws:iam::<acct>:role/cdk-hnb659fds-lookup-role-*`). Trust `aud` = `sts.amazonaws.com`; `sub`: dev deploy `repo:omidta/omedialab-gbp:ref:refs/heads/main`, prd deploy `repo:omidta/omedialab-gbp:environment:prod`, diff (both) `repo:omidta/omedialab-gbp:pull_request`.
- Lambda concurrency quota request: `L-B99A9384`, desired 1000, `ap-southeast-2`, at account creation.
- No root and no IAM users or access keys from Task 2 on. The owner approves each AWS step before it runs.
- Access (owner's decision): AWS MCP connector signed in as the owner's Identity Center `Admin`. *Ruling: `cdk bootstrap` and `cdk deploy` need the CDK CLI, which the connector cannot run, so those use an Identity Center CLI profile (`aws configure sso`, owner completes the browser sign-in once per session).*
- Repo keeps CDK context `env=dev|prod`, stack names `GbpEdge-<env>` / `GbpService-<env>` and the GitHub environment `prod`. *Ruling: renaming to `prd` inside the repo would change the OIDC trust, the GitHub environment and stack names for no isolation gain; `prd` applies to account names only.*
- Tags on everything created by hand: `owner=omedia`, `managed-by=manual`, plus `app=gbp-reviews` and `env=dev|prod` in GBP accounts.
- Commit attribution line: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A pull request from a fork** gets no OIDC token: the diff job must be skipped, not fail the PR. Pinned by the `ci.yml` test in Task 8 (`if` checks `head.repo.full_name == github.repository`).
2. **A config with a placeholder or mismatched value** (domain not inside its zone, account `000000000000`, zone id `Z000…`) must stop synth with a message naming the field, instead of deploying a broken certificate or alias. Pinned by Task 7 tests.
3. **Deleting a CDK bootstrap stack leaves its staging bucket** (retained by design), which then blocks a clean account close and keeps costing. Tasks 5 and 6 empty and delete the bucket and check it is gone.
4. **Deleting `GbpEdge-dev` before `GbpService-dev`** fails on the cross-region export. Task 6 deletes in order and checks no `/cdk/exports/` parameters remain.
5. **A diff against an account where the stacks do not exist yet** must show "all new" and pass, not error. Task 10 checks the first PR's diff job is green against the empty dev account.

---

### Task 1: Owner sets up Identity Center (owner, console)

**Files:** none.

**Interfaces:**
- Produces: Identity Center instance in `ap-southeast-2`; user (owner) with MFA; permission sets `Admin` (AWS managed `AdministratorAccess`, session 4 h), `ReadOnly` (`ViewOnlyAccess`), `Billing` (`job-function/Billing`); assignments `Admin` + `ReadOnly` on 169011968117, 074109576808, 477192333456, `Billing` on 169011968117. AWS MCP connector signed in as that user. CLI profile `omedia-admin-mgmt` via `aws configure sso`.

- [ ] **Step 1:** Give the owner the console steps: IAM Identity Center → Enable (organisation instance, region `ap-southeast-2`) → Users → add user, MFA required ("every time they sign in") → Permission sets as above → AWS accounts → assign. Root MFA on the management account.
- [ ] **Step 2:** Owner signs the AWS MCP connector in with the Identity Center user and runs `aws logout` on the root CLI session.
- [ ] **Step 3: Verify** with the connector: `sts.GetCallerIdentity`.
  Expected: `Arn` contains `assumed-role/AWSReservedSSO_Admin_` and account `169011968117`; not `:root`.
- [ ] **Step 4: Verify** `sso-admin.ListPermissionSets` returns three sets and `organizations.DescribeOrganization` succeeds. Record the Identity Center instance ARN and the user's principal id in the ledger.

### Task 2: OUs and the shared account

**Files:** none.

**Interfaces:**
- Consumes: Task 1 admin access.
- Produces: OU ids for `Shared`, `Workloads-Prod`, `Workloads-Dev`, `Suspended` (record in ledger); account 477192333456 named `omedia-shared`, email `aws+shared@omedia.co.nz`, in `Shared`.

- [ ] **Step 1:** `organizations.ListRoots`, then `CreateOrganizationalUnit` ×4 under the root, tagged `owner=omedia`, `managed-by=manual`.
- [ ] **Step 2:** `account.PutAccountName` 477192333456 → `omedia-shared`. `account.StartPrimaryEmailUpdate` → `aws+shared@omedia.co.nz`; owner reads the code from the mailbox; `account.AcceptPrimaryEmailUpdate`. If the code expires, start again.
- [ ] **Step 3:** `organizations.MoveAccount` 477192333456 root → `Shared`.
- [ ] **Step 4: Verify** `ListOrganizationalUnitsForParent` shows the four OUs; `ListAccountsForParent(Shared)` shows exactly `omedia-shared` with email `aws+shared@omedia.co.nz`.

### Task 3: Create the GBP accounts

**Files:** none.

**Interfaces:**
- Consumes: OU ids from Task 2.
- Produces: account ids `GBP_DEV` (`omedia-gbp-dev`) and `GBP_PRD` (`omedia-gbp-prd`), recorded in the ledger and used by Tasks 4, 7, 10; open quota requests in both.

- [ ] **Step 1:** Confirm with the owner that plus addressing works: a test mail to `aws+test@omedia.co.nz` arrives. If not, stop and ask for two aliases instead.
- [ ] **Step 2:** `organizations.CreateAccount` ×2: names and emails per Global Constraints, `RoleName=OrganizationAccountAccessRole`, `IamUserAccessToBilling=DENY`, tags `owner=omedia`, `app=gbp-reviews`, `env=dev|prod`. Poll `DescribeCreateAccountStatus` until `SUCCEEDED`.
- [ ] **Step 3:** `MoveAccount` dev → `Workloads-Dev`, prd → `Workloads-Prod`.
- [ ] **Step 4:** `sso-admin.CreateAccountAssignment` `Admin` and `ReadOnly` for the owner in both accounts; wait for `SUCCEEDED`.
- [ ] **Step 5:** In each account (assume `OrganizationAccountAccessRole`): `service-quotas.RequestServiceQuotaIncrease` `lambda` / `L-B99A9384` / 1000 / `ap-southeast-2`.
- [ ] **Step 6: Verify** `DescribeAccount` for both shows `ACTIVE` in the right OU; `ListRequestedServiceQuotaChangeHistoryByQuota` shows a `PENDING` or `CASE_OPENED` request for 1000 in each.

### Task 4: Deploy access, bootstrap and zones in the GBP accounts

**Files:** none.

**Interfaces:**
- Consumes: `GBP_DEV`, `GBP_PRD` (Task 3); `app.omedia.co.nz` zone `Z0621646F80GECFWB5OO` in `omedia-shared`.
- Produces: in each account the GitHub OIDC provider, roles `github-deploy` and `github-diff` (ARNs recorded), CDK bootstrap stacks `CDKToolkit` in both regions, an account budget, and zone ids `GBP_DEV_ZONE` (`gbp.dev.app.omedia.co.nz`) and `GBP_PRD_ZONE` (`gbp.app.omedia.co.nz`) recorded for Task 7. NS records for both in `app.omedia.co.nz`.

- [ ] **Step 1:** In each account: `iam.CreateOpenIDConnectProvider` (`https://token.actions.githubusercontent.com`, client id `sts.amazonaws.com`); `CreateRole` `github-deploy` and `github-diff` with the trust and inline policies from Global Constraints. Before every write, `sts.GetCallerIdentity` must show the target account; abort otherwise.
- [ ] **Step 2:** With CLI profiles `omedia-admin-gbp-dev` / `omedia-admin-gbp-prd`: `npx cdk bootstrap aws://<acct>/ap-southeast-2 aws://<acct>/us-east-1`.
  Expected: two `✅ Environment … bootstrapped` lines per account.
- [ ] **Step 3:** `budgets.CreateBudget` per account: name `account-monthly`, COST, MONTHLY, USD 20 (dev) / 50 (prd), email `alerts@omedia.co.nz` at 80% and 100% actual. *Ruling: the GBP service stack also creates a budget; both stay until part 2 moves budgets into `@omidta/cdk-standards` — cost if wrong: duplicate alert emails.*
- [ ] **Step 4:** `route53.CreateHostedZone` `gbp.dev.app.omedia.co.nz` in dev and `gbp.app.omedia.co.nz` in prd, tagged; read each zone's four name servers.
- [ ] **Step 5:** In `omedia-shared`, `ChangeResourceRecordSets` on `Z0621646F80GECFWB5OO`: UPSERT NS `gbp.dev.app.omedia.co.nz` and NS `gbp.app.omedia.co.nz`, TTL 300, values from Step 4.
- [ ] **Step 6: Verify** `nslookup -type=NS gbp.app.omedia.co.nz 1.1.1.1` and `… gbp.dev.app.omedia.co.nz 1.1.1.1` each list the four `awsdns` servers of their zone. `iam.GetRole` on both roles in both accounts returns the expected `sub`.

### Task 5: Remove GBP from `omedia-shared`

**Files:** none.

**Interfaces:**
- Consumes: shared account 477192333456.
- Produces: `omedia-shared` holding only the `app.omedia.co.nz` zone and `OrganizationAccountAccessRole`.

- [ ] **Step 1:** `iam.DeleteRolePolicy` `assume-cdk-bootstrap-roles` then `DeleteRole` `gbp-github-deploy`; `DeleteOpenIDConnectProvider` for `token.actions.githubusercontent.com`.
- [ ] **Step 2:** In `ap-southeast-2` and `us-east-1`: read the `CDKToolkit` stack's `BucketName` output, empty the bucket (all versions and delete markers), `DeleteStack CDKToolkit`, wait for `DELETE_COMPLETE`, then `DeleteBucket` if it still exists. Also delete the ECR repository named in the stack outputs if it remains.
- [ ] **Step 3: Verify** `ListRoles` has no `gbp-github-deploy` or `cdk-hnb659fds-*`; `ListOpenIDConnectProviders` empty; `ListStacks` (both regions, non-deleted) has no `CDKToolkit`; `ListBuckets` has no `cdk-hnb659fds-assets-*`; `ListHostedZones` shows only `app.omedia.co.nz.`

### Task 6: Empty and close `omedia-saas-dev`

**Files:** none.

**Interfaces:**
- Consumes: account 074109576808; `Suspended` OU id.
- Produces: account in `Suspended`, status `SUSPENDED` (closing).

- [ ] **Step 1:** `DeleteStack GbpService-dev` (ap-southeast-2) and wait; then `DeleteStack GbpEdge-dev` (us-east-1) and wait. If a delete fails, read the stack events and fix that resource before going on.
- [ ] **Step 2:** `ssm.GetParametersByPath /cdk/exports/` in both regions; delete any left.
- [ ] **Step 3:** Bootstrap teardown exactly as Task 5 Step 2; delete role `gbp-github-deploy` and the OIDC provider as Task 5 Step 1.
- [ ] **Step 4:** In zone `dev.app.omedia.co.nz` (`Z06084232CC20GFWWNFRC`) delete every record except the apex NS and SOA, then `DeleteHostedZone`. In `omedia-shared`, delete the NS record `dev.app.omedia.co.nz` from `Z0621646F80GECFWB5OO`.
- [ ] **Step 5: Verify** `ListStacks` (both regions) has no live stacks, `ListBuckets` is empty, `ListHostedZones` empty, `ListRoles` shows only AWS service roles and `OrganizationAccountAccessRole`.
- [ ] **Step 6:** `MoveAccount` → `Suspended`. **Ask the owner for explicit approval**, then `organizations.CloseAccount 074109576808` (reopenable for 90 days).
- [ ] **Step 7: Verify** `DescribeAccount` status `SUSPENDED` or `PENDING_CLOSURE`.

### Task 7: GBP config validation and new account values

**Files:**
- Modify: `infra/lib/config.ts`
- Modify: `infra/config/dev.json`, `infra/config/prod.json`
- Test: `tests/infra/config.test.ts` (create)

**Interfaces:**
- Consumes: `GBP_DEV`, `GBP_PRD` (Task 3), `GBP_DEV_ZONE`, `GBP_PRD_ZONE` (Task 4).
- Produces: `validateConfig(config: EnvConfig): EnvConfig` exported from `infra/lib/config.ts`; `loadConfig` returns `validateConfig(...)`.

- [ ] **Step 1: Write the failing tests** in `tests/infra/config.test.ts`, building a valid base object and overriding one field per case:

```ts
it('rejects a domain outside its hosted zone', () =>
  expect(() => validateConfig({ ...base, domainName: 'api.gbp.app.omedia.co.nz', hostedZoneName: 'gbp.dev.app.omedia.co.nz' })).toThrow(/domainName/));
it('rejects the placeholder account', () => expect(() => validateConfig({ ...base, account: '000000000000' })).toThrow(/account/));
it('rejects an account that is not 12 digits', () => expect(() => validateConfig({ ...base, account: '12345' })).toThrow(/account/));
it('rejects the placeholder zone id', () => expect(() => validateConfig({ ...base, hostedZoneId: 'Z00000000000000000000' })).toThrow(/hostedZoneId/));
it('loads dev', () => expect(loadConfig('dev')).toMatchObject({ account: GBP_DEV, domainName: 'api.gbp.dev.app.omedia.co.nz', hostedZoneName: 'gbp.dev.app.omedia.co.nz', hostedZoneId: GBP_DEV_ZONE }));
it('loads prod', () => expect(loadConfig('prod')).toMatchObject({ account: GBP_PRD, domainName: 'api.gbp.app.omedia.co.nz', hostedZoneName: 'gbp.app.omedia.co.nz', hostedZoneId: GBP_PRD_ZONE }));
```
  (`GBP_*` are the literal ids from the ledger.)
- [ ] **Step 2: Run** `npx vitest run tests/infra/config.test.ts`. Expected: FAIL, `validateConfig` is not exported.
- [ ] **Step 3: Implement** `validateConfig` in `infra/lib/config.ts`: `account` matches `/^\d{12}$/` and is not `000000000000`; `hostedZoneId` matches `/^Z[A-Z0-9]+$/` and is not `Z` followed only by zeros; `domainName` equals `hostedZoneName` or ends with `.` + `hostedZoneName`. Throw `Error` naming the field and the bad value. Call it from `loadConfig`.
- [ ] **Step 4: Run** again. Expected: the four rejection tests pass; the two load tests fail on the old values.
- [ ] **Step 5:** Set `account`, `domainName`, `hostedZoneName`, `hostedZoneId` in `infra/config/dev.json` and `prod.json` to the values above. Leave every other field.
- [ ] **Step 6: Run** `npm test`, `npm run typecheck`, `npx cdk synth -c env=dev --quiet`, `npx cdk synth -c env=prod --quiet`. Expected: all pass.
- [ ] **Step 7: Commit** `feat(infra): validate env config; GBP accounts and gbp.app domains`.

### Task 8: PR diff job and deploy without the approval prompt

**Files:**
- Modify: `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`
- Test: `tests/ci/workflows.test.ts` (create)

**Interfaces:**
- Consumes: role ARNs from Task 4 (through repo variables set in Task 10).
- Produces: repo variables read by workflows: `AWS_DEPLOY_ROLE_DEV` (repo), `AWS_DEPLOY_ROLE_PROD` (`prod` environment), `AWS_DIFF_ROLE_DEV` and `AWS_DIFF_ROLE_PROD` (repo).

- [ ] **Step 1: Write the failing tests** parsing both files with `yaml`:

```ts
it('deploys dev and prod without the interactive prompt', () => {
  for (const job of ['deploy-dev', 'deploy-prod'])
    expect(runs(deploy, job)).toContainEqual(expect.stringMatching(/^npx cdk deploy -c env=(dev|prod) --all --require-approval never$/));
});
it('never uses static AWS keys', () => expect(rawDeploy + rawCi).not.toMatch(/aws-access-key-id|aws-secret-access-key/));
it('diffs dev and prod on same-repo pull requests only', () => {
  const diff = ci.jobs.diff;
  expect(diff.if).toContain("github.event_name == 'pull_request'");
  expect(diff.if).toContain('github.event.pull_request.head.repo.full_name == github.repository');
  expect(diff.permissions).toMatchObject({ 'id-token': 'write', 'pull-requests': 'write', contents: 'read' });
  expect(diff.strategy.matrix.env).toEqual(['dev', 'prod']);
  expect(JSON.stringify(diff.steps)).toContain('npx cdk diff -c env=${{ matrix.env }}');
});
```
  (`runs(doc, job)` returns that job's `run:` strings; write it in the test file.)
- [ ] **Step 2: Run** `npx vitest run tests/ci/workflows.test.ts`. Expected: FAIL (no `diff` job; deploy lacks the flag).
- [ ] **Step 3:** In `deploy.yml` add `--require-approval never` to both deploy commands and replace the comment about kept approval with one saying approval happens on the PR via the posted diff (spec 6.5). In `ci.yml` add job `diff`: matrix `env: [dev, prod]`; skip a matrix leg when its role variable (`AWS_DIFF_ROLE_DEV` / `AWS_DIFF_ROLE_PROD`) is empty; `configure-aws-credentials@v4` with that role, region `ap-southeast-2`; `npm ci`; `npx cdk diff -c env=${{ matrix.env }} --all 2>&1 | tee diff.txt`; post `diff.txt` as a PR comment headed `cdk diff (<env>)`, editing that heading's previous comment if one exists (`gh` with `GH_TOKEN: ${{ github.token }}`).
- [ ] **Step 4: Run** the test again, then `npm test` and `npm run lint`. Expected: all pass.
- [ ] **Step 5: Commit** `ci: post cdk diff on PRs; deploy approves on merge`.

### Task 9: GBP docs and Claude guidance

**Files:**
- Modify: `docs/runbooks/aws-setup.md`, `docs/consumers.md`, `openapi/openapi.yaml`
- Create: `CLAUDE.md`
- Test: `tests/docs/policy-names.test.ts` (create)

**Interfaces:**
- Consumes: account ids, role names, domains from Tasks 3, 4, 7.

- [ ] **Step 1: Write the failing test:** for every file under `docs/runbooks/`, `docs/consumers.md`, `openapi/openapi.yaml` and `CLAUDE.md`, the text contains none of `omedia-saas-`, `gbp-github-deploy`, `reviews.app.omedia.co.nz`, `reviews-api.omedia.co.nz`, `074109576808`, `477192333456`; and `CLAUDE.md` exists and contains `omedia-gbp-dev`, `omedia-gbp-prd`, both account ids, and `omidta/omedia-aws`.
- [ ] **Step 2: Run** `npx vitest run tests/docs/policy-names.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Rewrite `docs/runbooks/aws-setup.md` for the new layout: point to the spec for the organisation; sections 1–5 describe the GBP accounts, zones, `github-deploy` / `github-diff`, the four GitHub variables, PR diff then merge-to-deploy; keep sections 6–8 content that still holds (tags, Resource Groups, cost allocation, naming). Update public base URLs in `docs/consumers.md` and `openapi/openapi.yaml` to `https://api.gbp.app.omedia.co.nz` (dev `https://api.gbp.dev.app.omedia.co.nz`).
- [ ] **Step 4:** Create `CLAUDE.md` (short): product `gbp`, accounts `omedia-gbp-dev` (`GBP_DEV`) and `omedia-gbp-prd` (`GBP_PRD`); deploys only through GitHub Actions OIDC, never from a terminal; never use root, create IAM users or keys, or put another product in these accounts; the policy is `docs/superpowers/specs/2026-12-04-aws-account-policy-design.md` until `omidta/omedia-aws` exists, then that repo and the `omedia-aws-platform` skill.
- [ ] **Step 5: Run** the test, `npm test`, `npm run lint`. Expected: all pass.
- [ ] **Step 6: Commit** `docs: GBP runbook, domains and CLAUDE.md for the account policy`.

### Task 10: Repoint GitHub and first deploy

**Files:** none (GitHub settings, PR).

**Interfaces:**
- Consumes: role ARNs (Task 4), branch with Tasks 7–9.

- [ ] **Step 1:** `gh variable set AWS_DEPLOY_ROLE_DEV` = `arn:aws:iam::GBP_DEV:role/github-deploy`; `gh variable set AWS_DIFF_ROLE_DEV` / `AWS_DIFF_ROLE_PROD` = the two `github-diff` ARNs; `gh variable set AWS_DEPLOY_ROLE_PROD --env prod` = `arn:aws:iam::GBP_PRD:role/github-deploy`. Verify with `gh variable list` and `gh variable list --env prod`.
- [ ] **Step 2:** Close PR #6 with a comment pointing to this work. Push the branch, open the PR.
- [ ] **Step 3: Verify** CI: `test` passes; both `diff` legs pass and post a comment showing all resources as new.
- [ ] **Step 4:** Wait until the dev quota shows 1000 (`service-quotas.GetServiceQuota` in `GBP_DEV`). Owner reads the dev diff comment and approves the merge; merge.
- [ ] **Step 5: Verify** the Deploy workflow's `deploy-dev` job succeeds; `nslookup api.gbp.dev.app.omedia.co.nz 1.1.1.1` resolves; `curl -s -o /dev/null -w '%{http_code}' https://api.gbp.dev.app.omedia.co.nz/v1/public/unknown/reviews` prints `404`.
- [ ] **Step 6:** Owner confirms the SNS subscription email at `alerts@omedia.co.nz`. Prod deploy waits for the prd quota and is a separate, owner-started run.
