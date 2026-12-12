import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { AutomationEditor } from "@/components/automations/automation-editor";
import { readFlow } from "@/lib/flows/store";
import { getAutomation } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AutomationDetailPage({ params }: { params: { id: string } }) {
  const res = await getAutomation(params.id);
  if (res.source === "unavailable") return <EmptyState title="Could not load automation" description="Check your Supabase connection and migrations." />;
  if (!res.item) {
    notFound();
  }

  const flow = await readFlow(params.id).catch(() => undefined);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/automations" className="inline-flex items-center gap-2 text-sm font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]">
          <ArrowLeft size={15} />
          Back to automations
        </Link>
        <Link href={`/flows/${params.id}`} className="btn-secondary btn-sm">Open Flow Builder</Link>
      </div>
      {flow?.published && <p className="rounded-xl bg-[var(--accent-soft)] p-4 text-sm leading-6">A published flow controls replies and follow-ups. Trigger rules, status, follow gate and safety limits still apply here. <Link className="font-semibold underline" href={`/flows/${params.id}`}>Edit the live sequence</Link></p>}
      {flow === undefined && <p className="text-sm text-[var(--danger)]">Could not verify whether this automation has a published flow.</p>}
      <AutomationEditor mode="edit" automationId={res.item.id} initial={res.item} source={res.source} />
    </div>
  );
}
