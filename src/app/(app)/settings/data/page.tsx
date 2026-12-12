import Link from "next/link";
import { ArrowLeft, Download, Trash2, Shield, Clock } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic";

export default function DataSettingsPage() {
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
        title="Data & privacy controls"
        description="Control what Replyora stores, how long it is kept, and how to export or delete it. This is a single-owner workspace."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card card-pad">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Download size={20} />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">Export data</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">
            Export your automations, contacts, and event logs for backup or review. Exports should be handled server-side and must not include secrets or encrypted tokens.
          </p>
          <div className="mt-4 rounded-xl border bg-[var(--bg-muted)]/30 p-4 text-sm text-[var(--fg-muted)]">
            <p className="font-medium text-[var(--fg)]">Available now</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5">
              <li>Analytics CSV export on the Analytics page.</li>
              <li>Database export via Supabase dashboard (full backup).</li>
            </ul>
            <p className="mt-3 text-xs leading-5">
              A one-click in-app “Export all workspace data (JSON)” endpoint can be added as a next step; it should require owner auth and redact sensitive fields.
            </p>
          </div>
        </div>

        <div className="card card-pad">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/20 dark:text-red-400">
            <Trash2 size={20} />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">Delete / disconnect</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">
            Disconnecting Instagram deletes stored access tokens and stops automations. You can also delete data from Supabase directly.
          </p>
          <div className="mt-4 space-y-2 text-sm">
            <Link href="/settings/connection" className="btn-secondary w-full justify-start">Manage Instagram connection</Link>
            <Link href="/data-deletion" className="btn-secondary w-full justify-start">View data deletion page</Link>
          </div>
        </div>

        <div className="card card-pad">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--fg-muted)]">
            <Clock size={20} />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">Retention (recommended)</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">
            Keep only what you need. Recommended defaults for a single-owner app:
          </p>
          <ul className="mt-4 space-y-2 text-sm text-[var(--fg-muted)]">
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Webhook raw payloads: 30 days (redacted/minimal).</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Event logs: 90 days (or export then prune).</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Contacts: until deleted by owner.</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Access tokens: only while account is connected.</li>
          </ul>
          <p className="mt-4 text-xs leading-5 text-[var(--fg-subtle)]">
            Retention cleanup jobs can be added as a scheduled SQL job or cron-triggered endpoint. Do not delete data silently without a configured policy.
          </p>
        </div>

        <div className="card card-pad">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--fg-muted)]">
            <Shield size={20} />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">What is stored</h2>
          <ul className="mt-4 space-y-2 text-sm text-[var(--fg-muted)]">
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Instagram account identifiers and metadata needed for automation.</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Webhook event metadata (comment/message IDs, timestamps, match results).</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Automation configuration and send logs.</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-subtle)]" />Encrypted access tokens (server-side only) when connected.</li>
          </ul>
          <p className="mt-4 text-xs leading-5 text-[var(--fg-subtle)]">
            Replyora is designed to minimize stored data. Do not store secrets in logs. Do not store message content unless needed for debugging and only with redaction/retention.
          </p>
        </div>
      </div>
    </div>
  );
}
