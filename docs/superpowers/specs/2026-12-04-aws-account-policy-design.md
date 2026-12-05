# O'Media AWS account and deployment policy: design

Date: 2026-12-04. Status: draft for approval. Applies to every O'Media product, starting with GBP reviews.

This document lives in the GBP repo only until the `omedia-aws` repo exists (section 7); it moves there first.

## 1. Intent

O'Media is a one-person studio building several SaaS tools (GBP reviews, a profile app, a widget, and more later). Customers will sign in once and pay once through a shared membership and accounting app, then use whichever tools they subscribe to.

Today the AWS setup does not reflect that. Two shared accounts (`omedia-saas-dev`, `omedia-saas-prd`) were meant to hold every product, and the management account itself runs workloads. A bug, a leaked credential or a cost spike in one product would reach the others, and each new project is set up by hand.

This design replaces that with **one pair of AWS accounts per product, a shared admin account, and a written policy that AWS enforces and that Claude follows when building**. Every new project then starts the same way, at almost no extra cost.

## 2. Goals, non-goals, anti-goals

Goals
- Each product (and the shared membership/accounting app) is isolated in its own dev and prd accounts.
- The rules are enforced by AWS where they can be, and written down where they cannot.
- Creating the accounts for a new product is one reviewed run of a script, not a day of manual steps.
- Root is never used day to day. No long-lived AWS access keys exist anywhere.
- All work can be done from Claude cloud sessions: deploys go through GitHub Actions, not a laptop.
- Total fixed cost of the policy stays at a few US dollars per month.

Non-goals
- Designing the membership and accounting app itself. This document only fixes where it lives and how tools talk to it.
- Multi-region resilience, a separate security tooling account, AWS Control Tower, or compliance frameworks.
- Moving the existing `al-forms` and `omedia-health-check` apps now (they are scheduled, section 9 step 9).

Anti-goals (a failure even if it technically works)
- A setup so heavy that the one person running it bypasses it.
- A policy that lives only in Claude's instructions, with nothing stopping a wrong deploy.
- Guardrails that lock out the deploy pipeline or the owner, with no way back.
- Breaking email or the website on `omedia.co.nz` (DNS for the root domain stays in Cloudflare).

## 3. Current state (2026-12-04)

| Account | Id | Holds today |
|---|---|---|
| Management | 169011968117 | The organisation (`o-sd6rgq7185`), billing, and workloads: `al-forms-uat` roles, `omedia-health-check` roles, IAM users `omedia-health-check-deploy`, `oscope`, `ses-smtp-user`, a GitHub OIDC provider |
| `omedia-saas-dev` | 074109576808 | GBP: OIDC provider, `gbp-github-deploy` role, CDK bootstrap (ap-southeast-2, us-east-1), stack `GbpEdge-dev` (deployed), stack `GbpService-dev` (ROLLBACK_COMPLETE), zone `dev.app.omedia.co.nz`, pending Lambda concurrency request (case opened) |
| `omedia-saas-prd` | 477192333456 | GBP: OIDC provider, `gbp-github-deploy` role, CDK bootstrap, zone `app.omedia.co.nz` (delegated from Cloudflare), pending Lambda concurrency request |

- DNS: `omedia.co.nz` is in Cloudflare (registrar Squarespace). `app.omedia.co.nz` is delegated by four NS records in Cloudflare to the Route 53 zone in `omedia-saas-prd`.
- GitHub: repo variable `AWS_DEPLOY_ROLE_DEV` and environment `prod` (reviewer `omidta`, `main` only) with `AWS_DEPLOY_ROLE_PROD`, both pointing at the `saas` accounts.
- New accounts get a Lambda concurrency limit of 10, which blocks any function with reserved concurrency until AWS raises it. Raises take hours to days and are per account.

## 4. Constraints

