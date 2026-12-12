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
 standard messages OR published graph (flow_runs)
        |
        v
 send_queue (Supabase)
        |
        v
 /api/queue/process (drain)
        |
        v
 Meta Graph API / configured HTTPS action (server only)
        |
        v
 event_logs / analytics
        |
        v
 Owner dashboard / scoped report -> optional AI Assistant
```

## Key modules

- `src/lib/meta/*` — OAuth, signature verification, Graph API client, constants.
- `src/lib/automations/*` — keyword matcher, webhook normalization, engine, CRUD store.
- `src/lib/analytics/*` — UTC report loader, metric definitions, signed redirect attribution and event writes.
- `src/lib/assistant/*` — allowlisted report facts, provider contract and evidence binding.
- `src/lib/flows/*` — graph validation/planning, persistence, policy windows, execution and actions.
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
- `automation_steps` — one `step_type = 'flow'` row per saved graph; `config` holds `draft`, `published`, `publishedAt`.
- `flow_runs` — immutable graph snapshot, matched rule revision, condition hits, account/comment/sender IDs, cursor, state, due time, expiry and stop reason.
- `processed_webhook_events` — idempotency/dedup.
- `event_logs` — audit/analytics event trail.
- `send_queue` — outbound jobs with retry state; `flow_run_id` distinguishes graph jobs from standard messages.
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

## AI boundary

`POST /api/assistant` checks the signed owner session. The browser supplies only the question, date/automation filter and up to three prior questions. Each request reads `replyora_analytics` again plus exact counts of pending (`queued`, `retry`, `processing`) and failed (`failed`, `dead_letter`) jobs. The queue is a current snapshot, not limited by event dates. Failed reads stop before provider I/O.

Only the bounded facts in `assistant/facts.ts` and questions go to the configured Chat Completions endpoint. There are no SQL, retrieval, action or write tools. Rule names and keyword labels are untrusted text; do not put secrets or personal information in them. Responses are rendered as text, not executable HTML. Evidence keys are resolved against values held by the server. Unknown keys, missing citations, unbound digits and incomplete responses fail closed. This protects source values, **not** the model’s interpretation. The owner can inspect source values and open the corresponding report. Replyora does not persist chat history; provider retention is independent.

## Flow execution

- Owner `PUT /api/flows/[id]` writes `draft`, `publish` or `unpublish` with the prior `updated_at` revision (null on creation). A stale tab receives 409. Drafts can be incomplete; publication requires a valid v1 graph, valid trigger settings, available resources/actions and a supported follow-gate mode. No executable code is accepted. The editor, preview and server share the schema and planner.
- One comment trigger, at most 40 nodes and 80 edges, no cycles, dangling or disconnected steps. Conditions branch on comment contains/equality, matched keyword, media ID or prior button interaction. The planner stores **matching node IDs**, not a second copy of the inbound comment. The original signed webhook receipt is still private data. A message is a public reply, DM or delayed follow-up. A button attaches to the preceding DM. A delay is 1–1439 minutes. Other nodes are HTTPS action and end.
- Rules use the existing post scope, exclusions and keyword matcher. First eligible match wins, ordered by creation time then ID. A published graph **replaces**, rather than supplements, classic replies. A graph read or validation failure never falls back to another sequence. Start locks the connected account, active rule revision and published graph. `next_post` means the first matching event with a media ID, not independent discovery of a newly uploaded post. The rule auto-pauses, allowing the already-consumed run to finish.
- Every launch snapshots the graph; republishing affects future matches. A ready run advances through pure conditions until a delay, end or side effect. A queue insert atomically claims its cursor; only a successful send can advance it to `ready`, `waiting` or `completed`. Retry keeps it queued. A terminal job failure fails the run. Pause, gate changes, account disconnect or unpublish cancel unfinished runs. Queued jobs check eligibility again on claim. An already-issued request may still finish. Deleting the automation cascades its graph and runs.
- One private reply per matched comment before interaction, at most one public reply before interaction. The app uses conservative upper bounds of seven days from a signed comment timestamp and 24 hours from a qualifying tap; missing, expired or invalid windows and live comments are blocked. A quick reply must match the account, original commenter, run and waiting button. Only a successful compare-and-set consumes the wait. An unanswered wait expires after seven days; **waiting itself does not grant sending permission**. Delays and retries never renew permission. Manual confirmation is not proof of a follow. Official follow verification is not supported. Verify current Meta rules independently before rollout.
- A configured action posts JSON `{ event, jobId, automationId, runId }` to the server-side `FLOW_ACTIONS[event]` with `Idempotency-Key: <jobId>`. No inbound text, recipient ID, Meta credential, arbitrary header or caller-specified destination. Use trusted, idempotent receivers; 429/5xx can be retried. Only 2xx advances the graph. No redirects or response-driven actions. Network errors with ambiguous outcomes are not retried automatically for actions.

## Event taxonomy

- `comment.received`
- `comment.keyword_matched` / `comment.any_matched`
- `dm.private_reply_sent` / `dm.private_reply_failed`
- `dm.postback_received`
- `dm.main_dm_sent` / `dm.main_dm_failed` (also accepts legacy `dm.main_sent` / `dm.main_failed`)
- `dm.opening_dm_sent` / `dm.opening_dm_failed`
- `dm.public_comment_reply_sent` / `dm.public_comment_reply_failed`
- `follow_up.scheduled` / `follow_up.cancelled` / `dm.follow_up_dm_sent` / `dm.follow_up_dm_failed`
- `flow.draft_saved` / `flow.published` / `flow.unpublished`
- `flow.started` / `flow.queued` / `flow.waiting` / `flow.resumed` / `flow.delayed` / `flow.completed` / `flow.cancelled` / `flow.failed`
- `flow.start_blocked` / `flow.start_failed` / `flow.button_ignored` / `flow.action_sent` / `flow.action_failed`
- `queue.cancelled` / `queue.unknown_outcome` / `send.test_blocked`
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
- HTTPS actions are server-allowlisted; the client pins a checked public DNS result while retaining TLS hostname validation. Requests have time/size limits and reject redirects.
- Redirect endpoint only redirects to stored HTTPS URLs.

## Queue / delivery model

- Webhook ingest is idempotent (`processed_webhook_events` unique key).
- Unique idempotency keys prevent creating duplicate jobs. They do not guarantee exactly-once delivery across a network boundary.
- `claim_reply_job` serializes admission, checking due time, status, attempt number, window, run state, `MAX_SENDS_PER_MINUTE` and the rule’s hourly cap. In-flight jobs count against both limits. The advisory lock is released before network I/O. Jobs without a verified window from the legacy worker are cancelled on claim.
- The worker persists an outcome only for a `processing` job. Database triggers log that outcome and update the graph in the same transaction. A worker interrupted in-flight is dead-lettered after ten minutes, with unknown outcome logged separately from confirmed API failures.
- Retryable errors (rate limit/transient/server/timeout) get exponential backoff.
- Non-retryable errors (auth/permission/bad request) go to dead-letter/failed.
- Each signed webhook attempts a small drain. Schedule the protected `GET`/`POST /api/queue/process` endpoint with a bearer cron secret for delays and retries. It accepts `limit` from 1 to 25 (default 10), with up to three rounds per drain inside the job budget.

## Known limitations (MVP)

- Follow verification is not claimed unless an official API capability is verified.
- The engine starts only on eligible matching comments; arbitrary DM triggers and live comments are not enabled. Starter browser drafts do not run until imported and published on an automation.
- Inbox is based on observed events, not full historical sync.
- Analytics "link clicks" are redirect clicks only.
- Vercel serverless is not a durable background worker; cron/queue trigger should be configured for reliability.
