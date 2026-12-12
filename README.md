# Replyora

**Replyora** is a private, single-owner, phone-first Instagram automation dashboard built on **official Meta/Instagram APIs only**. It is inspired by the public workflow patterns of comment-to-DM automation tools, but it is an original product with no copied branding, source code, or proprietary assets.

> **Status:** Single-owner app. Publishing a flow or enabling AI is opt-in. Live messaging depends on current Meta permissions, review and account capabilities; validate with a test account before enabling a production automation.

## What it does (core)

- **Owner-only access** — single owner login, no public sign-up, no multi-tenant billing.
- **Instagram connection (official OAuth)** — Meta OAuth start/callback routes, signed single-use state, server-side token exchange, encrypted token storage model, disconnect/reconnect flow.
- **Webhook receiver** — Meta webhook verification (GET) and signed event intake (POST) with signature verification, payload validation, and idempotency keys.
- **Comment-to-DM automations** — keyword/any-comment matching, public-reply variants (optional), private-reply flow, opening DM with a reply button, postback continuation, Drive/HTTPS link delivery, safe fallback handling.
- **Flow Builder** — saved drafts and published comment workflows, branching, quick-reply waits, tracked links, scheduled follow-ups, optional HTTPS actions and run history.
- **Queue + safety** — idempotent event handling, rate-aware send queue, retry/backoff for retryable errors, dead letters, per-automation pause and global test mode.
- **Analytics** — event-based date comparisons, interactive charts, automation drilldowns, keyword/media/time breakdowns, event log and CSV. No fabricated reads, deliveries or downloads.
- **AI Assistant** — optional owner-only questions with live report and queue evidence from Supabase.
- **Premium mobile-first UI** — overview, automations, flow builder, inbox, audience, analytics, resources, forms, FAQ, settings, health, and legal pages.
- **Legal & privacy** — Privacy Policy, Terms, and Data Deletion pages (drafts for review).

## Non-negotiable rules

- Official Meta/Instagram APIs only. **No scraping, no unofficial endpoints, no password/session-cookie collection.**
- No secrets in client code, logs, or git. Secrets are server-side env vars only.
- No fake analytics. Reports use recorded events. A failed query shows an unavailable state, never sample data.
- “Unlimited” = no arbitrary product paywalls. Platform rate limits/quotas still apply and are shown honestly.
- Follow verification is **not assumed**. The UI only treats follow status as verified if an official, permissioned API capability is confirmed; otherwise it shows an explicit unverified/manual option.

## Tech stack (free-first)

- **Next.js 14 (App Router) + TypeScript + Tailwind CSS**
- **Supabase (Postgres + RLS)** for data/auth-ready storage (free tier)
- **Vercel**-compatible deployment (free tier)
- **Recharts** for charts, **@xyflow/react** for the flow builder, **Framer Motion** for subtle motion
- **Google Drive share links** (owner-pasted) for resource delivery — no large file proxying

## Quick start (local)

1. Use Node.js 22 and install dependencies:
   ```bash
   npm ci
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
2. Apply the SQL files in [`supabase/migrations`](./supabase/migrations) in numeric order before deploying. Run **only unapplied** migrations:
   - `0001_init.sql` — original schema (skip on existing PR #1 installs).
   - `0002_event_analytics.sql` — reporting views/RPC; imports existing resource redirect requests without inventing attribution.
   - `0003_flow_engine.sql` — graph storage constraints, run state, queue admission and transactional outcome events. Required even for standard replies.
3. Confirm RLS is enabled (the migration enables it).
4. Configure `APP_SESSION_SECRET`, `OWNER_PASSWORD`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. With a configured database, a valid owner session is required to use the workspace.

**Upgrade from PR #1:** Back up first. Apply the migrations during a coordinated rollout with the old worker and webhook drains stopped; do not run old and new workers together. Outcome and redirect logging move into Postgres. Legacy pending jobs without a verifiable messaging window are cancelled on claim, not blindly sent. Existing automations continue to use standard replies until you explicitly publish a flow.

## Publish a flow

1. Save an automation with its trigger, keywords and safety settings. Keep it in draft while designing. Open **Flow Builder** and choose that automation. The initial canvas uses the first configured variants, not all alternatives. `/flows/starter` remains a browser-only design/export tool. Importing JSON never publishes it.
2. Connect steps by dragging or via **Node properties → Next step**. A condition needs separate Yes/No destinations. Add a button directly after the first DM to wait for an interaction before sending more. A follow-up requires a delay first. Attach a saved resource to insert a signed redirect at `{resource_link}` or append it to the text.
3. **Test path without sending** previews an eligible comment, branches and taps locally. **Save draft** does not affect execution. **Publish** validates the current graph and replaces standard messages for **new matches**; it does not activate a draft automation. Inspect **Latest runs** and the automation’s Analytics. **Unpublish** restores standard replies and stops outstanding runs. Already-issued network requests cannot be recalled.
4. Configure a trusted scheduler to call `POST /api/queue/process` regularly (for example every minute) with `Authorization: Bearer $CRON_SECRET`. GET is also supported. Use your deployed HTTPS origin, keep the token in the scheduler’s secret store and check that its cadence suits your delays. The webhook attempts a small drain, **not** a background timer. Delayed steps, retries, expired waits and long flows require subsequent drains.
5. Verify approved Meta permissions and payloads on an account you control. `REPLYORA_FORCE_TEST_MODE=true` blocks real messages and flow actions; it cancels rather than simulates runs. Only activate production rules when ready.

Optional `FLOW_ACTIONS` is a server-only JSON object mapping action names to trusted HTTPS webhook URLs. Leave it empty to disallow actions. The editor selects a configured **name**, never a URL. Review the [execution model and payload](docs/ARCHITECTURE.md#flow-execution) and use receivers that deduplicate requests.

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
- SSRF guard on outbound HTTP-request nodes (HTTPS only, blocks localhost/private/link-local/metadata ranges, no redirects, DNS pinning, size/timeout caps).
- Protect webhook receipts, queue payloads and event logs as private data. Set an appropriate retention and deletion policy.

## Scripts

- `npm run dev` — local dev
- `npm run build` — production build
- `npm run start` — run production build
- `npm run lint` — lint
- `npm run typecheck` — TypeScript check
- `npm test` — automated tests, including SQL migrations in isolated in-memory PostgreSQL

## License

Private / owner use. Review legal pages before public deployment.
