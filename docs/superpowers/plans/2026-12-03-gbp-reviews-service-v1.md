# GBP Reviews Service v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A multi-tenant AWS service that registers businesses by Google `place_id`, serves their Google reviews live from Places API (New) in one normalized JSON shape, and enforces per-plan quotas and a global spend cap.

**Architecture:**
- TypeScript Lambdas behind an API Gateway HTTP API. Internal routes use a hashed-API-key Lambda authorizer. Public routes are reached only through CloudFront (caching disabled) with AWS WAF.
- DynamoDB holds the registry, consumers and usage counters. Places content is never stored.
- Google is called with short-lived tokens via Workload Identity Federation, or a restricted API key as fallback.

**Tech Stack:**
- Node.js 24 (`nodejs24.x`, arm64), TypeScript, ES modules
- Vitest; zod (validation); ajv (JSON Schema contract test)
- AWS SDK v3 (`@aws-sdk/lib-dynamodb`, `aws-sdk-client-mock`); Powertools for AWS Lambda (TypeScript) v2
- `google-auth-library`
- AWS CDK v2 with `cdk-nag`
- GitHub Actions with OIDC

**Spec:** `docs/superpowers/specs/2026-12-03-gbp-reviews-service-design.md`

## Global Constraints

- Runtime `nodejs24.x`, architecture `arm64`, async handlers only (no callbacks).
- Region `ap-southeast-2`. CloudFront certificate and CloudFront-scoped WAF in `us-east-1`.
- **Never persist or log Places content.** That means review text, reviewer names or photos, business name or address. Only `placeId` is stored.
- Public reviews responses carry `Cache-Control: no-store`. CloudFront uses the managed `CachingDisabled` policy.
- No rating filter anywhere: no `minRating` parameter, and all reviews Google returns are passed through unedited.
- Reviews response `status` enum is exactly `ok | quota_exceeded | unavailable | suspended`. Non-`ok` responses are HTTP 200 with `reviews: []` and `reviewLink` present, except unknown or deleted public keys, which return 404.
- Non-`ok` reviews responses do not count against quota.
- Errors use the shape `{ "error": { "code": string, "message": string } }`.
- Places Details field mask: `id,displayName,rating,userRatingCount,reviews,googleMapsUri`.
- Review link: `https://search.google.com/local/writereview?placeid={placeId}`.
- `attribution` = `{ "provider": "Google", "ordering": "Most relevant reviews, as provided by Google" }` for `source: "places"`.
- Plans come from `config/plans.json`:

| Plan | Places max reviews | Business Profile max reviews | Monthly Places calls |
|---|---|---|---|
| free | 5 | 50 | 200 |
| pro | 5 | 50 | 3000 |
| growth | 5 | 200 | 10000 |
| agency | same as growth | same as growth | same as growth |

- Only keys with the `businesses:billing` or `admin` scope may set a plan other than `free`.
- Internal API keys are stored as SHA-256 hex hashes only.
- Reserved v2 fields exist from v1: `businesses.allowedOrigins` (string[], optional), `businesses.sourcePreference` (default `"auto"`), `consumers.returnUrls` (string[]).
- `cdk-nag` AwsSolutions checks pass at synth, with written justification for any suppression.

## Review Focus

1. **Two requests racing at the quota boundary:** the count never exceeds the plan limit, and the loser gets `quota_exceeded` with no Google call. Covered in Task 4.
2. **Google reviews with missing fields** (no text, no photo, no author URI, rating only): normalize to `""` or `null`, and never crash. Covered in Task 2.
3. **The place is gone or has moved** (Google returns `NOT_FOUND`, or a different `id`): respond `unavailable` and flag the business (NOT_FOUND), or update the stored `placeId` (id changed). Covered in Task 5.
4. **The profile app retries `POST` for an `externalId` that billing has since upgraded:** it returns the existing business, and the plan is not reset to `free`. Covered in Task 6.
5. **A request hits the HTTP API directly** (bypassing CloudFront and WAF), or comes from an origin not in `allowedOrigins`: 403, not counted, no Google call. Covered in Task 7.

---

## File Structure

```
package.json, tsconfig.json, vitest.config.ts, eslint.config.js, .nvmrc (24)
config/plans.json                    plan limits (data, not code)
schema/reviews-response.schema.json  public contract for consumers
openapi/openapi.yaml                 API contract (source of truth)
src/domain/types.ts                  shared types
src/domain/plans.ts                  plan loading and lookup
src/domain/normalize.ts              Places → NormalizedReviews
src/domain/reviewLink.ts             write-review URL
src/domain/ids.ts                    id and key generation, hashing
src/google/token.ts                  Google auth (WIF or API key)
src/google/places.ts                 Places Details and Text Search client
src/data/client.ts                   DynamoDB document client
src/data/businesses.ts               business registry repository
src/data/consumers.ts                consumer (API key) repository
src/data/usage.ts                    per-business and global sharded counters
src/services/reviews.ts              quota + cap + fetch + normalize orchestration
src/http/response.ts                 json(), error(), status helpers
src/http/validation.ts               zod schemas for inputs
src/handlers/authorizer.ts           HTTP API Lambda authorizer
src/handlers/internalApi.ts          internal routes
src/handlers/publicApi.ts            public routes
scripts/create-consumer.ts           admin: mint a consumer API key
infra/bin/app.ts                     CDK app (EdgeStack us-east-1 + ServiceStack ap-southeast-2)
infra/lib/edge-stack.ts              ACM cert + CloudFront-scoped WAF web ACL
infra/lib/service-stack.ts           tables, secrets, lambdas, HTTP API, CloudFront, alarms
infra/config/{dev,prod}.json         per-env settings
docs/runbooks/google-cloud-setup.md  GCP projects, WIF, quotas, budgets (manual steps)
docs/consumers.md                    integration guide (attribution, lazy loading)
.github/workflows/ci.yml, deploy.yml
tests/** mirrors src/** and infra/**
```

