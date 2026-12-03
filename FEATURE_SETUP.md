# BuildWise feature setup

The store initializes the additional product, review, preference, notification,
email queue and retailer-offer tables through idempotent statements when its
catalog first loads. Existing account, session and order tables are retained.

Administrator access uses the email allowlist in ADMIN_EMAILS. The initial
owner requested manansseh14@gmail.com. Sign in with that existing account
to open Admin. Prices are stored in cents and checked by the server during
Stripe checkout. Deactivating a listing removes it from shopping and AI results.

## Email alerts

The implementation uses Resend's HTTPS email API. Set RESEND_API_KEY as a
Cloudflare secret and EMAIL_FROM to a verified sender identity. Customers
enable email alerts under Account > Profile & alerts. Successful Stripe test
payments create one notification and one queued email. The signed Stripe
webhook attempts delivery and retries failed processing through Stripe's
webhook retries. Customers can also send a test alert under Notifications.
The interface reports whether the email provider is configured.

## Benchmarks and upgrade comparisons

Admin's optional measured benchmark fields accept the test name/version, a
positive score and its HTTPS source. Parts with matching test names can be
compared by score. The two original CPUs include sourced Geekbench Browser multi-core chart snapshots dated December 2, 2026. Those aggregate scores can change as new results arrive. An administrator can replace or clear them. Basic specification and
price comparisons work on the sample inventory. Upgrade advisor displays
socket/memory warnings against the selected PC build and measured score changes
when comparable benchmark data exists.

## Retailer prices

Price finder accepts public HTTPS product pages from www.newegg.com,
www.bestbuy.com, and www.microcenter.com. It checks robots.txt restrictions,
uses bounded requests without following redirects, and extracts USD offers
from Product JSON-LD. A listing must match the selected part's model tokens.
Unsupported, blocked, redirected or unstructured pages display a failure.
Shopping links remain available. Successful checks are timestamped, cached in
D1 and sorted by advertised price. Shipping, tax and retailer stock require
confirmation on the retailer's page.

## Payment mode

Checkout retains Stripe sandbox mode. Confirm the Stripe test API key and the
BuildWise webhook signing secret are configured. A completed payment in this
prototype records a test order and notification.
