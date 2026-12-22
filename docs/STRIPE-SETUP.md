# Turn on Friprep payments

The website already has Google sign-in, beta access and a $8.99 USD monthly subscription flow. Stripe still needs your account-specific settings. Enter secret values directly in Vercel; do not send them in chat or put them in the repository.

## 1. Set up the monthly price in Stripe

Start in Stripe's sandbox/test mode. In **Product catalog**, add a product named **Friprep Full Access**, with a **recurring** price of **$8.99 USD**, billed **monthly**. No free trial is configured by this integration.

Copy the price ID beginning `price_`. Under **Developers → API keys**, get the secret key for that same sandbox (beginning `sk_test_`). The website uses hosted Checkout, so a publishable key is not required in its frontend.

## 2. Let Stripe notify the website

In **Workbench → Webhooks**, add a destination for **your account**, using this endpoint:

`https://www.friprep.com/api/stripe-webhook`

Select these events:

```
checkout.session.completed
checkout.session.async_payment_succeeded
customer.subscription.created
customer.subscription.updated
customer.subscription.deleted
customer.subscription.paused
customer.subscription.resumed
invoice.paid
invoice.payment_failed
invoice.payment_action_required
customer.deleted
```

Open the destination and copy its signing secret beginning `whsec_`. This is different from the API secret key. Use snapshot events, rather than thin events.

## 3. Enable billing management

In Stripe's **Settings → Billing → Customer portal**, save a default configuration. Enable payment-method updates, invoice history and subscription cancellation **at the end of the billing period**. You can instead use a specific portal configuration by adding its `bpc_` ID as `STRIPE_PORTAL_CONFIGURATION_ID` in Vercel.

## 4. Allow the server to save paid access in Firebase

Open the **friprep** Firebase project → gear icon → **Project settings → Service accounts → Firebase Admin SDK → Generate new private key**. Keep the downloaded JSON private.

The complete contents of that JSON file go into the **server-only** Vercel variable `FIREBASE_SERVICE_ACCOUNT_JSON`. Use the new `friprep` project's file, not the retired project. No Firebase Functions or Blaze upgrade is needed for this integration.

If you already configured Google Workload Identity Federation for Vercel, use `GCP_WORKLOAD_IDENTITY_POOL_ID` and `GCP_SERVICE_ACCOUNT_EMAIL` instead. Both must be set; do not configure an incomplete alternative.

## 5. Save the settings in Vercel

Open [byfbsat → Settings → Environment Variables](https://vercel.com/da-vinch/byfbsat/settings/environment-variables). Add:

| Name | Value |
| --- | --- |
| `APP_URL` | `https://www.friprep.com` |
| `STRIPE_SECRET_KEY` | Your Stripe secret API key |
| `STRIPE_PRICE_ID` | The monthly $8.99 USD `price_…` ID |
| `STRIPE_WEBHOOK_SECRET` | The endpoint's `whsec_…` secret |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | The entire private JSON from step 4 |

Keep the existing `DESMOS_API_KEY`. For testing on the production domain, these settings must be enabled for **Production**. Changing environment variables does not update an existing deployment: manually deploy the latest `main` commit afterward. Automatic Git deployments remain disabled.

## 6. Verify before accepting real payments

Use a student Google account, rather than the teacher account, which already has free unrestricted access. Open **Membership & billing** and subscribe in Stripe test mode with its standard successful test card `4242 4242 4242 4242`, any future expiry and any three-digit CVC. Never use real card details in test mode.

Check all of the following:

- Checkout charges $8.99 USD per month and returns to Friprep with full access.
- The webhook destination records successful `2xx` deliveries, including `invoice.paid`.
- Reloading or signing out and back in preserves full access.
- **Manage billing** opens the customer's portal. Cancellation at period end leaves access until the displayed end date.
- A beta-only account still gets only Tests 4 and 9 and the limited hard-question sample.

Before going live, activate your Stripe account yourself, create the same product/price and webhook in **live mode**, and replace all test-mode Vercel values with their live-mode counterparts. Save and redeploy again. A sandbox price or webhook secret cannot be mixed with a live API key. The server keeps sandbox purchases separate from live paid access and creates a fresh billing link when someone subscribes in the new mode. Cancel sandbox subscriptions after testing.

Vercel Hobby is limited to personal, non-commercial use. Choose a hosting plan that permits commercial use before charging customers; no hosting upgrade is performed by this code.

## Google sign-in

The app uses Firebase project `friprep` with Google popup sign-in. Keep Google enabled in **Authentication → Sign-in method** and keep `friprep.com`, `www.friprep.com` and `byfbsat.vercel.app` in **Authentication → Settings → Authorized domains**. The account menu remains available without a paid plan, shows the signed-in email, and lets users sign out before choosing another Google account.

“Payments are not open yet” is a payment-configuration message, not a failed Google sign-in. A user reaching that response has already passed the server's Google-account check.

References: [Stripe subscriptions with Checkout](https://docs.stripe.com/payments/checkout/build-subscriptions), [subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks), [customer portal](https://docs.stripe.com/customer-management), [Firebase Admin setup](https://firebase.google.com/docs/admin/setup), [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin), [Vercel Hobby terms](https://vercel.com/legal/terms).
