import Link from "next/link";
import { Users, ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { DataSourceBanner } from "@/components/ui/data-source-banner";
import { EmptyState } from "@/components/ui/empty-state";
import { listContacts } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AudiencePage() {
  const res = await listContacts();
  const contacts = res.items;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Audience"
        title="Contacts"
        description="People who interacted with your automations through eligible Meta events. Replyora stores only the minimum data needed."
      />

      <DataSourceBanner source={res.source} notice={res.notice} />

      {contacts.length === 0 ? (
        <EmptyState
          icon={<Users size={24} />}
          title="No contacts yet"
          description="Contacts will appear here when people comment or message through your connected Instagram account."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table min-w-[760px]">
              <thead>
                <tr>
                  <th>Contact</th>
                  <th>Last seen</th>
                  <th>Last event</th>
                  <th>Tags</th>
                  <th>Messages</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bg-muted)]/30">
                    <td>
                      <div>
                        <p className="font-medium text-[var(--fg)]">{c.username ? `@${c.username}` : c.displayName || "Unknown contact"}</p>
                        <p className="mt-0.5 text-xs text-[var(--fg-subtle)]">{c.igUserId ? `IG: ${c.igUserId}` : c.displayName || "—"}</p>
                      </div>
                    </td>
                    <td className="whitespace-nowrap text-sm text-[var(--fg-muted)]">{formatDateTime(c.lastSeenAt, { short: true })}</td>
                    <td className="text-sm text-[var(--fg-muted)]">{c.lastEventType?.replace(/_/g, " ") ?? "—"}</td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        {c.tags.length > 0 ? c.tags.map((t) => <span key={t} className="pill">{t}</span>) : <span className="text-xs text-[var(--fg-subtle)]">—</span>}
                      </div>
                    </td>
                    <td className="text-sm text-[var(--fg-muted)]">{c.messageCount}</td>
                    <td>
                      <Link href={`/audience/${c.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700">
                        View <ArrowRight size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
