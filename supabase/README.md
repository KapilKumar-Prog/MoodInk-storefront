# MoodInk Supabase

Documentacion global del proyecto:

`../docs/DOCUMENTACION_TECNICA.md`

Este directorio contiene solamente la parte backend/Supabase: esquema SQL, Edge Functions y plantillas de email.

## Auth

1. Create a Supabase project.
2. Copy the project URL and anon public key into `moodink_deploy/lib/supabase-config.js`.
3. In Supabase Auth, enable email confirmations.
4. Configure SMTP so verification and recovery emails are sent from `doodles@moodink.es`.
5. Add the production domain to Auth redirect URLs.

## Database

Run `schema.sql` in the Supabase SQL editor. It creates profiles, orders and order item tables with row level security policies for customer access.

If Supabase blocks API access on a new project even with RLS configured, review explicit grants for `anon` and `authenticated`. RLS should remain enabled; grants only expose the table to the API layer and RLS decides which rows are visible.

## Stripe Checkout

Deploy `functions/create-checkout-session`, `functions/stripe-webhook` and `functions/auth-email-status` as Supabase Edge Functions.

Set these Edge Function secrets in Supabase:

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `SERVICE_ROLE_KEY`
- `RESEND_API_KEY`
- `SITE_URL`
- `ALLOWED_ORIGIN`
- `DOWNLOAD_BASE_URL`
- `PURCHASE_EMAIL_FROM`

Recommended test values:

- `SITE_URL=https://moodink.es`
- `ALLOWED_ORIGIN=https://moodink.es`
- `DOWNLOAD_BASE_URL=https://moodink.es`
- `PURCHASE_EMAIL_FROM=MoodInk <doodles@moodink.es>`

### Switch Stripe to live mode

Use live Stripe keys only after Stripe has approved/activated the account.

1. In Stripe, switch from test/sandbox data to live data.
2. Go to Developers > API keys and copy the live secret key.
3. In Supabase Edge Functions > Secrets, replace `STRIPE_SECRET_KEY` with the live secret key. It must start with `sk_live_` or be a live restricted key with Checkout permissions.
4. In Stripe live mode, create a webhook endpoint pointing to:

   `https://epzbfriyipztvptjiwdt.supabase.co/functions/v1/stripe-webhook`

5. Select these live events:

   - `checkout.session.completed`
   - `checkout.session.expired`

6. Copy the live webhook signing secret and replace `STRIPE_WEBHOOK_SECRET` in Supabase. This secret is different from the test webhook secret.
7. Make one small real purchase, confirm the order becomes `paid`, confirm the purchase email arrives, then refund it from Stripe if needed.

Then put the deployed checkout function URL in `moodink_deploy/lib/payment-config.js`.

`auth-email-status` lets the login form show a clearer message when the email does not exist or when the password is incorrect. It uses `SERVICE_ROLE_KEY` only inside Supabase Edge Functions, never in the browser.

Webhook endpoint for Stripe:

`https://epzbfriyipztvptjiwdt.supabase.co/functions/v1/stripe-webhook`

Listen to these Stripe events:

- `checkout.session.completed`
- `checkout.session.expired`

Purchase emails are sent through Resend when `RESEND_API_KEY` is configured. The email links to ZIP files stored in `assets/downloads`.

The purchase webhook sends one ZIP link per purchased product/pack, not one link per individual image.

Auth confirmation email template:

`email-templates/confirm-signup.html`

Password recovery email template:

`email-templates/recovery.html`
