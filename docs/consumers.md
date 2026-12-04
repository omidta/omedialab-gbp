# Integrating with the GBP reviews service

For developers of apps that show a business's Google reviews: the profile page app, the website widget, and any later consumer. There are two base URLs:

- **Public (browsers):** `https://reviews-api.omedia.co.nz` (domain still to be confirmed; dev has its own). Serves only `/v1/public/*`, through CloudFront and the firewall. Everything else there returns 404 on purpose.
- **Internal (servers with an `x-api-key`):** the HTTP API's own URL, the `ApiEndpoint` output of the `GbpService-<env>` CloudFormation stack (`https://<id>.execute-api.ap-southeast-2.amazonaws.com`). The profile app and the billing website call this one.

## Two ways to get reviews

| | Server-side (internal API) | Browser (public API) |
|---|---|---|
| Route | `GET /v1/businesses/{businessId}/reviews` | `GET /v1/public/{publicKey}/reviews` |
| Auth | `x-api-key` header, scope `businesses:read` | none; the `publicKey` identifies the business |
| Use for | The profile app, which renders reviews on the server | Embedded widgets on other sites |

The profile app **server-renders through the internal endpoint**. Never ship an internal API key to a browser.

The response shape is the same for both and is defined by `schema/reviews-response.schema.json`.

## Mandatory display rules

Google's Places terms require these. They are part of the contract, not suggestions. A consumer that skips them can get the whole service blocked by Google.

1. **Show the author's name and photo, linked to their profile.** Use `author.name`, `author.photoUrl` and `author.profileUrl`. Photo and profile can be `null`: then show the name only.
2. **Show a "Read on Google" link** on each review, using `reviewUrl` (when not `null`).
3. **Show the Google Maps attribution** next to the reviews, linking to `business.mapsUrl`. Use Google's logo or the text "Google Maps".
4. **Show the ordering note** from `attribution.ordering`, for example under the heading: "Most relevant reviews, as provided by Google".
5. **Never filter reviews by rating**, and never reorder, edit or hide individual reviews. Show what Google returned. There is no `minRating` parameter, on purpose.
6. **Never store review content.** Render it and let it go. Caching it breaks Google's terms and the service's design.

## Load reviews lazily

Fetch reviews only when the reviews section scrolls into view, or after a "Show reviews" tap. Every fetch can cost a Google call, and the business has a monthly quota. Pages that load reviews for visitors who bounce burn quota for nothing.

```js
const target = document.querySelector('#reviews');
new IntersectionObserver(async (entries, obs) => {
  if (!entries[0].isIntersecting) return;
  obs.disconnect();
  const res = await fetch(`https://reviews-api.omedia.co.nz/v1/public/${PUBLIC_KEY}/reviews`);
  render(await res.json());
}).observe(target);
```

## Handle every `status`

All four values arrive as **HTTP 200** with `reviews: []` (except the first, which carries reviews). `reviewLink` is always present.

| `status` | Meaning | What to show |
|---|---|---|
| `ok` | Reviews are in `reviews` (up to 5 on every plan today) | The reviews, with the mandatory elements above |
| `quota_exceeded` | This business used its monthly Places calls | Hide the reviews section, or show only a "Leave us a review" button using `reviewLink` |
| `unavailable` | Google is down, the global daily cap was hit, or the business's place needs relinking | Same as above. Try again later; do not retry in a loop |
| `suspended` | The business is switched off (for example unpaid) | Hide the section entirely |

Non-`ok` responses do **not** count against the quota. An unknown or deleted public key returns **404** `{ "error": { "code": "not_found", ... } }`.

## Errors

Errors have one shape:

```json
{ "error": { "code": "invalid_request", "message": "placeId: invalid placeId" } }
```

Codes: `invalid_request` (400), `unauthorized` (401), `forbidden` and `plan_forbidden` and `origin_not_allowed` (403), `not_found` (404), `search_limit` (429), `upstream_unavailable` (502), `internal_error` (500).

## Limiting where a public key works

A business can set `allowedOrigins` (up to 10 `https://` origins, no paths) with `PATCH /v1/businesses/{id}`. A browser request from any other site gets 403 `origin_not_allowed` and is not counted. This stops other sites from borrowing a public key and spending its quota. Rotate a leaked key with `POST /v1/businesses/{id}/rotate-public-key`.

## Other useful calls

- `GET /v1/places/search?q=&near=`: find a `placeId` during onboarding (scope `places:search`, daily cap per consumer).
- `POST /v1/businesses` with `{ placeId, externalId }`: register a business. Safe to retry: the same `externalId` returns the existing business and never resets its plan.
- `GET /v1/businesses/{id}`: includes this month's `usage` against its `limit`.
- `GET /v1/public/{publicKey}/review-link`: the "Leave us a review" URL, with no Google call.

The full contract is in `openapi/openapi.yaml`.
