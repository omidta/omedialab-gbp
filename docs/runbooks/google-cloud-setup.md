# Runbook: Google Cloud setup for the GBP reviews service

Manual steps, run by a person with owner rights on the Google Cloud projects and the AWS accounts. Nothing here is automated. Each command is safe to read before running.

**Projects**

| Env | Google project | Used for |
|---|---|---|
| prod | `omedia-lab-saas` (exists) | Production Places calls (and v2 Business Profile) |
| dev | `omedia-lab-saas-dev` (create below) | Dev stack and the WIF spike |

Set these shell variables once per environment. Everything below repeats for dev and prod with different values.

```bash
export P=omedia-lab-saas-dev            # or omedia-lab-saas
export BILLING_ACCOUNT=XXXXXX-XXXXXX-XXXXXX
export AWS_ACCOUNT_ID=111111111111      # the matching AWS account (dev or prod)
export PN=$(gcloud projects describe $P --format='value(projectNumber)')   # after the project exists
```

## 0. Lambda concurrency quota (each new AWS account, before the first deploy)

The public Lambda reserves concurrent executions (`publicApiReservedConcurrency`). A brand-new AWS account can start with a regional Lambda concurrency quota of only 10, and Lambda will not let a reservation push unreserved concurrency below 10, so the first deploy fails. Check and, if needed, request an increase:

```bash
aws lambda get-account-settings --region ap-southeast-2 --query 'AccountLimit.ConcurrentExecutions'
aws service-quotas request-service-quota-increase --service-code lambda --quota-code L-B99A9384   --desired-value 1000 --region ap-southeast-2
```

## 1. Dev project (once)

```bash
gcloud projects create omedia-lab-saas-dev --name="O'Media Lab SaaS (dev)"
gcloud billing projects link omedia-lab-saas-dev --billing-account=$BILLING_ACCOUNT
```

## 2. Enable APIs (each project)

```bash
gcloud services enable places.googleapis.com serviceusage.googleapis.com \
  iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com \
  apikeys.googleapis.com --project=$P
```

Do **not** enable Google My Business or Pub/Sub yet: those are v2, after Google approves the Business Profile access request.

## 3. Service account `places-caller` (each project)

```bash
gcloud iam service-accounts create places-caller --project=$P \
  --display-name="Places API caller (impersonated from AWS)"

gcloud projects add-iam-policy-binding $P \
  --member="serviceAccount:places-caller@$P.iam.gserviceaccount.com" \
  --role="roles/serviceusage.serviceUsageConsumer"
```

That is the **only** role it gets. It lets calls be billed and quota-checked against `$P`; it cannot read data or change anything.

## 4. Workload Identity Federation from AWS (each project)

Lambdas have no Google key. They show an AWS identity, Google swaps it for a short-lived token, and that token impersonates `places-caller`.

First deploy the stack once (see section 7) so the Lambda role names exist, then read them from the stack outputs:

```bash
export INTERNAL_ROLE=$(aws cloudformation describe-stacks --stack-name GbpService-dev \
  --query "Stacks[0].Outputs[?OutputKey=='InternalRoleName'].OutputValue" --output text --region ap-southeast-2)
export PUBLIC_ROLE=$(aws cloudformation describe-stacks --stack-name GbpService-dev \
  --query "Stacks[0].Outputs[?OutputKey=='PublicRoleName'].OutputValue" --output text --region ap-southeast-2)
```

Create the pool and the AWS provider. The attribute condition lets in **only** those two roles of that one AWS account:

```bash
gcloud iam workload-identity-pools create aws-omedia --project=$P --location=global \
  --display-name="AWS O'Media"

gcloud iam workload-identity-pools providers create-aws aws-lambda --project=$P --location=global \
  --workload-identity-pool=aws-omedia --account-id=$AWS_ACCOUNT_ID \
  --attribute-mapping="google.subject=assertion.arn,attribute.aws_role=assertion.arn.contains('assumed-role') ? assertion.arn.extract('{account_arn}assumed-role/') + 'assumed-role/' + assertion.arn.extract('assumed-role/{role_name}/') : assertion.arn" \
  --attribute-condition="attribute.aws_role in [\"arn:aws:sts::$AWS_ACCOUNT_ID:assumed-role/$INTERNAL_ROLE\", \"arn:aws:sts::$AWS_ACCOUNT_ID:assumed-role/$PUBLIC_ROLE\"]"
```

Let those two roles (and nothing else in the pool) impersonate the service account:

```bash
for ROLE in $INTERNAL_ROLE $PUBLIC_ROLE; do
  gcloud iam service-accounts add-iam-policy-binding places-caller@$P.iam.gserviceaccount.com \
    --project=$P --role="roles/iam.workloadIdentityUser" \
    --member="principalSet://iam.googleapis.com/projects/$PN/locations/global/workloadIdentityPools/aws-omedia/attribute.aws_role/arn:aws:sts::$AWS_ACCOUNT_ID:assumed-role/$ROLE"
done
```

