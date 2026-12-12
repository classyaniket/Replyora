"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Save,
  Play,
  Pause,
  Copy,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Info,
  FlaskConical,
} from "lucide-react";
import { matchAutomation, validateDriveOrHttpsUrl } from "@/lib/automations/matcher";
import { StatusBadge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Automation } from "@/types";

type EditorMode = "create" | "edit";

type FormState = Omit<Automation, "id" | "createdAt" | "updatedAt" | "lastTriggeredAt" | "stats">;

const DEFAULT_FORM: FormState = {
  name: "",
  status: "draft",
  triggerScope: "specific_post",
  postId: "",
  postLabel: "",
  matchMode: "keywords",
  keywords: ["GUIDE"],
  keywordMatchType: "contains",
  caseInsensitive: true,
  excludeKeywords: [],
  ignoreCommentReplies: true,
  publicReplyEnabled: false,
  publicReplyVariants: ["Sent you a DM! 💌"],
  openingDmEnabled: true,
  openingDmTextVariants: ["Hey! Tap the button below and I’ll send the link you asked for."],
  openingButtonLabel: "Send me the link",
  openingButtonType: "quick_reply",
  openingButtonUrl: "",
  mainDmEnabled: true,
  mainDmText: "Here’s your link 👇\n\n{resource_link}\n\nReply if you need any help.",
  mainDmLinkUrl: "",
  mainDmLinkTitle: "",
  followGateEnabled: false,
  followGateMode: "unavailable",
  followUpEnabled: false,
  followUpDelayMinutes: 60,
  followUpText: "",
  safetyHourlyCap: 50,
};

function toFormState(a?: Partial<Automation> | null): FormState {
  if (!a) return { ...DEFAULT_FORM };
  return {
    name: a.name ?? "",
    status: a.status ?? "draft",
    triggerScope: a.triggerScope ?? "specific_post",
    postId: a.postId ?? "",
    postLabel: a.postLabel ?? "",
    matchMode: a.matchMode ?? "keywords",
    keywords: a.keywords?.length ? [...a.keywords] : [],
    keywordMatchType: a.keywordMatchType ?? "contains",
    caseInsensitive: a.caseInsensitive ?? true,
    excludeKeywords: a.excludeKeywords?.length ? [...a.excludeKeywords] : [],
    ignoreCommentReplies: a.ignoreCommentReplies ?? true,
    publicReplyEnabled: a.publicReplyEnabled ?? false,
    publicReplyVariants: a.publicReplyVariants?.length ? [...a.publicReplyVariants] : [],
    openingDmEnabled: a.openingDmEnabled ?? true,
    openingDmTextVariants: a.openingDmTextVariants?.length ? [...a.openingDmTextVariants] : [],
    openingButtonLabel: a.openingButtonLabel ?? "Send me the link",
    openingButtonType: a.openingButtonType ?? "quick_reply",
    openingButtonUrl: a.openingButtonUrl ?? "",
    mainDmEnabled: a.mainDmEnabled ?? true,
    mainDmText: a.mainDmText ?? "",
    mainDmLinkUrl: a.mainDmLinkUrl ?? "",
    mainDmLinkTitle: a.mainDmLinkTitle ?? "",
    followGateEnabled: a.followGateEnabled ?? false,
    followGateMode: a.followGateMode ?? "unavailable",
    followUpEnabled: a.followUpEnabled ?? false,
    followUpDelayMinutes: a.followUpDelayMinutes ?? 60,
    followUpText: a.followUpText ?? "",
    safetyHourlyCap: a.safetyHourlyCap ?? 50,
  };
}

