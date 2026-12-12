import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { isOwnerAuthConfigured, isSupabaseConfigured, isMetaConfigured } from "@/lib/env";
import { AppShell } from "@/components/shell/app-shell";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

async function getAccountLabel(): Promise<{ label: string | null; status: "connected" | "not_connected" | "setup" }> {
  if (!isSupabaseConfigured()) {
    return { label: null, status: isMetaConfigured() ? "not_connected" : "setup" };
  }
  const db = getSupabaseAdmin();
  if (!db) return { label: null, status: "setup" };
  const { data } = await db
    .from("connected_accounts")
    .select("username, name, status")
    .eq("platform", "instagram")
    .eq("status", "connected")
    .order("connected_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (data?.username) return { label: `@${data.username}`, status: "connected" };
  if (data?.name) return { label: String(data.name), status: "connected" };
  return { label: null, status: isMetaConfigured() ? "not_connected" : "setup" };
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const authConfigured = isOwnerAuthConfigured();
  const session = await getSession();

  if ((authConfigured || isSupabaseConfigured()) && !session) {
    redirect("/login");
  }

  const account = await getAccountLabel();

  return (
    <AppShell accountLabel={account.label} accountStatus={account.status}>
      {!authConfigured && (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <p className="font-semibold">Owner login is not configured</p>
          <p className="mt-1 text-amber-800 dark:text-amber-300">
            Set <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900/40">APP_SESSION_SECRET</code> and{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900/40">OWNER_PASSWORD</code> in your environment variables before using this dashboard on a real deployment.
          </p>
        </div>
      )}
      {children}
    </AppShell>
  );
}
