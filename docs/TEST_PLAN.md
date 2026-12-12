# Replyora Test Plan

## Automated checks

Run from the repository root with Node.js 22:

```bash
npm ci
npm test
npm run typecheck
npm run lint
npm run build
```

Tests execute the migrations in isolated in-memory PostgreSQL (PGlite) and check role boundaries, event totals above the REST row cap, UTC date buckets, comparisons, CSV, redirect attribution, AI request/evidence contracts, graph policy, queue claims and run transitions. The provider contract test intercepts network I/O. Tests never seed a deployed database, send Instagram messages or incur AI usage. The checks below are separate acceptance steps, not claims about a live deployment.

## A. Auth / owner access
- [ ] Login fails with wrong password.
- [ ] Login succeeds with correct password.
- [ ] Session cookie is HttpOnly and not accessible to JS.
- [ ] Unauthenticated user is redirected to `/login` when owner auth is configured.
- [ ] Logout clears session.

## B. Meta OAuth
- [ ] Start route redirects to Meta authorize URL with signed state.
- [ ] Callback rejects missing/invalid/expired/replayed state.
- [ ] Callback rejects when nonce cookie is missing/mismatched.
- [ ] Successful callback stores encrypted token and connected account.
- [ ] Disconnect deletes tokens and marks account disconnected.

## C. Webhooks
- [ ] GET verification returns challenge only for valid verify token.
- [ ] POST rejects invalid signature.
- [ ] POST rejects malformed JSON.
- [ ] Duplicate event (same idempotency key) is ignored.
- [ ] A matching eligible comment creates a single trigger event and starts either standard replies or one published flow, never both. Ignore self-comments and configured reply exclusions.
- [ ] Unknown event is logged safely.

## D. Matcher
- [ ] `any` mode matches any non-empty comment.
- [ ] `contains` matches keyword phrase case-insensitively (default).
- [ ] `exact` matches only exact normalized text.
- [ ] Exclude keywords block matches.
- [ ] Reply-to-comment is ignored when configured.

## E. Sending / queue
- [ ] Private reply uses comment_id recipient.
- [ ] Main DM uses sender/recipient ID only after postback.
- [ ] One private reply per comment (dedup key).
- [ ] Rate-limit error is retried with backoff.
- [ ] Permission/auth/bad request errors are not retried.
- [ ] Dead-letter rows visible in health/queue.

## F. Follow gate
- [ ] Official-verified mode does NOT claim verification unless capability is configured.
- [ ] Manual mode labels confirmation as unverified.
- [ ] No follower-count-based verification.

## G. Links
- [ ] Invalid URL rejected.
- [ ] Non-HTTPS URL rejected.
- [ ] Drive link warning shown.
- [ ] Redirect logs click and redirects to HTTPS target only.

## H. Analytics
- [ ] With the database disabled or a migration missing, display setup/unavailable states, not sample data or synthetic totals.
- [ ] Compare the dashboard and 14-day Analytics totals to `event_logs`. Check UTC midnight boundaries and the preceding period. Try a day without any events.
- [ ] Compare all automations to one saved rule. Account-wide received counts are excluded on a rule. Confirm any-comment triggers are distinct from matched keywords.
- [ ] Confirm an opening DM counts once as a private reply. Public replies and actions are not DMs. Retries/test skips are not terminal API failures.
- [ ] Open a signed resource link; attribution is scoped to its resource and rule. A modified signature should still redirect but have no automation attribution.
- [ ] Switch chart series, filter the log by status/type and paginate. Only the log changes when filtering log rows.
- [ ] No "read/download/verified follower" metrics shown without real source.
- [ ] CSV export matches displayed metric rows.

## I. Security
- [ ] No secrets in client bundle.
- [ ] RLS enabled on all tables.
- [ ] Service role key used only server-side.
- [ ] SSRF guard blocks localhost/private IP/metadata URLs.
- [ ] Webhook signature required.

## J. Mobile
- [ ] Login, dashboard, automation editor usable on 360px width.
- [ ] Bottom nav works on Android Chrome.
- [ ] Forms and tables scroll/stack correctly. Check canvas after rotation and use the step and branch selectors without dragging.

## K. AI Assistant (optional)
- [ ] No provider credentials → setup instructions. Signed-out assistant POST → 401. Invalid dates, injected facts, excess context or long questions → 400 when configured.
- [ ] From Analytics, open Ask AI. Compare its dates, selected automation and source values with the report. Create another event and ask again; old answers must not be treated as data.
- [ ] Verify that current queue counts reflect queued/retry/processing vs failed/dead-letter rows and respect the rule filter. Check that changing scope clears the chat.
- [ ] Check with a controlled endpoint that secrets, contact identifiers, message bodies, raw event logs and media IDs are not in the prompt. A database read failure must not send a question. A provider failure must not show a guessed answer.

## L. Flow Builder
- [ ] With a saved rule, open the flow. Check the initial message variants. Save an incomplete draft, reload, ensure it persists and that publishing is blocked. Try a stale tab (409) and an unauthenticated PUT (401).
- [ ] Configure a condition with distinct Yes/No destinations. Test a matching comment, excluded term, alternate branch and button wait. Preview must not write events, send messages or invoke HTTPS actions.
- [ ] Reject cycles, missing destinations/resources, unsupported gate modes, a second pre-tap DM and out-of-range delays. Import/export a draft. Ensure a browser draft never runs on its own.
- [ ] Publish a graph for a draft automation; no run until active. Test force mode first. Only with approved test credentials and deliberate live sending enabled, verify a fresh eligible comment produces one opening reply and a waiting run. Replay must not create another reply.
- [ ] Only a matching sender/account and current wait can resume. Check the resource DM and a delayed follow-up. Confirm no early send, no duplicate after another queue drain, no send after expiry, and completion in Latest runs and Analytics.
- [ ] Save another draft while published. Confirm current live matches still use the published version. Republish while waiting; existing runs retain their graph. Verify cancellation on pause, unpublish and disconnect, and standard replies after unpublishing on an active rule.
- [ ] Check a configured HTTPS action with a trusted test receiver. Verify minimal body, stable Idempotency-Key on a retry, no redirects, and no calls in forced test mode. Never target production services for these tests.

## Suggested manual smoke test (local)

```bash
cp .env.example .env.local
# Configure a dedicated test project; apply migrations in numeric order.
# Set REPLYORA_FORCE_TEST_MODE=true before starting.
npm run dev
```

1. Open `/login` and sign in.
2. Open `/dashboard` and `/automations/new`.
3. Save a test automation (requires Supabase configured). Use the local matcher and path preview before activating it.
4. Hit webhook verification URL with the expected query params.
5. POST a signed webhook matching the connected test account and rule. Confirm the event trail and test-mode block, **not** a successful send.
