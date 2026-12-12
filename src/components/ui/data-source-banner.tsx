import { Info } from "lucide-react";

export function DataSourceBanner({ source, notice }: { source: "unavailable" | "database"; notice?: string }) {
  if (source !== "unavailable") return null;
  return (
    <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900/40 dark:bg-blue-950/20 dark:text-blue-200">
      <div className="flex items-start gap-3">
        <Info size={18} className="mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold">Data unavailable</p>
          <p className="mt-0.5 text-blue-800 dark:text-blue-300">
            {notice || "Check your Supabase connection and migrations."}
          </p>
        </div>
      </div>
    </div>
  );
}
