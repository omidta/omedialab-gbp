# Runbook: AWS accounts and GitHub deploy access

The organisation-wide rules (one account per product per environment, Identity Center sign-in, no IAM users or keys, deploys only through GitHub Actions) are in the account policy: `docs/superpowers/specs/2026-12-04-aws-account-policy-design.md`, moving to `omidta/omedia-aws`. This runbook covers what is specific to GBP.

Nothing here stores an AWS access key. GitHub Actions proves who it is with a short-lived OIDC token, and people sign in through IAM Identity Center.

Region for the service: `ap-southeast-2`. The CloudFront certificate and the CloudFront web ACL live in `us-east-1`, so both regions are bootstrapped.

## 1. Accounts

| Account | Id | OU | Email |
| --- | --- | --- | --- |
| `omedia-gbp-dev` | `186101267631` | Workloads-Dev | `aws+gbp-dev@omedia.co.nz` |
| `omedia-gbp-prd` | `657338239244` | Workloads-Prod | `aws+gbp-prd@omedia.co.nz` |

The ids are in `infra/config/dev.json` and `prod.json`. `loadConfig` rejects a placeholder account, a placeholder zone id and a domain outside its zone, so synth fails before anything reaches AWS.

The repo keeps `env=dev|prod` (CDK context, stack names `GbpEdge-<env>` / `GbpService-<env>`, the GitHub environment `prod`). `prd` appears only in account names.

People reach these accounts through Identity Center (permission sets `Admin`, `ReadOnly`, `Billing`), for example with the CLI profiles `omedia-admin-gbp-dev` and `omedia-admin-gbp-prd`.

## 2. DNS

`omedia.co.nz` is hosted at Cloudflare, which delegates `app.omedia.co.nz` to a Route 53 zone in `omedia-shared`. That zone delegates one zone per product account:

| Zone | Account | Zone id | API domain |
| --- | --- | --- | --- |
| `gbp.dev.app.omedia.co.nz` | `omedia-gbp-dev` | `Z06962302CBEF4N4QUX1E` | `api.gbp.dev.app.omedia.co.nz` |
| `gbp.app.omedia.co.nz` | `omedia-gbp-prd` | `Z07232473PW4CSL9523X5` | `api.gbp.app.omedia.co.nz` |

The stacks create the certificate and the alias record inside their own account's zone.

## 3. CDK bootstrap and the GitHub OIDC provider (done, each account)

Each account has `CDKToolkit` in both regions and the OIDC provider `token.actions.githubusercontent.com` (audience `sts.amazonaws.com`). To redo them in a new account, with an Identity Center admin profile for that account:

```bash
npx cdk bootstrap aws://<ACCOUNT_ID>/ap-southeast-2 aws://<ACCOUNT_ID>/us-east-1 --profile <profile>
aws iam create-open-id-connect-provider --profile <profile> \
  --url https://token.actions.githubusercontent.com --client-id-list sts.amazonaws.com
```

## 4. GitHub roles (each account)

Two roles. Both trust only GitHub's OIDC provider with `aud` = `sts.amazonaws.com`, and the `sub` must match exactly.

The repo uses GitHub's immutable subject, which carries the owner and repo ids (`omidta@36465579`, `omedialab-gbp@1482743745`). A repo deleted and recreated under the same name gets a new id, so it cannot assume these roles. Check the prefix with `gh api repos/omidta/omedialab-gbp/actions/oidc/customization/sub` (`sub_claim_prefix`).

| Role | Allowed `sub` | May assume |
| --- | --- | --- |
| `github-deploy` (dev) | `repo:omidta@36465579/omedialab-gbp@1482743745:ref:refs/heads/main` | `cdk-hnb659fds-*` |
| `github-deploy` (prd) | `repo:omidta@36465579/omedialab-gbp@1482743745:environment:prod` | `cdk-hnb659fds-*` |
| `github-diff` (both) | `repo:omidta@36465579/omedialab-gbp@1482743745:pull_request` | `cdk-hnb659fds-lookup-role-*` only |

