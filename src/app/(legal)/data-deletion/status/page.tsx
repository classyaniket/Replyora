import type { Metadata } from "next";

export const metadata: Metadata = { title: "Data Deletion Status" };

export default function DataDeletionStatusPage({
  searchParams,
}: {
  searchParams: { code?: string };
}) {
  const code = searchParams.code;
  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-brand-600">Data deletion</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--fg)]">Deletion request status</h1>
        <p className="mt-3 text-sm leading-7 text-[var(--fg-muted)]">
          If you received a confirmation code, you can reference it when contacting support.
        </p>
      </header>

      <div className="card card-pad">
        <p className="text-sm font-medium text-[var(--fg)]">Confirmation code</p>
        <p className="mt-2 rounded-xl border bg-[var(--bg-muted)]/40 px-3 py-3 font-mono text-sm text-[var(--fg)]">
          {code || "No code provided"}
        </p>
        <p className="mt-4 text-sm leading-6 text-[var(--fg-muted)]">
          {code
            ? "This code was issued for a data deletion request. If you need confirmation of completion, contact mrtau52@gmail.com with this code."
            : "Provide a code in the URL like /data-deletion/status?code=YOUR_CODE."}
        </p>
      </div>
    </div>
  );
}