---

### Task 1: Project scaffold, domain types and plans

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.js`, `.nvmrc`, `.gitignore`, `config/plans.json`, `src/domain/types.ts`, `src/domain/plans.ts`, `src/domain/ids.ts`, `.github/workflows/ci.yml`
- Test: `tests/domain/plans.test.ts`, `tests/domain/ids.test.ts`

**Interfaces:**
- Produces:
  - `type PlanName = 'free'|'pro'|'growth'|'agency'`
  - `type ReviewStatus = 'ok'|'quota_exceeded'|'unavailable'|'suspended'`
  - `interface Plan { name: PlanName; placesMaxReviews: number; bpMaxReviews: number; monthlyPlacesCalls: number }`
  - `getPlan(name: string): Plan` (throws `UnknownPlanError`)
  - `isPlanName(x: unknown): x is PlanName`
  - `interface Business { businessId; publicKey; consumerId; externalId; placeId; plan: PlanName; status: 'active'|'suspended'|'needs_relink'; allowedOrigins?: string[]; sourcePreference: 'auto'; createdAt; updatedAt }`
  - `interface NormalizedReviews { status: ReviewStatus; source: 'places'; business: {name; rating: number|null; ratingCount: number; mapsUrl} | null; reviews: NormalizedReview[]; attribution: {provider:'Google'; ordering: string}; reviewLink: string; fetchedAt: string }`
  - `interface NormalizedReview { id; author: {name; photoUrl: string|null; profileUrl: string|null}; rating; text; originalText; language: string|null; publishedAt: string|null; relativeTime: string|null; reviewUrl: string|null; flagUrl: string|null }`
  - `newBusinessId(): string` (`biz_` + ULID)
  - `newPublicKey(): string` (`pk_` + 24 base62 chars)
  - `newApiKey(): string` (`sk_` + 32 base62 chars, using `crypto.randomBytes`)
  - `hashKey(key: string): string` (SHA-256 hex)

- [ ] **Step 1: Write failing tests.**
  - `getPlan('free')` returns `{placesMaxReviews:5,bpMaxReviews:50,monthlyPlacesCalls:200}`, and the same for pro, growth and agency using the Global Constraints values.
  - `getPlan('gold')` throws `UnknownPlanError`.
  - `newPublicKey()` matches `/^pk_[A-Za-z0-9]{24}$/`.
  - `newApiKey()` matches `/^sk_[A-Za-z0-9]{32}$/`, and two calls differ.
  - `hashKey('abc')` equals `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`.
- [ ] **Step 2:** Run `npx vitest run tests/domain`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Create the scaffold.
  - **package.json:** `"type":"module"`, `"engines":{"node":">=24"}`, and scripts `test`, `lint` and `typecheck` (`tsc --noEmit`).
  - **tsconfig:** `module`/`moduleResolution` `NodeNext`, `strict`.
  - **Code:** implement `plans.ts` (import JSON with `with { type: 'json' }`), `ids.ts` and `types.ts`.
  - **CI:** `ci.yml` runs `npm ci`, `lint`, `typecheck` and `test` on Node 24 for push and PR.
- [ ] **Step 4:** Run `npm test && npm run typecheck`. Expected: PASS, 0 type errors.
- [ ] **Step 5:** Commit: `feat: scaffold project with domain types and plan config`.

### Task 2: Normalizer, review link and response contract

**Files:**
- Create: `src/domain/normalize.ts`, `src/domain/reviewLink.ts`, `schema/reviews-response.schema.json`
- Test: `tests/domain/normalize.test.ts`, `tests/fixtures/places-details.json` (realistic Places (New) response with 3 reviews, one non-English, one missing `text` and `authorAttribution.photoUri`)

**Interfaces:**
- Consumes: types from Task 1.
- Produces:
  - `reviewLink(placeId: string): string`
  - `placesToNormalized(details: PlacesDetails, placeId: string, now: Date): NormalizedReviews` (status `ok`)
  - `emptyResponse(status: Exclude<ReviewStatus,'ok'>, placeId: string, now: Date): NormalizedReviews`
  - `type PlacesDetails`: the subset of the Places (New) Place type used by the field mask

- [ ] **Step 1: Write failing tests.**
  - The fixture maps to 3 reviews, in the same order as given.
  - `author.name` comes from `authorAttribution.displayName`, `photoUrl` from `photoUri`, and `profileUrl` from `uri`.
  - `text` comes from `text.text`, `originalText` from `originalText.text`, `language` from `originalText.languageCode`, `publishedAt` from `publishTime`, `relativeTime` from `relativePublishTimeDescription`, `reviewUrl` from `googleMapsUri`, and `flagUrl` from `flagContentUri`.
  - A review missing text gives `text: ""`, and one missing a photo gives `photoUrl: null`.
  - `business` is `{name: displayName.text, rating, ratingCount: userRatingCount ?? 0, mapsUrl: googleMapsUri}`.
  - Zero reviews gives `reviews: []` with status `ok`.
  - `reviewLink('ChIJ123')` equals `https://search.google.com/local/writereview?placeid=ChIJ123`.
  - `attribution` equals the Global Constraints value.
  - `emptyResponse('quota_exceeded', …)` has `business: null`, `reviews: []` and `reviewLink` set.
  - Both outputs validate against `schema/reviews-response.schema.json` with ajv (draft 2020-12).
- [ ] **Step 2:** Run `npx vitest run tests/domain/normalize.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the functions and write the JSON Schema. `status` is an enum of the four values, `source` is const `places`, and no extra properties are allowed on review objects.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: normalize Places reviews and publish response schema`.

