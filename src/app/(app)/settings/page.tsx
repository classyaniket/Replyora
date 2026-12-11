import Link from "next/link";
import { ArrowRight, Instagram, Shield, Database, Bell, Globe, FileText } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { isSupabaseConfigured, isMetaConfigured, isOwnerAuthConfigured, isTokenEncryptionConfigured, env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const cards = [
    {
      href: "/settings/connection",
      icon: Instagram,
      title: "Instagram connection",
      description: "Connect your Instagram Professional account, review granted scopes, and manage reconnect/disconnect.",
      status: isMetaConfigured() ? (isSupabaseConfigured() ? "Ready to connect" : "Meta configured, Supabase needed") : "Needs Meta setup",
      ok: isMetaConfigured() && isSupabaseConfigured(),
    },
    {
      href: "/settings/health",
      icon: Shield,
      title: "System health",
      description: "Check webhook status, token validity, queue depth, and recent errors.",
      status: "View diagnostics",
      ok: isSupabaseConfigured(),
    },
    {
      href: "/settings/data",
      icon: Database,
      title: "Data & privacy controls",
      description: "Export, retention, and deletion controls. Review what is stored and why.",
      status: "Review controls",
      ok: true,
    },
  ];

  const envRows = [
    { name: "APP_SESSION_SECRET", purpose: "Signs owner session cookies", configured: isOwnerAuthConfigured() },
    { name: "OWNER_PASSWORD / OWNER_PASSWORD_HASH", purpose: "Owner login credential (server-side only)", configured: Boolean(env.server.ownerPassword || env.server.ownerPasswordHash) },
    { name: "NEXT_PUBLIC_SUPABASE_URL / ANON_KEY", purpose: "Supabase project connection (public)", configured: Boolean(env.public.supabaseUrl && env.public.supabaseAnonKey) },
    { name: "SUPABASE_SERVICE_ROLE_KEY", purpose: "Server-side Supabase access for webhooks/queue", configured: Boolean(env.server.supabaseServiceRoleKey) },
    { name: "META_APP_ID / META_APP_SECRET", purpose: "Meta app credentials (secret stays server-side)", configured: Boolean(env.server.metaAppId && env.server.metaAppSecret) },
    { name: "META_WEBHOOK_VERIFY_TOKEN", purpose: "Webhook verification handshake token", configured: Boolean(env.server.metaWebhookVerifyToken) },
    { name: "TOKEN_ENCRYPTION_KEY", purpose: "Encrypts Instagram access tokens at rest", configured: isTokenEncryptionConfigured() },
    { name: "CRON_SECRET", purpose: "Protects queue processing endpoint", configured: Boolean(env.server.cronSecret) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="Workspace settings"
        description="Manage your connection, security, data controls, and system health. This is a single-owner workspace."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.href} href={card.href} className="card card-pad block transition hover:shadow-lift">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Icon size={20} />
              </div>
              <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">{card.title}</h2>
              <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">{card.description}</p>
              <div className="mt-4 flex items-center justify-between gap-3">
                <span className={`text-xs font-medium ${card.ok ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                  {card.status}
                </span>
                <ArrowRight size={16} className="text-[var(--fg-subtle)]" />
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <div className="card">
          <div className="border-b px-5 py-4 sm:px-6">
            <h2 className="section-title">Environment configuration</h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">Status only — values are never shown.</p>
          </div>
          <div className="divide-y">
            {envRows.map((row) => (
              <div key={row.name} className="flex items-start justify-between gap-4 px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-[var(--fg)]">{row.name}</p>
                  <p className="mt-1 text-xs text-[var(--fg-muted)]">{row.purpose}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${row.configured ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-950/20 dark:text-amber-300"}`}>
                  {row.configured ? "Configured" : "Missing"}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="card card-pad">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--fg-muted)]">
              <Bell size={20} />
            </div>
            <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">Notifications</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">
              In-app alerts are shown in the dashboard and health page. Email/push notifications can be added later using a free-tier provider, but are not enabled by default.
            </p>
          </div>

          <div className="card card-pad">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--fg-muted)]">
              <Globe size={20} />
            </div>
            <h2 className="mt-4 text-base font-semibold text-[var(--fg)]">Public pages</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">Legal and compliance pages are published as simple routes.</p>
            <div className="mt-4 space-y-2">
              {[
                { href: "/privacy", label: "Privacy Policy" },
                { href: "/terms", label: "Terms of Service" },
                { href: "/data-deletion", label: "Data Deletion" },
              ].map((l) => (
                <Link key={l.href} href={l.href} className="flex items-center justify-between rounded-xl border bg-[var(--bg-muted)]/30 px-3 py-2.5 text-sm text-[var(--fg)] hover:bg-[var(--bg-muted)]">
                  <span className="flex items-center gap-2"><FileText size={15} className="text-[var(--fg-subtle)]" />{l.label}</span>
                  <ArrowRight size={14} className="text-[var(--fg-subtle)]" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
