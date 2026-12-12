import { Inbox, AlertCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { DataSourceBanner } from "@/components/ui/data-source-banner";
import { StatusBadge } from "@/components/ui/badge";
import { listEvents, listContacts } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const [eventsRes, contactsRes] = await Promise.all([listEvents(30), listContacts()]);
  const events = eventsRes.items;
  const contacts = contactsRes.items;

  // Build a simple "conversation-like" view from recent DM/comment events.
  const conversationEvents = events.filter((e) =>
    ["dm.received", "dm.postback_received", "dm.private_reply_sent", "dm.main_sent", "dm.main_dm_sent", "dm.follow_up_dm_sent", "dm.opening_dm_sent", "comment.keyword_matched", "comment.any_matched", "comment.received"].includes(e.eventType)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inbox"
        title="Conversations & messages"
        description="A lightweight view of recent comment/DM activity. Full inbox sync depends on Meta API permissions and available conversation endpoints."
      />

      <DataSourceBanner source={eventsRes.source} notice={eventsRes.notice} />

      <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900/40 dark:bg-blue-950/20 dark:text-blue-200">
        <div className="flex items-start gap-3">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Honest inbox note</p>
            <p className="mt-1 leading-6">
              Replyora shows conversations and messages that it has observed through webhooks and sends. It does not claim full historical inbox sync unless the connected Meta API permissions and endpoints provide it.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="card">
          <div className="border-b px-5 py-4 sm:px-6">
            <h2 className="section-title">Recent contacts</h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">People who interacted through tracked events.</p>
          </div>
          <div className="divide-y">
            {contacts.slice(0, 20).map((c) => (
              <div key={c.id} className="px-5 py-4 sm:px-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--fg)]">{c.username ? `@${c.username}` : c.displayName || c.igUserId || "Unknown contact"}</p>
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">{c.lastEventType ? c.lastEventType.replace(/_/g, " ") : "No recent event"} · {c.messageCount} messages</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--fg-subtle)]">{formatDateTime(c.lastSeenAt, { short: true })}</span>
                </div>
                {c.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {c.tags.map((t) => <span key={t} className="pill">{t}</span>)}
                  </div>
                )}
              </div>
            ))}
            {contacts.length === 0 && (
              <div className="px-6 py-10 text-center text-sm text-[var(--fg-muted)]">No contacts yet.</div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="border-b px-5 py-4 sm:px-6">
            <h2 className="section-title">Recent message activity</h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">Comments, DMs, and postback events.</p>
          </div>
          <div className="divide-y">
            {conversationEvents.length > 0 ? conversationEvents.map((ev) => (
              <div key={ev.id} className="px-5 py-4 sm:px-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={ev.status} />
                      <span className="text-[11px] text-[var(--fg-subtle)]">{ev.eventType}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-[var(--fg)]">{ev.summary}</p>
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">{ev.contactLabel ?? "Unknown contact"}{ev.automationName ? ` · ${ev.automationName}` : ""}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--fg-subtle)]">{formatDateTime(ev.createdAt, { short: true })}</span>
                </div>
              </div>
            )) : (
              <div className="px-6 py-12 text-center">
                <Inbox size={24} className="mx-auto text-[var(--fg-subtle)]" />
                <p className="mt-3 text-sm font-medium text-[var(--fg)]">No message activity yet</p>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">When webhooks arrive and automations run, activity will appear here.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