### Task 3: Google auth and Places client

**Files:**
- Create: `src/google/token.ts`, `src/google/places.ts`
- Test: `tests/google/places.test.ts`, `tests/google/token.test.ts`

**Interfaces:**
- Consumes: `PlacesDetails` (Task 2).
- Produces:
  - `type GoogleAuthConfig = { mode: 'wif'; credentialConfig: object; quotaProject: string } | { mode: 'apiKey'; apiKey: string }`
  - `getAuthHeaders(cfg: GoogleAuthConfig): Promise<Record<string,string>>`
    - `wif`: `{Authorization: 'Bearer …', 'X-Goog-User-Project': quotaProject}`, from `ExternalAccountClient.fromJSON(credentialConfig)` with `cloud-platform` scope. The token is cached in memory until 5 minutes before expiry.
    - `apiKey`: `{'X-Goog-Api-Key': apiKey}`.
  - `class PlacesClient { constructor(auth: GoogleAuthConfig, fetchFn = fetch) }`, with methods:
    - `getDetails(placeId: string): Promise<PlacesDetails>` sends `GET https://places.googleapis.com/v1/places/{placeId}` with `X-Goog-FieldMask` exactly as in Global Constraints
    - `searchText(query: string, near?: string): Promise<PlaceCandidate[]>` sends `POST https://places.googleapis.com/v1/places:searchText` with field mask `places.id,places.displayName,places.formattedAddress`, `regionCode: 'NZ'`, and `textQuery` = `query`, plus `" near {near}"` when given
  - Errors: `PlaceNotFoundError` (HTTP 404, or `NOT_FOUND` status) and `GoogleUnavailableError` (other non-2xx after retry).
  - `type PlaceCandidate = { placeId: string; name: string; address: string }`

- [ ] **Step 1: Write failing tests.** Inject a fake `fetchFn` and `vi.useFakeTimers()`.
  - The request URL, method, field-mask header and auth headers are exactly as specified.
  - On a 429, it retries once after a jittered delay of 100–500 ms, then succeeds.
  - On two 503s, it throws `GoogleUnavailableError`.
  - On 404, it throws `PlaceNotFoundError` and does not retry.
  - `searchText` maps `places[].id/displayName.text/formattedAddress` to candidates.
  - In `wif` mode, the token is fetched once for two calls within its lifetime and refetched after expiry minus 5 minutes. Mock `ExternalAccountClient`.
- [ ] **Step 2:** Run `npx vitest run tests/google`. Expected: FAIL.
- [ ] **Step 3:** Implement. Use `AbortSignal.timeout(3000)` per attempt.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add Places API client with WIF and API key auth`.

### Task 4: Data layer (registry, consumers, usage counters)

**Files:**
- Create: `src/data/client.ts`, `src/data/businesses.ts`, `src/data/consumers.ts`, `src/data/usage.ts`
- Test: `tests/data/businesses.test.ts`, `tests/data/consumers.test.ts`, `tests/data/usage.test.ts` (use `aws-sdk-client-mock` on `DynamoDBDocumentClient`)

**Interfaces:**
- Consumes: types and ids (Task 1).
- Table names come from env vars `BUSINESSES_TABLE`, `CONSUMERS_TABLE` and `USAGE_TABLE`.
- Produces `businesses.ts`:
  - `createBusiness(input: {consumerId; externalId; placeId; plan}): Promise<{business: Business; created: boolean}>`
    - Idempotent on (consumerId, externalId). It uses a `TransactWriteItems` that puts the business plus a uniqueness item `pk = "ext#{consumerId}#{externalId}"`, conditional on not existing.
    - On conflict, it returns the existing business with `created:false` and an unchanged plan.
  - `getBusiness(id)`, `getByPublicKey(pk)` (GSI `publicKey-index`) and `getByExternalId(consumerId, externalId)`: each returns `Promise<Business|null>`.
  - `updateBusiness(id, patch: Partial<Pick<Business,'plan'|'status'|'placeId'|'allowedOrigins'>>): Promise<Business>`
  - `deleteBusiness(id): Promise<void>` (deletes the uniqueness item too)
  - `rotatePublicKey(id): Promise<string>`
- Produces `consumers.ts`:
  - `type Scope = 'businesses:create'|'businesses:read'|'businesses:billing'|'places:search'|'admin'`
  - `getConsumerByKeyHash(hash): Promise<{consumerId; name; scopes: Scope[]; returnUrls: string[]}|null>`
  - `putConsumer(...)`
- Produces `usage.ts`:
  - `tryConsumeBusinessCall(businessId: string, limit: number, month: string): Promise<boolean>`
    - `UpdateItem` on `pk = "{businessId}#{YYYY-MM}"` with `ADD #c :one`
    - `ConditionExpression: attribute_not_exists(#c) OR #c < :limit`
    - sets `expiresAt` = now + 13 months
    - `ConditionalCheckFailedException` → `false`
  - `refundBusinessCall(businessId, month): Promise<void>` (`ADD #c :minusOne`)
- `getBusinessUsage(businessId, month): Promise<number>` (0 when missing)
- `tryConsumeSearch(consumerId: string, limit: number, day: string): Promise<boolean>`: same conditional `ADD` on `pk = "search#{consumerId}#{YYYY-MM-DD}"`, TTL 2 days
  - `incrementGlobal(day: string): Promise<void>`: `ADD` on a random shard `global#{YYYY-MM-DD}#{0..9}`
  - `getGlobalCount(day: string): Promise<number>`: `BatchGetItem` of the 10 shards, summed. The result is cached in module memory for 30 seconds.

