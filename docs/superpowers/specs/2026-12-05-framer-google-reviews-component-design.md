# Review Spotlight: a Framer component for Google rating and reviews

Status: approved by the owner · 2026-12-05

## 1. Intent

O’Media Lab wants a Framer component that shows a business’s Google rating and reviews in a clean, branded way. It has two uses:

- **A product sold on the Framer Marketplace.** Buyers paste in their own Google API key, so their usage never touches O’Media’s Google account or bill.
- **O’Media’s own client sites,** starting with omedia.co.nz and ActiveLegal, which use O’Media’s key.

It also opens a free tier and a premium tier, so the owner can test what people pay for. The free version brings in leads. The paid version earns from people who want the nicer layouts.

Mockups the owner has seen: https://claude.ai/artifact/Lu9EHGbbSnnNTZV8v98eoF (the “Option 4”, “Option 4 compact”, map embed and review-buttons boards).

## 2. Goals, non-goals, anti-goals

**Goals**
- Two components from one shared codebase: **Review Spotlight Free** and **Review Spotlight Pro** (owner’s choice A: two products, no licence system). Listing subtitle: “for Google reviews”. The product name never contains “Google” (owner chose the name).
- **Free layouts:** map embed and review buttons. Both cost the site owner nothing (Maps Embed has no charge and no limit; the buttons are plain links).
- **Pro layouts:** the free ones plus Google’s Place Details box in three forms: compact card, compact strip and full box.
- **Settings in Framer’s panel:** API key, place ID, layout, colours, font, corner radius and button labels.
- Works on a phone: the strip wraps and the card buttons stack.
- Code lives in this repo with tests. Built components are pushed into the owner’s Framer project, then published to the marketplace by the owner.

**Non-goals**
- No reviews served from the GBP AWS service (mockup option 1). It needs O’Media’s backend and Google bill, so it can’t go in a component sold with the buyer’s key. It may come later as a managed service.
- No Business Profile API (all reviews, stored) in this version.
- No licence server, payment handling or usage tracking.

**Anti-goals (a failure even if it works)**
- Shipping O’Media’s API key inside a sold component.
- Hiding, moving or restyling Google’s attribution, or offering a setting to do so.
- Storing or caching review content anywhere (Google’s Maps policies prohibit saving user reviews).
- A sold copy that depends on an O’Media server to run.
- Naming or styling that suggests Google made or endorses it.

## 3. Constraints and facts

- **Google Places UI Kit** (Maps JavaScript API) provides the Place Details element (`gmp-place-details`) and the compact element (`gmp-place-details-compact`). It is billed per element load, not per data field. The basic Place Details element is billed in the UI Kit **Essentials** tier (Google: “It is billed in the Essentials tier”) and shows reviews. The basic compact element is not on Google’s list of Pro-tier elements, so it is Essentials too (inferred, not stated outright). It shows name, address, rating, type, price, open status and one photo, but no reviews. Essentials: 10,000 free loads a month per billing account, then about USD 1 per 1,000. The Advanced elements are Pro tier (USD 5 per 1,000, 5,000 free) and are **not used**. Neither element needs a map: Google documents standalone use.
- Styling: UI Kit supports CSS custom properties (`--gmp-mat-color-primary`, `--gmp-mat-color-surface`, `--gmp-mat-color-on-surface`, `--gmp-mat-font-family` and others) plus `border` and `border-radius` on the element. The layout inside is Google’s.
- **Attribution:** the “Google Maps” attribution must stay visible and unaltered. When reviews are shown, the author’s name must sit next to each review.
- **Maps Embed API:** free and unlimited, but it needs an API key. It is an iframe, so only its frame can be styled.
- **Review links** need only the place ID: `https://search.google.com/local/reviews?placeid=<ID>` (see all) and `https://search.google.com/local/writereview?placeid=<ID>` (leave a review).
- **API key restrictions:** a browser key, restricted by HTTP referrer to the site’s domains and to Maps JavaScript API, Places API (New) and Maps Embed API. O’Media’s own key exists in Google project `omedia-lab-saas` (“Website widgets (browser)”), allowing `omedia.co.nz` and its subdomains.
- **Framer code components:** React function components that use `addPropertyControls` / `ControlType` from `framer`. They can be single files. `react` and `framer` come from Framer at run time. `RenderTarget.current()` tells canvas from live site.
- **Repo:** TypeScript (strict, `noUncheckedIndexedAccess`), vitest, eslint, esbuild already installed. CI runs lint, typecheck, test and synth.

