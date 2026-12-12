# Phone-only Operations Guide (Replyora)

This guide assumes you manage Replyora from an Android phone (Chrome).

## 1) Supabase
1. Open Supabase dashboard.
2. Create/select project.
3. Back up first. In SQL Editor run unapplied files in `supabase/migrations/` in numeric order. An existing PR #1 installation needs `0002_event_analytics.sql` then `0003_flow_engine.sql`. Stop the old queue worker and webhook drains during rollout. See [upgrade notes](../README.md#supabase-setup).
4. Find the project URL, anon key and server-only service role key in Project Settings → API.

## 2) Deploy (Vercel)
1. Open the Vercel dashboard on mobile and select the existing project, or import the GitHub repo for a new install.
2. Add environment variables from `.env.example` (values only in the host’s secret store, never in chat/git). Set `NEXT_PUBLIC_APP_URL` to the final HTTPS origin, `REPLYORA_FORCE_TEST_MODE=true` for initial checks, and a private `CRON_SECRET`.
3. Deploy and confirm the owner login and database in **Settings → System health**. Redeploy if you change environment variables.
4. In a trusted scheduler, configure regular requests to `POST /api/queue/process` on the deployed domain with `Authorization: Bearer $CRON_SECRET` using the stored secret. Without scheduled drains, delayed steps and retries can stall between webhooks.

## 3) Meta app
1. Open Meta App Dashboard.
2. Set OAuth redirect URI to `https://YOUR-DOMAIN/api/meta/oauth/callback`.
3. Set webhook callback URL to `https://YOUR-DOMAIN/api/meta/webhook`.
4. Set verify token to the same value as `META_WEBHOOK_VERIFY_TOKEN`.
5. Add required permissions and test roles.

## 4) Connect Instagram in Replyora
1. Open `https://YOUR-DOMAIN/login`.
2. Sign in.
3. Go to Settings -> Instagram connection.
4. Tap **Connect Instagram**.
5. Approve permissions.

## 5) Create first automation
1. Go to Automations -> New automation.
2. Set name, post scope, keyword.
3. Set opening DM text and button label.
4. Paste your Google Drive/HTTPS link.
5. Save as Draft.
6. Use the local comment matcher. Draft rules will not react to real comments.

## 6) Design and test a flow
1. Tap the menu → **Flow Builder** → the saved automation. Standard replies continue until a graph is published.
2. Use **Node properties** below the canvas to select any step. Add steps with the buttons above the canvas. Use **Next step** or **Yes** and **No** selectors instead of dragging on a small screen. Remove or connect every unused step.
3. For a follow-up: DM → button → resource DM → delay → follow-up DM → end. Set the title and message text yourself. Pick an existing link under **Tracked resource**. A tap is not a verified follow.
4. Tap **Save draft**, then open **Test path without sending**. Enter a comment and compare zero vs one tap. This path check does not create events or contact Instagram.
5. Review warnings, **Publish**, then use **Edit automation** to activate the rule only when intended. With forced test mode on, a matching webhook can exercise intake but the worker cancels runs instead of sending anything.
6. To test actual delivery, use an approved test account and a specific test post. Check for unintended active rules or outstanding jobs before disabling forced test mode and redeploying. Use a new comment. Refresh **Latest runs** to inspect progress. Pause the rule or unpublish to stop pending steps. Unpublishing restores standard replies; it does not deactivate the rule.

## 7) Review results
- Open **Analytics**. Select a UTC date range, choose a rule or all automations, and apply. The comparison is the previous equal-length period. Swipe tables sideways, switch chart series or export the daily CSV. Filtering the event log does not change totals.
- Tap **Ask AI** to bring the filters along. Optional: configure `AI_CHAT_URL`, `AI_MODEL` and `AI_API_KEY` in the hosting dashboard first, only after reviewing provider costs and privacy. No secrets or personal data in questions. Tap **Source values** to check an answer. Changing the date or rule starts a fresh conversation.

## 8) If something fails
- Check **Settings → System health**, **Analytics → Event log**, the automation’s **Latest runs** and your scheduler’s last result.
- Check hosting logs without sharing tokens or payloads. Confirm webhook subscription, approved permissions and token expiry; reconnect if needed.
- Check that migrations were applied in order. The old `analytics_daily` table is not the report source.
- Keep safety caps conservative. Do not use unofficial Instagram tools.