- [ ] **Step 1: Write failing tests.**
  - `createBusiness` sends a `TransactWriteCommand` with two puts and `attribute_not_exists(pk)` conditions.
  - On `TransactionCanceledException`, it reads and returns the existing business with `created:false` (**Review Focus 4**).
  - `tryConsumeBusinessCall` sends the exact condition expression and returns `false` on `ConditionalCheckFailedException` (**Review Focus 1**: limit never exceeded, enforced by the condition).
  - `incrementGlobal` key matches `/^global#2026-12-03#[0-9]$/`.
  - `getGlobalCount` sums 10 shards and doesn't call DynamoDB again within 30 seconds.
  - `getConsumerByKeyHash` returns null for an unknown hash.
- [ ] **Step 2:** Run `npx vitest run tests/data`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add DynamoDB repositories and usage counters`.

### Task 5: Reviews service

**Files:**
- Create: `src/services/reviews.ts`
- Test: `tests/services/reviews.test.ts` (fake repos, counters and PlacesClient)

**Interfaces:**
- Consumes: Tasks 2–4.
- Uniqueness on (consumer, externalId) comes from the Task 4 transaction, which stands in for the Powertools Idempotency utility mentioned in the spec.
- Produces `getReviewsForBusiness(b: Business, deps: ReviewsDeps, now = new Date()): Promise<NormalizedReviews>`, where `ReviewsDeps = { places: Pick<PlacesClient,'getDetails'>; usage: typeof import('../data/usage'); businesses: Pick<…,'updateBusiness'>; dailyPlacesCap: number; metrics?: Metrics }`.
- **Order of checks:**
  1. `b.status === 'suspended'` → `emptyResponse('suspended')`.
  2. `b.status === 'needs_relink'` → `unavailable`.
  3. `getGlobalCount(today) >= dailyPlacesCap` → `unavailable` (emit metric `GlobalCapReached`).
  4. `tryConsumeBusinessCall(id, plan.monthlyPlacesCalls, month)` is false → `quota_exceeded`.
  5. `getDetails`, then `incrementGlobal` (fire-and-await).
  6. On `PlaceNotFoundError`: `refundBusinessCall`, `updateBusiness(id,{status:'needs_relink'})`, return `unavailable`.
  7. On `GoogleUnavailableError`: refund, return `unavailable`.
  8. If `details.id !== b.placeId`: `updateBusiness(id,{placeId: details.id})` (Google place IDs can change).
  9. Return `placesToNormalized` with reviews sliced to `plan.placesMaxReviews`.
- Month and day are computed in UTC.

- [ ] **Step 1: Write failing tests**, one per numbered branch above. The tests assert:
  - the returned `status`
  - whether `getDetails` was called
  - that refund is called exactly once on Google failure
  - that no counter is touched for `suspended`
  - the placeId update when the id changed
  - `needs_relink` on NOT_FOUND (**Review Focus 3**)
- [ ] **Step 2:** Run `npx vitest run tests/services`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add reviews service with quota, cap and graceful statuses`.

### Task 6: Authorizer, internal API and OpenAPI contract

**Files:**
- Create: `src/http/response.ts`, `src/http/validation.ts`, `src/handlers/authorizer.ts`, `src/handlers/internalApi.ts`, `openapi/openapi.yaml`, `scripts/create-consumer.ts`
- Test: `tests/handlers/authorizer.test.ts`, `tests/handlers/internalApi.test.ts`, `tests/openapi.test.ts`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces:
  - `authorizer.handler(event: APIGatewayRequestAuthorizerEventV2)`. Simple response `{isAuthorized, context:{consumerId, scopes: scopes.join(' ')}}`. It hashes the `x-api-key` header and looks it up.
  - `internalApi.handler(event: APIGatewayProxyEventV2WithLambdaAuthorizer<…>)`. Routes, required scopes and behaviour:

| Route | Scope | Behaviour |
|---|---|---|
| `GET /v1/places/search?q=&near=` | `places:search` | `q` 2–120 chars. `tryConsumeSearch(consumerId, SEARCH_DAILY_LIMIT, today)` (env, default 500) is false → 429 `search_limit`. Otherwise call Google, then `incrementGlobal` |
| `POST /v1/businesses` `{placeId, externalId, plan?}` | `businesses:create` | Plan defaults to `free`. A non-free plan without `businesses:billing`/`admin` → 403 `plan_forbidden`. 201 if created, 200 if existing |
| `GET /v1/businesses?externalId=` | `businesses:read` | Lookup within the caller's consumerId |
| `GET /v1/businesses/{id}` | `businesses:read` | Includes `usage: {month, placesCalls, limit}` |
| `PATCH /v1/businesses/{id}` `{plan?, status?, placeId?, allowedOrigins?}` | `plan`/`status` need `businesses:billing` or `admin`; others need `businesses:create` | |
| `DELETE /v1/businesses/{id}` | `admin` | |
| `POST /v1/businesses/{id}/rotate-public-key` | `businesses:create` | |
| `GET /v1/businesses/{id}/reviews` | `businesses:read` | Calls `getReviewsForBusiness` |

  - A consumer may only touch businesses with its own `consumerId`, unless it has `admin`. Otherwise it gets 404.
  - Validation: `placeId` matches `/^[A-Za-z0-9_-]{10,300}$/`, `externalId` is 1–128 chars, and `allowedOrigins` are `https://` origins (max 10).
  - `scripts/create-consumer.ts --name --scopes` prints the plaintext key once and stores only its hash.

- [ ] **Step 1: Write failing tests.**
  - The authorizer denies a missing or unknown key and allows a known one, with scopes in the context.
  - Each route: success path, wrong scope → 403 `forbidden`, other consumer's business → 404, validation failure → 400 `invalid_request`, error body shape.
  - The profile-app key posting `plan:'pro'` → 403 `plan_forbidden`.
  - Search over the daily limit → 429 `search_limit`, and Google is not called.
  - A repeated `POST` with the same externalId after a billing `PATCH` to `pro` returns 200 with plan `pro` (**Review Focus 4**).
  - `openapi.test.ts` parses `openapi.yaml` and asserts that every route in the router table exists in `paths`, and vice versa.
