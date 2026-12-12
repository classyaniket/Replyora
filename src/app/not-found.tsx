import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
      <div className="card max-w-md p-8 text-center">
        <p className="text-sm font-medium text-brand-600">404</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-[var(--fg)]">Page not found</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--fg-muted)]">
          The page you’re looking for doesn’t exist or may have been moved.
        </p>
        <Link href="/dashboard" className="btn-primary mt-6">
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
