# Phone-only Operations Guide (Replyora)

This guide assumes you manage Replyora from an Android phone (Chrome).

## 1) Deploy (Vercel)
1. Open Vercel dashboard on mobile.
2. Import the GitHub repo.
3. Add environment variables from `.env.example` (values only in Vercel, never in chat/git).
4. Deploy.
5. Copy the deployed URL (e.g. `https://replyora.vercel.app`).

## 2) Supabase
1. Open Supabase dashboard.
2. Create/select project.
3. SQL Editor -> run unapplied files in `supabase/migrations/` in numeric order before deploying.
4. Project Settings -> API: copy URL + anon key + service role key into Vercel env vars.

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
6. Test with a real comment from a test account.
7. Activate when confirmed.

## 6) If something fails
- Check **Settings -> System health**.
- Check **Analytics -> Event log**.
- Check Vercel function logs.
- Confirm Meta webhook subscription and permissions.
- Confirm token not expired (reconnect if needed).

## 7) Safety checklist
- Keep Test Mode on until first successful end-to-end test.
- Use specific-post trigger first (not “all posts”).
- Keep safety caps conservative.
- Do not use unofficial Instagram tools.
