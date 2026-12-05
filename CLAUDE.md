# GBP reviews service

Product name in AWS: `gbp`. It has its own two AWS accounts:

| Account | Id | Environment |
| --- | --- | --- |
| `omedia-gbp-dev` | `186101267631` | `env=dev` |
| `omedia-gbp-prd` | `657338239244` | `env=prod` (GitHub environment `prod`) |

API domains: `api.gbp.dev.app.omedia.co.nz` (dev) and `api.gbp.app.omedia.co.nz` (prod).

## AWS rules

- Deploy only through GitHub Actions with OIDC (`.github/workflows/deploy.yml`), never from a terminal. A PR gets a posted `cdk diff`. Merging deploys dev. Prod is a manual run that needs approval.
- Never use the root user, never create IAM users or access keys, and never put another product in these accounts. A new product gets its own accounts.
- People sign in through IAM Identity Center (CLI profiles such as `omedia-admin-gbp-dev`).
- The policy behind these rules is `docs/superpowers/specs/2026-12-04-aws-account-policy-design.md`. Once `omidta/omedia-aws` exists, that repo and its `omedia-aws-platform` skill are the source.

## Working here

- `npm test`, `npm run lint`, `npm run typecheck`, `npx cdk synth -c env=dev --quiet`.
- Account ids, zones and domains live in `infra/config/<env>.json`. `loadConfig` rejects placeholders.
- AWS setup and deploy details are in `docs/runbooks/aws-setup.md`.
