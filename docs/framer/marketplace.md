# Framer Marketplace rules for Review Spotlight

Checked 2026-12-05 against Framer's help articles.

| Question | Answer | Source |
|---|---|---|
| Can code components be listed? | Yes. You submit the **Component URL** (Assets panel → right-click the component → **Copy URL**), a **Preview URL** (a live page showing it), screenshots, name, byline, description and pricing. | [How to submit a component](https://www.framer.com/help/articles/how-to-submit-a-component-to-the-marketplace) |
| Review before it goes live? | "Components are published immediately after you submit them. There is no review process or waiting period." Framer may still remove listings that miss core requirements or lack originality. | Same article; [component best practices](https://www.framer.com/component-requirements/) |
| Can they be paid? Who takes payment? | Yes, but "Framer does not process payments or handle transactions." You give a direct payment link (Stripe, Gumroad, Contra and others); the Purchase button opens it. The checkout price should match the listing. | [Accept payments in the Community](https://www.framer.com/help/articles/accept-payments-in-the-community/) |
| Framer's fee | None: "You keep 100% of your component revenue." The payment provider takes its own fee. | How to submit a component |
| How is a paid component delivered? | "After a purchase, always share the Component URL from your Marketplace listing." Installs are only tracked through the Component URL; a remix link gives an unlinked copy. | [Delivering paid components](https://www.framer.com/help/articles/delivering-paid-components/) |
| Listing quality | Recommendations, not requirements: one component instance as the thumbnail focus, no extra text, sharp images, a description that says what it does, clear refund terms, timely support. No image sizes are given. | Component best practices |

## Outcome

- **Review Spotlight Free:** a free listing. Component URL of `ReviewSpotlightFree`; Preview URL is the Review Spotlight preview site.
- **Review Spotlight Pro:** a paid listing with a **Polar checkout link** (Polar is the merchant of record and handles sales tax and VAT). After payment, a Polar Custom benefit shows the buyer the Component URL of `ReviewSpotlightPro` and the licence terms (one licence, one site), and a License Keys benefit issues a key with an activation limit of 1.
- **Single use:** licence terms plus the Polar key. A browser-side check can always be removed by a buyer who reads the code; see `docs/framer/publishing.md`.
