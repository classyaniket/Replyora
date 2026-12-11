import { ExternalLink, FolderOpen, Link2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { DataSourceBanner } from "@/components/ui/data-source-banner";
import { EmptyState } from "@/components/ui/empty-state";
import { listResources } from "@/lib/data";
import { AddResourceForm } from "./add-resource-form";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ResourcesPage() {
  const res = await listResources();
  const items = res.items;
  const isDemo = res.source === "demo";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Resources"
        title="Resource library"
        description="Store the Drive links and URLs your automations send. Replyora delivers the link — your file stays in Google Drive or your chosen storage."
      />

      <DataSourceBanner source={res.source} notice={res.notice} />

      <AddResourceForm disabled={isDemo} />

      {isDemo && (
        <p className="text-xs text-[var(--fg-subtle)]">Sample resources are shown below. Connect Supabase to add your real links.</p>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={<FolderOpen size={24} />}
          title="No resources yet"
          description="Add your Google Drive or HTTPS links here so you can reuse them in automations."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((r) => (
            <div key={r.id} className="card card-pad">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Link2 size={18} />
                </div>
                {r.category ? <span className="pill">{r.category}</span> : null}
              </div>
              <h3 className="mt-4 text-base font-semibold text-[var(--fg)]">{r.label}</h3>
              <p className="mt-1 break-all text-xs text-[var(--fg-muted)]">{r.url}</p>
              {r.notes ? <p className="mt-3 text-sm text-[var(--fg-muted)]">{r.notes}</p> : null}
              <div className="mt-4 flex items-center justify-between gap-3 border-t pt-4">
                <span className="text-xs text-[var(--fg-subtle)]">{r.clicks} redirect clicks · {formatDateTime(r.createdAt, { short: true })}</span>
                <a href={r.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700">
                  Open <ExternalLink size={14} />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
        <p className="font-semibold">Sharing reminder</p>
        <p className="mt-1 text-xs leading-5">Replyora does not host or protect your files. If a Google Drive file is set to “Anyone with the link”, anyone who receives the link can access it.</p>
      </div>
    </div>
  );
}
