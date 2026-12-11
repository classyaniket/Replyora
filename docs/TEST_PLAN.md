# Replyora Test Plan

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
- [ ] Comment event creates event log and enqueues private reply.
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
- [ ] Dashboard metrics come from stored events/metrics rows.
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
- [ ] Forms and tables scroll/stack correctly.

## Suggested manual smoke test (local)

```bash
npm install
cp .env.example .env.local
npm run dev
```

1. Open `/login` and sign in.
2. Open `/dashboard` and `/automations/new`.
3. Save an automation (requires Supabase configured).
4. Hit webhook verification URL with the expected query params.
5. POST a signed webhook payload and confirm event log + queue rows.
