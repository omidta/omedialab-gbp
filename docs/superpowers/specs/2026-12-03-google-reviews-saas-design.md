# Google Reviews SaaS: Places-first backend (design)

Date: 2026-12-03. Status: draft for approval.

## Intent and why

Omid (O'Media Lab, NZ) wants to sell a SaaS that shows a business's Google reviews on its website. The first targets are Framer sites, but any site must work. He wants to own the data and the look instead of reselling a paid widget, and the backend must run on his own AWS account.

Google's Business Profile API (all reviews, owner-consented) is the end goal. Access for project `omedia-lab-saas` is requested but not approved, and approval can take weeks. So v1 uses the **Places API**, which works for any business today and returns up to 5 reviews. The provider layer is built so Business Profile can be added later without changing the public API or the front-end components.

## Goals

- Multi-tenant: one backend serves many clients, each identified by a public key.
- A public, cacheable JSON endpoint: `GET /v1/{publicKey}/reviews`.
- Two ways to render: a Framer code component and a drop-in `<script>` web component for any website.
- Provider abstraction: `PlacesProvider` now, `BusinessProfileProvider` later.
- Low running cost (serverless, pay per use) and no secrets in the browser.
- Compliance with Google's display and attribution rules.

## Non-goals (v1)

- Self-serve OAuth "Connect Google" flow and Business Profile sync (v2, after Google approves).
- Replying to reviews, posting, analytics or Q&A.
- Billing, a customer dashboard or sign-up. Tenants are created by script.
- Review moderation or editing review text.

## Anti-goals (a failure even if it technically works)

- The Google API key reaches the browser or a client's site.
- Review text is altered, or Google attribution is hidden.
- The cache outlives what Google's terms allow (see Open items).
- A client's page makes a request to Google on every page view.

## Constraints and facts

- Places API (New): `GET https://places.googleapis.com/v1/places/{placeId}` with `X-Goog-FieldMask` set to `displayName,rating,userRatingCount,reviews,googleMapsUri`. It returns at most 5 reviews. Fields for reviews and rating are billed at a higher SKU, so refresh on a schedule instead of per page view. Check current pricing before launch.
- Google's Maps Platform terms restrict storing Places content. `place_id` can be stored. Other content has tight cache limits. This is the main risk in this design (see Open items).
- Display rules: show author name, photo and link to the author's profile, link to the business on Google Maps, and "Google" attribution.
- Region: ap-southeast-2 (Sydney) for the API and data. CloudFront is global.
- Business Profile API (later) needs OAuth (`business.manage` scope), Google's access approval and app verification, and legacy v4 for reviews.

## Approaches considered

1. **Scheduled refresh, cache in DynamoDB, serve through CloudFront (chosen).** An EventBridge schedule triggers a refresh Lambda per tenant. The read endpoint only reads the stored copy. Cost is predictable (about 1 Places call per tenant per day) and page loads are fast. Trade-off: stored copies are subject to Google's caching limits, so the refresh interval must be configurable.
2. **Live proxy.** Each read calls Places, with only a short CloudFront cache. No long-lived stored copy, so it is the safest on terms. Trade-off: cost scales with traffic, latency is higher, and a traffic spike becomes a Google bill.
3. **Client-side Places call from the browser.** Simplest, but exposes the key and can't be hidden. It is ruled out by the anti-goals.

Recommended and chosen: (1), with the TTL setting so it can move toward (2) if the terms review requires it. Omid asked for the design on the Places-first plan, and the specific mechanics are the author's calls.

## Architecture

```
Framer component / <omedia-reviews> script
        |  GET /v1/{publicKey}/reviews
        v
CloudFront (cache by path)  -->  API Gateway HTTP API  -->  Lambda "read"
                                                                |
                                                                v
EventBridge schedule --> Lambda "refresh" --> Places API    DynamoDB
                          (per tenant)        (key in SSM)   tenants, reviews
```

- **Infra as code:** AWS CDK in TypeScript. Lambdas in TypeScript on Node.js 22. (Author's call.)
- **DynamoDB `tenants`:** `tenantId`, `publicKey`, `placeId`, `provider` ("places"), `status` (active/disabled), `refreshHours`, `createdAt`.
- **DynamoDB `reviews`:** key `tenantId`. Attributes: `payload` (normalized JSON), `fetchedAt`, `expiresAt` (DynamoDB TTL, so stale data deletes itself).
- **Places API key:** stored in SSM Parameter Store (SecureString), restricted to the Places API (New) in Google Cloud. Lambda reads it at cold start.
- **Read Lambda:** looks up the tenant by `publicKey`, returns stored JSON with `Cache-Control: public, max-age=300, s-maxage=3600`. 404 for unknown or disabled keys. Sends `Access-Control-Allow-Origin: *` (the data is public). Abuse protection through API Gateway throttling.
- **Refresh Lambda:** EventBridge rule every hour. Refreshes only tenants whose `fetchedAt` is older than their `refreshHours` (default 24). One failing tenant must not stop the others. Failures are logged and the old data stays until it expires.
- **Admin (v1):** scripts in the repo to create, disable and list tenants. Creating a tenant looks up the `placeId` (Text Search) and stores it.
- **Provider interface:** `fetch(tenant): Promise<NormalizedReviews>`. `PlacesProvider` ships in v1. `BusinessProfileProvider` is a documented stub.

### Normalized response

```json
{
  "business": { "name": "", "rating": 4.9, "ratingCount": 120, "mapsUrl": "" },
  "reviews": [
    {
      "id": "",
      "author": { "name": "", "photoUrl": "", "profileUrl": "" },
      "rating": 5,
      "text": "",
      "language": "en",
      "publishedAt": "2026-11-01T00:00:00Z"
    }
  ],
  "source": "places",
  "attribution": "Google",
  "updatedAt": "2026-12-03T00:00:00Z"
}
```

`source` becomes `"business-profile"` later and nothing else changes for consumers.

## Front-end

- **Web component** `<omedia-reviews key="PUBLIC_KEY" layout="carousel|grid|list" theme="light|dark" max="5" min-rating="4">`: one small script served from S3 and CloudFront, usable on any site. Shadow DOM so site CSS doesn't break it.
- **Framer code component:** the same rendering, with property controls for key, layout, theme, max reviews and minimum rating. Published through Framer's code-file tools.
- Both show the Google attribution, author photos and links, and the "See all reviews on Google" link. Text is shown as-is. Long text may be visually clamped with a "read more" toggle, never rewritten.
- Loading and empty states: show nothing (or a skeleton) if the endpoint fails. The page must never break.

## Security

- `publicKey` is an identifier, not a secret. Only read access exists.
- Disabling a tenant stops it serving within the CloudFront cache time.
- No personal data about site visitors is collected. No cookies.

## Testing

- Unit tests: Places-to-normalized mapping (including missing fields, no reviews, non-English text).
- Handler tests with the Places call mocked.
- One live check against the O'Media Lab listing as the first tenant.
- Manual: component in a Framer preview and on a plain HTML page.

## Open items for Omid

1. **Caching terms (needs a decision).** Google's Maps Platform terms limit storing Places content. Before selling this, read the current terms (or ask someone qualified). The design lets us shorten the TTL or switch to the live-proxy approach, but that changes cost. Business Profile data, collected with the owner's consent, is the cleaner long-term answer.
2. **Custom domain** for the API (for example `reviews.omedia.co.nz`). A certificate in us-east-1 will be needed for CloudFront.
3. **First tenant** is O'Media Lab itself. Confirm.

## Left to the builder

Visual design of the components, exact naming, the refresh schedule detail, CDK stack layout, logging and alarms, and the tenant admin script's UX.
