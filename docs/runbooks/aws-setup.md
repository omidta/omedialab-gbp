# Runbook: AWS accounts and GitHub deploy access

Manual, one-time steps. Run by someone with administrator access to the AWS management account. Nothing here stores an AWS access key: GitHub Actions proves who it is with a short-lived OIDC token.

Region for the service: `ap-southeast-2`. The CloudFront certificate and the CloudFront web ACL live in `us-east-1`, so both regions are bootstrapped.

## 1. Accounts

1. In AWS Organizations, create two member accounts: `omedia-gbp-dev` and `omedia-gbp-prod`.
2. Put the 12-digit account ids into `infra/config/dev.json` and `infra/config/prod.json` (`account`).
3. Put the Route 53 hosted zone id for `omedia.co.nz` into `hostedZoneId`, and confirm the final API domain in `domainName` (the design still lists `reviews-api.omedia.co.nz` as an example to confirm). The hosted zone must be reachable from the account that deploys, either by living in it or by delegating a subdomain to it.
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

- Push to `main`: CI runs, then `deploy.yml` deploys **dev**.
- Prod: run the **Deploy** workflow manually, choose `prod`, then approve it in GitHub.
- CDK's default approval level is kept. A change that broadens IAM permissions (including the very first deploy, which creates all the roles) stops the job because CI has no terminal to confirm in. Deploy those by hand after reading `cdk diff`:

  ```bash
  npx cdk diff -c env=dev
  npx cdk deploy -c env=dev --all
  ```

## 7. Rotating or revoking access

Deleting the role, or editing the `sub` in its trust policy, cuts GitHub off immediately. There is no key to rotate.