- [ ] **Step 2:** Run `npx vitest run tests/handlers tests/openapi.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement with Powertools Logger (no review content in logs) and Metrics. The router is a plain `method + path pattern` table; there's no framework.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add internal API, authorizer and OpenAPI contract`.

### Task 7: Public API and consumer guide

**Files:**
- Create: `src/handlers/publicApi.ts`, `docs/consumers.md`
- Test: `tests/handlers/publicApi.test.ts`

**Interfaces:**
- Consumes: Tasks 4, 5; `response.ts` (Task 6).
- Produces `publicApi.handler(event: APIGatewayProxyEventV2)`.
- **Routes:**
  - `GET /v1/public/{publicKey}/reviews`
  - `GET /v1/public/{publicKey}/review-link` returns `{url}`. It makes no Google call and isn't counted.
- **Origin check:** the handler first compares the `x-origin-verify` header to the secret (env `ORIGIN_VERIFY_SECRET_ARN`, read via Powertools Parameters, cached 5 minutes) with `crypto.timingSafeEqual`. A mismatch returns 403 `forbidden`.
- **Status codes:** unknown or deleted key → 404 `not_found`. If the business has `allowedOrigins` and the request `Origin` isn't in it → 403 `origin_not_allowed`.
- **Headers:** `Cache-Control: no-store`, `Access-Control-Allow-Origin: *` (or the matched origin when `allowedOrigins` is set, plus `Vary: Origin`).
- **`docs/consumers.md` states as mandatory:**
  - show author name and photo with profile link, the "Read on Google" `reviewUrl`, the Google Maps attribution, and the `attribution.ordering` note
  - never filter by rating
  - load reviews lazily (when the section scrolls into view)
  - handle every `status` value
  - the profile app server-renders through the internal endpoint

- [ ] **Step 1: Write failing tests.**
  - Missing or wrong `x-origin-verify` → 403, and neither the reviews service nor the usage counters are called (**Review Focus 5**).
  - Disallowed Origin → 403, not counted (**Review Focus 5**).
  - Unknown key → 404.
  - A suspended business → 200 with `status:'suspended'`.
  - `ok` response headers include `no-store`.
  - `review-link` returns the URL without calling the reviews service.
- [ ] **Step 2:** Run `npx vitest run tests/handlers/publicApi.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the handler and write `docs/consumers.md`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add public reviews API and consumer integration guide`.

### Task 8: Infrastructure (CDK)

**Files:**
- Create: `infra/bin/app.ts`, `infra/lib/edge-stack.ts`, `infra/lib/service-stack.ts`, `infra/config/dev.json`, `infra/config/prod.json`, `cdk.json`
- Test: `tests/infra/service-stack.test.ts`, `tests/infra/edge-stack.test.ts`

**Interfaces:**
- Consumes: handler entry points from Tasks 6–7.
- Env config shape: `{ account; domainName; hostedZoneName; dailyPlacesCap; googleAuthMode: 'wif'|'apiKey'; gcpQuotaProject; wifCredentialConfig?: object; publicApiReservedConcurrency; wafRateLimitPer5Min }`. Dev starts with `googleAuthMode: 'apiKey'`. Prod's final value is decided in Task 9.

**EdgeStack (us-east-1):**
- ACM certificate for `domainName`, DNS-validated.
- `CfnWebACL` with scope CLOUDFRONT and these rules: rate-based by IP (`wafRateLimitPer5Min`, default 100), `AWSManagedRulesCommonRuleSet`, `AWSManagedRulesKnownBadInputsRuleSet`, `AWSManagedRulesAmazonIpReputationList`.
- Uses `crossRegionReferences: true`.

**ServiceStack (ap-southeast-2):**
- **DynamoDB tables:**
  - `businesses`, with GSIs `publicKey-index` and `externalId-index`
  - `consumers`
  - `usage`, with TTL `expiresAt`
  - all on-demand; PITR and deletion protection on `businesses` and `consumers`
- **Secrets Manager:** `origin-verify`, a generated 48-character secret with rotation every 30 days. `places-api-key` only when the mode is `apiKey`.
- **Lambdas:** three `NodejsFunction`s (authorizer, internal, public), runtime `NODEJS_24_X`, arm64, ESM bundling, Powertools env vars.
  - Least-privilege grants: the authorizer reads `consumers`; the public Lambda reads the secret.
  - The public Lambda has `reservedConcurrentExecutions` = `publicApiReservedConcurrency`.
- **HTTP API:**
  - internal routes use `HttpLambdaAuthorizer` (simple responses, `resultsCacheTtl` 300 s, identity source `$request.header.x-api-key`)
  - public routes have no authorizer
  - stage throttling: burst 200, rate 100
- **CloudFront:**
  - one behavior `/v1/public/*`
  - origin: the HTTP API domain, with the custom header `x-origin-verify` from the secret
  - `CachePolicy.CACHING_DISABLED`, `OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER`, the web ACL attached, the certificate attached, Route 53 alias
- **Alarms:** Lambda errors over 1% for 5 minutes, metric `GlobalCapReached` ≥ 1, `GoogleUnavailable` over 10 per 5 minutes.
- **Budgets:** `CfnBudget` monthly cost budget with an email to the config address.
- **Checks and tags:** `cdk-nag` `AwsSolutionsChecks` applied in `app.ts`. Tags `app=gbp-reviews`, `env`.

