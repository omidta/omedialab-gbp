# Runbook: AWS accounts and GitHub deploy access

Manual, one-time steps. Run by someone with administrator access to the AWS management account. Nothing here stores an AWS access key: GitHub Actions proves who it is with a short-lived OIDC token.

Region for the service: `ap-southeast-2`. The CloudFront certificate and the CloudFront web ACL live in `us-east-1`, so both regions are bootstrapped.

## 1. Accounts

1. In AWS Organizations, create two member accounts: `omedia-saas-dev` and `omedia-saas-prd` (emails `saas-dev@omedia.co.nz` and `saas-prd@omedia.co.nz`). They are shared by all O'Media SaaS products, so each product's resources are told apart by the `app` tag.
2. The account ids are already in `infra/config/dev.json` (`074109576808`) and `prod.json` (`477192333456`). For a new account, set its 12-digit id in `account`.
3. DNS: `omedia.co.nz` itself stays in Microsoft 365 DNS. The subdomain `app.omedia.co.nz` is delegated to a Route 53 zone in `omedia-saas-prd` (`hostedZoneId` in `prod.json`), and `dev.app.omedia.co.nz` is a zone in `omedia-saas-dev` delegated from the prod zone by an NS record. The API domains are `reviews.app.omedia.co.nz` (prod) and `reviews.dev.app.omedia.co.nz` (dev). The only record in Microsoft DNS is the `NS` delegation of `app` to the four AWS name servers of the prod zone.
4. Put a monitored mailbox into `alertEmail`.

## 2. Bootstrap CDK (each account, both regions)

Using credentials for the account:

```bash
npx cdk bootstrap aws://<ACCOUNT_ID>/ap-southeast-2
npx cdk bootstrap aws://<ACCOUNT_ID>/us-east-1
```

## 3. GitHub OIDC provider (each account, once)

```bash
aws iam create-open-id-connect-provider \
  --url https://token.actions.githubusercontent.com \
  --client-id-list sts.amazonaws.com
```

(AWS validates GitHub's certificate chain itself, so no thumbprint is needed.)

## 4. Deploy roles (each account)

The trust policy decides which workflow may assume the role. It must match the `sub` claim exactly.

| Account | Allowed `sub` | Meaning |
|---|---|---|
| dev | `repo:omidta/omedialab-gbp:ref:refs/heads/main` | Only runs on `main` |
| prod | `repo:omidta/omedialab-gbp:environment:prod` | Only the `prod` GitHub environment, which requires reviewer approval |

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

Create the role with that trust policy, name it `gbp-github-deploy`, and give it **only** permission to assume the CDK bootstrap roles (CDK then does the actual deploy through them):

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": "sts:AssumeRole",
    "Resource": "arn:aws:iam::<ACCOUNT_ID>:role/cdk-hnb659fds-*"
  }]
}
```

## 5. GitHub settings

In the repo settings:

1. **Variables** (not secrets): `AWS_DEPLOY_ROLE_DEV` = the dev role ARN, `AWS_DEPLOY_ROLE_PROD` = the prod role ARN.
2. **Environments**: create `prod`, add yourself as a required reviewer, and restrict it to the `main` branch.
3. Protect `main`: require the CI workflow to pass before merge.

## 6. How deploys behave

- Push to `main`: CI runs, then `deploy.yml` deploys **dev**. Until the repo variable `AWS_DEPLOY_ROLE_DEV` is set (section 5), the dev job is skipped rather than failing.
- Prod: run the **Deploy** workflow manually, choose `prod`, then approve it in GitHub.
- CDK's default approval level is kept. A change that broadens IAM permissions (including the very first deploy, which creates all the roles) stops the job because CI has no terminal to confirm in. Deploy those by hand after reading `cdk diff`:

  ```bash
  npx cdk diff -c env=dev
  npx cdk deploy -c env=dev --all
  ```

## 7. Rotating or revoking access

Deleting the role, or editing the `sub` in its trust policy, cuts GitHub off immediately. There is no key to rotate.

## 8. Organisation, tagging and cost tracking

### Account structure

Keep one AWS account per environment, grouped in Organizations so policies and billing are managed once:

```
Root
└── OU: O'Media Lab
    ├── OU: Workloads-Prod   → omedia-saas-prd
    └── OU: Workloads-Dev    → omedia-saas-dev
```

The accounts are shared by all O'Media SaaS products (profile app, widget and so on): they deploy into the same `omedia-saas-<env>` account and are told apart by the `app` tag. Consolidated billing is on.

### Tag standard (applied by CDK, do not edit by hand)

Every resource the stacks create gets these tags from `infra/lib/tags.ts`:

| Key | Value | Why |
|---|---|---|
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

The stack's monthly budget is account-wide. If the accounts later hold several products, change it to a tag-filtered budget (`app = gbp-reviews`) once the tag is active.

### Tag policy (recommended, in the management account)

A tag policy stops the keys drifting (`Env`, `environment`, `Dev`). Attach it to the two Workloads OUs:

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
