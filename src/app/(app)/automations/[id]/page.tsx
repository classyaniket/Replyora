import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AutomationEditor } from "@/components/automations/automation-editor";
import { getAutomation } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AutomationDetailPage({ params }: { params: { id: string } }) {
  const res = await getAutomation(params.id);
  if (!res.item) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/automations" className="inline-flex items-center gap-2 text-sm font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]">
          <ArrowLeft size={15} />
          Back to automations
        </Link>
      </div>
      <AutomationEditor mode="edit" automationId={res.item.id} initial={res.item} source={res.source} />
    </div>
  );
}
