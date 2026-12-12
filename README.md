# Replyora

**Replyora** is a private, single-owner, phone-first Instagram automation dashboard built on **official Meta/Instagram APIs only**. It is inspired by the public workflow patterns of comment-to-DM automation tools, but it is an original product with no copied branding, source code, or proprietary assets.

> **Status:** foundation/MVP build. Core flows are implemented with honest capability gating. Features that depend on Meta App Review, live permissions, or undocumented APIs are marked as conditional/unavailable in-app and in the docs.

## What it does (core)

- **Owner-only access** — single owner login, no public sign-up, no multi-tenant billing.
- **Instagram connection (official OAuth)** — Meta OAuth start/callback routes, signed single-use state, server-side token exchange, encrypted token storage model, disconnect/reconnect flow.
- **Webhook receiver** — Meta webhook verification (GET) and signed event intake (POST) with signature verification, payload validation, and idempotency keys.
- **Comment-to-DM automations** — keyword/any-comment matching, public-reply variants (optional), private-reply flow, opening DM with a reply button, postback continuation, Drive/HTTPS link delivery, safe fallback handling.
- **Queue + safety** — idempotent event handling, rate-aware send queue, retry/backoff for retryable errors, dead-letter state, global/per-automation pause.
- **Analytics** — honest event-sourced metrics (sent/failed/triggered/button-tap/redirect click). No fabricated reads/deliveries/downloads.
- **Premium mobile-first UI** — overview, automations, flow builder, inbox, audience, analytics, resources, forms, FAQ, settings, health, and legal pages.
- **Legal & privacy** — Privacy Policy, Terms, and Data Deletion pages (drafts for review).

## Non-negotiable rules

- Official Meta/Instagram APIs only. **No scraping, no unofficial endpoints, no password/session-cookie collection.**
- No secrets in client code, logs, or git. Secrets are server-side env vars only.
- No fake analytics. Metrics are derived from real events or clearly labelled.
- “Unlimited” = no arbitrary product paywalls. Platform rate limits/quotas still apply and are shown honestly.
- Follow verification is **not assumed**. The UI only treats follow status as verified if an official, permissioned API capability is confirmed; otherwise it shows an explicit unverified/manual option.

## Tech stack (free-first)

- **Next.js 14 (App Router) + TypeScript + Tailwind CSS**
- **Supabase (Postgres + RLS)** for data/auth-ready storage (free tier)
- **Vercel**-compatible deployment (free tier)
- **Recharts** for charts, **@xyflow/react** for the flow builder, **Framer Motion** for subtle motion
- **Google Drive share links** (owner-pasted) for resource delivery — no large file proxying

## Quick start (local)

1. Install deps:
   ```bash
   npm install
   ```
2. Copy env template and fill values (names/purpose are documented inside):
   ```bash
   cp .env.example .env.local
   ```
3. Run the dev server:
   ```bash
   npm run dev
   ```
4. Open http://localhost:3000

> Without Supabase/Meta env vars the app still boots in a safe "setup needed" mode so you can review the UI. Live Instagram actions require real Meta app configuration and approved permissions.

## Environment variables

See [`.env.example`](./.env.example) for the full list (names and purpose only). **Never commit real values.**

## Supabase setup

1. Create a Supabase project (free tier).
2. Apply the SQL files in [`supabase/migrations`](./supabase/migrations) in numeric order before deploying. Existing installations should run only unapplied migrations. `0002` adds live reporting and imports historical resource redirect requests.
3. Confirm RLS is enabled (the migration enables it).
4. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in your environment.

## Analytics and optional AI Assistant

Analytics uses UTC event dates, not the old `analytics_daily` table. Select up to 366 days and an optional automation. The comparison period is the preceding equal number of days. See [metric definitions and attribution](docs/ARCHITECTURE.md#reporting). For tracked delivery, use a resource library URL in the automation’s link field and set `NEXT_PUBLIC_APP_URL` to your HTTPS origin.

**AI is optional, read-only and off until configured.** Set `AI_CHAT_URL` to the full trusted HTTPS Chat Completions endpoint (no query string, no redirects), `AI_MODEL` to that provider’s model ID, and `AI_API_KEY` to its bearer key. The endpoint must accept `model`, `messages` and `max_tokens` and return plain text in `choices[0].message.content`. Review costs, retention and applicable data terms before enabling. These are server-only environment variables; never paste secrets into the chat.

Use **Ask AI** on Analytics or **AI Assistant** in the menu. Each owner question re-reads the report and live queue. The provider receives only the question and up to three prior questions, selected/prior totals, current job counts, up to 15 automation summaries (names, status, scope, match mode, counts), 14 recent active days and top keyword labels, hours and error categories. Filter to a single rule to inspect one outside that list. No raw events, contact IDs, message bodies, resource URLs or database credentials are queried for the prompt. No model-generated SQL, tools or write access. The server binds inline references to actual values and rejects unknown references/unbound digits; verify generated interpretation against the source values. Chat is not saved by Replyora.

## Meta / Instagram setup (official)

See [`docs/META_SETUP.md`](./docs/META_SETUP.md) for the step-by-step checklist and the feasibility/permission notes. Key points:

- Use a Meta Developer app + Instagram use case with **Instagram Login** for Business/Creator accounts.
- Request only the minimum scopes you actually need (see docs).
- Set the OAuth redirect URI to: `${NEXT_PUBLIC_APP_URL}/api/meta/oauth/callback`.
- Configure the webhook callback to: `${NEXT_PUBLIC_APP_URL}/api/meta/webhook` with your `META_WEBHOOK_VERIFY_TOKEN`.
- Keep `META_APP_SECRET`, tokens, and service-role keys server-side only.
- **App Review / Advanced Access** is required for real external accounts beyond roles/testers.

## Project docs

- [`docs/PHASE0_FEASIBILITY.md`](./docs/PHASE0_FEASIBILITY.md) — feasibility matrix, constraints, and honest capability notes.
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — architecture, data model, event taxonomy.
- [`docs/META_SETUP.md`](./docs/META_SETUP.md) — Meta app setup checklist.
- [`docs/TEST_PLAN.md`](./docs/TEST_PLAN.md) — test plan.
- [`docs/PHONE_OPERATIONS.md`](./docs/PHONE_OPERATIONS.md) — phone-only operation guide.

## Security notes

- Owner-only login; no public sign-up.
- Webhook signatures verified server-side (HMAC SHA-256 with app secret).
- OAuth state is random, signed, single-use, short-lived (HttpOnly cookie).
- Access tokens encrypted at rest (AES-256-GCM) using `TOKEN_ENCRYPTION_KEY`.
- RLS on exposed tables; service-role key used only in server routes.
- SSRF guard on outbound HTTP-request nodes (HTTPS only, blocks localhost/private/link-local/metadata ranges, redirect re-check, size/timeout caps).
- No secrets/PII in logs.

## Scripts

- `npm run dev` — local dev
- `npm run build` — production build
- `npm run start` — run production build
- `npm run lint` — lint
- `npm run typecheck` — TypeScript check
- `npm test` — automated tests, including SQL migrations in isolated in-memory PostgreSQL

## License

Private / owner use. Review legal pages before public deployment.
