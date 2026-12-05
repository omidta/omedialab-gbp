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

Keep the Pro URL private. Anyone who has it can install Pro, so it goes only into the Stripe confirmation page and receipt.

## 2. Take the screenshots

From the preview page, at 1200 px wide unless noted. The list is in `listing.md` under "Screenshots to take". Use O’Media Lab's own listing only; don't show another business's rating without its permission.

## 3. Create the Stripe Payment Link for Pro

In the Stripe Dashboard:

1. **Product catalogue → Add product.** Name: "Review Spotlight Pro (one website licence)". One-off price in USD, the same as the listing.
2. **Payment Links → New.** Choose that product. Leave quantity fixed at 1.
3. Under **After payment**, choose **Show confirmation page** and write a custom message, for example:

   > Thanks for buying Review Spotlight Pro. Install it from this link: [Pro Component URL]. Your licence covers one website. Setup guide: [link]. Questions: [support contact].

4. Turn on **receipt emails** (Settings → Customer emails → Successful payments), so the buyer keeps the message.
5. Copy the Payment Link URL into `listing.md` in place of the checkout `[NEED]`.
6. Make one test purchase in Stripe test mode and check the confirmation page shows the right link.

Refunds: state your refund terms in the listing (Framer recommends clear refund terms). Stripe charges its own processing fee; Framer takes 0%.

## 4. Submit the listings

Framer → creator dashboard → submit a component. For each listing, paste from `listing.md`: name, subtitle, short description, description, category, price, Component URL, the Preview URL and the screenshots. For Pro, the purchase link is the Stripe Payment Link.

Submissions go live straight away; there is no review queue. Framer can still remove a listing that misses its core requirements, so open each listing once it's live and click through Preview and Purchase.

Submit Free first. It costs nothing to install and lets you check the listing format before Pro.

## 5. After launch

- Answer support questions within your stated time.
- When you change a component, publish the change in the source project. Buyers who installed through the Component URL get the update.
- Remove the test site (`bashful-interfaces-188131.framer.app`) from the Google key once the preview page has replaced it.

## Making Pro single-use

**At launch: licence terms.** One licence covers one website, stated in the listing, on the Stripe page and in the receipt. Nothing in the component checks it.

**Why no hard lock today.** A Framer code component runs in the visitor's browser. Any check there can be read and removed by a buyer who copies the code, and a Component URL can be passed on. A licence check makes sharing harder; it can't make it impossible.

**Options for later, if sharing becomes a real problem:**

| Option | How it works | Cost and effort |
|---|---|---|
| Polar licence keys | Polar (merchant of record) issues a key per purchase. The buyer pastes it into a "Licence key" control; the component validates it against Polar's API, which allows browser calls, and records the site's domain as the activation. | Polar's fee instead of Stripe's. Small code change plus a new checkout. |
| Own licence API on the gbp service | A Stripe webhook creates a key on purchase; a small endpoint on `api.gbp.app.omedia.co.nz` activates it for one domain and answers the component's check. | Most control, most work: new API, data store and deploy through the gbp AWS pipeline. |

Either option should fail open (show the component and a gentle "unlicensed" note in the editor only) so a licence-server outage never breaks a buyer's live site.
