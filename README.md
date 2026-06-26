# MoodInk Storefront

MoodInk is a bilingual digital storefront for hand-drawn doodles, themed packs and color-in resources. It is built as a lightweight static frontend connected to Supabase, Stripe Checkout and Resend.

Live site: https://moodink.es

## What This Project Shows

- Responsive storefront built with HTML, CSS and vanilla JavaScript.
- Bilingual ES/EN interface.
- Product catalog, filters, product previews and cart flow.
- Supabase Auth integration for sign up, login, recovery and purchase history.
- Stripe Checkout integration through Supabase Edge Functions.
- Stripe webhook flow that marks orders as paid.
- Resend purchase emails with ZIP download links.
- Hostinger-ready static deployment structure.

## Tech Stack

- HTML5
- CSS3
- Vanilla JavaScript
- Supabase Auth
- Supabase Postgres
- Supabase Edge Functions
- Stripe Checkout
- Stripe Webhooks
- Resend
- Hostinger

## Repository Notes

This is a portfolio-safe version of the project.

Commercial catalog images and paid ZIP downloads are intentionally not included. The production site serves those assets privately from the deployed hosting environment. Example config files use placeholders, so local checkout and payment flows require your own Supabase and Stripe configuration.

## Structure

```text
moodink_deploy/
├── index.html
├── styles.css
├── main.js
├── .htaccess
├── lib/
│   ├── manifest.js
│   ├── supabase-config.js
│   └── payment-config.js
└── assets/
    ├── hero-video.mp4
    ├── img/
    ├── catalog/
    └── downloads/

supabase/
├── schema.sql
├── functions/
└── email-templates/

docs/
└── DOCUMENTACION_TECNICA.md
```

## Local Preview

Open `moodink_deploy/index.html` directly in a browser, or serve the folder with a local static server.

Checkout, auth and purchase emails need configured Supabase Edge Functions and secrets. See:

```text
docs/DOCUMENTACION_TECNICA.md
supabase/README.md
```

## Security

No secret keys are stored in this repository. The following must only exist as Supabase Edge Function secrets or provider dashboard values:

- Stripe secret key
- Stripe webhook signing secret
- Supabase service role key
- Resend API key

The Supabase anon key is public by design, but this portfolio version uses placeholders to avoid coupling the repository to the production backend.

