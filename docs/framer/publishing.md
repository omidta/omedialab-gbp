# Publishing Review Spotlight on the Framer Marketplace

Step-by-step guide for Omid. The facts and their sources are in `docs/framer/marketplace.md`, checked 2026-12-05. Listing copy is in `docs/framer/listing.md`.

## Before you start

- [ ] The preview page is published on framer.app, and its address is on the Google key's allowed websites.
- [ ] You have a Google Cloud budget alert on the billing account behind the key.
- [ ] You've decided the Pro price in USD and the support contact address.

## 1. Copy the two Component URLs

Do this in the source project (the one holding `ReviewSpotlightFree.tsx` and `ReviewSpotlightPro.tsx`).

1. Open the **Assets** panel.
2. Right-click **ReviewSpotlightFree** → **Copy URL**. Paste it into `listing.md` in place of `[NEED: Component URL of ReviewSpotlightFree]`.
3. Do the same for **ReviewSpotlightPro**.

Always deliver the Component URL, never a remix link: Framer tracks installs only through the Component URL, and a remix copy doesn't get your updates.

Keep the Pro URL private. Anyone who has it can install Pro, so it goes only into the Polar install-link benefit.

## 2. Take the screenshots

From the preview page, at 1200 px wide unless noted. The list is in `listing.md` under "Screenshots to take". Use O’Media Lab's own listing only; don't show another business's rating without its permission.

## 3. Set up the Pro product in Polar

Polar is the merchant of record: it sells to the buyer, collects and files sales tax and VAT, and pays you out to your NZ bank through Stripe Connect Express. Check its current fees at polar.sh/resources/pricing before you set the price.

1. Create a Polar account and organisation, and complete its payout and identity checks. Do the same in the **sandbox** (sandbox.polar.sh) for testing.
2. **Catalog → Benefits → Create Benefit → Custom.** Name it "Install link". In the note (Markdown), write for example:

   > Install Review Spotlight Pro from this link: [Pro Component URL]. Your licence covers one website. Setup guide: [link]. Questions: [support contact].

   Polar shows the note on the confirmation page, in the purchase email and in the buyer's customer portal. Leave its visibility public.
3. **Catalog → Benefits → Create Benefit → License Keys.** Prefix `RSPRO`, no expiry, activation limit **1**. This gives each buyer a key for one website.
4. **Catalog → Products → New.** Name "Review Spotlight Pro (one website licence)", one-time price in USD matching the listing, and attach both benefits.
5. Create a **checkout link** for the product and copy it into `listing.md` in place of the checkout `[NEED]`.
6. Copy your **organisation ID** (Settings → General) and send it to me: the component needs it to check keys.
7. Repeat steps 2 to 5 in the sandbox and make a test purchase there. Check the confirmation page shows the install link and a key.

Refunds: state your refund terms in the listing (Framer recommends clear refund terms). A refund in Polar revokes the benefits, so the key stops validating. Framer takes 0%; Polar's fee covers card processing and tax handling.

## 4. Submit the listings

Framer → creator dashboard → submit a component. For each listing, paste from `listing.md`: name, subtitle, short description, description, category, price, Component URL, the Preview URL and the screenshots. For Pro, the purchase link is the Polar checkout link.

Submissions go live straight away; there is no review queue. Framer can still remove a listing that misses its core requirements, so open each listing once it's live and click through Preview and Purchase.

Submit Free first. It costs nothing to install and lets you check the listing format before Pro.

## 5. After launch

- Answer support questions within your stated time.
- When you change a component, publish the change in the source project. Buyers who installed through the Component URL get the update.
- Remove the test site (`bashful-interfaces-188131.framer.app`) from the Google key once the preview page has replaced it.

## Making Pro single-use

Each purchase includes a Polar licence key with an activation limit of 1, and the listing, the install note and the receipt all say one licence covers one website.

**What a key can and can't do.** A Framer code component runs in the visitor's browser. Any check there can be read and removed by someone who copies the code, and a Component URL can be passed on. A key check makes sharing harder; it can't make it impossible.

**How the component checks the key.** Pro has a **Licence key** control. On the published site, Pro asks Polar's public validate endpoint whether the key is genuine and not revoked, refunded, disabled or expired, and caches the answer in each visitor's browser for a day.

- No key, or a key Polar rejects: Pro's Google boxes show the review buttons instead, and the editor shows a note. Map, badge and buttons work regardless (they're in Free anyway).
- Polar unreachable, slow or erroring: Pro keeps working (fails open), and shows Google's boxes while the check runs, so there's no flash of buttons.
- The check confirms a purchase; it doesn't stop one key being used on several sites. That rests on the licence terms.
- The check stays off until the Polar organisation ID is set in `framer/src/core/licence.ts` (`POLAR_ORGANIZATION_ID`). Before Pro ships with it, test the check against Polar's sandbox from a published page: Polar's docs don't say whether the endpoint accepts browser requests from other sites (CORS).