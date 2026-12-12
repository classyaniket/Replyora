"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Menu,
  X,
  LogOut,
  ChevronRight,
  Sparkles,
  Circle,
} from "lucide-react";
import { navItems, secondaryNavItems } from "./nav-items";
import { cn } from "@/lib/utils";

export function AppShell({
  children,
  accountLabel,
  accountStatus,
}: {
  children: React.ReactNode;
  accountLabel?: string | null;
  accountStatus?: "connected" | "not_connected" | "setup";
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  function isActive(href: string, match: "exact" | "prefix" = "prefix") {
    if (match === "exact") return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const statusColor =
    accountStatus === "connected"
      ? "text-emerald-500"
      : accountStatus === "setup"
        ? "text-amber-500"
        : "text-slate-400";

  const statusText =
    accountStatus === "connected"
      ? "Instagram connected"
      : accountStatus === "setup"
        ? "Setup needed"
        : "Not connected";

  const NavLinks = ({ onNavigate }: { onNavigate?: () => void }) => (
    <nav className="space-y-1">
      {navItems.map((item) => {
        const active = isActive(item.href, item.match);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
              active
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "text-[var(--fg-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--fg)]",
            )}
          >
            <Icon className={cn("h-4.5 w-4.5 shrink-0", active ? "text-[var(--accent)]" : "text-[var(--fg-subtle)] group-hover:text-[var(--fg-muted)]")} size={18} />
            <span className="flex-1">{item.label}</span>
            {active ? <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" /> : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b bg-[var(--bg-elevated)]/95 px-4 py-3 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border bg-[var(--bg-elevated)] text-[var(--fg-muted)]"
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink-900 text-white">
            <Sparkles size={16} />
          </div>
          <span className="font-display text-base font-semibold tracking-tight text-[var(--fg)]">Replyora</span>
        </Link>
        <Link
          href="/settings/connection"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border bg-[var(--bg-elevated)]"
          aria-label="Connection status"
          title={statusText}
        >
          <Circle size={10} className={cn("fill-current", statusColor)} />
        </Link>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink-950/40" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(86vw,320px)] flex-col border-r bg-[var(--bg-elevated)] shadow-lift">
            <div className="flex items-center justify-between border-b px-4 py-4">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink-900 text-white">
                  <Sparkles size={17} />
                </div>
                <div>
                  <p className="font-display text-base font-semibold text-[var(--fg)]">Replyora</p>
                  <p className="text-[11px] text-[var(--fg-subtle)]">Owner dashboard</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:bg-[var(--bg-muted)]"
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <NavLinks onNavigate={() => setMobileOpen(false)} />
              <div className="mt-6 border-t pt-4">
                <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">System</p>
                {secondaryNavItems.map((item) => {
                  const active = isActive(item.href, item.match);
                  const Icon = item.icon;
                  return (
                    <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition", active ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "text-[var(--fg-muted)] hover:bg-[var(--bg-muted)]")}>
                      <Icon size={18} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
            <div className="border-t p-4">
              <div className="mb-3 rounded-xl bg-[var(--bg-muted)] px-3 py-3">
                <div className="flex items-center gap-2">
                  <Circle size={8} className={cn("fill-current", statusColor)} />
                  <span className="text-xs font-medium text-[var(--fg)]">{statusText}</span>
                </div>
                <p className="mt-1 truncate text-xs text-[var(--fg-muted)]">{accountLabel || "No Instagram account connected"}</p>
              </div>
              <button type="button" onClick={handleLogout} disabled={loggingOut} className="btn-ghost w-full justify-start">
                <LogOut size={16} />
                {loggingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="lg:flex">
        {/* Desktop sidebar */}
        <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-[280px] lg:flex-col lg:border-r lg:bg-[var(--bg-elevated)]">
          <div className="flex h-[72px] items-center gap-3 border-b px-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-900 text-white shadow-soft">
              <Sparkles size={18} />
            </div>
            <div className="min-w-0">
              <p className="font-display text-lg font-semibold tracking-tight text-[var(--fg)]">Replyora</p>
              <p className="truncate text-[11px] text-[var(--fg-subtle)]">Instagram automation, done right</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-4">
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">Workspace</p>
            <NavLinks />
            <div className="mt-6 border-t pt-4">
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">System</p>
              {secondaryNavItems.map((item) => {
                const active = isActive(item.href, item.match);
                const Icon = item.icon;
                return (
                  <Link key={item.href} href={item.href} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition", active ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "text-[var(--fg-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--fg)]")}>
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="border-t p-4">
            <Link href="/settings/connection" className="block rounded-2xl border bg-[var(--bg-muted)]/50 p-3 transition hover:bg-[var(--bg-muted)]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Circle size={8} className={cn("fill-current shrink-0", statusColor)} />
                  <span className="text-xs font-medium text-[var(--fg)]">{statusText}</span>
                </div>
                <ChevronRight size={14} className="text-[var(--fg-subtle)] shrink-0" />
              </div>
              <p className="mt-1.5 truncate text-xs text-[var(--fg-muted)]">{accountLabel || "No Instagram account connected"}</p>
            </Link>
            <button type="button" onClick={handleLogout} disabled={loggingOut} className="mt-3 btn-ghost w-full justify-start text-[var(--fg-muted)]">
              <LogOut size={16} />
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </aside>

        {/* Main content */}
        <div className="min-w-0 flex-1 lg:pl-[280px]">
          {/* Desktop top bar */}
          <header className="sticky top-0 z-30 hidden h-[72px] items-center justify-between border-b bg-[var(--bg)]/90 px-6 backdrop-blur lg:flex xl:px-8">
            <div className="min-w-0">
              <p className="text-sm text-[var(--fg-muted)]">
                <span className="font-medium text-[var(--fg)]">Replyora</span>
                <span className="mx-2 text-[var(--fg-subtle)]">/</span>
                <span className="capitalize">{pathname.split("/").filter(Boolean)[0]?.replace(/-/g, " ") || "Overview"}</span>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/automations/new" className="btn-primary btn-sm">
                <span>+ New automation</span>
              </Link>
              <Link href="/settings/connection" className="flex items-center gap-2 rounded-xl border bg-[var(--bg-elevated)] px-3 py-2 text-sm">
                <Circle size={8} className={cn("fill-current", statusColor)} />
                <span className="max-w-[180px] truncate text-[var(--fg-muted)]">{accountLabel || "Not connected"}</span>
              </Link>
            </div>
          </header>

          <main className="px-4 py-5 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-8">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-[var(--bg-elevated)]/96 backdrop-blur lg:hidden" aria-label="Mobile navigation">
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-1 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {navItems.filter((i) => i.mobile).slice(0, 5).map((item) => {
            const active = isActive(item.href, item.match);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-w-0 flex-col items-center gap-1 rounded-xl px-2 py-2 text-[10px] font-medium transition",
                  active ? "text-[var(--accent)]" : "text-[var(--fg-subtle)]",
                )}
              >
                <Icon size={20} className={active ? "text-[var(--accent)]" : ""} />
                <span className="truncate">{item.label === "Automations" ? "Automations" : item.label === "Overview" ? "Home" : item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
