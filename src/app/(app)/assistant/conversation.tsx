"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, Loader2, Sparkles, Square, Trash2 } from "lucide-react";
import type { Fact } from "@/lib/assistant/facts";
import type { Period } from "@/lib/analytics/metrics";

type Turn = { question: string; answer: string; evidence: Fact[]; asOf: string };

export function Conversation({ period }: { period: Period }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const latest = useRef<HTMLDivElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (turns.length) latest.current?.scrollIntoView({ block: "start" });
  }, [turns]);

  async function ask(e: FormEvent) {
    e.preventDefault();
    if (!question.trim() || controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/assistant", {
        method: "POST", signal: request.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, period, previousQuestions: turns.slice(-3).map((t) => t.question) }),
      });
      const result = await res.json();
      if (!res.ok || !result.ok) { setError(result.error || "Unable to complete your request."); return; }
      setTurns((prior) => [...prior, { ...result, question }]);
      setQuestion("");
    } catch {
      if (!request.signal.aborted) setError("Connection interrupted. Your question is still here to retry.");
    } finally {
      controller.current = null;
      setLoading(false);
    }
  }

  const prompts = [
    period.automation ? "How did this automation perform compared with the previous period?" : "Which automations had the most triggers and accepted DMs?",
    "What should I check first to reduce failures?",
    "Which keywords and times generated the most triggers?",
  ];
  return (
    <section className="card card-pad space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title flex items-center gap-2"><Sparkles size={20} className="text-[var(--accent)]" /> Ask about this report</h2>
        {!!turns.length && <button type="button" disabled={loading} className="btn-ghost btn-sm" onClick={() => { setTurns([]); setError(""); setQuestion(""); }}><Trash2 size={14} /> Clear chat</button>}
      </div>
      {!turns.length && <div className="grid gap-3 md:grid-cols-3">
        {prompts.map((q) => <button type="button" key={q} disabled={loading} onClick={() => { setQuestion(q); input.current?.focus(); }}
          className="rounded-xl border p-4 text-left text-sm leading-6 transition hover:border-brand-300 hover:bg-[var(--accent-soft)]">{q}</button>)}
      </div>}
      <div className="space-y-6" aria-live="polite">
        {turns.map((turn, i) => <div key={turn.asOf} ref={i === turns.length - 1 ? latest : undefined} className="scroll-mt-24 space-y-4 break-words text-sm leading-6">
          <p className="ml-auto w-fit max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-[var(--accent-soft)] px-4 py-3">{turn.question}</p>
          <p className="max-w-3xl whitespace-pre-wrap">{turn.answer}</p>
          <details className="rounded-xl border p-3 text-xs">
            <summary className="muted cursor-pointer font-medium">Source values · {new Date(turn.asOf).toLocaleString()}</summary>
            <dl className="mt-3 divide-y">
              {turn.evidence.map((fact, j) => <div key={j} className="flex justify-between gap-4 py-2">
                <dt className="muted min-w-0">{fact.label}</dt><dd className="min-w-0 text-right font-semibold">{fact.value}</dd>
              </div>)}
            </dl>
          </details>
        </div>)}
        {loading && <p className="muted flex items-center gap-2 text-sm"><Loader2 className="animate-spin" size={15} /> Checking your latest data…</p>}
        {error && <p role="alert" className="rounded-xl bg-[var(--danger-soft)] p-3 text-sm text-[var(--danger)]">{error}</p>}
      </div>
      <form onSubmit={ask}>
        <label htmlFor="question" className="label">Your question</label>
        <textarea id="question" className="textarea" rows={3} required maxLength={800} value={question} ref={input} disabled={loading}
          onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); }
          }} />
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="subtle text-xs">{question.length}/800 · Shift + Enter for a new line</span>
          {loading ? <button type="button" className="btn-secondary" onClick={() => controller.current?.abort()}><Square size={15} /> Stop</button>
            : <button type="submit" className="btn-primary shrink-0" disabled={!question.trim()}><ArrowUp size={16} /> Ask AI</button>}
        </div>
      </form>
      <p className="muted border-t pt-4 text-xs leading-5">Your provider receives your question, up to three prior questions, rule names and settings, matched keyword labels and aggregate counts. No customer messages or contact IDs are fetched for AI. Don’t enter secrets or personal details. Usage may incur costs. Changing filters resets this chat.</p>
    </section>
  );
}
