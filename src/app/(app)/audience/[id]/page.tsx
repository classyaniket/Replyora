import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { getContact, listEvents } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ContactDetailPage({ params }: { params: { id: string } }) {
  const [contactRes, eventsRes] = await Promise.all([getContact(params.id), listEvents(200)]);
  const contact = contactRes.item;
  if (!contact) notFound();

  const events = eventsRes.items.filter((e) => e.contactId === contact.id || e.contactLabel?.includes(contact.username ?? "___no___"));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/audience" className="inline-flex items-center gap-2 text-sm font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]">
          <ArrowLeft size={15} />
          Back to audience
        </Link>
      </div>

      <PageHeader
        eyebrow="Contact"
        title={contact.username ? `@${contact.username}` : contact.displayName || "Contact"}
        description="Contact details and event history from tracked interactions."
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="card card-pad">
          <h2 className="section-title">Profile</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-[var(--fg-muted)]">Username</dt><dd className="font-medium text-[var(--fg)]">{contact.username ? `@${contact.username}` : "—"}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--fg-muted)]">Display name</dt><dd className="text-[var(--fg)]">{contact.displayName ?? "—"}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--fg-muted)]">Instagram user ID</dt><dd className="font-mono text-xs text-[var(--fg)]">{contact.igUserId ?? "—"}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--fg-muted)]">First seen</dt><dd className="text-[var(--fg)]">{formatDateTime(contact.firstSeenAt)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--fg-muted)]">Last seen</dt><dd className="text-[var(--fg)]">{formatDateTime(contact.lastSeenAt)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--fg-muted)]">Messages</dt><dd className="text-[var(--fg)]">{contact.messageCount}</dd></div>
          </dl>
          <div className="mt-4">
            <p className="text-sm text-[var(--fg-muted)]">Tags</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {contact.tags.length > 0 ? contact.tags.map((t) => <span key={t} className="pill">{t}</span>) : <span className="text-xs text-[var(--fg-subtle)]">No tags</span>}
            </div>
          </div>
          <div className="mt-4">
            <p className="text-sm text-[var(--fg-muted)]">Notes</p>
            <p className="mt-1 text-sm text-[var(--fg)]">{contact.notes || "No notes."}</p>
          </div>
        </div>

        <div className="card">
          <div className="border-b px-5 py-4 sm:px-6">
            <h2 className="section-title">Event history</h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">Tracked events for this contact.</p>
          </div>
          <div className="divide-y">
            {events.length > 0 ? events.map((ev) => (
              <div key={ev.id} className="px-5 py-4 sm:px-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={ev.status} />
                      <span className="text-[11px] text-[var(--fg-subtle)]">{ev.eventType}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-[var(--fg)]">{ev.summary}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--fg-subtle)]">{formatDateTime(ev.createdAt, { short: true })}</span>
                </div>
              </div>
            )) : (
              <div className="px-6 py-10 text-center text-sm text-[var(--fg-muted)]">No events found for this contact.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