- One operator. Everything must be understandable and reversible by one person.
- Cost-sensitive: no per-account paid services switched on by default (AWS Config, GuardDuty, Security Hub are optional, later).
- Development happens in Claude cloud sessions; there is no reliable local terminal for `aws sso login` or interactive `cdk deploy`.
- Regions: `ap-southeast-2` for workloads, `us-east-1` only for what CloudFront requires (certificates, CloudFront WAF).
- Root domain DNS stays in Cloudflare; AWS gets delegated subdomains only.
- Every AWS account needs its own unique email address.

## 5. Approaches considered

| | What it is | Trade-off |
|---|---|---|
| A. AWS Control Tower | AWS's landing zone: Security OU with Log Archive and Audit accounts, managed guardrails, Account Factory, Identity Center | The standard, but heavy for one person: turns on AWS Config and trails in every account (a few dollars per account per month), opinionated, hard to undo, conflicts with hand-made setup |
| **B. Lightweight organisation as code (chosen)** | A few OUs, a shared admin account, a handful of guardrails, Identity Center, and one script that creates a product's accounts already configured | Near-zero cost and fully understood; covers less than Control Tower and is ours to maintain |
| C. Separate accounts only | Product accounts and Identity Center, nothing else | Fastest, but a convention, not a policy: each project is set up by hand and drifts |

Chosen: **B**, extended with a platform product for customer membership and accounting, and with the policy written into a Claude skill, each repo's `CLAUDE.md`, a shared CDK package and a CI check. Chosen by the owner on 2026-12-04 because it is the only option that is an enforced policy at a cost that suits a one-person studio.

## 6. The design

### 6.1 Organisation structure

```
Root (o-sd6rgq7185)
├── Management account 169011968117   runs nothing (target state)
├── OU Shared
│   └── omedia-shared                  (renamed from omedia-saas-prd, 477192333456)
├── OU Workloads-Prod
│   ├── omedia-platform-prd            membership + accounting app
│   ├── omedia-gbp-prd
│   └── omedia-<product>-prd ...
├── OU Workloads-Dev
│   ├── omedia-platform-dev
│   ├── omedia-gbp-dev
│   └── omedia-<product>-dev ...
└── OU Suspended                       accounts being closed (deny-all guardrail)
```

- Naming: `omedia-<product>-<env>`, `env` is `dev` or `prd`. `<product>` is short, lower-case, one word (`gbp`, `platform`, `profile`, `widget`).
- Emails: `aws+<product>-<env>@omedia.co.nz`, relying on Microsoft 365 plus addressing so one mailbox receives all of them. *My call; confirm plus addressing is on for the mailbox, otherwise use aliases.*
- `omedia-saas-dev` (074109576808) is emptied, moved to OU Suspended, and closed. *My call: one shared admin account is enough; keeping a second one adds cost and confusion. Its open quota case does not carry over.*

### 6.2 The shared admin account (`omedia-shared`)

Holds things that belong to O'Media, not to a product:

- **DNS:** the `app.omedia.co.nz` zone (already in this account). Each product env gets its own delegated zone in its own account:
  - prd: `<product>.app.omedia.co.nz` in `omedia-<product>-prd`
  - dev: `<product>.dev.app.omedia.co.nz` in `omedia-<product>-dev`
  - The delegation is an NS record in the `app.omedia.co.nz` zone, written by the account-creation script. The current `dev.app.omedia.co.nz` zone in `omedia-saas-dev` is deleted.
  - Cloudflare keeps the single delegation of `app` it has today; nothing else changes there.
- **Logs:** an S3 bucket receiving the organisation CloudTrail (created in the management account, management events only, so the first copy is free) with a 1-year lifecycle and object lock off. *My call on retention.*
- **Billing data:** the Cost and Usage data export (from the management account) lands in an S3 bucket here; Cost Explorer stays in the management account.
- Nothing customer-facing runs here.

### 6.3 Customer membership and accounting (`omedia-platform`)

A product like any other, in its own `-dev`/`-prd` accounts, owning:

- **Membership:** customer identities and sign-in (Cognito is the default; the platform design decides).
- **Accounting:** plans, subscriptions, payments, invoices, usage records.

