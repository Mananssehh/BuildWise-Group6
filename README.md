# BuildWise accounts and Stripe sandbox checkout

This update keeps the existing BuildWise Worker and public storefront. Shoppers
can create an account, sign in and out, check out on Stripe, and see their
own test orders. The catalog is sample inventory. The app accepts Stripe
sandbox keys only. No real payments, shipping, or fulfillment occur.
Carts, builds and AI chats still use the current browser's local storage.
Test accounts do not have email verification or password reset.

## Publish the update

In Terminal, open this extracted folder. Use Node.js 22 or newer. Use the
same Cloudflare login you deployed BuildWise with.

```bash
npm ci
npx --yes wrangler@4.170.0 d1 create buildwise-store --binding DB --update-config
npx --yes wrangler@4.170.0 d1 migrations apply DB --remote
npx --yes wrangler@4.170.0 deploy
```

Create the D1 database once. The create command should add a DB binding with a
database UUID to wrangler.jsonc. If the database exists, reuse that UUID rather
than creating another database. The Worker name stays buildwise-team-demo.

## Configure the Stripe sandbox

1. In the Stripe Dashboard, create or open a sandbox. Create a restricted test
   key with Checkout Sessions write access.
2. Run the command below and paste the test key at the Terminal prompt.
3. In your Stripe sandbox's Workbench, add a webhook destination for your
   Worker URL plus /api/stripe/webhook. Use snapshot events and select
   checkout.session.completed, checkout.session.async_payment_succeeded,
   checkout.session.async_payment_failed and checkout.session.expired.
4. Copy the destination's signing secret and enter it with the second command.
   Keep both values in Cloudflare secrets.

```bash
npx --yes wrangler@4.170.0 secret put STRIPE_API_KEY
npx --yes wrangler@4.170.0 secret put STRIPE_WEBHOOK_SECRET
```

## Test the complete flow

1. Open the shop on your workers.dev URL and add a part.
2. Click Cart, then Test checkout. Create an account and return to checkout.
3. Enter Stripe's test card 4242 4242 4242 4242 with a future date and a
   three-digit CVC. Stripe returns you to Order history.
4. If you see Awaiting confirmation, click Refresh order status. After Stripe's
   signed webhook reaches the Worker, the order shows Paid (test).
5. Open Account, log out, sign back in and check that the order is still there.

The Worker prices orders from its own catalog and stores orders in D1. The
return URL can display order status. It cannot mark an order paid. Before
accepting real orders, connect a live Stripe account and implement inventory,
tax, shipping, fulfillment, and account recovery appropriate for your store.
