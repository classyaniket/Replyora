import { PageHeader } from "@/components/ui/page-header";
import { AutomationEditor } from "@/components/automations/automation-editor";
import { getDataSource } from "@/lib/data";

export const dynamic = "force-dynamic";

export default function NewAutomationPage() {
  const source = getDataSource();
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Automations"
        title="Create automation"
        description="Set up a comment trigger, opening DM, and resource delivery. You can save as draft and test before activating."
      />
      <AutomationEditor mode="create" source={source} />
    </div>
  );
}
