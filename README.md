# JagX Posters

Paste a TikTok link, get AI-generated viral titles/hashtags/descriptions, and
post or schedule straight to your YouTube channel.

## Development

You need Bun (or Node.js) installed.

```sh
git clone <this-repository-url>
cd <repository-name>
bun install
bun run dev
```

Copy `.env.example` (or see `.env`) and fill in:

- `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SERVICE_ROLE_KEY` — from your Supabase project's API settings
- `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` — same Supabase project, exposed to the client
- `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` — from Google Cloud Console (OAuth 2.0 Client, "Web application" type)
- `RAPIDAPI_TIKTOK_KEY` — from your RapidAPI TikTok scraper subscription
- `NVIDIA_API_KEY` — free key from [build.nvidia.com](https://build.nvidia.com) (NVIDIA NIM), used for AI metadata generation with an open-source model
- `PAYSTACK_SECRET_KEY` — from a Paystack **Individual/"Starter Business"** account (no CAC/business registration required, just BVN + a personal bank account) at [dashboard.paystack.com](https://dashboard.paystack.com)

## Premium (Pro) plan

Free accounts get 5 AI generations and 5 posts per month. Pro (₦2,500/mo via
Paystack) removes those caps, unlocks bulk TikTok import, richer AI output
(more tags/longer descriptions), and deeper analytics (best time to post,
20-video breakdown instead of 6).

The emails `gbadamositajudeeneh@gmail.com`, `gbadamositajudeenwan@gmail.com`,
and `jagwazorld@gmail.com` always get Pro automatically (see the allowlist in
`src/lib/billing.server.ts`) — no payment needed.

**Paystack webhook setup:** in the Paystack dashboard → Settings → API Keys &
Webhooks, set the webhook URL to:
```
https://<your-deployed-domain>/api/public/paystack/webhook
```
This is what actually activates a user's Pro plan after a successful payment
— without it, payments go through but the account never gets upgraded.

**Never commit real secrets** to `vercel.json` or any other tracked file — set
them in your hosting provider's dashboard (e.g. Vercel → Project Settings →
Environment Variables) instead.

## Google OAuth redirect URI

In Google Cloud Console → APIs & Services → Credentials → your OAuth client →
"Authorized redirect URIs", add exactly:

```
https://<your-deployed-domain>/api/public/youtube/callback
```

for every domain you actually use (production domain, and each Vercel preview
domain if you test there). A mismatch between this list and the app's actual
origin is what causes `Error 400: redirect_uri_mismatch`.

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS
- Supabase
- NVIDIA NIM (open-source LLMs)