- [ ] **Step 1: Write failing tests** with `Template.fromStack`. Assert:
  - every Lambda has `Runtime: nodejs24.x` and `Architectures: ['arm64']`
  - the businesses table has `PointInTimeRecoverySpecification.PointInTimeRecoveryEnabled: true` and `DeletionProtectionEnabled: true`
  - the usage table has TTL attribute `expiresAt`
  - the CloudFront behavior uses cache policy id `4135ea2d-6df8-44a3-9df3-4b5a84be39ad` (CachingDisabled) and has an origin custom header named `x-origin-verify`
  - the web ACL has a `RateBasedStatement` with limit 100 and scope `CLOUDFRONT`
  - the public Lambda has `ReservedConcurrentExecutions`
  - no IAM policy uses `dynamodb:*`
  - synth with `cdk-nag` reports zero unsuppressed errors (`Annotations.fromStack(...).findError('*', Match.stringLikeRegexp('AwsSolutions-.*'))` is empty)
- [ ] **Step 2:** Run `npx vitest run tests/infra`. Expected: FAIL.
- [ ] **Step 3:** Implement the stacks.
- [ ] **Step 4:** Run `npx vitest run tests/infra && npx cdk synth -c env=dev`. Expected: PASS, and synth succeeds with no nag errors.
- [ ] **Step 5:** Commit: `feat: add CDK edge and service stacks`.

### Task 9: Google Cloud setup, dev deploy and WIF validation

**Files:**
- Create: `docs/runbooks/google-cloud-setup.md`
- Modify: `infra/config/dev.json`, `infra/config/prod.json` (set `googleAuthMode` and `wifCredentialConfig`), `docs/superpowers/specs/2026-12-03-gbp-reviews-service-design.md` (record the spike result under "Spike first")

**Interfaces:**
- Consumes: deployed stack from Task 8.
- Produces: the decided `googleAuthMode` for prod.

- [ ] **Step 1: Write the runbook.** It gives the exact `gcloud` commands for:
  - **Dev project:** create `omedia-lab-saas-dev`, link billing, enable `places.googleapis.com`.
  - **Service account:** in `omedia-lab-saas`, create `places-caller` with `roles/serviceusage.serviceUsageConsumer`.
  - **Workload Identity Federation:**
    - `gcloud iam workload-identity-pools create aws-omedia`
    - `providers create-aws --account-id=<prod-account>` with attribute condition `attribute.aws_role == "arn:aws:sts::<acct>:assumed-role/<public-and-internal-lambda-role>"`
    - grant `roles/iam.workloadIdentityUser` on `places-caller` to the pool principal
    - `create-cred-config --aws --output-file=wif.json`
  - **Quotas:** per-day Places API (New) caps for `GetPlace` and `SearchText` in both projects.
  - **Budgets:** Cloud Billing budget with 50/90/100% alerts.
  - **Dev key:** an API key restricted to `places.googleapis.com`, stored in the dev `places-api-key` secret.
- [ ] **Step 2: Deploy dev.** Run `npx cdk deploy -c env=dev --all`, then `npx tsx scripts/create-consumer.ts --name admin --scopes admin`. Expected: deploy succeeds and a key is printed.
- [ ] **Step 3: Live check.** Create the O'Media Lab business via `POST /v1/businesses` using its place ID (find it with `/v1/places/search?q=O'Media Lab Auckland`). Then `curl https://<dev-domain>/v1/public/<pk>/reviews`. Expected: `status:"ok"`, `source:"places"`, at most 5 reviews, and `reviewLink` set.
- [ ] **Step 4: WIF spike.**
  - Set dev `googleAuthMode: 'wif'` with the dev cred config, then redeploy and repeat Step 3. Expected: `status:"ok"`.
  - If Places rejects the OAuth token, record the error, keep `apiKey` mode for prod (with a restricted key in Secrets Manager rotated every 90 days), and note it in the spec.
- [ ] **Step 5:** Commit: `docs: add Google Cloud runbook and record WIF spike result`.

### Task 10: Deployment pipeline (GitHub OIDC)

**Files:**
- Create: `.github/workflows/deploy.yml`, `docs/runbooks/aws-setup.md`
- Modify: `.github/workflows/ci.yml` (add `npx cdk synth -c env=dev`)

**Interfaces:**
- Consumes: CDK app (Task 8).

- [ ] **Step 1: Write `aws-setup.md`.** It covers:
  - creating the dev and prod accounts under AWS Organizations
  - `cdk bootstrap` in ap-southeast-2 and us-east-1 for each account
  - creating the GitHub OIDC provider `token.actions.githubusercontent.com` with audience `sts.amazonaws.com`
  - a deploy role whose trust condition is `token.actions.githubusercontent.com:sub` = `repo:omidta/omedialab-gbp:ref:refs/heads/main` (dev) or `repo:omidta/omedialab-gbp:environment:prod` (prod)
- [ ] **Step 2: Write `deploy.yml`.**
  - `permissions: id-token: write, contents: read`
  - `aws-actions/configure-aws-credentials` with `role-to-assume`
  - the job deploys dev on push to `main`, and deploys prod via `workflow_dispatch` using GitHub environment `prod` with required reviewers
  - there are no AWS secret keys anywhere
- [ ] **Step 3: Validate.** Run `npx --yes actionlint .github/workflows/*.yml` (or the actionlint binary). Expected: no errors.
- [ ] **Step 4:** Push to a branch and confirm CI (lint, typecheck, test, synth) is green in GitHub Actions.
- [ ] **Step 5:** Commit: `ci: add OIDC-based deploy workflow and AWS setup runbook`.

---

## v1.1: Engagement analytics (Tasks 11–13)

Spec section: "v1.1: Engagement analytics". These tasks start after Task 10 is merged.

**Extra Global Constraints for v1.1:**
- No cookies. Never store IP, full user agent, full referrer URL, review text or reviewer names. The `gclid` is stored only as a boolean.
- At most 20 events and 8 KB per request. `ts` must be within ±24 hours of server time. Events are not counted against Places quota.
- Events return 204, including for dropped bot traffic.

