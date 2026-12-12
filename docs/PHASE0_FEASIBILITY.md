# Phase 0 — Feasibility & Capability Matrix (Replyora)

**Date:** 2026-12-11 (Asia/Calcutta)  
**Status:** Draft for owner review (no production claims until verified against current Meta docs and live tests)

This document maps the requested Zorcha-style feature set to what can be built **safely and honestly** using official Meta/Instagram APIs, free-tier infrastructure, and a single-owner architecture.

> **Rule:** Nothing here is a promise of delivery until it is verified against the current official Meta documentation and tested with the actual app/account permissions.

## 1) Sources reviewed (re-check before implementation)

### Zorcha (product behavior reference only; no copying)
- https://zorcha.com/in/pricing/
- https://zorcha.com/features/comment-to-dm/
- https://help.zorcha.com/en/articles/16899569-add-an-opening-message-before-your-dm
- https://zorcha.com/l/06b9efb2
- https://help.zorcha.com/en/articles/16899656-which-flow-builder-steps-are-available-on-your-plan
- https://help.zorcha.com/en/articles/16938086-introducing-flow-builder
- https://help.zorcha.com/en/articles/16899615-ask-for-an-email-phone-or-other-details-in-a-quick-automation
- https://help.zorcha.com/en/

### Meta (official)
- https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-instagram
- https://developers.facebook.com/documentation/business-messaging/instagram-messaging/
- https://developers.facebook.com/documentation/business-messaging/instagram-messaging/changelog/
- https://developers.facebook.com/docs/graph-api/overview/rate-limiting/
- https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/
- Instagram Login / Instagram API with Instagram Login docs (verify current URL/name in Meta portal): https://developers.facebook.com/docs/instagram-platform

### Supabase
- https://supabase.com/docs/guides/security
- https://supabase.com/docs/guides/api/securing-your-api

## 2) Feasibility matrix

Legend: **Supported** = feasible with official APIs (subject to permissions/review). **Conditional** = feasible only with specific permissions/product surface/App Review or with constraints. **Not supported / Not verified** = do not promise; needs proof or is not available. **Blocked** = violates rules (scraping/unofficial).

