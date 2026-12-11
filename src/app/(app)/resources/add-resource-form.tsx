"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";

export function AddResourceForm({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ label: "", url: "", category: "", notes: "" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Failed to save resource.");
        return;
      }
      setForm({ label: "", url: "", category: "", notes: "" });
      setOpen(false);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-primary" disabled={disabled}>
        <Plus size={16} />
        Add resource
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="card card-pad space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-[var(--fg)]">Add resource link</h3>
        <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{error}</div> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Label</label>
          <input className="input" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="e.g. Free Guide PDF" required />
        </div>
        <div>
          <label className="label">Category (optional)</label>
          <input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Lead magnets" />
        </div>
      </div>
      <div>
        <label className="label">HTTPS URL (Google Drive or any HTTPS link)</label>
        <input className="input" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://drive.google.com/..." required />
      </div>
      <div>
        <label className="label">Notes (optional)</label>
        <input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Sharing setting, audience, etc." />
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" className="btn-primary" disabled={loading}>{loading ? "Saving..." : "Save resource"}</button>
        <p className="text-xs text-[var(--fg-subtle)]">Links are stored as URLs. Files stay in Drive/your storage.</p>
      </div>
    </form>
  );
}
