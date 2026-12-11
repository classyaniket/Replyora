"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function DisconnectButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    if (!window.confirm("Disconnect Instagram and delete stored tokens? Automations will stop until you reconnect.")) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/meta/disconnect", { method: "POST" });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Failed to disconnect.");
        return;
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={onClick} disabled={loading} className="btn-secondary text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/20">
        {loading ? "Disconnecting..." : "Disconnect account"}
      </button>
      {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
