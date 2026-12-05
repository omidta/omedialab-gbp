# GBP reviews service (design)

Date: 2026-12-03. Status: draft for approval. Supersedes `2026-12-03-google-reviews-saas-design.md`.

## Intent and why

O'Media Lab is building a NZ business profile page product (link-in-bio page with Google reviews, call, booking, contact form) in a separate repo, and later a website widget for Framer and other sites. Both need Google review data. This repo (`omedialab-gbp`) is the one service that gets that data from Google, enforces plan limits, and returns it in one clean shape. Google keys, owner OAuth tokens and Google cost controls then live in one place, and every app reuses them.

Billing (Stripe, sign-ups, subscriptions) lives on Omid's website, not here. This service only stores each business's plan tier and enforces the matching limits. Plans start with a free tier.

Product context: `docs/superpowers/specs/2026-12-03-profile-page-product-brief.md`. Market and rules research: `reports/Google reviews widgets for NZ.md`.

## Goals

- **Business registry:** connect a business by Google `place_id`, give it an internal id and a public key, store its plan tier.
- **Reviews:**
  - v1 fetches live from the Places API (New), max 5 reviews.
  - v2 syncs from the Google Business Profile API (all reviews, owner sign-in) once Google approves project `omedia-lab-saas`.
- **One normalized JSON shape** for both sources, including everything Google requires for attribution.
- **Plan limits:** a monthly request quota per business, set by plan, so a viral free page can't run up the Google bill.
- **Review link:** "Leave us a review" URL per business.
- **Place search:** the profile app's onboarding uses it to find a business's `place_id`.
- **Two access paths:** an internal API for O'Media apps and the billing website (API key), and a public read endpoint for browser use (public key).

## Non-goals

