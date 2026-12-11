import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { FlowEditor } from "@/components/flow/flow-editor";

export const dynamic = "force-dynamic";

export default function FlowEditorPage({ params }: { params: { id: string } }) {
  const name = params.id === "starter" ? "Comment-to-DM starter flow" : `Flow ${params.id}`;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/flows" className="inline-flex items-center gap-2 text-sm font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]">
          <ArrowLeft size={15} />
          Back to flows
        </Link>
      </div>
      <PageHeader
        eyebrow="Flow Builder"
        title={name}
        description="Drag nodes, connect steps, and design your automation logic. This editor exports JSON and saves drafts locally in your browser."
      />
      <FlowEditor />
    </div>
  );
}