## 4. Approaches considered

- **Product shape (owner chose A):** A, two components (free and paid). B, one component unlocked by a licence key. C, one free component plus a paid setup service. B adds a licence server for little protection, since Framer components are copyable. C earns only from setup time.
- **Build (owner chose: code in this repo, deploy to Framer, publish to the marketplace):** writing straight into Framer’s editor (no tests or history, and the two versions drift); a hosted script loaded at run time (sold copies would depend on O’Media’s server forever); **source in this repo, built into two self-contained files and pushed into Framer** (chosen).

## 5. Design

### 5.1 Where things live

```
framer/
  src/
    core/            plain TypeScript, no React: URL builders, settings validation, Google loader, style mapping
    layouts/         React pieces: MapEmbed, ReviewButtons, CompactCard, CompactStrip, FullBox, SetupHint
    ReviewSpotlightFree.tsx   Framer entry: free layouts only + property controls
    ReviewSpotlightPro.tsx    Framer entry: all layouts + property controls
  build.mjs          esbuild: one self-contained .tsx/.js per entry; react, react/jsx-runtime and framer kept external
  dist/              built files pushed to Framer (git-ignored)
tests/framer/        vitest (jsdom) tests
docs/framer/         buyer setup guide (Google key, place ID), listing copy
```

The repo’s tsconfig, lint and CI cover `framer/`. The React, react-dom and testing-library dev dependencies are added for tests only.

### 5.2 Settings (property controls)

| Setting | Free | Pro | Notes |
|---|---|---|---|
| Google API key | ✓ | ✓ | Text. Help text links to the setup guide |
| Place ID | ✓ | ✓ | Text. Help text links to Google’s Place ID Finder |
| Layout | Map, Buttons | Map, Buttons, Compact card, Compact strip, Full box | Enum |
| Primary colour | ✓ | ✓ | Buttons, stars, highlights. Default teal `#008080` |
| Text colour, surface colour, border colour | ✓ | ✓ | Defaults: ink `#1E2828`, white, `#DDE2E2` |
| Font | ✓ | ✓ | Framer font control |
| Corner radius | ✓ | ✓ | Default 12 |
| Button labels | ✓ | ✓ | Defaults “See all reviews” and “Leave a review” |
| Show buttons under the box | n/a | ✓ | Compact card, strip and full box. Default on |
| Map height | ✓ | ✓ | Map layout only |

### 5.3 Layouts

- **Map:** Maps Embed iframe (`place` mode, `q=place_id:<ID>`), lazy-loaded, framed with the chosen border and radius, and a `title` for screen readers.
- **Buttons:** heading slot optional, a primary “See all reviews ↗” link and a secondary “Leave a review” link. Both open in a new tab with `rel="noopener"`. Needs only the place ID, so it works with no key.
- **Compact card:** `gmp-place-details-compact` above the two buttons. The buttons stack under 480 px wide.
- **Compact strip:** the compact element and the buttons in one row that wraps on narrow widths.
- **Full box:** `gmp-place-details` with reviews shown, then the buttons.
- All layouts: buttons are real `<a>` elements, at least 44 px tall, with visible focus. Stars and colours come from the settings.

### 5.4 Loading Google

