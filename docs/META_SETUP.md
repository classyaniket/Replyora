# Meta / Instagram Setup Checklist (Replyora)

This checklist is for the **official Meta/Instagram API** setup. Do not use unofficial APIs, scraping, or password collection.

> Verify every step against current Meta docs before going live. Meta product names, permission names, and review requirements change.

## A. Prerequisites

- An Instagram **Professional** account (Business or Creator).
- A Meta developer account.
- A deployed Replyora URL (Vercel free subdomain is fine) or a public tunnel for webhook testing.
- Supabase configured (migration run) and Replyora env vars set.

## B. Create / configure the Meta app

1. Create a Meta app in the Meta App Dashboard.
2. Add the Instagram use case / Instagram API product that matches **Instagram Login for Business** (preferred path for this project).
3. Do **not** mix Facebook Login and Instagram Login flows.
4. Keep the app in Development mode while testing with roles/testers.

## C. Configure OAuth

Set the redirect URI to:

```text
https://YOUR-APP-DOMAIN/api/meta/oauth/callback
```

For local dev (if using localhost and Meta allows it for your setup), also add:

```text
http://localhost:3000/api/meta/oauth/callback
```

Replyora env vars involved:
- `META_APP_ID`
- `META_APP_SECRET` (server-only)
- `NEXT_PUBLIC_APP_URL` (e.g. `https://your-app.vercel.app`)

## D. Configure webhooks

Set callback URL to:

```text
https://YOUR-APP-DOMAIN/api/meta/webhook
```

Set verify token to the exact value of:
- `META_WEBHOOK_VERIFY_TOKEN`

Subscribe to the required webhook fields (names depend on the Meta product surface; verify in dashboard/docs). Typical targets for this project:
- comments
- messages / messaging (for postbacks/DM events)
- messaging_postbacks (if applicable)

Replyora verifies:
- GET handshake: `hub.mode`, `hub.verify_token`, `hub.challenge`
- POST signatures: `X-Hub-Signature-256` HMAC SHA-256 with `META_APP_SECRET`

## E. Permissions / scopes (minimum)

Request only what you need. Current expected scope names (verify in Meta docs):

- `instagram_business_basic`
- `instagram_business_manage_comments`
- `instagram_business_manage_messages`

Optional (only when feature is implemented and approved):
- `instagram_business_content_publish`
- `instagram_business_manage_insights`

## F. Token handling (Replyora behavior)

- OAuth state is signed, random, single-use, short-lived (cookie + signed state).
- Code is exchanged server-side for a short-lived token.
- Replyora attempts to exchange for a long-lived token.
- Access token is encrypted at rest using `TOKEN_ENCRYPTION_KEY` (AES-256-GCM).
- Tokens are never exposed to the browser.

## G. App Review / Advanced Access

- In Development mode, only app roles/test users may work.
- For real external Instagram accounts, request Advanced Access / App Review for the required permissions.
- Prepare: privacy policy URL, data deletion URL, screencast, test instructions, and clear use case.

URLs to provide (once deployed):
- Privacy Policy: `https://YOUR-APP-DOMAIN/privacy`
- Terms: `https://YOUR-APP-DOMAIN/terms`
- Data Deletion: `https://YOUR-APP-DOMAIN/data-deletion`

## H. End-to-end test checklist (before going live)

1. Owner login works.
2. OAuth connect succeeds and account appears in Settings.
3. Webhook verification succeeds (Meta dashboard shows verified).
4. Test comment triggers matching rule.
5. Private reply is sent (API success logged).
6. Opening DM button tap is received.
7. Main DM is sent only after allowed interaction.
8. Duplicate webhook does not cause duplicate sends.
9. Disconnect deletes stored tokens and stops sends.

## I. Common failures

- **Redirect URI mismatch:** must exactly match the value registered in Meta.
- **Webhook verify failed:** verify token mismatch or wrong URL.
- **Invalid signature:** wrong app secret or body parsing issue.
- **403/permission errors:** missing scope, app review, or account not eligible.
- **No events received:** webhook field not subscribed, app not in correct mode, or wrong account/product.
- **Token expired:** reconnect account.