- Billing, payments, user accounts, sign-up UI (Omid's website).
- The profile page, themes, AI assistant, booking, contact forms (other repo).
- The website widget front-end (later, separate).
- Replying to reviews, review requests, alerts, the loyal-client draw (later features; they may use this service's data).

## Anti-goals (a failure even if it technically works)

- Storing Places review content (or business name or address) in our database or a long-lived cache. Only `place_id` may be stored.
- Storing Business Profile content longer than 30 days, aggregating it, or altering it.
- Filtering out low ratings by default, or editing review text (NZ Fair Trading Act; Bachcare and The TV Shop fines).
- Google API key or OAuth tokens reaching a browser.
- An unbounded Google bill: every Google call must be counted against a quota.
- A client's page breaking when the quota runs out or Google errors.

## Constraints and facts

- **Places API (New) Place Details:** `GET https://places.googleapis.com/v1/places/{placeId}` with `X-Goog-FieldMask: id,displayName,rating,userRatingCount,reviews,googleMapsUri`.
  - It returns at most 5 reviews, sorted by relevance.
  - Each review carries `authorAttribution` (`displayName`, `uri`, `photoUri`), `rating`, `text`, `originalText`, `relativePublishTimeDescription`, `publishTime`, `googleMapsUri` and `flagContentUri`.
  - Requesting reviews and rating bills at a higher SKU. The exact price is unverified and must be checked.
- **Places terms:** only `place_id` may be stored indefinitely ("Don't copy and save business names, addresses, or user reviews"). Display needs author attribution, a link to Google Maps, the Google Maps logo or text, and a note on ordering.
- **Business Profile API:**
  - needs approval (pending)
  - the owner signs in with OAuth (`business.manage`); verification is required for public use
  - reviews come from legacy v4 `accounts/{a}/locations/{l}/reviews`
  - storage of at most 30 days; no aggregation or manipulation
- **Region:** ap-southeast-2 (Sydney).

## Approaches considered

1. **Standalone reviews API (chosen by Omid).** API Gateway + Lambda + DynamoDB. Apps call it with an API key, and browsers use a public read endpoint. One place for keys, tokens and cost control. It costs one more service to deploy.
2. **Shared code library** imported by each app. There's no extra service, but each app holds Google keys and tokens, and there's no central cost cap.
3. **Reviews built into the profile app.** Simplest now, but goes against the repo split and would have to be rebuilt for the widget.

## API

All responses are JSON. Errors use `{ "error": { "code", "message" } }`.

### Internal API (header `x-api-key`, one key per consumer: profile app, billing website, admin)

| Method and path | Purpose |
|---|---|
| `GET /v1/places/search?q=&near=` | Live Places Text Search for onboarding. Returns candidates (`placeId`, name, address) and stores nothing. Counted against a consumer-level daily cap |
| `POST /v1/businesses` | Body `{ placeId, externalId, plan }`. Creates a business and returns `{ businessId, publicKey, plan }`. `externalId` is the caller's own id (e.g. profile app account id) |
| `GET /v1/businesses/{businessId}` | Registry record plus current-month usage |
| `PATCH /v1/businesses/{businessId}` | Change `plan`, `status` (active/suspended) or `placeId`. The billing website calls this when a subscription changes |
| `DELETE /v1/businesses/{businessId}` | Remove the business and any stored data (v2 tokens and reviews) |
| `GET /v1/businesses/{businessId}/reviews` | Server-side read for the profile app (for server rendering). Counted against the same quota |
| `GET /v1/businesses/{businessId}/google/connect-url` | v2: OAuth URL for the owner to connect Business Profile |

### Public API (no secret; for browsers)

| Method and path | Purpose |
|---|---|
| `GET /v1/public/{publicKey}/reviews` | Normalized reviews. CORS `*`. Counted against quota |
| `GET /v1/public/{publicKey}/review-link` | `{ url }` for "Leave us a review": `https://search.google.com/local/writereview?placeid={placeId}`. Not counted, makes no Google call |
| `GET /v1/oauth/google/callback` | v2: OAuth redirect target |

### Normalized reviews response

```json
{
  "status": "ok",
  "source": "places",
  "business": { "name": "", "rating": 4.9, "ratingCount": 48, "mapsUrl": "" },
  "reviews": [
    {
      "id": "",
      "author": { "name": "", "photoUrl": "", "profileUrl": "" },
      "rating": 5,
      "text": "",
      "originalText": "",
      "language": "en",
      "publishedAt": "2026-11-01T00:00:00Z",
      "relativeTime": "2 weeks ago",
      "reviewUrl": "",
      "flagUrl": ""
    }
  ],
  "attribution": { "provider": "Google", "ordering": "Most relevant reviews, as provided by Google" },
  "reviewLink": "",
  "fetchedAt": "2026-12-03T00:00:00Z"
}
```

- **Places (v1):** `source` is `"places"`, and the response holds at most 5 reviews.
- **Business Profile (v2):** `source` is `"business-profile"`, the response holds up to `plan.maxReviews`, ordered newest first, and `ordering` says so.
- **Reviews are not filtered by rating.** `minRating` is not offered.
- **When the quota runs out or Google fails:** the response is still HTTP 200 with `status: "quota_exceeded"` or `"unavailable"`, `reviews: []`, and `reviewLink` present. Pages degrade gracefully instead of breaking.

## Plans and quotas

Plans are config (a JSON file in the repo, deployed with the stack), not code. The numbers below are placeholders until Places pricing is checked.

| Plan | Sources | Max reviews | Monthly requests (placeholder) |
|---|---|---|---|
| free | places (business-profile in v2) | 5 / 50 | 200 Places calls; Business Profile reads uncapped except fair use |
| pro | places, business-profile | 5 / 50 | 3,000 Places calls |
| growth | places, business-profile | 5 / 200 | 10,000 Places calls |
| agency | per business, as growth | as growth | as growth |

**Cost model (why the free tier is small):**
- Each Places call that includes reviews bills at Google's Enterprise + Atmosphere SKU. Google's older published price was about US$20–25 per 1,000 calls. Check the current price list.
- Places content can't be cached, so cost grows with every view.
- The Business Profile API has no per-call charge, and its reviews are served from our ≤30-day store.
- So the long-term free tier should lean on Business Profile once Google approves. Places quotas stay small and protect the margin.

**Consumers should load reviews lazily**, i.e. only when the reviews section scrolls into view, or with a "Show reviews" tap. Then bounces don't cost a Google call. This goes in the contract docs for the profile app.

- **Counting:** each counted request does an atomic `ADD` on a `usage` item keyed `businessId#YYYY-MM` in DynamoDB. Over the limit, the service returns the `quota_exceeded` response and makes no Google call.
- **Spend guard, two layers:**
  1. **Google side (hard cap):** set per-day quota limits for Places API (New) in the Google Cloud console, plus a GCP budget alert. Google stops calls even if our code has a bug.
  2. **Our side:** a global daily counter, sharded across 10 DynamoDB items so it doesn't become a hot key under load. When the summed count reaches the cap, all businesses get `unavailable` and an alarm fires.
- **Google errors:** on 429 or 5xx from Google, retry once with jitter. Otherwise return `unavailable`.
- **Business Profile (v2) reads** come from our ≤30-day store, not from Google per request, so they are cheap. Quotas still apply for fairness.

## Data (DynamoDB, on-demand)

- **`businesses`:**
  - attributes: `businessId` (PK), `publicKey` (GSI), `externalId` (GSI), `placeId`, `plan`, `status`, `createdAt`, `updatedAt`
  - v2 attributes: `bpAccountId`, `bpLocationId`, `bpConnectedAt`
- **`usage`:** `pk` = `businessId#YYYY-MM`, `count`, `expiresAt` (TTL 13 months).
- **`consumers`:** `keyHash` (PK), `name`, `scopes`, `createdAt`. Internal API keys are stored hashed (SHA-256), never in plain text.
- **v2 `bpReviews`:**
  - keys: `businessId` (PK), `reviewId` (SK)
  - attributes: normalized review fields, `syncedAt`
  - `expiresAt` = `syncedAt` + 27 days (TTL). DynamoDB TTL deletes lazily (often within days, not instantly), so reads also filter out items past `expiresAt`. Data is never served or kept beyond Google's 30-day limit.
  - Each sync rewrites or extends items it still sees and deletes ones Google no longer returns, so reviews deleted on Google disappear here too.
- **v2 `bpTokens`:** `businessId`, refresh token encrypted with a KMS key, `scopes`, `status` (ok/revoked).

## Infrastructure

- **Code:** AWS CDK (TypeScript). Lambdas in TypeScript on Node.js 24 (see Cloud implementation). One repo, one stack per environment (`dev`, `prod`).
  - Best practice is separate AWS accounts for dev and prod under AWS Organizations.
  - CI/CD through GitHub Actions with OIDC role assumption, so no long-lived AWS keys are stored in GitHub.
- **API:** API Gateway HTTP API with a custom domain (e.g. `reviews-api.omedia.co.nz`, to confirm), stage throttling, and a Lambda authorizer for `x-api-key` on internal routes. The authorizer caches results for 5 minutes, so each request doesn't hit DynamoDB.
- **Public routes:** CloudFront sits in front, with caching disabled (`CachingDisabled` policy, because Places content must not be cached) and AWS WAF attached.
  - WAF can't attach directly to an HTTP API, which is why CloudFront is there.
  - WAF uses a per-IP rate-based rule plus AWS managed bot and common rule sets.
  - CloudFront also gives edge TLS and shields the origin.
- **Cost guard:** reserved concurrency on `public-api`, so a traffic spike can't fan out into unbounded Google calls.
- **Observability:** AWS Lambda Powertools (TypeScript) for structured logs, metrics and tracing. Every request is logged with business id, source, Google latency and status.
- **Data protection:** DynamoDB point-in-time recovery on `businesses` and `consumers`. Each Lambda gets least-privilege IAM, with access only to the tables and parameters it needs.
- **API contract:** an OpenAPI 3.1 spec in the repo is the source of truth. Handlers validate input (for example, the `placeId` format and `externalId` length).
- **Google credentials:** Workload Identity Federation with short-lived tokens. Fallback is a restricted API key in Secrets Manager (see Cloud implementation).
- **Lambdas:**
  - `internal-api` (registry, search, server reads)
  - `public-api` (public reads, review link)
  - v2: `bp-sync` (scheduled by EventBridge, fans out through SQS), `oauth-callback`
- **Caching:** no server-side caching of Places content in v1. `ok` public reviews send `Cache-Control: private, max-age=300`, so only the visitor's own browser may reuse them for 5 minutes. Everything else sends `no-store`. (Owner decision 2026-12-05; whether this fits the Places terms is still unconfirmed.)
- **Monitoring:**
  - CloudWatch logs (no review text or reviewer names logged)
  - alarms on Google error rate and on the daily spend cap
  - AWS Budgets alert
  - Google Cloud budget alert on the GCP project

## Cloud implementation (vendor guidance checked 2026-12-03)

### Google Cloud

**Projects**

| Project | Purpose | APIs enabled |
|---|---|---|
| `omedia-lab-saas` (exists) | Production for all O'Media widgets and products. Holds the Business Profile approval and the OAuth consent screen | Places API (New); v2: Google My Business API (v4, reviews), My Business Account Management API, My Business Business Information API, My Business Notifications API, Cloud Pub/Sub |
| `omedia-lab-saas-dev` (new) | Development and testing, Places only, low daily quota | Places API (New) |

- **One production project, not one per widget.** Since March 2025, Maps Platform free usage is a monthly threshold per SKU, and usage is aggregated across all projects on the same billing account for pricing. Extra projects don't add free calls.
  - Business Profile API access and OAuth verification are granted per project, so splitting would repeat both.
  - A separate project is only warranted for a product under a different brand, because the project's brand appears on the Google sign-in screen.
- **Free usage:** about 1,000 free Enterprise-SKU calls a month (Place Details with reviews) across the billing account.

**Authentication from AWS to Google, with no long-lived keys (Google's recommended approach)**
- **Workload Identity Federation:**
  - Pool `aws-omedia`, with an AWS provider for the prod AWS account.
  - An attribute condition allows only the reviews Lambda execution role (`assumed-role/<role-name>`).
  - The pool can impersonate service account `places-caller@omedia-lab-saas.iam.gserviceaccount.com`. That account holds only `roles/serviceusage.serviceUsageConsumer`.
- **Calls to Places:** the Lambda uses `google-auth-library` external-account credentials with an AWS credential supplier to get a short-lived access token (`cloud-platform` scope). It calls Places API (New) with `Authorization: Bearer …` and `X-Goog-User-Project: omedia-lab-saas`.
  - Access tokens (about 1 hour) are kept in Lambda memory until shortly before expiry. These are credentials, not Places content.
- **Spike first:** Places API (New) documents OAuth support, but Google gives no production service-account example for Places, so build task 1 validates this.
  - **Spike status (2026-12-04): not run yet.** It needs a deployed dev stack and real Google projects. Steps are in `docs/runbooks/google-cloud-setup.md`. Until the result is recorded here, `googleAuthMode` stays `apiKey` in both `infra/config` files.
- **Fallback, if the spike fails:** an API key restricted to Places API (New), stored in AWS Secrets Manager and rotated every 90 days.
  - Google also recommends an application restriction (by IP). Lambda has no fixed IP without a NAT gateway (about US$35+/month), so the fallback relies on the API restriction, secret storage, rotation and the Google-side quota cap. This trade-off is accepted.
  - The dev project always uses a restricted key, for simplicity.

**Quota and budget guards**
- **Per-day quota limits** in the console on Places API (New): Place Details and Text Search, separately per project. This is the hard stop.
- **Cloud Billing budget alerts** at 50/90/100% of a monthly amount. Budget alerts notify only; they don't stop billing, which is why the quota caps above exist.

**OAuth for Business Profile (v2)**
- **Client:** OAuth client type "Web application", with an authorized redirect URI of `https://<api-domain>/v1/oauth/google/callback`.
- **Consent screen:**
  - user type External, brand "O'Media Lab"
  - privacy policy and homepage on `omedia.co.nz`
  - **publishing status In production, and verified**, because `business.manage` is sensitive. In Testing, refresh tokens expire after 7 days and the app is capped at 100 users.
- **Authorization request:** `access_type=offline`, `include_granted_scopes=true`, `prompt=consent` on the first connect, a `state` parameter bound to the business plus a one-time nonce, and PKCE. Request only `business.manage`.
- **Tokens:**
  - Refresh tokens are encrypted at rest (KMS) and never logged.
  - Google limits refresh tokens per client-user pair, and older ones stop working when it's exceeded, so we keep one token per business and replace it on reconnect.
  - `invalid_grant` means revoked.

**Pub/Sub for review notifications (v2)**
- **Topic:** `gbp-review-events` in `omedia-lab-saas`. Grant `roles/pubsub.publisher` to `mybusiness-api-pubsub@system.gserviceaccount.com`. Call `accounts.updateNotificationSetting` with `NEW_REVIEW` and `UPDATED_REVIEW` for each connected account.
- **Push subscription:**
  - target `https://<api-domain>/v1/webhooks/gbp`
  - authentication by OIDC token from service account `pubsub-pusher@…`, with audience set to the endpoint URL
  - exponential retry, and a dead-letter topic after 10 attempts
- **Endpoint checks:** the JWT signature (Google certs, cached), `iss` = `accounts.google.com`, `aud` = endpoint URL, `email` = the pusher service account, and `email_verified` = true. It then enqueues to SQS and returns 204.

### AWS

- **Accounts and region:**
  - separate `dev` and `prod` accounts under AWS Organizations
  - region ap-southeast-2 (Sydney)
  - the CloudFront certificate in us-east-1, as CloudFront requires
- **Lambda:**
  - runtime **Node.js 24** (`nodejs24.x`, supported until April 2028; `nodejs22.x` is deprecated 30 May 2027), arm64 (Graviton)
  - ES modules, async handlers only (Node.js 24 drops callback handlers)
  - **Powertools for AWS Lambda (TypeScript) v2:** Logger, Metrics, Tracer, Parameters (secrets), Idempotency (on `POST /v1/businesses` and the webhook)
- **API Gateway HTTP API:**
  - **Internal routes:** Lambda authorizer (simple responses, 300-second result cache) checks `x-api-key` against hashed keys and scopes.
  - **Public routes:** reached only through **CloudFront** (caching disabled) with **AWS WAF** attached, because WAF doesn't attach to HTTP APIs. CloudFront adds a secret `x-origin-verify` header, and the public handler rejects requests without it. The header value lives in Secrets Manager and is rotated.
  - **WAF rules:** per-IP rate-based rule, AWS Managed Rules core rule set, known bad inputs, IP reputation list.
- **DynamoDB:**
  - on-demand capacity, TTL where noted
  - point-in-time recovery and deletion protection on `businesses`, `consumers` and `bpTokens`
  - a customer-managed KMS key for `bpTokens`
- **Secrets:** AWS Secrets Manager holds the origin-verify value, the OAuth client secret (v2) and the fallback Places key, with rotation. Lambdas read them through the Powertools Parameters cache.
- **Async work (v2):**
  - EventBridge Scheduler runs the daily reconcile
  - an SQS queue with a DLQ feeds the `bp-sync` Lambda, with limited concurrency to respect the Business Profile API quota
- **Cost and safety:**
  - reserved concurrency on `public-api`
  - AWS Budgets alerts
  - a CloudWatch alarm on Places call count against the daily cap, plus alarms on 5xx and Google error rate
- **Infrastructure code and CI/CD:**
  - AWS CDK v2 (TypeScript) with **cdk-nag** (AwsSolutions pack) running at synth, with justified suppressions only
  - GitHub Actions deploys with **OIDC** role assumption, restricted to this repo and protected branches, so no AWS keys are stored in GitHub
  - cost-allocation tags on every resource (`app=gbp-reviews`, `env`)

## Security and privacy

- **Public keys** are identifiers, not secrets. They only give read access to one business's public reviews.
- **Internal API keys** are per consumer, hashed at rest, and can be rotated. The billing website's key may only `PATCH` plan and status (scope check).
- **Suspending or deleting** a business stops serving immediately.
- **Personal data:** no visitor data is stored. Reviewer names and photos are passed through from Google and never stored in v1. In v2 they are stored for at most 30 days.

## Testing

- **Unit tests:** Places → normalized mapping (missing fields, zero reviews, non-English text), quota counting and limits, plan config loading, scope checks.
- **Handler tests** with Google mocked, including Google errors and quota exhaustion (graceful `status` responses).
- **Live check:** the O'Media Lab listing as the first business in `dev`.
- **Contract test:** a JSON Schema for the normalized response, published in the repo for the profile app to use.

## Phasing

- **v1 (now):**
  - registry
  - plans and quotas
  - place search
  - live Places reviews
  - review link
  - internal and public APIs
  - CDK stack, monitoring
- **v1.1:** engagement analytics (events endpoint, owner stats, Firehose → S3 → Athena, traffic source and Google Ads attribution). See the v1.1 section.
- **v2 (after Google approval):**
  - Business Profile OAuth connect
  - token storage
  - review sync with ≤30-day TTL
  - `source: business-profile`

### v2 prerequisites and approach

- **OAuth consent screen must be "In production" and verified** (`business.manage` is a sensitive scope). In "Testing" mode, Google expires refresh tokens after 7 days and caps the app at 100 users. Start verification as soon as API access is granted: it needs a privacy policy, a homepage, scope justification and a demo video.
- **Event-driven sync instead of polling everything.**
  - Subscribe each connected account to the My Business Notifications API (v1). It publishes `NEW_REVIEW` and `UPDATED_REVIEW` events to a Google Cloud Pub/Sub topic in project `omedia-lab-saas`.
  - A push subscription calls an authenticated endpoint on this service, which queues the change in SQS.
  - A light daily reconcile per business still runs, to catch deletions and keep every stored item younger than 30 days.
  - This stays well inside the default Business Profile API quota (about 300 QPM) as businesses grow.
- **Token handling:** request only `business.manage`. Treat `invalid_grant` as revoked: mark the business disconnected, fall back to Places, and tell the consumer through `GET /v1/businesses/{id}`.

## Compliance checklist (re-checked 2026-12-03)

| Rule | Where it's handled |
|---|---|
| Places: store only `place_id`; latitude and longitude at most 30 days (we store neither) | Live fetch, `no-store`, CloudFront caching disabled, no review text in logs |
| Places: author attribution, link to Google Maps, Google Maps logo or text, ordering note | Response carries `author.*`, `reviewUrl`, `mapsUrl`, `attribution`. The contract docs make showing them **mandatory** for every consumer |
| Places: place IDs can change | If Google returns a different `id` or `NOT_FOUND`, update the stored `placeId` or flag the business for re-link |
| Business Profile: ≤30-day storage, no aggregation or alteration | 27-day TTL plus read filter. Reviews are passed through unedited. No cross-business aggregates |
| Business Profile: owner authorization | Per-business OAuth by the owner. Delete tokens and data on disconnect or `DELETE` |
| Google: no review gating or incentives | This service offers no rating filter and no way to request reviews conditionally. The review link is the same for everyone |
| NZ Fair Trading Act: no suppressing negative reviews | No `minRating`. All returned reviews passed through |
| NZ Privacy Act 2020 (incl. IPP3A) | No visitor data stored. Reviewer data not stored (v1) or ≤30 days (v2). No personal data in logs. Deletion endpoint |
| Displaying owners' reviews on their own pages through Business Profile | Matches the use case declared in our API access application. Re-check against Google's policy page when approval arrives |

## Decisions from the builder review (author's calls, open to correction)

1. **Who sets the plan:**
   - The billing website is the only source of truth for paid plans.
   - The profile app can create businesses only on `free`. Only a key with the `billing` scope can set `pro`, `growth` or `agency`.
2. **Identity and lookup:**
   - `externalId` identifies one business (one profile page), not a person's account. It is unique per consumer.
   - New endpoint `GET /v1/businesses?externalId=` lets the billing website find our `businessId`. The billing website stores `externalId` (for example in Stripe metadata).
   - `POST /v1/businesses` is idempotent on (consumer, `externalId`): a retry returns the existing business.
   - The same `placeId` may be registered by more than one business, because it's public data. It is logged so duplicates can be reviewed.
3. **Agency:** in this service it's just a plan value on each business. Grouping several businesses under one subscription lives on the billing website, which `PATCH`es each business. There's no accounts table here.
4. **Quota abuse and counting:**
   - AWS WAF rate-based rule per IP on the public routes (e.g. 100 requests per 5 minutes; exact value left to the builder).
   - Optional `allowedOrigins` list per business. When set, public requests from other origins are refused and don't count.
   - The profile page renders server-side through the internal endpoint, so one page view counts once. The public endpoint is for the widget and client-side use.
   - Responses of `quota_exceeded`, `unavailable` or `suspended` do not count.
5. **Status responses:**
   - Unknown public key: 404.
   - Suspended business: 200 with `status: "suspended"`, `reviews: []`, `reviewLink` kept, so the page still works.
   - Deleted business: 404.
   - The `status` enum is `ok | quota_exceeded | unavailable | suspended`.
   - Public keys can be rotated with `POST /v1/businesses/{businessId}/rotate-public-key`. The old key stops working immediately.
6. **v2 behaviour:**
   - A business with Business Profile connected reads from the synced store.
   - If the token is revoked or the first sync hasn't finished, it falls back to live Places (5 reviews) and reports `source: "places"`.
   - `connect-url` takes a `returnUrl`, which must match the consumer's allow-listed URLs. The OAuth callback redirects there with `?status=connected|failed`.
   - Fields added in v1 to avoid a migration: `businesses.allowedOrigins`, `businesses.sourcePreference` (default `auto`), `consumers.returnUrls`.

## v1.1: Engagement analytics

**Why:**
- Owners need proof the page or widget works ("230 views, 41 tapped Book, 12 clicked Leave a review"), including how their Google Ads traffic performs.
- O'Media Lab needs product data, for example which themes and layouts convert best.

The approach is privacy-first and cookieless, built into this service. It adds no third-party analytics to clients' pages.

### Collection

- **Endpoint:** `POST /v1/public/{publicKey}/events`
  - same CloudFront, WAF, `x-origin-verify` and `allowedOrigins` rules as the public reviews route
  - not counted against Places quota
  - returns 204
  - clients send it with `navigator.sendBeacon`, batched per page
- **Body:** `{ "events": [ { "type", "ts", "surface", "theme", "layout", "ctaType"?, "ref"?, "utm"?: { "source", "medium", "campaign" }, "gclid"?: boolean } ] }`
  - at most 20 events and 8 KB per request
  - `ts` within ±24 hours of server time
  - unknown fields are rejected
- **`surface`:** `profile` or `widget`.
- **`type`:**
  - `widget_loaded`
  - `reviews_visible`
  - `review_expanded`
  - `review_link_clicked`
  - `write_review_clicked`
  - `carousel_navigated`
  - `cta_clicked`, with `ctaType` one of `call`, `text`, `whatsapp`, `book`, `directions`, `form_submit` or `link`
- **Server enrichment:**
  - `businessId` and `plan`
  - `country` and `region` from the `CloudFront-Viewer-Country` and `CloudFront-Viewer-Country-Region` headers
  - `device` (`mobile`/`tablet`/`desktop`) from the `CloudFront-Is-*-Viewer` headers
  - `refDomain` (domain only, never the full URL)
  - `source` classification (below)
  - `visitorHash`
- **`visitorHash`** = SHA-256(`ip` + `user-agent` + `businessId` + daily salt), truncated to 16 hex chars.
  - The client IP comes from `CloudFront-Viewer-Address`.
  - The daily salt is random, stored in DynamoDB with a 48-hour TTL, so hashes can't be recomputed after it's gone.
  - IP and user agent are never stored. This is the same approach as Plausible and Fathom.
- **Bot filtering:** WAF managed rules at the edge, plus a user-agent bot pattern check in the handler. Bot events are dropped silently, still with a 204.

### Traffic source classification (for owners' Google Ads tracking)

| `source` | Rule (first match wins) |
|---|---|
| `google_ads` | `gclid` is true, or `utm_source=google` with `utm_medium` in `cpc`, `ppc`, `paid` |
| `paid_social` | `utm_medium` in `paid_social`, `paidsocial`, `cpm` |
| `social` | `utm_source` or `refDomain` is Instagram, Facebook, TikTok, LinkedIn, X, Threads or Pinterest |
| `search` | `refDomain` is a Google, Bing, DuckDuckGo or Yahoo search domain |
| `email` | `utm_medium=email` |
| `referral` | Any other `refDomain` |
| `direct` | None of the above |

- **gclid storage:** v1.1 stores only whether a `gclid` was present, not the id itself.
- **Sending conversions back to Google Ads:** sending leads with their `gclid` to the owner's Google Ads account (offline conversions / enhanced conversions for leads) is a later feature. It needs owner Google Ads OAuth, a developer token and a privacy notice.
- **Loading the owner's own Google tag:** loading the owner's Google Ads or GA4 tag with Consent Mode v2 belongs to the profile page repo, not this one.
- **Website widget:** it also does `dataLayer.push({ event: 'omedia_<type>', … })` so owners' Google Tag Manager can use widget clicks as conversions. The contract is documented in `docs/consumers.md`.

### Storage and analysis

1. **Owner stats (DynamoDB `stats`):**
   - one item per `businessId#YYYY-MM-DD`
   - counters `{type}` and `{type}#{source}` (with `cta_clicked#{ctaType}`)
   - each batch is aggregated in memory and written as **one** `UpdateItem` with `ADD`
   - TTL 25 months
   - read through internal `GET /v1/businesses/{businessId}/stats?from=YYYY-MM-DD&to=YYYY-MM-DD`, at most 92 days per request, scope `businesses:read`
2. **Product analytics (S3 via Firehose):**
   - Lambda sends enriched events with `PutRecordBatch` to an Amazon Data Firehose stream
   - the stream converts to Parquet using an AWS Glue table schema and writes to S3 under `events/year=!{timestamp:yyyy}/month=!{timestamp:MM}/day=!{timestamp:dd}/`, with a 5-minute or 64 MB buffer
   - the Glue table uses **partition projection**, so no crawlers are needed
   - an Athena workgroup has a 1 GB per-query scan limit, with saved queries for: conversion by theme and layout, `write_review_clicked` rate by business category, CTA mix by source, and Google Ads visits → CTA conversion
   - unique visitors are counted in Athena only (`count(distinct visitorHash)` per day)
3. **Retention:** S3 lifecycle deletes raw events after 13 months, and stats expire after 25 months. The bucket is encrypted (SSE-S3), blocks public access, and enforces TLS.

### Privacy and policy

- No cookies, no local storage, no IP or full user agent stored, no review text or reviewer names (Places terms).
- Measurement is aggregate only. Events are never linked to a person or to a specific Google review, so there's no drift towards the incentive tracking Google bans.
- Owners' privacy notices should mention anonymous usage statistics. A template line goes in `docs/consumers.md`.
- **Later, when Business Profile is connected (v2):** `NEW_REVIEW` notifications allow an aggregate "write-review clicks → new reviews this month" figure per business.

### Cost (rough, USD per month, Sydney list prices; verify in the AWS Pricing Calculator)

| Scale | Events/month | Estimate |
|---|---|---|
| 50 businesses × 1k views | 150k | under $1 |
| 500 × 2k | 3M | about $10 |
| 5,000 × 2k | 30M | about $90 (about $50 with larger batches or hourly stats roll-ups) |

That works out to about 1–2 US cents per business per month. Dashboards: owner stats show in the profile app, and internal analysis uses Athena with either QuickSight (about $24 per author per month) or a free Grafana or Metabase.

## Open items for Omid

1. **Places per-call price and whether short HTTP caching is allowed.** These set the real quota numbers for the free tier.
2. **Domain** for the API (e.g. `reviews-api.omedia.co.nz`).
3. **How the billing website talks to this service:** the plan is a direct `PATCH` call with its own API key. Confirm the website can make server-side calls, or we add a signed webhook endpoint instead.

## Left to the builder

File layout, naming, logging format, exact throttling values, admin script for creating consumer keys, and the CDK construct structure.