- One shared loader per page. It adds Google’s bootstrap script once, then `importLibrary('places')`. Several components on one page share it.
- Two components on one page with different keys: the first key wins, and the second falls back to Buttons.
- Load failure (bad key, referrer not allowed, API not enabled) or an error reported by Google’s element: the live site falls back to the Buttons layout, so visitors still get the links.
- **The Framer editor canvas never loads Google** (decision, see 5.5). Keys are locked to the site’s own domains, so Google refuses them on Framer’s domains, and canvas views would also use free loads. Framer reports its preview window and the published site the same way, so the preview window loads Google like the live site and falls back to buttons where the key isn’t allowed. (Amended 2026-12-05 while planning.)

### 5.5 Missing settings

- **In the Framer canvas,** the component shows a **static preview** of the chosen layout, drawn with the chosen colours, font and radius, with placeholder data (“Business name”, stars, “87 reviews”). A small label says “Preview: live Google data appears on the published site”. Buyers see their styling immediately without loading Google.
- **In the canvas,** a missing key or place ID adds a setup note with the steps and links above the preview. Neither the preview label nor the setup note is ever shown on the live site.
- **On the live site:** no place ID, render nothing. Place ID but no key, render Buttons.
- A place ID that fails a basic format check gets a clear canvas message.

### 5.6 Free vs Pro

Two builds from the same source. Each entry file declares which layouts it offers. Free does not contain the UI Kit code paths, so they are not just hidden. Free has no watermark or visible O’Media credit on the site. The listing and settings description mention Pro.

### 5.7 Deploy and publish

- **First, before building the Pro-only parts:** check the Framer Marketplace rules for paid code components (allowed? price limits? one project per listing?). If paid components are not allowed, Pro is sold through O’Media’s site as a Framer remix link, with the same code. Only the listing steps change.
- **Deploy:** after tests pass, `npm run framer:build` writes `framer/dist/`. Claude pushes the two files into a **new Framer project named “Review Spotlight”** (owner’s choice; the live O’Media site is never used for building) as code components through the Framer connector, which needs the owner signed in. The owner checks them in the canvas.
- **Publish:** the owner submits both to the Framer Marketplace from their creator account (listing, screenshots, price for Pro). Listing copy and screenshots are drafted in `docs/framer/`.
- **O’Media’s own sites** use the Pro component with the O’Media key. ActiveLegal’s domain is added to the key’s allowed referrers, or ActiveLegal uses its own key.

### 5.8 Testing

- `core/`: unit tests for the URL builders (exact URLs), settings validation and style mapping.
- Layouts: jsdom render tests. The right elements and attributes for each layout; buttons have the right hrefs, `target` and `rel`; the attribution element is never hidden by style; canvas-only setup hints never render on the live site (`RenderTarget` mocked); fallback to Buttons when the loader rejects.
- Build: a test that the built Free file contains no `gmp-place-details`, and that neither built file contains a string shaped like an API key (`AIza…`).
- Google’s own elements are not run in tests. The manual check runs on a published O’Media page (a test page on omedia.co.nz, allowed by the O’Media key), not in the Framer preview.

## 6. Risks

- **Framer Marketplace rules for paid components** may not allow, or may limit, selling code components. Fallback: sell Pro through O’Media’s site with a Framer remix link.
- **The compact element’s billing tier** is inferred, not stated. If Google’s billing shows it as Pro tier (5,000 free, then USD 5 per 1,000), keep the layouts and state the cost in the buyer guide.
- **Google changes UI Kit** element names or styling properties (it is newer than the rest of Maps). Mitigation: keep element names in one place, and pin a Maps JS version channel.
- **Buyers struggle with Google Cloud setup.** Mitigation: a clear step-by-step guide with screenshots, and setup help offered as a paid extra.

## 7. Left to the builder

- Internal file and function names, and the exact esbuild options.
- Exact breakpoints and spacing, within the mockups and the O’Media design system.
- How the shared loader is guarded (module singleton versus a `window` flag), as long as two components on one page load Google once.