| Feature | Status | Notes / constraints |
|---|---|---|
| Instagram Professional (Business/Creator) OAuth connect | Conditional | Feasible via official Meta OAuth. Exact product route (Instagram Login vs Facebook Login) must be chosen and verified. App Review/Advanced Access may be required for real external users. |
| Webhook verification + receive | Supported | Standard Meta webhook handshake (`hub.challenge`) and signature verification (X-Hub-Signature-256). Must use raw body for signature. |
| Comment webhook ingestion | Conditional | Depends on webhook subscriptions/permissions and account type. Must verify `comments` field availability for the chosen API surface. |
| Keyword matching (any/contains/exact/exclude) | Supported | App-side logic. Deterministic and testable. |
| Public comment reply | Conditional | Possible only where comment reply endpoint/permission is granted (`instagram_business_manage_comments` or equivalent). Must not claim sent unless API confirms. |
| Private reply to comment (one message) | Conditional | Core pattern is supported in Instagram messaging/private-reply flows, but subject to strict limits: one private reply per comment and time/window constraints. Verify current rules in Meta docs. |
| Opening DM + quick reply button | Conditional | Quick replies/buttons are supported in messaging surfaces in specific formats; exact payload support for private-reply context must be verified. Use quick replies for postback continuation. |
| Continue after button tap (postback) | Conditional | Feasible when webhook delivers messaging/postback event and message is within allowed window/policy. Requires `instagram_business_manage_messages` and webhook messaging subscription. |
| Send link (Drive/HTTPS) in DM | Supported | Send as text URL (and optionally template/button where supported). Drive link privacy is controlled by Google Drive sharing settings, not Replyora. |
| Follow-gate (verified follower check) | **Not supported / Not verified** | Do **not** promise. Authentication does not grant follower-relationship verification. Follower counts do not prove an individual follows. Only implement if an official, permissioned, reliable endpoint exists and is tested. Otherwise use explicit manual/self-confirmation labeled as unverified. |
| Scraping follower status / unofficial APIs | **Blocked** | Not allowed. |
| "Next post" trigger | Conditional | Can be modeled in product; actual auto-detection depends on media webhooks/discovery and permissions. Safe MVP: owner selects post or sets a rule that is consumed on next matching event. |
| All posts trigger | Conditional | Technically possible if webhooks cover posts/reels; increases rate-limit/spam risk. Needs conservative caps. |
| DM keyword auto-replies | Conditional | Requires messaging webhooks/permissions and careful window/policy handling. |
| Inbox/conversation view | Conditional | Limited to events/data exposed by API/webhooks. Do not claim full historical inbox sync. |
| Flow builder (visual) | Supported (editor and runner) / Conditional (live sends) | Saved, published comment graphs run through the queue. Verify permissions and schedule queue drains. See [execution model](ARCHITECTURE.md#flow-execution). |
| Smart delays / follow-ups | Conditional | Scheduling is feasible, but sending is only allowed inside Meta-permitted windows. Delay does not extend permission. |
| Send HTTP Request node | Supported (with SSRF guards) | Must block private IPs/localhost/metadata, HTTPS-only, timeout/size limits. |
| Google Sheets integration | Conditional | OAuth + quotas + token handling add complexity. CSV export is the free-first baseline. |
| AI FAQ | Conditional / Optional | Rule-based FAQ is free. AI provider may add cost/privacy/retention concerns; keep disabled by default. |
| Analytics (event-sourced) | Supported | Must derive from real stored events. No fake "read/download/follower gained" metrics. |
| Link click tracking | Supported (redirect clicks only) | First-party redirect logs a click event. Not proof of download. |
| Forms | Supported (basic) | Basic form builder/submissions are feasible. Do not claim DM follow-up from form unless eligible. |
| Data deletion callback | Conditional | Endpoint shape is known, but must be verified against current Meta requirements and signed_request handling tested. |

## 3) Key platform constraints (must be enforced)

1. **One private reply per comment** (Meta rule / time-window constraints apply). Enforce via idempotency keys and DB uniqueness.
2. **Messaging window / user interaction**: after the initial private reply, further messages generally require valid user interaction and must remain within allowed window.
3. **Rate limits are platform-controlled**. Do not bypass. Use queue + backoff + conservative safety caps.
4. **App Review / permissions**: real external accounts may require Advanced Access/App Review. Test with roles/test users first.
5. **No follower-status assumption**. No scraping. No passwords. No unofficial endpoints.
6. **No fake metrics**. "Sent" = API accepted. "Delivered/read" only if Meta confirms via supported events.

## 4) Free-tier reality check (verify before launch)

| Service | Free-tier viability | Risks / checks |
|---|---|---|
| Vercel (Hobby) | Good for MVP | Serverless execution limits, cron/queue limitations, function timeouts. No background worker guarantee. |
| Supabase (Free) | Good for MVP | Project pausing/inactivity policies, row limits/storage limits, auth/email quotas. Verify current plan limits. |
| Meta/Instagram APIs | Free to access (platform) | App review, permissions, rate limits, policy enforcement, feature availability by account type. |
| Google Drive links | Free (user's Drive) | Sharing settings are user's responsibility. "Anyone with link" is not private. |
| Custom domain | Optional | Paid in most cases. Use free `*.vercel.app` initially. |
| AI model APIs | Usually not reliably free | Keep disabled by default. Rule-based FAQ is the default. |

## 5) Recommended MVP scope (what to build now)

### Build now (safe + high value)
- Next.js app shell + owner-only auth + premium mobile-first UI.
- Settings/health pages with env/config visibility (names only).
- Supabase schema + RLS + token encryption.
- Meta OAuth start/callback (Instagram Login route) with signed state.
- Webhook verification + signature verification + idempotent event storage.
- Automation CRUD (comment keyword rules, opening DM, button, main DM link).
- Queue + processor + retry/backoff + dead-letter.
- Analytics from stored events + event log + CSV export.
- Legal pages + data deletion callback endpoint.
- Docs (setup, architecture, test plan, phone ops).

### Defer until verified / next phase
- Official follower verification (blocked unless proven).
- Full historical inbox sync.
- Triggers beyond matching comments and unsupported live messaging capabilities.
- AI FAQ provider integration (keep rule-based only).
- Google Sheets OAuth sync.
- Media attachment sending beyond verified supported formats.

## 6) Blockers / owner decisions needed

1. **Meta app setup**: create Meta app, configure Instagram use case, add tester/roles, set redirect/webhook URLs.
2. **App Review / permissions**: decide when to request Advanced Access.
3. **Supabase project**: create/reuse (archive old project if needed) and run migration.
4. **Token encryption key**: generate and store in env.
5. **Follow-gate expectation**: accept "not verified unless official API exists" (recommended).
6. **Deployment**: Vercel project env vars + domain/subdomain choice.

## 7) Acceptance criteria for Phase 0 exit

- Feasibility matrix reviewed by owner.
- Meta route chosen (Instagram Login preferred) and permission list confirmed.
- Free-tier stack confirmed.
- No unsupported feature presented as "available" in UI.
- Implementation plan approved.
