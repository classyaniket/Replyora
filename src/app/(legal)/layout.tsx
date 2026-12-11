import Link from "next/link";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <header className="border-b bg-[var(--bg-elevated)]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink-900 text-white">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 7.5A2.5 2.5 0 0 1 7.5 5h9A2.5 2.5 0 0 1 19 7.5v5a2.5 2.5 0 0 1-2.5 2.5H9l-3.2 3.2c-.35.35-.8.1-.8-.4V15h-.5A2.5 2.5 0 0 1 2 12.5v-5Z" stroke="currentColor" strokeWidth="1.5"/>
              </svg>
            </div>
            <span className="font-display text-lg font-semibold text-[var(--fg)]">Replyora</span>
          </Link>
          <div className="flex items-center gap-4 text-sm text-[var(--fg-muted)]">
            <Link href="/privacy" className="hover:text-[var(--fg)]">Privacy</Link>
            <Link href="/terms" className="hover:text-[var(--fg)]">Terms</Link>
            <Link href="/data-deletion" className="hover:text-[var(--fg)]">Data Deletion</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        {children}
      </main>
      <footer className="border-t py-8">
        <div className="mx-auto flex max-w-4xl flex-col gap-2 px-4 text-sm text-[var(--fg-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} Replyora. Private owner-operated service.</p>
          <p>Contact: <a className="text-brand-600 hover:underline" href="mailto:mrtau52@gmail.com">mrtau52@gmail.com</a></p>
        </div>
      </footer>
    </div>
  );
}
