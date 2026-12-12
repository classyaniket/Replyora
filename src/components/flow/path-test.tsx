"use client";

import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { automationMatchesScope, matchAutomation } from "@/lib/automations/matcher";
import { entryNode, matchingConditions, nextNode, planStep, type FlowGraph } from "@/lib/flows/graph";
import type { TriggerRule } from "@/lib/flows/starter";

function trace(graph: FlowGraph, rule: TriggerRule, text: string, mediaId: string, taps: number) {
  if (!automationMatchesScope(rule, mediaId)) return ["Use a media ID matching the post scope."];
  const match = matchAutomation({ ...rule, status: "active" }, { text });
  if (!match.matched) return [match.reason];
  const hits = matchingConditions(graph, { text, mediaId, matchedKeyword: match.matchedKeyword });
  const steps = [match.reason];
  let current = entryNode(graph);
  let interacted = false;
  for (let i = 0; i < graph.nodes.length; i++) {
    const step = planStep(graph, current.id, hits, interacted);
    for (const branch of step.branches) steps.push(`${branch.label} → ${branch.pass ? "Yes" : "No"}`);
    if (step.type === "end") { steps.push(step.node.data.label); break; }
    if (step.type === "delay") steps.push(`${step.node.data.label} · ${step.minutes} min`);
    if (step.type === "queue") steps.push(`${step.node.data.label} · ${step.kind.replace(/_/g, " ")}`);
    current = step.next;
    if (current.data.kind === "button") {
      if (taps-- <= 0) { steps.push(`Wait for “${current.data.buttonLabel}”`); break; }
      steps.push(`Tap “${current.data.buttonLabel}”`);
      interacted = true;
      current = nextNode(graph, current.id);
    }
  }
  return steps;
}

export function PathTest({ graph, trigger }: { graph: FlowGraph | null; trigger: TriggerRule }) {
  const [text, setText] = useState("");
  const [mediaId, setMediaId] = useState(trigger.postId ?? "");
  const [taps, setTaps] = useState(0);
  const steps = graph && text.trim() ? trace(graph, trigger, text, mediaId.trim(), taps) : [];
  return (
    <details className="card card-pad text-sm">
      <summary className="cursor-pointer font-semibold"><FlaskConical size={16} className="mx-2 inline text-brand-600" /> Test path without sending</summary>
      <p className="muted my-3 leading-6">Preview an eligible top-level comment as if the trigger were active. No jobs, events, network calls or live actions. Scheduling and permission checks happen only on real runs.</p>
      {!graph ? <p>Resolve the validation issues above to preview this flow.</p> : <>
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <label><span className="label">Comment</span><input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={2200} /></label>
          <label><span className="label">Media ID</span><input className="input" value={mediaId} onChange={(e) => setMediaId(e.target.value)} disabled={trigger.triggerScope === "specific_post"} /></label>
          <label><span className="label">Buttons tapped</span><input type="number" min={0} max={40} className="input" value={taps} onChange={(e) => setTaps(Math.min(40, Math.max(0, Math.floor(Number(e.target.value)))))} /></label>
        </div>
        <ol className="mt-4 flex flex-wrap items-center gap-2">{steps.map((step, i) => <li key={i} className="pill max-w-full whitespace-normal break-all">{i + 1}. {step}</li>)}</ol>
      </>}
    </details>
  );
}
