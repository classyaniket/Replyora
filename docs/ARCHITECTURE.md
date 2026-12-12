# Replyora Architecture

## Overview

Replyora is a single-owner Next.js (App Router) app with server-side API routes for Meta OAuth, webhooks, queue processing, and data access. Supabase Postgres stores configuration and event data. The browser talks only to Replyora server routes (never directly to Meta with secrets).

```text
Instagram user comments/DMs
        |
        v
Meta Webhooks  ----------------------+
        |                           |
        v                           v
/api/meta/webhook (verify+ingest)   Meta OAuth
        |                           |
        v                           v
 normalize + idempotency        /api/meta/oauth/*
        |                           |
        v                           v
 automation matcher            encrypted token store
        |                      (Supabase)
        v
 send_queue (Supabase)
        |
        v
 /api/queue/process (drain)
        |
        v
 Meta Graph API (server-side only)
        |
        v
 event_logs / analytics
        |
        v
 Owner dashboard (Next.js UI)
```

## Key modules

- `src/lib/meta/*` — OAuth, signature verification, Graph API client, constants.
- `src/lib/automations/*` — keyword matcher, webhook normalization, engine, CRUD store.
- `src/lib/queue/*` — enqueue + batch processor with backoff.
- `src/lib/crypto/*` — AES-256-GCM token encryption.
- `src/lib/security/*` — SSRF guard for outbound HTTP actions.
- `src/lib/data.ts` — server-side reads (Supabase only; missing configuration and read failures have explicit unavailable states).
- `src/app/api/*` — route handlers.
- `supabase/migrations/*` — schema and RLS.

## Data model (summary)

Apply `supabase/migrations/*.sql` in numeric order.

Core tables:
- `connected_accounts` — Instagram account metadata/status.
- `instagram_tokens` — encrypted access tokens (server-only access; RLS enabled, no anon policies).
- `automations` — automation config (trigger, keywords, messages, follow gate, safety caps).
- `automation_steps` — flow-builder steps (future execution).
- `processed_webhook_events` — idempotency/dedup.
- `event_logs` — audit/analytics event trail.
- `send_queue` — outbound message jobs with retry state.
- `contacts` — audience records from observed events.
- `analytics_daily` — original, unpopulated table retained for compatibility, not used for reporting.
- `resource_links`, `link_clicks` — link library and redirect click logs.
- `faq_items`, `forms`, `form_submissions` — optional modules.
- `data_deletion_requests`, `audit_logs` — privacy/compliance.

## Reporting

`replyora_analytics` is a service-only, security-invoker Postgres aggregate over `event_logs`. It filters UTC calendar days (inclusive, 1–366 days) and optionally an automation ID, compares the immediately preceding equal-length period and returns counts, ranked breakdowns and current automation metadata. Counts are not sampled from the paginated log. A day with no rows is zero only after a successful query. Today may be partial. The overview, CSV, analytics and automation list use `src/lib/analytics/metrics.ts` for consistent definitions; the list uses lifetime counts via `automations_with_activity`.

- Triggers count matched comment rules, including any-comment matches. Keywords count only recorded matched keywords. Raw inbound comments and ordinary DMs are account-wide, not attributable to a rule.
- Accepted DMs include private replies (opening DMs are a subset), main DMs and follow-ups. Public replies are separate. Acceptance is sent / (sent + terminal failure); retries and test-mode blocks are not failures. Volumes are not a unique-user conversion funnel.
- Postbacks are attributed when correlated to sent buttons. Identical library URLs in the main link or opening URL field are delivered via signed redirects when `NEXT_PUBLIC_APP_URL` is HTTPS. HMAC tags bind automation and resource, not a person. Direct links are not measured. Redirects can include previews, repeats and shares; they are not downloads. The migration brings existing `link_clicks` into the trail without inferring historical attribution. Media rankings require recorded IDs.

## Event taxonomy

- `comment.received`
- `comment.keyword_matched`
- `dm.private_reply_sent` / `dm.private_reply_failed`
- `dm.postback_received`
- `dm.main_dm_sent` / `dm.main_dm_failed` (also accepts legacy `dm.main_sent` / `dm.main_failed`)
- `dm.opening_dm_sent`
- `queue.enqueued` / `queue.deduped` / `queue.retry_scheduled` / `queue.duplicate_ignored`
- `webhook.unknown_event` / `webhook.processing_error`
- `account.connected` / `account.disconnected` / `account.connect_failed`
- `privacy.data_deletion_requested`
- `link.redirect_clicked`

## Security boundaries

- Browser never receives Meta app secret, access tokens, service role key, or encryption key.
- Webhook POSTs require valid `X-Hub-Signature-256`.
- OAuth state is signed and single-use (cookie nonce + JWT state).
- Tokens encrypted at rest (AES-256-GCM).
- RLS enabled on all tables; no anon policies.
- Outbound HTTP actions (future flow node) must pass SSRF validation.
- Redirect endpoint only redirects to stored HTTPS URLs.

## Queue / delivery model

- Webhook ingest is idempotent (`processed_webhook_events` unique key).
- Each send is enqueued with an idempotency key (prevents duplicate sends on retries).
- Processor claims rows (`queued/retry` -> `processing`) and sends via Meta Graph API.
- Retryable errors (rate limit/transient/server/timeout) get exponential backoff.
- Non-retryable errors (auth/permission/bad request) go to dead-letter/failed.
- Queue drain is triggered after webhook receipt and can also be triggered via protected cron endpoint.

## Known limitations (MVP)

- Follow verification is not claimed unless an official API capability is verified.
- Flow editor is visual + export/local draft; server-side flow execution is a next step.
- Inbox is based on observed events, not full historical sync.
- Analytics "link clicks" are redirect clicks only.
- Vercel serverless is not a durable background worker; cron/queue trigger should be configured for reliability.