**Extra Review Focus for v1.1** (each line's test lives in the named task):
1. **A replayed or oversized batch, or events with future timestamps:** 400, and nothing is written. Covered in Task 12.
2. **The same visitor on two different days:** produces different `visitorHash` values, because the salt rotates daily. Covered in Task 11.
3. **A referrer with a query string carrying personal data** (e.g. `?email=`): only the domain is kept. Covered in Task 11.

### Task 11: Event domain logic (validation, source, visitor hash, bots)

**Files:**
- Create: `src/analytics/types.ts`, `src/analytics/validate.ts`, `src/analytics/source.ts`, `src/analytics/visitor.ts`, `src/analytics/bots.ts`
- Test: `tests/analytics/validate.test.ts`, `tests/analytics/source.test.ts`, `tests/analytics/visitor.test.ts`, `tests/analytics/bots.test.ts`

**Interfaces:**
- Produces:
  - `type EventType = 'widget_loaded'|'reviews_visible'|'review_expanded'|'review_link_clicked'|'write_review_clicked'|'carousel_navigated'|'cta_clicked'`
  - `type CtaType = 'call'|'text'|'whatsapp'|'book'|'directions'|'form_submit'|'link'`
  - `type TrafficSource = 'google_ads'|'paid_social'|'social'|'search'|'email'|'referral'|'direct'`
  - `parseEventBatch(body: string, now: Date): ClientEvent[]`: a zod strict schema per the spec. Throws `InvalidEventsError` for more than 20 events, more than 8192 bytes, unknown fields, `ts` beyond ±24 hours, or `cta_clicked` without `ctaType`.
  - `refDomain(ref?: string): string|null`: lowercased host only, with `www.` stripped.
  - `classifySource(e: {utm?, gclid?: boolean}, refDomain: string|null): TrafficSource`: rules in the spec table, first match wins.
  - `visitorHash(ip: string, ua: string, businessId: string, salt: string): string`: SHA-256 hex, first 16 chars.
  - `isBot(ua: string): boolean`: regex `/bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i`.
  - `type EnrichedEvent = ClientEvent & { businessId; plan; country: string|null; region: string|null; device: 'mobile'|'tablet'|'desktop'|null; refDomain: string|null; source: TrafficSource; visitorHash: string; receivedAt: string }`, with `ref` and the raw `utm` removed except `utm.campaign`.

- [ ] **Step 1: Write failing tests.**
  - **Validation:** 21 events rejected, an 8193-byte body rejected, `ts` 25 hours ahead rejected, extra field rejected, `cta_clicked` without `ctaType` rejected, a valid batch of 3 accepted.
  - **`refDomain`:** `'https://www.Instagram.com/p/x?email=a@b.c'` gives `'instagram.com'` (**Review Focus v1.1-3**).
  - **Source classification:**
    - `{gclid:true}` gives `google_ads`
    - `{utm:{source:'google',medium:'cpc'}}` gives `google_ads`
    - ref `instagram.com` gives `social`
    - ref `google.co.nz` with no UTM gives `search`
    - `{utm:{medium:'email'}}` gives `email`
    - ref `example.com` gives `referral`
    - nothing gives `direct`
  - **`visitorHash`:** same inputs give the same 16-hex output; a different salt gives a different output (**Review Focus v1.1-2**).
  - **`isBot`:** `Googlebot` → true, a Chrome UA → false.
- [ ] **Step 2:** Run `npx vitest run tests/analytics`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add analytics event validation and enrichment helpers`.

### Task 12: Events endpoint, owner stats and Firehose delivery

**Files:**
- Create: `src/data/stats.ts`, `src/data/salts.ts`, `src/analytics/firehose.ts`, `src/handlers/eventsApi.ts`
- Modify: `src/handlers/internalApi.ts` (add the stats route), `openapi/openapi.yaml`, `docs/consumers.md` (sendBeacon example, the `dataLayer` contract `omedia_<type>`, a privacy-notice template line)
- Test: `tests/data/stats.test.ts`, `tests/data/salts.test.ts`, `tests/handlers/eventsApi.test.ts`, `tests/handlers/internalApi.stats.test.ts`

**Interfaces:**
- Consumes: Task 11; `getByPublicKey`, the origin-verify check and `allowedOrigins` logic from Task 7. Extract the shared check into `src/http/publicGuards.ts` as `checkPublicRequest(event, business): {ok:true}|{ok:false; status:403; code}` and reuse it in `publicApi.ts`.
- Produces:
  - `getDailySalt(day: string): Promise<string>`: reads `salt#{day}`. If missing, conditionally puts 32 random bytes in hex with `expiresAt` = now + 48 hours, then re-reads on condition failure. Cached in memory per day.
  - `addDailyStats(businessId: string, day: string, counts: Record<string, number>): Promise<void>`: **one** `UpdateItem` with `ADD` for every counter, plus `expiresAt` = now + 25 months. Keys are `{type}`, `{type}#{source}` and `cta_clicked#{ctaType}`.
  - `getStats(businessId: string, from: string, to: string): Promise<Array<{day: string; counts: Record<string,number>}>>`: `Query` on `pk` between dates. The table is keyed `pk = businessId`, `sk = YYYY-MM-DD`.
  - `sendToFirehose(events: EnrichedEvent[]): Promise<void>`: `PutRecordBatch` to env `EVENTS_STREAM_NAME`, newline-delimited JSON. Failed records are retried once and then dropped with a metric `EventsDropped`.
  - `eventsApi.handler(event: APIGatewayProxyEventV2)`: route `POST /v1/public/{publicKey}/events`. Order: guards → unknown key 404 → bot check (204, no writes) → parse (400 on error) → enrich → `addDailyStats` + `sendToFirehose` in parallel → 204.
  - Internal `GET /v1/businesses/{id}/stats?from&to`, scope `businesses:read`, at most 92 days, otherwise 400.

- [ ] **Step 1: Write failing tests.**
  - A valid batch of 3 events gives 204, exactly one `UpdateCommand` with counters `widget_loaded:1, cta_clicked:1, cta_clicked#call:1, widget_loaded#google_ads:1` (fixture-driven), and one `PutRecordBatchCommand` with 3 records.
  - No record contains the keys `ip`, `userAgent` or `ref`.
  - A bot UA gives 204 with no writes.
  - An invalid batch gives 400 with no writes (**Review Focus v1.1-1**).
  - A missing `x-origin-verify` header gives 403 with no writes.
  - The salt is created once per day under concurrency: one conditional put fails, then a re-read.
  - The stats route returns days in order, and 93 days gives 400.
  - `openapi.test.ts` still passes with the new routes.
- [ ] **Step 2:** Run `npx vitest run tests/data tests/handlers tests/openapi.test.ts`. Expected: FAIL on the new tests.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add events endpoint, owner stats and Firehose delivery`.

### Task 13: Analytics infrastructure

**Files:**
- Modify: `infra/lib/service-stack.ts`, `infra/config/{dev,prod}.json`
- Create: `infra/lib/analytics.ts` (construct), `infra/athena/saved-queries/*.sql`
- Test: `tests/infra/analytics.test.ts`

**Interfaces:**
- Consumes: `eventsApi` handler (Task 12), the CloudFront distribution and HTTP API (Task 8).
- Produces the following resources:
  - **DynamoDB tables:** `stats` (`pk` string, `sk` string, TTL `expiresAt`, on-demand, PITR) and `salts` (`pk` string, TTL `expiresAt`).
  - **Lambda:** `eventsApi` `NodejsFunction` (nodejs24.x, arm64), with grants for the `stats` and `salts` tables, `firehose:PutRecordBatch` on the stream only, and reading the origin-verify secret.
  - **Route:** `POST /v1/public/{publicKey}/events`, with no authorizer.
  - **CloudFront:** the existing `/v1/public/*` behavior switches to a custom origin request policy that forwards all viewer query strings and headers except `Host`, plus `CloudFront-Viewer-Country`, `CloudFront-Viewer-Country-Region`, `CloudFront-Viewer-Address`, `CloudFront-Is-Mobile-Viewer`, `CloudFront-Is-Tablet-Viewer` and `CloudFront-Is-Desktop-Viewer`. Caching stays disabled.
  - **S3 bucket `events`:** SSE-S3, `BlockPublicAccess.BLOCK_ALL`, `enforceSSL: true`, lifecycle expiry 395 days, server access logs to a `logs` bucket (created here, or reused if Task 8 already made one; cdk-nag requires it).
  - **Glue:** database `gbp_analytics`, table `events`. Columns match `EnrichedEvent`. Partition keys `year`, `month`, `day` (strings), with partition projection enabled: `projection.year.range` `2026,2100`, `month` `01..12`, `day` `01..31`, and the storage location template matching the Firehose prefix.
  - **Firehose stream** `gbp-events` (DirectPut):
    - S3 destination with prefix `events/year=!{timestamp:yyyy}/month=!{timestamp:MM}/day=!{timestamp:dd}/` and error prefix `errors/!{firehose:error-output-type}/`
    - buffering 300 seconds or 64 MB
    - data format conversion: OpenX JSON SerDe input, Parquet output, schema from the Glue table
  - **Athena workgroup** `gbp-analytics`: `BytesScannedCutoffPerQuery` 1073741824, results in the `events` bucket under `athena-results/`, enforced configuration.
  - **Saved queries** (`CfnNamedQuery`), loaded from `infra/athena/saved-queries/`: `conversion_by_theme.sql`, `write_review_rate_by_business.sql`, `cta_mix_by_source.sql`, `google_ads_funnel.sql`, `daily_unique_visitors.sql`.

- [ ] **Step 1: Write failing tests** with `Template.fromStack`. Assert:
  - the Firehose stream has `DataFormatConversionConfiguration.Enabled: true`, a `ParquetSerDe` output and the prefix exactly as above
  - the Glue table has `projection.enabled: 'true'`
  - the Athena workgroup has `BytesScannedCutoffPerQuery: 1073741824`
  - the bucket has a lifecycle rule `ExpirationInDays: 395` and public access blocked
  - the `eventsApi` Lambda runtime is `nodejs24.x`
  - the origin request policy includes header `CloudFront-Viewer-Country`
  - no IAM statement grants `firehose:*`
  - `cdk-nag` reports no unsuppressed errors
- [ ] **Step 2:** Run `npx vitest run tests/infra`. Expected: FAIL.
- [ ] **Step 3:** Implement the construct and the SQL files.
- [ ] **Step 4:** Run `npx vitest run tests/infra && npx cdk synth -c env=dev`, then deploy to dev.
  - Send 3 test events with `curl -X POST https://<dev-domain>/v1/public/<pk>/events` (valid body).
  - Wait about 6 minutes.
  - Run `daily_unique_visitors.sql` in the Athena workgroup.
  - Expected: 204 from curl, and Athena returns 1 row for today.
- [ ] **Step 5:** Commit: `feat: add analytics infrastructure (stats, Firehose, Glue, Athena)`.

---

## Out of scope for this plan (v2, after Google approval)

Business Profile OAuth connect, `bpTokens`/`bpReviews` tables, Pub/Sub webhook, reconcile scheduler and the `business-profile` source. The v1 data model already reserves `allowedOrigins`, `sourcePreference` and `consumers.returnUrls` so v2 needs no migration.
