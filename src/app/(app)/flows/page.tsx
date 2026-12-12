import Link from "next/link";
import { GitBranch, ArrowRight, Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { getSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function FlowsPage() {
  const db = await getSession() ? getSupabaseAdmin() : null;
  const rules = await db?.from("automations").select("id, name, status, match_mode, trigger_scope, automation_steps(step_type, published:config->>publishedAt)")
    .eq("automation_steps.step_type", "flow").order("updated_at", { ascending: false });
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Flow Builder"
        title="Visual automation flows"
        description="Choose an automation to customize what happens after a comment matches. Publishing a flow replaces the standard reply sequence, not its trigger or activation settings."
        actions={<Link href="/flows/starter" className="btn-secondary"><GitBranch size={16} /> Open starter flow</Link>}
      />
      {!rules?.data ? (
        <EmptyState icon={<GitBranch size={22} />} title={db ? "Unable to load automations" : "Connect your automations"}
          description="Set up owner login, Supabase and the flow migration for saved flows. You can still design and export a starter in this browser."
          action={<Link href="/settings/health" className="btn-secondary">Check setup</Link>} />
      ) : !rules.data.length ? (
        <EmptyState title="Create an automation first" description="Set your post and comment rules. Keep the automation in draft while you design its flow."
          action={<Link href="/automations/new" className="btn-primary"><Plus size={16} /> New automation</Link>} />
      ) : (
        <section className="card divide-y">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
            <h2 className="section-title">Your automations</h2>
            <Link className="btn-primary btn-sm" href="/automations/new"><Plus size={14} /> New automation</Link>
          </div>
          {rules.data.map((rule) => {
            const flow = rule.automation_steps[0];
            return <Link key={rule.id} href={`/flows/${rule.id}`} className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 hover:bg-[var(--bg-muted)]/40">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h3 className="break-words font-semibold">{rule.name}</h3><StatusBadge status={rule.status} /></div>
                <p className="muted mt-2 text-sm capitalize">{rule.trigger_scope.replace(/_/g, " ")} · {rule.match_mode === "any" ? "Any comment" : "Keywords"}</p>
              </div>
              <div className="inline-flex items-center gap-3 text-sm font-medium text-brand-600">
                {flow ? <StatusBadge status={flow.published ? "published" : "draft"} /> : <span className="muted">Standard replies</span>}
                {flow ? "Edit flow" : "Build flow"} <ArrowRight size={15} />
              </div>
            </Link>;
          })}
        </section>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card card-pad">
          <h2 className="font-semibold">Drafts stay private</h2>
          <p className="muted mt-2 text-sm leading-6">Save a work in progress without replacing a published version. New matches use the last published version. To stop pending steps, pause the automation or unpublish the flow.</p>
        </div>
        <div className="card card-pad">
          <h2 className="font-semibold">Delays and retries</h2>
          <p className="muted mt-2 text-sm leading-6">Schedule the protected <code>/api/queue/process</code> endpoint regularly. A delay does not extend the messaging window. Further DMs require a quick reply from the commenter.</p>
        </div>
      </div>
    </div>
  );
}