Trust policy (replace `<ACCOUNT_ID>` and `<SUB>`):

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com" },
    "Action": "sts:AssumeRoleWithWebIdentity",
    "Condition": {
      "StringEquals": {
        "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
        "token.actions.githubusercontent.com:sub": "<SUB>"
      }
    }
  }]
}
```

The only permission either role has is `sts:AssumeRole` on the bootstrap roles named in the table. CDK does the real work through them, so the diff role can read but never change anything.

## 5. GitHub settings

1. **Variables** (not secrets):

   | Variable | Where | Value |
   |---|---|---|
   | `AWS_DEPLOY_ROLE_DEV` | repo | `arn:aws:iam::186101267631:role/github-deploy` |
   | `AWS_DEPLOY_ROLE_PROD` | `prod` environment | `arn:aws:iam::657338239244:role/github-deploy` |
   | `AWS_DIFF_ROLE_DEV` | repo | `arn:aws:iam::186101267631:role/github-diff` |
   | `AWS_DIFF_ROLE_PROD` | repo | `arn:aws:iam::657338239244:role/github-diff` |

2. **Environments**: `prod` with yourself as a required reviewer, restricted to `main`.
3. Protect `main`: require CI to pass before merge.

## 6. How deploys behave

- **Pull request:** CI tests the change, and its `diff` job posts `cdk diff` for dev and prod as two PR comments (`cdk diff (dev)`, `cdk diff (prod)`), updated on each push. PRs from forks get no diff, because they cannot assume the roles. A leg whose diff variable is not set is skipped.
- **Merge to `main`:** merging is the approval. `deploy.yml` deploys **dev** with `--require-approval never`, including changes that broaden IAM permissions, so read the IAM part of the diff before merging.
- **Prod:** run the **Deploy** workflow manually, choose `prod`, and approve it in GitHub.
- Nobody deploys from a terminal. To check a change locally, run `npx cdk diff -c env=dev --profile omedia-admin-gbp-dev`, or rely on the PR comment.

- **Firewall:** both environments run without the CloudFront web ACL for now (`"wafEnabled": false` in `infra/config/*.json`), saving about USD 9 a month each while only one or two sites use the service. API Gateway throttling (100 requests a second), the daily Places cap, per-business quotas, reserved concurrency and the `x-origin-verify` header still apply. When more clients arrive, set `"wafEnabled": true` in `prod.json` and merge: that adds the rate limit per IP and three AWS managed rule groups.

## 7. Rotating or revoking access

Deleting a role, or editing the `sub` in its trust policy, cuts GitHub off immediately. There is no key to rotate.

## 8. Tagging and cost tracking

### Tag standard (applied by CDK, do not edit by hand)

Every resource the stacks create gets these tags from `infra/lib/tags.ts`:

| Key | Value | Why |
| --- | --- | --- |
| `app` | `gbp-reviews` | Cost reports, Resource Groups, IAM conditions |
| `env` | `dev` or `prod` | Separate spend and access by environment |
| `owner` | `omedia` (config `owner`) | Who to ask |
| `managed-by` | `cdk` | Signals "change the code, not the console" |
| `repo` | `omidta/omedialab-gbp` | Where the code lives |
| `component` | `edge` (us-east-1) or `service` (ap-southeast-2) | Which stack |

Keys are lower-case and fixed. To add a product, reuse the same keys with a new `app` value so one cost report covers everything.

### Resource Groups

Each stack creates a Resource Group named `gbp-reviews-<env>` built from the `app` and `env` tags. Groups are regional, so there is one in `ap-southeast-2` (the service) and one in `us-east-1` (certificate and WAF). In the console: Resource Groups & Tag Editor → Saved resource groups.

CloudFront and Route 53 are global and show up in the `ap-southeast-2` group only if the console lists global resources; find them through the Tag Editor with `app = gbp-reviews`.

### Cost allocation tags (one-time, manual, per account)

Tags only appear in cost reports after they are activated, and activation cannot be done from CDK:

1. Sign in to the management account and open **Billing and Cost Management → Cost allocation tags**.
2. Activate the user-defined tags `app`, `env`, `owner` and `component`. (Wait up to 24 hours after the first deploy for them to appear in the list.)
3. In **Cost Explorer**, group by tag `app`, then `env`, to see this service's spend. Save it as a report.

Each GBP account holds only GBP, so the account-wide budgets (the stack's own and the `account-monthly` budget) already measure this product alone.

### Tag policy (recommended, in the management account)

A tag policy stops the keys drifting (`Env`, `environment`, `Dev`). It belongs to the organisation repo (`omidta/omedia-aws`), attached to the two Workloads OUs:

```json
{
  "tags": {
    "app":  { "tag_key": { "@@assign": "app" },  "enforced_for": { "@@assign": ["ec2:*"] } },
    "env":  {
      "tag_key": { "@@assign": "env" },
      "tag_value": { "@@assign": ["dev", "prod"] }
    },
    "managed-by": { "tag_key": { "@@assign": "managed-by" } }
  }
}
```

Tag policies report non-compliance; they do not block creation. Review **Tag policies → Compliance** monthly.

### Naming

- Secrets: `gbp-reviews/<env>/<name>`.
- Resource Groups and the budget: `gbp-reviews-<env>`.
- CloudFormation stacks: `GbpEdge-<env>` and `GbpService-<env>`.
- Let CDK generate the names of tables, roles and functions: fixed names block replacement deploys.
