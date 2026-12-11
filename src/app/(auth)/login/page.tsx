import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <div className="mx-auto flex min-h-screen w-full max-w-6xl items-center justify-center px-4 py-10 sm:px-6">
        <div className="grid w-full max-w-5xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="card relative overflow-hidden p-8 sm:p-10">
            <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-500/10 blur-3xl" />
            <div className="absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-mint-400/10 blur-3xl" />
            <div className="relative">
              <div className="inline-flex items-center gap-3 rounded-2xl border bg-[var(--bg-elevated)] px-3 py-2 shadow-soft">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-900 text-white">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M5 7.5A2.5 2.5 0 0 1 7.5 5h9A2.5 2.5 0 0 1 19 7.5v5a2.5 2.5 0 0 1-2.5 2.5H9l-3.2 3.2c-.35.35-.8.1-.8-.4V15h-.5A2.5 2.5 0 0 1 2 12.5v-5Z" stroke="currentColor" strokeWidth="1.5"/>
                    <circle cx="9" cy="10" r="1" fill="#7c6cff"/><circle cx="12" cy="10" r="1" fill="#7c6cff"/><circle cx="15" cy="10" r="1" fill="#7c6cff"/>
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--fg)]">Replyora</p>
                  <p className="text-xs text-[var(--fg-muted)]">Private Instagram automation</p>
                </div>
              </div>

              <h1 className="mt-8 font-display text-3xl font-semibold tracking-tight text-[var(--fg)] sm:text-4xl">
                Your Instagram DMs,
                <span className="block text-brand-600">handled with care.</span>
              </h1>
              <p className="mt-4 max-w-xl text-base leading-7 text-[var(--fg-muted)]">
                Replyora is a single-owner dashboard for comment-to-DM automation using official Meta APIs.
                No scraping. No fake metrics. Just clear, safe, phone-friendly controls.
              </p>

              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  { title: "Official APIs only", desc: "Built for Meta webhooks, OAuth, and messaging rules." },
                  { title: "Honest analytics", desc: "Every number comes from real events or is labelled." },
                  { title: "Safety-first", desc: "Rate-aware queues, dedupe, and transparent limits." },
                  { title: "Phone-friendly", desc: "Manage automations from your Android browser." },
                ].map((item) => (
                  <div key={item.title} className="rounded-2xl border bg-[var(--bg-muted)]/60 p-4">
                    <p className="text-sm font-semibold text-[var(--fg)]">{item.title}</p>
                    <p className="mt-1 text-sm leading-6 text-[var(--fg-muted)]">{item.desc}</p>
                  </div>
                ))}
              </div>

              <p className="mt-8 text-xs text-[var(--fg-subtle)]">
                Private owner access only. Not a public SaaS.
              </p>
            </div>
          </div>

          <div className="card flex items-center p-6 sm:p-8">
            <div className="w-full">
              <p className="text-sm font-medium text-brand-600">Owner sign in</p>
              <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[var(--fg)]">Welcome back</h2>
              <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">
                Sign in to manage your automations, inbox, and analytics.
              </p>
              <div className="mt-6">
                <Suspense fallback={<div className="h-40 animate-pulse-soft rounded-xl bg-[var(--bg-muted)]" />}>
                  <LoginForm />
                </Suspense>
              </div>
              <div className="mt-6 rounded-xl border bg-[var(--bg-muted)]/50 p-4">
                <p className="text-xs font-medium text-[var(--fg)]">Setup note</p>
                <p className="mt-1 text-xs leading-5 text-[var(--fg-muted)]">
                  Owner login uses <code className="rounded bg-[var(--bg-muted)] px-1 py-0.5">APP_SESSION_SECRET</code> and{" "}
                  <code className="rounded bg-[var(--bg-muted)] px-1 py-0.5">OWNER_PASSWORD</code> (or{" "}
                  <code className="rounded bg-[var(--bg-muted)] px-1 py-0.5">OWNER_PASSWORD_HASH</code>) environment variables.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