Create the credential config the Lambdas use. It contains no secret (only the pool audience and the service account to impersonate):

```bash
gcloud iam workload-identity-pools create-cred-config \
  projects/$PN/locations/global/workloadIdentityPools/aws-omedia/providers/aws-lambda \
  --service-account=places-caller@$P.iam.gserviceaccount.com --aws --output-file=wif.json
```

Paste the contents of `wif.json` into `wifCredentialConfig` in `infra/config/<env>.json`, set `googleAuthMode` to `"wif"`, and redeploy. Do not commit `wif.json` itself (it is git-ignored).

Lambda needs no extra setup: `google-auth-library` reads the role's temporary credentials and region from the Lambda environment variables.

## 5. Quotas (each project)

Budget alerts only notify, they do not stop spending. These daily quotas are the real hard stop, one layer below the service's own `dailyPlacesCap`.

```bash
gcloud beta quotas info list --service=places.googleapis.com --project=$P
```

Find the per-day quotas for **Place Details (GetPlace)** and **Text Search (SearchText)** in that list, then lower them (or use Console → IAM & Admin → Quotas, filter "Places API (New)"):

| Project | GetPlace per day | SearchText per day |
|---|---|---|
| dev | 300 | 100 |
| prod | 1500 (a little above `dailyPlacesCap` 1000) | 300 |

```bash
gcloud beta quotas preferences create --project=$P --service=places.googleapis.com \
  --quota-id=<QUOTA_ID_FROM_LIST> --preferred-value=<VALUE> --dimensions=
```

## 6. Billing budget (once per billing account)

```bash
gcloud billing budgets create --billing-account=$BILLING_ACCOUNT \
  --display-name="GBP reviews places" --budget-amount=100USD \
  --filter-projects=projects/$P \
  --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0
```

## 7. Deploy the dev stack and the dev API key

Dev starts in `apiKey` mode, because the WIF roles must exist before WIF can be configured.

Create a Places-only key (this is the "restricted API key" fallback; also the prod fallback if the WIF spike fails):

```bash
gcloud services api-keys create --project=$P --display-name="gbp-reviews-$ENV" \
  --api-target=service=places.googleapis.com
KEY_NAME=$(gcloud services api-keys list --project=$P --filter="displayName=gbp-reviews-$ENV" --format='value(name)')
gcloud services api-keys get-key-string $KEY_NAME --project=$P --format='value(keyString)'
```

Deploy first, because the deploy creates the secret (until the key is stored it holds a generated placeholder, and Google calls fail with `unavailable`):

```bash
npx cdk deploy -c env=dev --all
```

Then store the key in the secret CDK created (never in git, never in chat):

```bash
aws secretsmanager put-secret-value --region ap-southeast-2   --secret-id gbp-reviews/$ENV/places-api-key --secret-string '<paste key>'
```

Mint the first admin key:

```bash
CONSUMERS_TABLE=<table name from the console> npx tsx scripts/create-consumer.ts --name admin --scopes admin
```

The key is printed once. Store it in a password manager.

## 8. Rotation procedures

**Places API key (every 90 days, `apiKey` mode only):** create a new key as in section 7 and `put-secret-value` it. The Lambdas re-read the secret at least every 5 minutes (no restart needed). Wait 10 minutes, then delete the old key with `gcloud services api-keys delete`.

**A consumer's API key (profile app, billing website):** mint the replacement **with the same consumer id**, otherwise the app loses its businesses (they belong to the consumer id):

```bash
npx tsx scripts/create-consumer.ts --name <name> --scopes <scopes> --consumer-id <existing consumerId>
# hand the new key to the app, then revoke the old one:
npx tsx scripts/create-consumer.ts --revoke <old key>
```

The authorizer caches lookups for 5 minutes, so a revoked key can keep working that long.

**`origin-verify` secret (on suspected leak, or yearly):** CloudFront reads this value only when its distribution resource changes in a deploy, so the secret and CloudFront must change together:

1. In `infra/config/<env>.json`, raise `originHeaderRevision` by one (it is `1` when absent). This changes the distribution, which is what makes CloudFormation re-read the secret.
2. In the AWS console, update the secret `gbp-reviews/<env>/origin-verify` to a new random 48-character value.
3. Immediately run `npx cdk deploy -c env=<env> --all`.
4. Between steps 2 and 3 the public routes return 403 for a few minutes. Do it off-peak.

This is why the secret has no automatic rotation in the stack. Redeploying without bumping `originHeaderRevision` does **not** update CloudFront.

## 9. Spike: does Places accept the federated OAuth token?

Google documents OAuth for Places API (New) but gives no production service-account example, so this is verified, not assumed. See Task 9 step 4 of the plan and the "Spike first" note in the design. Record the outcome in the design under "Spike first". If Places rejects the token, keep `apiKey` mode in prod and rotate the key every 90 days (section 8).
