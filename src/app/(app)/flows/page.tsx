import Link from "next/link";
import { GitBranch, ArrowRight, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic";

export default function FlowsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Flow Builder"
        title="Visual automation flows"
        description="Design DM flows visually. This MVP includes a working editor for planning and exporting flows. DB-backed execution is the next step."
        actions={
          <Link href="/flows/starter" className="btn-primary">
            <GitBranch size={16} />
            Open starter flow
          </Link>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card card-pad">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><GitBranch size={18} /></div>
          <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">Comment-to-DM starter</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">A prebuilt flow: comment trigger → opening DM → button tap → follow-gate check → send resource link.</p>
          <Link href="/flows/starter" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-brand-600 hover:text-brand-700">
            Open flow <ArrowRight size={14} />
          </Link>
        </div>
        <div className="card card-pad">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--fg-muted)]"><Sparkles size={18} /></div>
          <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">Policy-aware by design</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">Flows should respect Meta messaging windows, one-private-reply-per-comment rules, and rate limits. Replyora won’t add “bypass” actions.</p>
        </div>
        <div className="card card-pad">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--fg-muted)]"><GitBranch size={18} /></div>
          <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">Execution (next step)</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">The schema includes `automation_steps` for flow persistence. Next: save/load flows, validate branches, and execute step-by-step in the queue worker.</p>
        </div>
      </div>
    </div>
  );
}
