import { Info } from "lucide-react";

export function DataSourceBanner({ source, notice }: { source: "demo" | "database"; notice?: string }) {
  if (source !== "demo") return null;
  return (
    <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900/40 dark:bg-blue-950/20 dark:text-blue-200">
      <div className="flex items-start gap-3">
        <Info size={18} className="mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold">Sample data</p>
          <p className="mt-0.5 text-blue-800 dark:text-blue-300">
            {notice || "This view is showing sample data so you can review the product. Connect Supabase and Meta to store and display real events."}
          </p>
        </div>
      </div>
    </div>
  );
}
