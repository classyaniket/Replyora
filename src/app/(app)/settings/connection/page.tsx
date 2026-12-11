import Link from "next/link";
import { ArrowLeft, CheckCircle2, AlertTriangle, Instagram, Shield, KeyRound } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured, isMetaConfigured, isTokenEncryptionConfigured, getMetaOAuthRedirectUri, getWebhookCallbackUrl, env } from "@/lib/env";
import { DisconnectButton } from "./disconnect-button";
import { formatDateTime, maskToken } from "@/lib/utils";

export const dynamic = "force-dynamic";

async function getConnectedAccount() {
  if (!isSupabaseConfigured()) return null;
  const db = getSupabaseAdmin();
  if (!db) return null;
  const { data } = await db
    .from("connected_accounts")
    .select("id, ig_user_id, username, name, account_type, profile_picture_url, followers_count, media_count, token_expires_at, granted_scopes, status, connected_at, last_checked_at")
    .eq("platform", "instagram")
    .order("connected_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data as Record<string, unknown> | null;
}

export default async function ConnectionPage({
  searchParams,
}: {
  searchParams: { connected?: string; error?: string };
}) {
  const account = await getConnectedAccount();
  const metaConfigured = isMetaConfigured();
  const supabaseConfigured = isSupabaseConfigured();
  const tokenEncConfigured = isTokenEncryptionConfigured();
  const canConnect = metaConfigured && supabaseConfigured && tokenEncConfigured;

  const scopes = [
    "instagram_business_basic",
    "instagram_business_manage_comments",
    "instagram_business_manage_messages",
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link href="/settings" className="inline-flex items-center gap-2 text-sm font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]">
          <ArrowLeft size={15} />
          Back to settings
        </Link>
      </div>

      <PageHeader
        eyebrow="Settings"
        title="Instagram connection"
        description="Connect your Instagram Professional account using the official Meta OAuth flow. Replyora requests only the minimum scopes needed."
      />

      {searchParams.connected === "1" && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span className="font-medium">Instagram account connected successfully.</span>
          </div>
        </div>
      )}
      {searchParams.error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Connection error</p>
              <p className="mt-1 break-words text-xs leading-5">{searchParams.error}</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="space-y-6">
          <div className="card card-pad">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#515bd4] text-white shadow-soft">
                  <Instagram size={22} />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--fg)]">Instagram Professional account</h2>
                  <p className="mt-1 text-sm text-[var(--fg-muted)]">
                    {account ? "An account is connected." : "No account connected yet."}
                  </p>
                </div>
              </div>
              {account ? <StatusBadge status={String(account.status ?? "connected")} /> : <StatusBadge status="disconnected" />}
            </div>

            {account ? (
              <div className="mt-5 rounded-2xl border bg-[var(--bg-muted)]/30 p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-[var(--fg-subtle)]">Username</p>
                    <p className="mt-1 text-sm font-medium text-[var(--fg)]">{account.username ? `@${account.username}` : "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--fg-subtle)]">Account name</p>
                    <p className="mt-1 text-sm font-medium text-[var(--fg)]">{String(account.name ?? "—")}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--fg-subtle)]">Instagram user ID</p>
                    <p className="mt-1 font-mono text-xs text-[var(--fg)]">{maskToken(String(account.ig_user_id ?? ""), 4)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--fg-subtle)]">Account type</p>
                    <p className="mt-1 text-sm text-[var(--fg)]">{String(account.account_type ?? "—")}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--fg-subtle)]">Connected</p>
                    <p className="mt-1 text-sm text-[var(--fg)]">{formatDateTime(String(account.connected_at ?? ""))}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--fg-subtle)]">Token expires</p>
                    <p className="mt-1 text-sm text-[var(--fg)]">{account.token_expires_at ? formatDateTime(String(account.token_expires_at)) : "Not available"}</p>
                  </div>
                </div>
                <div className="mt-4">
                  <p className="text-xs text-[var(--fg-subtle)]">Granted scopes</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Array.isArray(account.granted_scopes) && account.granted_scopes.length > 0 ? (
                      (account.granted_scopes as string[]).map((s) => (
                        <span key={s} className="pill">{s}</span>
                      ))
                    ) : (
                      <span className="text-xs text-[var(--fg-muted)]">No scope list stored (may depend on Meta response).</span>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-3">
              {canConnect ? (
                <a href="/api/meta/oauth/start" className="btn-primary">
                  <Instagram size={16} />
                  {account ? "Reconnect Instagram" : "Connect Instagram"}
                </a>
              ) : (
                <button type="button" className="btn-primary" disabled>
                  <Instagram size={16} />
                  Connect Instagram
                </button>
              )}
              {account ? <DisconnectButton /> : null}
            </div>

            {!canConnect && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
                <p className="font-medium">Complete setup before connecting</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5">
                  {!supabaseConfigured ? <li>Configure Supabase (URL, anon key, service role key) and run the migration.</li> : null}
                  {!metaConfigured ? <li>Configure Meta app env vars (META_APP_ID, META_APP_SECRET, META_WEBHOOK_VERIFY_TOKEN).</li> : null}
                  {!tokenEncConfigured ? <li>Configure TOKEN_ENCRYPTION_KEY (base64-encoded 32-byte key).</li> : null}
                </ul>
              </div>
            )}
          </div>

          <div className="card card-pad">
            <h2 className="section-title">Webhook setup</h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">Configure these values in your Meta App Dashboard. The verify token must match <code className="rounded bg-[var(--bg-muted)] px-1 py-0.5">META_WEBHOOK_VERIFY_TOKEN</code>.</p>
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs font-medium text-[var(--fg-subtle)]">Callback URL</p>
                <p className="mt-1 break-all rounded-xl border bg-[var(--bg-muted)]/40 px-3 py-2 font-mono text-xs text-[var(--fg)]">{getWebhookCallbackUrl()}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--fg-subtle)]">OAuth redirect URI</p>
                <p className="mt-1 break-all rounded-xl border bg-[var(--bg-muted)]/40 px-3 py-2 font-mono text-xs text-[var(--fg)]">{getMetaOAuthRedirectUri()}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--fg-subtle)]">Verify token configured</p>
                <p className="mt-1 text-sm text-[var(--fg)]">{env.server.metaWebhookVerifyToken ? "Yes (hidden)" : "No — set META_WEBHOOK_VERIFY_TOKEN"}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card card-pad">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <KeyRound size={20} />
            </div>
            <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">Scopes requested (minimum)</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">
              Replyora requests only the permissions needed for comment-to-DM automation. Review and adjust in code/docs before requesting App Review.
            </p>
            <div className="mt-4 space-y-2">
              {scopes.map((s) => (
                <div key={s} className="rounded-xl border bg-[var(--bg-muted)]/30 px-3 py-2.5 font-mono text-xs text-[var(--fg)]">{s}</div>
              ))}
            </div>
            <p className="mt-4 text-xs leading-5 text-[var(--fg-subtle)]">
              If you need publishing or insights later, add those scopes only when the feature is implemented and approved.
            </p>
          </div>

          <div className="card card-pad">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/20 dark:text-amber-400">
              <Shield size={20} />
            </div>
            <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">Important notes</h2>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-[var(--fg-muted)]">
              <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Use an Instagram Business or Creator account.</li>
              <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />For real external users, Meta App Review / Advanced Access may be required.</li>
              <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Replyora never asks for your Instagram password and never uses unofficial APIs.</li>
              <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Access tokens are encrypted at rest (server-side) when TOKEN_ENCRYPTION_KEY is configured.</li>
            </ul>
            <div className="mt-4 rounded-xl border bg-[var(--bg-muted)]/30 p-3 text-xs text-[var(--fg-muted)]">
              Need the full setup checklist? See <Link href="/settings/health" className="font-medium text-brand-600 hover:underline">System health</Link> and the <span className="font-mono">docs/META_SETUP.md</span> file in the repo.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
