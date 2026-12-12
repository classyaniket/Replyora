import Link from "next/link";
import { ArrowLeft, CheckCircle2, XCircle, AlertTriangle, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured, isMetaConfigured, isOwnerAuthConfigured, isTokenEncryptionConfigured, env } from "@/lib/env";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HealthPage() {
  const checks = [
    { label: "Owner auth configured", ok: isOwnerAuthConfigured(), detail: "APP_SESSION_SECRET + OWNER_PASSWORD(_HASH)" },
    { label: "Supabase configured", ok: isSupabaseConfigured(), detail: "URL + anon key + service role key" },
    { label: "Meta app configured", ok: isMetaConfigured(), detail: "META_APP_ID + META_APP_SECRET + META_WEBHOOK_VERIFY_TOKEN" },
    { label: "Token encryption configured", ok: isTokenEncryptionConfigured(), detail: "TOKEN_ENCRYPTION_KEY (base64 32 bytes)" },
    { label: "Cron secret configured", ok: Boolean(env.server.cronSecret), detail: "CRON_SECRET protects /api/queue/process" },
    { label: "Force test mode", ok: !env.server.forceTestMode, detail: env.server.forceTestMode ? "ON — real sends are blocked" : "Off — real sends allowed when configured", warn: env.server.forceTestMode },
  ];

  let dbOk = false;
  let dbDetail = "Supabase not configured.";
  let queueDepth: number | null = null;
  let deadLetterCount: number | null = null;
  let lastWebhookAt: string | null = null;
  let lastSuccessfulSendAt: string | null = null;
  let account: Record<string, unknown> | null = null;

  if (isSupabaseConfigured()) {
    const db = getSupabaseAdmin();
    if (db) {
      const t0 = Date.now();
      const ping = await db.from("automations").select("id", { count: "exact", head: true });
      if (ping.error) {
        dbOk = false;
        dbDetail = `Error: ${ping.error.message}`;
      } else {
        dbOk = true;
        dbDetail = `Connected (${Date.now() - t0}ms)`;
      }

      const q = await db.from("send_queue").select("id", { count: "exact", head: true }).in("status", ["queued", "retry", "processing"]);
      queueDepth = q.count;
      const dl = await db.from("send_queue").select("id", { count: "exact", head: true }).in("status", ["dead_letter", "failed"]);
      deadLetterCount = dl.count;

      const lastWh = await db.from("processed_webhook_events").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle();
      lastWebhookAt = (lastWh.data?.created_at as string | undefined) ?? null;

      const lastSend = await db.from("send_queue").select("sent_at").eq("status", "sent").order("sent_at", { ascending: false }).limit(1).maybeSingle();
      lastSuccessfulSendAt = (lastSend.data?.sent_at as string | undefined) ?? null;

      const acct = await db.from("connected_accounts").select("username, ig_user_id, status, token_expires_at, granted_scopes, last_checked_at").eq("platform", "instagram").order("connected_at", { ascending: false }).limit(1).maybeSingle();
      account = (acct.data as Record<string, unknown> | null) ?? null;
    }
  }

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
        title="System health"
        description="Configuration and runtime status. Secret values are never shown."
        actions={
          <Link href="/settings/health" className="btn-secondary">
            <RefreshCw size={16} />
            Refresh
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card card-pad">
          <p className="text-sm font-medium text-[var(--fg-muted)]">Database</p>
          <p className={`mt-2 text-lg font-semibold ${dbOk ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>{dbOk ? "Healthy" : "Not ready"}</p>
          <p className="mt-1 text-xs text-[var(--fg-subtle)]">{dbDetail}</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm font-medium text-[var(--fg-muted)]">Queue depth</p>
          <p className="mt-2 text-lg font-semibold text-[var(--fg)]">{queueDepth ?? "—"}</p>
          <p className="mt-1 text-xs text-[var(--fg-subtle)]">Queued / retry / processing</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm font-medium text-[var(--fg-muted)]">Dead letters</p>
          <p className={`mt-2 text-lg font-semibold ${deadLetterCount ? "text-red-600 dark:text-red-400" : "text-[var(--fg)]"}`}>{deadLetterCount ?? "—"}</p>
          <p className="mt-1 text-xs text-[var(--fg-subtle)]">Failed / dead-letter jobs</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm font-medium text-[var(--fg-muted)]">Last webhook</p>
          <p className="mt-2 text-lg font-semibold text-[var(--fg)]">{lastWebhookAt ? formatDateTime(lastWebhookAt, { short: true }) : "—"}</p>
          <p className="mt-1 text-xs text-[var(--fg-subtle)]">Last successful send: {lastSuccessfulSendAt ? formatDateTime(lastSuccessfulSendAt, { short: true }) : "—"}</p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="card">
          <div className="border-b px-5 py-4 sm:px-6">
            <h2 className="section-title">Configuration checks</h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">Environment and integration status.</p>
          </div>
          <div className="divide-y">
            {checks.map((c) => (
              <div key={c.label} className="flex items-start gap-3 px-5 py-4 sm:px-6">
                {c.warn ? (
                  <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-500" />
                ) : c.ok ? (
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-500" />
                ) : (
                  <XCircle size={18} className="mt-0.5 shrink-0 text-red-400" />
                )}
                <div>
                  <p className="text-sm font-medium text-[var(--fg)]">{c.label}</p>
                  <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{c.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="border-b px-5 py-4 sm:px-6">
            <h2 className="section-title">Connected account</h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">Current Instagram connection (if any).</p>
          </div>
          <div className="px-5 py-5 sm:px-6">
            {account ? (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-4"><span className="text-[var(--fg-muted)]">Username</span><span className="font-medium text-[var(--fg)]">{account.username ? `@${account.username}` : "—"}</span></div>
                <div className="flex justify-between gap-4"><span className="text-[var(--fg-muted)]">Status</span><span className="font-medium text-[var(--fg)]">{String(account.status ?? "—")}</span></div>
                <div className="flex justify-between gap-4"><span className="text-[var(--fg-muted)]">Token expires</span><span className="font-medium text-[var(--fg)]">{account.token_expires_at ? formatDateTime(String(account.token_expires_at)) : "Unknown"}</span></div>
                <div className="flex justify-between gap-4"><span className="text-[var(--fg-muted)]">Last checked</span><span className="font-medium text-[var(--fg)]">{account.last_checked_at ? formatDateTime(String(account.last_checked_at)) : "—"}</span></div>
                <div>
                  <p className="text-[var(--fg-muted)]">Scopes</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Array.isArray(account.granted_scopes) && account.granted_scopes.length > 0
                      ? (account.granted_scopes as string[]).map((s) => <span key={s} className="pill">{s}</span>)
                      : <span className="text-xs text-[var(--fg-subtle)]">None stored</span>}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[var(--fg-muted)]">No connected Instagram account found.</p>
            )}
            <Link href="/settings/connection" className="btn-secondary mt-5">Manage connection</Link>
          </div>
        </div>
      </div>

      <div className="card card-pad">
        <h2 className="section-title">Operational notes</h2>
        <div className="mt-3 grid gap-3 text-sm text-[var(--fg-muted)] sm:grid-cols-2">
          <div className="rounded-xl border bg-[var(--bg-muted)]/30 p-4">
            <p className="font-medium text-[var(--fg)]">Webhook processing</p>
            <p className="mt-1 text-xs leading-5">Webhook POSTs are verified (HMAC SHA-256) and processed idempotently. A small queue drain runs after each webhook to support free-tier hosting without a dedicated worker.</p>
          </div>
          <div className="rounded-xl border bg-[var(--bg-muted)]/30 p-4">
            <p className="font-medium text-[var(--fg)]">Queue processing endpoint</p>
            <p className="mt-1 text-xs leading-5">To resume delayed flows and retries, regularly call <code className="rounded bg-[var(--bg-muted)] px-1 py-0.5">POST /api/queue/process</code> with <code className="rounded bg-[var(--bg-muted)] px-1 py-0.5">Authorization: Bearer $CRON_SECRET</code> from a trusted scheduler.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
