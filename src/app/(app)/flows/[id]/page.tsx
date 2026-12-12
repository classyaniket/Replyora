import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/badge";
import { FlowEditor } from "@/components/flow/flow-editor";
import { env } from "@/lib/env";
import { getSession } from "@/lib/auth/session";
import { getAutomation, listResources } from "@/lib/data";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { readFlow } from "@/lib/flows/store";
import { starterGraph } from "@/lib/flows/starter";
import { actionNames } from "@/lib/flows/actions";
import { gateMode } from "@/lib/flows/graph";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function FlowEditorPage({ params: { id } }: { params: { id: string } }) {
  const back = <Link href="/flows" className="muted inline-flex items-center gap-2 text-sm font-medium"><ArrowLeft size={15} /> Back to flows</Link>;
  if (id === "starter") {
    return <div className="space-y-6">{back}
      <PageHeader eyebrow="Flow Builder" title="Comment-to-DM starter flow"
        description="Local design only. Save a browser draft or export JSON, then open a saved automation under Flow Builder to import, validate and publish it." />
      <FlowEditor initial={starterGraph()} />
    </div>;
  }
  if (!z.string().uuid().safeParse(id).success) notFound();
  const db = await getSession() ? getSupabaseAdmin() : null;
  if (!db) return <EmptyState title="Database unavailable" description="Sign in and connect Supabase to load a saved flow." action={back} />;
  const [automation, saved, resources, runs] = await Promise.all([
    getAutomation(id), readFlow(id).catch(() => undefined), listResources(),
    db.from("flow_runs").select("id, cursor, state, reason, updated_at, run_at").eq("automation_id", id).order("created_at", { ascending: false }).limit(15),
  ]);
  if (saved === undefined || runs.error || resources.source !== "database" || automation.source !== "database") {
    return <EmptyState title="Unable to load flow" description="Check your connection and apply the analytics and flow migrations before editing." action={back} />;
  }
  if (!automation.item) notFound();
  const rule = automation.item;
  const { triggerScope, postId, matchMode, keywords, keywordMatchType, caseInsensitive, excludeKeywords, ignoreCommentReplies } = rule;
  return (
    <div className="space-y-6">
      {back}
      <PageHeader eyebrow="Flow Builder" title={rule.name}
        description="Select a step to configure it. Drag connections or choose the next step in its properties. Publishing replaces standard messages, including public replies and follow-ups, for new matches."
        actions={<Link href={`/automations/${id}`} className="btn-secondary">Edit automation <StatusBadge status={rule.status} /></Link>} />
      {env.server.forceTestMode && <p className="rounded-xl bg-[var(--warning-soft)] p-4 text-sm text-[var(--warning)]">
        Test mode is on. The queue will cancel flow runs without sending messages or calling actions. Use Test path below to preview your draft.
      </p>}
      <FlowEditor key={id} initial={saved?.draft ?? starterGraph(rule, resources.items)}
        published={saved?.published ?? null} initialRevision={saved?.revision ?? null}
        trigger={{ id, triggerScope, postId, matchMode, keywords, keywordMatchType, caseInsensitive, excludeKeywords, ignoreCommentReplies }}
        gate={gateMode(rule.followGateEnabled, rule.followGateMode)} actions={actionNames()} resources={resources.items.map(({ id, label }) => ({ id, label }))} />
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="section-title">Latest runs</h2>
          <Link href={`/analytics?automation=${id}`} className="text-sm font-medium text-brand-600">View automation analytics →</Link>
        </div>
        {!runs.data?.length ? <p className="muted px-5 pb-5 text-sm">No recorded runs. Only active automations with a published flow start runs.</p> : (
          <div className="overflow-x-auto"><table className="table w-full min-w-[680px]">
            <thead><tr><th>Updated</th><th>State</th><th>Step ID</th><th>Next check / reason</th></tr></thead>
            <tbody>{runs.data.map((run) => <tr key={run.id}>
              <td>{formatDateTime(run.updated_at)}</td><td><StatusBadge status={run.state} /></td><td className="font-mono text-xs">{run.cursor}</td>
              <td>{run.reason ?? (run.state === "waiting" ? `Wait expires ${formatDateTime(run.run_at)}` : run.state === "ready" ? formatDateTime(run.run_at) : "—")}</td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