function splitLinesToList(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function listToLines(list: string[]): string {
  return list.join("\n");
}

export function AutomationEditor({
  mode,
  automationId,
  initial,
  source,
}: {
  mode: EditorMode;
  automationId?: string;
  initial?: Automation | null;
  source: "demo" | "database";
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(toFormState(initial));
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [testComment, setTestComment] = useState("GUIDE please!");

  const isDemo = source === "demo";

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const linkCheck = useMemo(() => {
    if (!form.mainDmLinkUrl?.trim()) return null;
    return validateDriveOrHttpsUrl(form.mainDmLinkUrl);
  }, [form.mainDmLinkUrl]);

  const matcherPreview = useMemo(() => {
    const fake: Automation = {
      id: "preview",
      ...form,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastTriggeredAt: null,
      stats: { triggered: 0, keywordMatches: 0, dmsSent: 0, dmsFailed: 0, buttonTaps: 0, linkClicks: 0 },
    };
    // force active for the test
    fake.status = "active";
    return matchAutomation(fake, { text: testComment, isReplyToComment: false });
  }, [form, testComment]);

  async function save(nextStatus?: FormState["status"]) {
    setError(null);
    setNotice(null);
    if (isDemo) {
      setError("Sample mode is read-only. Connect Supabase to create and save real automations.");
      return;
    }
    if (!form.name.trim()) {
      setError("Automation name is required.");
      return;
    }
    if (form.matchMode === "keywords" && form.keywords.filter(Boolean).length === 0) {
      setError("Add at least one keyword, or switch to “Any comment”.");
      return;
    }
    if (form.mainDmLinkUrl && linkCheck && !linkCheck.ok) {
      setError(`Link URL is invalid: ${linkCheck.reason}`);
      return;
    }

    setSaving(true);
    try {
      const payload = { ...form, status: nextStatus ?? form.status };
      const url = mode === "create" ? "/api/automations" : `/api/automations/${automationId}`;
      const method = mode === "create" ? "POST" : "PUT";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; id?: string } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Failed to save automation.");
        return;
      }
      if (mode === "create" && data.id) {
        router.push(`/automations/${data.id}?saved=1`);
        router.refresh();
        return;
      }
      setNotice("Automation saved.");
      if (nextStatus) set("status", nextStatus);
      router.refresh();
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  async function doAction(action: "set_status" | "duplicate" | "delete", status?: Automation["status"]) {
    if (!automationId) return;
    if (isDemo) {
      setError("Sample mode is read-only. Connect Supabase to manage real automations.");
      return;
    }
    if (action === "delete" && !window.confirm("Delete this automation? This cannot be undone.")) return;
    setActing(action);
    setError(null);
    setNotice(null);
    try {
      if (action === "delete") {
        const res = await fetch(`/api/automations/${automationId}`, { method: "DELETE" });
        const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
        if (!res.ok || !data?.ok) { setError(data?.error || "Delete failed."); return; }
        router.push("/automations");
        router.refresh();
        return;
      }
      const res = await fetch(`/api/automations/${automationId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, status }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; id?: string } | null;
      if (!res.ok || !data?.ok) { setError(data?.error || "Action failed."); return; }
      if (action === "duplicate" && data.id) {
        router.push(`/automations/${data.id}`);
        router.refresh();
        return;
      }
      if (action === "set_status" && status) set("status", status);
      setNotice(action === "duplicate" ? "Automation duplicated." : "Status updated.");
      router.refresh();
    } finally {
      setActing(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top actions */}
      <div className="card p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-[var(--fg-muted)]">
                {mode === "create" ? "New automation" : "Edit automation"}
              </p>
              <StatusBadge status={form.status} />
              {isDemo ? <span className="badge bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300">Sample mode (read-only)</span> : null}
            </div>
            <h1 className="mt-1 truncate font-display text-2xl font-semibold tracking-tight text-[var(--fg)]">
              {form.name || "Untitled automation"}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mode === "edit" && (
              <>
                {form.status === "active" ? (
                  <button type="button" onClick={() => doAction("set_status", "paused")} className="btn-secondary btn-sm" disabled={!!acting}>
                    <Pause size={14} /> Pause
                  </button>
                ) : (
                  <button type="button" onClick={() => { set("status", "active"); void save("active"); }} className="btn-secondary btn-sm" disabled={saving || !!acting}>
                    <Play size={14} /> Activate
                  </button>
                )}
                <button type="button" onClick={() => doAction("duplicate")} className="btn-secondary btn-sm" disabled={!!acting}>
                  <Copy size={14} /> Duplicate
                </button>
                <button type="button" onClick={() => doAction("delete")} className="btn-ghost btn-sm text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/20" disabled={!!acting}>
                  <Trash2 size={14} /> Delete
                </button>
              </>
            )}
            <button type="button" onClick={() => save()} className="btn-primary" disabled={saving}>
              <Save size={16} /> {saving ? "Saving..." : "Save automation"}
            </button>
          </div>
        </div>
        {error ? (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{error}</div>
        ) : null}
        {notice ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300">{notice}</div>
        ) : null}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="space-y-6">
          {/* Basics */}
          <section className="card card-pad">
            <h2 className="section-title">Basics</h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">Name your automation and choose where it runs.</p>
            <div className="mt-5 grid gap-4">
              <div>
                <label className="label" htmlFor="name">Automation name</label>
                <input id="name" className="input" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Free guide — comment GUIDE" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="status">Status</label>
                  <select id="status" className="input" value={form.status} onChange={(e) => set("status", e.target.value as FormState["status"])}>
                    <option value="draft">Draft</option>
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="triggerScope">Trigger scope</label>
                  <select id="triggerScope" className="input" value={form.triggerScope} onChange={(e) => set("triggerScope", e.target.value as FormState["triggerScope"])}>
                    <option value="specific_post">Specific post / reel</option>
                    <option value="next_post">Next post (one-time)</option>
                    <option value="all_posts">All posts (use carefully)</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="postId">Post / media ID <span className="font-normal text-[var(--fg-subtle)]">(optional)</span></label>
                  <input id="postId" className="input" value={form.postId ?? ""} onChange={(e) => set("postId", e.target.value)} placeholder="Instagram media ID" />
                </div>
                <div>
                  <label className="label" htmlFor="postLabel">Post label <span className="font-normal text-[var(--fg-subtle)]">(for your reference)</span></label>
                  <input id="postLabel" className="input" value={form.postLabel ?? ""} onChange={(e) => set("postLabel", e.target.value)} placeholder="e.g. Reel: 5 tips for..." />
                </div>
              </div>
              <p className="text-xs text-[var(--fg-subtle)]">
                Tip: Use a specific post for the safest, most predictable behavior. &ldquo;All posts&rdquo; can increase usage and rate-limit risk.
              </p>
            </div>
          </section>

          {/* Keyword rules */}
          <section className="card card-pad">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="section-title">Comment trigger & keywords</h2>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">Choose which comments should trigger this automation.</p>
              </div>
              <FlaskConical size={18} className="mt-1 shrink-0 text-[var(--fg-subtle)]" />
            </div>

            <div className="mt-5 grid gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition", form.matchMode === "keywords" ? "border-[var(--accent)] bg-[var(--accent-soft)]/30 ring-1 ring-[var(--accent)]" : "hover:bg-[var(--bg-muted)]/40")}>
                  <input type="radio" name="matchMode" className="mt-1" checked={form.matchMode === "keywords"} onChange={() => set("matchMode", "keywords")} />
                  <div>
                    <p className="text-sm font-semibold text-[var(--fg)]">Specific keywords</p>
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">Only trigger when a comment matches your keywords.</p>
                  </div>
                </label>
                <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition", form.matchMode === "any" ? "border-[var(--accent)] bg-[var(--accent-soft)]/30 ring-1 ring-[var(--accent)]" : "hover:bg-[var(--bg-muted)]/40")}>
                  <input type="radio" name="matchMode" className="mt-1" checked={form.matchMode === "any"} onChange={() => set("matchMode", "any")} />
                  <div>
                    <p className="text-sm font-semibold text-[var(--fg)]">Any comment</p>
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">Trigger on every eligible comment (use with caution).</p>
                  </div>
                </label>
              </div>

              {form.matchMode === "keywords" && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor="keywordMatchType">Match type</label>
                      <select id="keywordMatchType" className="input" value={form.keywordMatchType} onChange={(e) => set("keywordMatchType", e.target.value as FormState["keywordMatchType"])}>
                        <option value="contains">Contains phrase</option>
                        <option value="exact">Exact match</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <label className="flex items-center gap-3 rounded-xl border bg-[var(--bg-muted)]/30 px-4 py-3 text-sm">
                        <input type="checkbox" checked={form.caseInsensitive} onChange={(e) => set("caseInsensitive", e.target.checked)} />
                        <span className="text-[var(--fg)]">Case-insensitive matching</span>
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="label" htmlFor="keywords">Keywords / phrases <span className="font-normal text-[var(--fg-subtle)]">(one per line)</span></label>
                    <textarea id="keywords" className="textarea" rows={4} value={listToLines(form.keywords)} onChange={(e) => set("keywords", splitLinesToList(e.target.value))} placeholder={"GUIDE\nFREE\nLINK"} />
                  </div>
                </>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="excludeKeywords">Exclude terms <span className="font-normal text-[var(--fg-subtle)]">(optional, one per line)</span></label>
                  <textarea id="excludeKeywords" className="textarea" rows={3} value={listToLines(form.excludeKeywords)} onChange={(e) => set("excludeKeywords", splitLinesToList(e.target.value))} placeholder={"stop\nunsubscribe"} />
                </div>
                <div className="space-y-3">
                  <label className="label">Safety filters</label>
                  <label className="flex items-start gap-3 rounded-xl border bg-[var(--bg-muted)]/30 px-4 py-3 text-sm">
                    <input type="checkbox" className="mt-0.5" checked={form.ignoreCommentReplies} onChange={(e) => set("ignoreCommentReplies", e.target.checked)} />
                    <span>
                      <span className="block text-[var(--fg)]">Ignore replies to comments</span>
                      <span className="mt-0.5 block text-xs text-[var(--fg-muted)]">Recommended to reduce noise.</span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="rounded-xl border bg-[var(--bg-muted)]/30 p-4">
                <p className="text-sm font-medium text-[var(--fg)]">Test the matcher</p>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">Try a sample comment to see if this automation would match (local test, no API call).</p>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                  <input className="input" value={testComment} onChange={(e) => setTestComment(e.target.value)} placeholder="Type a sample comment..." />
                  <div className={cn("inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium sm:shrink-0", matcherPreview.matched ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-300" : "bg-[var(--bg-muted)] text-[var(--fg-muted)]")}>
                    {matcherPreview.matched ? <CheckCircle2 size={16} /> : <Info size={16} />}
                    {matcherPreview.matched ? "Would match" : "No match"}
                  </div>
                </div>
                <p className="mt-2 text-xs text-[var(--fg-muted)]">{matcherPreview.reason}</p>
              </div>
            </div>
          </section>

          {/* Public reply */}
          <section className="card card-pad">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="section-title">Public comment reply (optional)</h2>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">Optionally post a public reply under the comment. Use variations to keep replies natural.</p>
              </div>
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.publicReplyEnabled} onChange={(e) => set("publicReplyEnabled", e.target.checked)} />
                <span className="font-medium text-[var(--fg)]">{form.publicReplyEnabled ? "On" : "Off"}</span>
              </label>
            </div>
            {form.publicReplyEnabled && (
              <div className="mt-4">
                <label className="label" htmlFor="publicReplyVariants">Reply variations <span className="font-normal text-[var(--fg-subtle)]">(one per line; one is picked at random)</span></label>
                <textarea id="publicReplyVariants" className="textarea" rows={4} value={listToLines(form.publicReplyVariants)} onChange={(e) => set("publicReplyVariants", splitLinesToList(e.target.value))} placeholder={"Sent you a DM! 💌\nCheck your DMs!"} />
                <p className="mt-2 text-xs text-[var(--fg-subtle)]">Only mark as &ldquo;sent&rdquo; in analytics when the Meta API confirms success.</p>
              </div>
            )}
          </section>

          {/* Opening DM */}
          <section className="card card-pad">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="section-title">Opening DM (private reply)</h2>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  The first private message sent after a matching comment. Meta allows one private reply per comment.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.openingDmEnabled} onChange={(e) => set("openingDmEnabled", e.target.checked)} />
                <span className="font-medium text-[var(--fg)]">{form.openingDmEnabled ? "On" : "Off"}</span>
              </label>
            </div>

            {form.openingDmEnabled ? (
              <div className="mt-5 space-y-4">
                <div>
                  <label className="label" htmlFor="openingDmTextVariants">Opening message variations <span className="font-normal text-[var(--fg-subtle)]">(one per line)</span></label>
                  <textarea id="openingDmTextVariants" className="textarea" rows={4} value={listToLines(form.openingDmTextVariants)} onChange={(e) => set("openingDmTextVariants", splitLinesToList(e.target.value))} placeholder="Hey! Tap the button below and I’ll send the link." />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="openingButtonLabel">Button label</label>
                    <input id="openingButtonLabel" className="input" value={form.openingButtonLabel} onChange={(e) => set("openingButtonLabel", e.target.value)} placeholder="Send me the link" maxLength={20} />
                    <p className="mt-1 text-xs text-[var(--fg-subtle)]">Keep it short (max 20 chars recommended for quick replies).</p>
                  </div>
                  <div>
                    <label className="label" htmlFor="openingButtonType">Button type</label>
                    <select id="openingButtonType" className="input" value={form.openingButtonType} onChange={(e) => set("openingButtonType", e.target.value as FormState["openingButtonType"])}>
                      <option value="quick_reply">Quick reply (recommended)</option>
                      <option value="url">URL button (opens a link)</option>
                    </select>
                  </div>
                </div>
                {form.openingButtonType === "url" && (
                  <div>
                    <label className="label" htmlFor="openingButtonUrl">Button URL (HTTPS)</label>
                    <input id="openingButtonUrl" className="input" value={form.openingButtonUrl ?? ""} onChange={(e) => set("openingButtonUrl", e.target.value)} placeholder="https://..." />
                  </div>
                )}
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-900 dark:border-blue-900/40 dark:bg-blue-950/20 dark:text-blue-200">
                  <span className="font-semibold">Why a button matters:</span> A quick-reply button creates a user action that can open a valid messaging window for the next message. Replyora only sends the main DM after that interaction when required.
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border bg-[var(--bg-muted)]/30 px-4 py-3 text-sm text-[var(--fg-muted)]">
                Opening DM is off. The automation will send the main message as the private reply (where permitted). This gives you less control over the follow-up flow.
              </div>
            )}
          </section>

          {/* Main DM */}
          <section className="card card-pad">
            <h2 className="section-title">Main DM / resource delivery</h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              The message sent after the user taps the opening button (or as the direct private reply if opening DM is off).
            </p>
            <div className="mt-5 space-y-4">
              <div>
                <label className="label" htmlFor="mainDmText">Message text</label>
                <textarea id="mainDmText" className="textarea" rows={6} value={form.mainDmText} onChange={(e) => set("mainDmText", e.target.value)} placeholder="Here’s your link: {resource_link}" />
                <p className="mt-1 text-xs text-[var(--fg-subtle)]">
                  Use <code className="rounded bg-[var(--bg-muted)] px-1 py-0.5">{"{resource_link}"}</code> where the link should appear. If you forget, Replyora appends it.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="mainDmLinkUrl">Resource link (Google Drive / HTTPS)</label>
                  <input id="mainDmLinkUrl" className="input" value={form.mainDmLinkUrl ?? ""} onChange={(e) => set("mainDmLinkUrl", e.target.value)} placeholder="https://drive.google.com/..." />
                </div>
                <div>
                  <label className="label" htmlFor="mainDmLinkTitle">Link label <span className="font-normal text-[var(--fg-subtle)]">(optional)</span></label>
                  <input id="mainDmLinkTitle" className="input" value={form.mainDmLinkTitle ?? ""} onChange={(e) => set("mainDmLinkTitle", e.target.value)} placeholder="Open the guide" />
                </div>
              </div>
              {linkCheck ? (
                <div className={cn("rounded-xl border px-4 py-3 text-sm", linkCheck.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300" : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300")}>
                  {linkCheck.ok ? (
                    <div className="flex items-start gap-2">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium">Valid HTTPS link</p>
                        <p className="mt-0.5 text-xs opacity-90">Host: {linkCheck.host} {linkCheck.isDrive ? "· Google Drive/Docs link detected" : ""}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium">Link issue</p>
                        <p className="mt-0.5 text-xs opacity-90">{linkCheck.reason}</p>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
              {linkCheck?.ok && linkCheck.isDrive ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
                  <span className="font-semibold">Drive sharing reminder:</span> “Anyone with the link” means anyone who receives or forwards the URL can access the file. Replyora does not make Drive files private.
                </div>
              ) : null}
            </div>
          </section>

          {/* Follow gate */}
          <section className="card card-pad">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="section-title">Follow gate</h2>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  Ask the person to follow before delivering the resource. Verification is only claimed when officially supported.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.followGateEnabled} onChange={(e) => set("followGateEnabled", e.target.checked)} />
                <span className="font-medium text-[var(--fg)]">{form.followGateEnabled ? "On" : "Off"}</span>
              </label>
            </div>

            {form.followGateEnabled && (
              <div className="mt-5 space-y-4">
                <div>
                  <label className="label" htmlFor="followGateMode">Follow check mode</label>
                  <select id="followGateMode" className="input" value={form.followGateMode} onChange={(e) => set("followGateMode", e.target.value as FormState["followGateMode"])}>
                    <option value="unavailable">Not supported / not verified (show honest message)</option>
                    <option value="manual_confirm">Manual confirmation (unverified)</option>
                    <option value="official_verified">Official verified check (only if API capability is proven)</option>
                  </select>
                </div>

                {form.followGateMode === "official_verified" ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                    <p className="font-semibold">Do not enable this unless verified</p>
                    <p className="mt-1 text-xs leading-5">
                      Replyora will block delivery in this mode until an officially supported, permissioned follow-verification capability is configured. 
                      Do not infer follow status from follower counts. No scraping.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
                    <p className="font-semibold">Honest follow gate</p>
                    <p className="mt-1 text-xs leading-5">
                      In this mode, the button tap is treated as a self-confirmation step (not proof of following). The UI and analytics must not label it as “verified follower”.
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Follow-up */}
          <section className="card card-pad">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="section-title">Follow-up (optional)</h2>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">Send one follow-up after an eligible interaction. Must respect Meta messaging windows and policy.</p>
              </div>
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.followUpEnabled} onChange={(e) => set("followUpEnabled", e.target.checked)} />
                <span className="font-medium text-[var(--fg)]">{form.followUpEnabled ? "On" : "Off"}</span>
              </label>
            </div>
            {form.followUpEnabled && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="followUpDelayMinutes">Delay (minutes)</label>
                  <input id="followUpDelayMinutes" type="number" min={1} max={1440} className="input" value={form.followUpDelayMinutes} onChange={(e) => set("followUpDelayMinutes", Number(e.target.value || 60))} />
                  <p className="mt-1 text-xs text-[var(--fg-subtle)]">Delay does not extend Meta&apos;s messaging permission window.</p>
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="followUpText">Follow-up message</label>
                  <textarea id="followUpText" className="textarea" rows={3} value={form.followUpText ?? ""} onChange={(e) => set("followUpText", e.target.value)} placeholder="Just checking in — did you get the link okay?" />
                </div>
              </div>
            )}
          </section>

          {/* Safety */}
          <section className="card card-pad">
            <h2 className="section-title">Safety & limits</h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">Conservative controls to protect your account. These are safety caps, not “plan limits”.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="safetyHourlyCap">Per-automation hourly safety cap</label>
                <input id="safetyHourlyCap" type="number" min={1} max={500} className="input" value={form.safetyHourlyCap} onChange={(e) => set("safetyHourlyCap", Number(e.target.value || 50))} />
                <p className="mt-1 text-xs text-[var(--fg-subtle)]">Replyora also respects Meta platform rate limits and will back off on rate-limit errors.</p>
              </div>
              <div className="rounded-xl border bg-[var(--bg-muted)]/30 p-4 text-xs leading-5 text-[var(--fg-muted)]">
                <p className="font-medium text-[var(--fg)]">Built-in rules</p>
                <ul className="mt-2 space-y-1 list-disc pl-4">
                  <li>One private reply per comment (idempotency enforced).</li>
                  <li>Duplicate webhook events are ignored.</li>
                  <li>Retry only retryable errors; no retry on permission/policy errors.</li>
                  <li>Global Test Mode can block real sends.</li>
                </ul>
              </div>
            </div>
          </section>
        </div>

        {/* Preview column */}
        <div className="space-y-6">
          <div className="card card-pad xl:sticky xl:top-[88px]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="section-title">Preview</h2>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">Simulated preview (not a live Instagram screenshot).</p>
              </div>
              <span className="badge bg-[var(--bg-muted)] text-[var(--fg-muted)]">Preview</span>
            </div>

            <div className="mt-5 overflow-hidden rounded-[28px] border bg-[#f7f7f8] dark:bg-[#0f1526]">
              <div className="border-b bg-white/80 px-4 py-3 dark:bg-white/5">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-full bg-gradient-to-br from-brand-400 to-mint-400" />
                  <div>
                    <p className="text-xs font-semibold text-[var(--fg)]">your_account</p>
                    <p className="text-[10px] text-[var(--fg-subtle)]">Instagram DM preview</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 px-4 py-4">
                <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm dark:bg-[#1a243d] dark:text-slate-100">
                  <p className="whitespace-pre-wrap">{form.openingDmEnabled ? (form.openingDmTextVariants[0] || "Your opening message will appear here.") : (form.mainDmText || "Your message will appear here.")}</p>
                </div>

                {form.openingDmEnabled && form.openingButtonLabel ? (
                  <div className="max-w-[85%]">
                    <div className="rounded-2xl border border-brand-200 bg-white px-3.5 py-2.5 text-center text-sm font-semibold text-brand-700 shadow-sm dark:border-brand-900/50 dark:bg-[#1a243d] dark:text-brand-300">
                      {form.openingButtonLabel}
                    </div>
                    <p className="mt-1.5 px-1 text-[10px] text-[var(--fg-subtle)]">Recipient taps this button</p>
                  </div>
                ) : null}

                {form.openingDmEnabled && form.mainDmEnabled ? (
                  <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm dark:bg-[#1a243d] dark:text-slate-100">
                    <p className="whitespace-pre-wrap">
                      {(form.mainDmText || "Your main DM will appear here.").replaceAll("{resource_link}", form.mainDmLinkUrl || "https://drive.google.com/...")}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div className="rounded-xl border bg-[var(--bg-muted)]/30 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">Flow summary</p>
                <ol className="mt-3 space-y-3 text-sm">
                  <li className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">1</span>
                    <span className="text-[var(--fg-muted)]"><span className="font-medium text-[var(--fg)]">Comment matches</span> — {form.matchMode === "any" ? "any comment" : `${form.keywordMatchType} keyword`} on {form.triggerScope.replace(/_/g, " ")}.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">2</span>
                    <span className="text-[var(--fg-muted)]"><span className="font-medium text-[var(--fg)]">{form.openingDmEnabled ? "Opening DM sent" : "Private reply sent"}</span> — one private reply per comment (Meta rule).</span>
                  </li>
                  {form.openingDmEnabled && (
                    <li className="flex gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">3</span>
                      <span className="text-[var(--fg-muted)]"><span className="font-medium text-[var(--fg)]">User taps button</span> — creates the interaction needed for the next message.</span>
                    </li>
                  )}
                  <li className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">{form.openingDmEnabled ? "4" : "3"}</span>
                    <span className="text-[var(--fg-muted)]"><span className="font-medium text-[var(--fg)]">Main DM delivered</span> — {form.mainDmLinkUrl ? "includes your configured link." : "no link configured yet."}</span>
                  </li>
                </ol>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
                <p className="font-semibold">Before going live</p>
                <p className="mt-1">Test with an authorized Meta test account/role. Confirm webhook delivery, permissions, and the actual message format in Instagram before activating for real use.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