How tools use it (the contract every tool follows):

- **Sign-in:** the platform issues standard OIDC/JWT tokens. A tool verifies them against the platform's public keys (JWKS URL). No AWS cross-account access is needed for this.
- **Entitlements:** a tool asks the platform API which plan and limits a customer has, and caches the answer briefly.
- **Usage:** a tool reports metered usage to the platform API (or a cross-account EventBridge bus; the platform design decides).
- A tool never stores card details or invoices. A tool may keep its own operational limits (GBP's per-business quota) but takes the plan from the platform once the platform exists.

GBP today stores plans itself (`config/plans.json`). That stays until the platform ships; switching is GBP work then, not part of this policy.

### 6.4 People and access

- **IAM Identity Center** (organisation instance, home region `ap-southeast-2`) is the only way a person signs in.
  - User: Omid, with MFA required.
  - Permission sets: `Admin` (AdministratorAccess, 4-hour session), `ReadOnly` (ViewOnlyAccess plus read on logs), `Billing` (management account only).
  - Assignments: Omid gets `ReadOnly` everywhere and `Admin` where needed.
- **Root** of every account: MFA on, no access keys, used only for the few root-only tasks. Member account roots keep no password (reset only if needed).
- **No IAM users, no long-lived access keys**, in any account. The temporary IAM user pattern used during GBP setup is retired. The existing management-account users are removed when their apps move (section 9).

### 6.5 How code gets deployed

- **GitHub Actions with OIDC is the only deploy path.** Each product account has the GitHub OIDC provider and one role, `github-deploy`, whose only permission is to assume the CDK bootstrap roles.
  - dev role trust: `repo:omidta@<owner-id>/<repo>@<repo-id>:ref:refs/heads/main`
  - prd role trust: `repo:omidta@<owner-id>/<repo>@<repo-id>:environment:prod`
  - Trust uses GitHub's immutable subject (owner and repo ids), so a repo recreated under the same name cannot assume the roles. Read the prefix from `gh api repos/omidta/<repo>/actions/oidc/customization/sub` (`sub_claim_prefix`). (Added 2026-12-05, after the name-only form was rejected on the first GBP PR.)
- **Approval moves to the pull request.** A second role per account, `github-diff` (read-only, trusted for `pull_request` events), lets CI post `cdk diff` as a PR comment. Merging the PR approves the change, so the deploy job runs `cdk deploy --require-approval never`. Prod additionally needs the GitHub `prod` environment approval. *My call, and a change from the GBP repo's current rule (deploy stops on IAM changes so a human deploys by hand): that rule cannot work when all work happens in cloud sessions with no terminal.*
- Claude's own AWS access is the AWS MCP connector signed in as the owner through Identity Center, never root: `ReadOnly` for investigation, `Admin` only for the one-time migration (section 9) and for organisation changes not yet in `omedia-aws`, with the owner approving each step.

### 6.6 Guardrails (enforced by AWS)

Service control policies, attached to the OUs (they never apply to the management account itself):

| Guardrail | Attached to | Effect |
|---|---|---|
| Deny leaving the organisation | Root | `organizations:LeaveOrganization` |
| Deny root user actions | Workloads, Shared | everything for `arn:aws:iam::*:root` |
| Region allowlist | Workloads, Shared | deny outside `ap-southeast-2` and `us-east-1`, exempting global services (IAM, Organizations, Route 53, CloudFront, Budgets, Support, STS, Cost Explorer) |
| No long-lived keys | Workloads, Shared | deny `iam:CreateUser`, `iam:CreateAccessKey` |
| Protect access roles | Workloads, Shared | deny changes to `OrganizationAccountAccessRole`, `github-deploy`, `github-diff`, the GitHub OIDC provider and `cdk-hnb659fds-*` roles, except by `OrganizationAccountAccessRole` and the CDK CloudFormation execution role |
| Protect the audit trail | Workloads, Shared | deny stopping or deleting the organisation trail |
| Deny all | Suspended | everything |

Also enforced:
- The **tag policy** already written in `docs/runbooks/aws-setup.md` section 8 (`app`, `env`, `owner`, `managed-by`), attached to Workloads.
- A **budget per account** (`AWS Budgets`, email `alerts@omedia.co.nz` at 80% and 100%), created by the account script. Amount per product, default USD 20 dev / 50 prd. *My call on defaults.*

Rollout safety: every guardrail is attached to Workloads-Dev first, a dev deploy is run, then it goes to Workloads-Prod and Shared. `OrganizationAccountAccessRole` from the management account stays as the way back in if a guardrail is wrong.

### 6.7 Creating a product's accounts

A repo, **`omidta/omedia-aws`** (*my call on the name: `omedia-platform` is taken by the customer platform product*), holds the organisation as code. It is **public**, under the personal GitHub account `omidta` like every other repo (owner's decision, 2026-12-04): that keeps it free, lets public product repos call its reusable workflows, and allows a required reviewer on its `prod` environment on the free plan. It therefore shows account ids and guardrail rules, which are not secrets; it must never hold secrets, and the policy check runs on it too.

- OUs, guardrails, tag policy, Identity Center permission sets and assignments, the org trail: a CDK app deployed to the management account.
- A **`new-product`** workflow taking `product` and `repo`. It:
  1. creates `omedia-<product>-dev` and `-prd` with the email pattern and moves them to the right OUs;
  2. assigns Identity Center access;
  3. in each account: creates the GitHub OIDC provider, `github-deploy` and `github-diff` roles scoped to `repo`, bootstraps CDK in both regions, requests Lambda concurrency 1000, creates the budget, creates the product's hosted zone and writes its NS delegation into `app.omedia.co.nz`;
  4. prints the values for the product repo's GitHub variables and `prod` environment. Setting them stays a manual step (done by Claude with the owner's own GitHub sign-in), so `omedia-aws` holds no GitHub App key or personal access token. *My call: one manual step per product is cheaper than a long-lived GitHub secret to store and rotate.*
- It runs in GitHub Actions on `omedia-aws` through an OIDC role in the management account, allowed only from the `prod` environment of that repo (owner approval each time). This role is powerful; it is the one place that can create accounts.
- Until that workflow exists, the same steps are done once by hand for GBP (section 9), following the same order.

### 6.8 Standards every project follows

- **`@omidta/cdk-standards`** (a package in `omedia-aws`, published to GitHub Packages; the scope must match the GitHub owner `omidta`): standard tags, cdk-nag with acknowledgements, an account and region guard that refuses to synth for an account not matching `omedia-<product>-<env>`, a budget-alerts topic, and the Resource Group construct. GBP's `infra/lib/tags.ts` and `nag.ts` move into it.
- **Repo template:** `ci.yml` (lint, typecheck, test, synth, `cdk diff` comment) and `deploy.yml` (dev on `main`, prd through the `prod` environment), calling reusable workflows from `omedia-aws`.
- **Names:** stacks `<Product><Part>-<env>`, secrets `<product>/<env>/<name>`, Resource Group `<product>-<env>`, tag `app=<product>`.
- **Domains:** a product's hostnames live inside its own zone, e.g. GBP's API becomes `api.gbp.app.omedia.co.nz` (prd) and `api.gbp.dev.app.omedia.co.nz` (dev). *My call; this replaces `reviews.app.omedia.co.nz` from PR #6.*

### 6.9 How the policy reaches Claude

Claude only guides; AWS enforces. Three layers make sure Claude builds it right the first time:

1. **A skill, `omedia-aws-platform`,** in a plugin installed for the owner's account, so it loads in local and cloud sessions. It holds this policy in short form: account layout, naming, deploy path, guardrails, what never to do (use root, create IAM users or keys, deploy from a terminal, put two products in one account). It triggers on any AWS, CDK or deployment work.
2. **A `CLAUDE.md` section in every product repo** (part of the repo template), stating the product name, its two account ids, and a pointer to the skill and to `omedia-aws`. Cloud sessions always read the repo, so this works even if the plugin is missing.
3. **A CI policy check** (a reusable workflow in `omedia-aws`) that fails a pull request if the CDK app does not use `@omidta/cdk-standards`, if `deploy.yml` uses anything but OIDC, or if a synthesized template lacks the required tags.

## 7. Cost

| Item | Monthly |
|---|---|
| Accounts, OUs, guardrails, tag policy, Identity Center | free |
| Organisation trail (management events, first copy) | free; S3 storage cents |
| Route 53: `app` zone + 2 zones per product | USD 0.50 per zone |
| Budgets | free for the first two per account, then USD 0.02 per budget per day |
| Billing data export | free; S3 storage cents |

About USD 1.50 per product plus under USD 2 shared, before the products' own usage.

## 8. Risks

- **A guardrail locks out the pipeline.** Mitigation: Dev-first rollout, and the management account's `OrganizationAccountAccessRole` is exempt.
- **The account-creation role is very powerful.** Mitigation: prod-environment approval on every run, `main` only, no other trust.
- **New accounts wait days for Lambda quota.** Mitigation: the script requests it at creation, before any deploy.
- **Auto-deploy after merge** puts more weight on reading the `cdk diff` comment. Mitigation: prod still needs a manual approval, and IAM changes are highlighted in the diff.

## 9. Migration, in order

Who does it (owner's decision, 2026-12-04): the owner does step 1 once in the AWS console. Claude does steps 2 to 8 through the AWS MCP connector signed in as the owner's Identity Center `Admin`, and the owner approves each step before it runs. No root and no temporary IAM users from step 2 on.

1. (Owner, console.) Identity Center on, Omid's user with MFA and permission sets; root MFA on the management account; `aws logout` and stop using root.
2. Create OUs Shared, Workloads-Prod, Workloads-Dev, Suspended. Rename `omedia-saas-prd` to `omedia-shared`, email `aws+shared@omedia.co.nz`, move it to Shared.
3. In `omedia-shared`, remove GBP pieces: `gbp-github-deploy`, the OIDC provider, the CDK bootstrap stacks. Keep the `app.omedia.co.nz` zone.
4. Create `omedia-gbp-dev` and `omedia-gbp-prd` with the section 6.7 steps (by hand this once), including the quota request and zones `gbp.dev.app.omedia.co.nz` / `gbp.app.omedia.co.nz` with their delegations.
5. Empty `omedia-saas-dev`: delete `GbpService-dev`, `GbpEdge-dev`, the bootstrap stacks, the role, the OIDC provider and the `dev.app` zone, and remove the `dev.app` NS record from `app.omedia.co.nz`. Move it to Suspended and close it.
6. In the GBP repo: new account ids and domains in `infra/config/*.json`, `github-deploy` role names, `cdk diff` PR job, deploy with `--require-approval never`, updated runbook; repoint the GitHub variables. PR #6 is closed in favour of this.
7. Create `omedia-aws` with the organisation CDK app, guardrails (dev-first), tag policy, trail, budgets, `@omidta/cdk-standards`, reusable workflows and the `new-product` workflow. Move GBP onto `@omidta/cdk-standards`.
8. Write the `omedia-aws-platform` skill and add the `CLAUDE.md` section to the GBP repo.
9. Later: move `al-forms` and `omedia-health-check` out of the management account into their own product accounts, then delete the management account's IAM users and its OIDC provider.

## 10. Left to the builder

- The exact SCP JSON, the CDK structure of `omedia-aws`, and how the `new-product` workflow is split into steps.
- Log bucket and billing export details (bucket names, encryption, partitioning).
- How `@omidta/cdk-standards` is versioned and published.
- The skill's exact wording and trigger description.
- The platform product's internal design (a separate brainstorm when it starts).
