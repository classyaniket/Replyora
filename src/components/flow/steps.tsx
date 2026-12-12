"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Check, Clock, GitFork, Globe, MessageSquare, MousePointerClick, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FlowNodeData, NodeKind } from "@/lib/flows/graph";

export type CanvasNode = Node<FlowNodeData, "step">;

export const stepTypes = {
  trigger: { label: "Comment trigger", icon: Zap, accent: "bg-brand-50 text-brand-600" },
  message: { label: "Message", icon: MessageSquare, accent: "bg-blue-50 text-blue-600" },
  button: { label: "Button", icon: MousePointerClick, accent: "bg-emerald-50 text-emerald-600" },
  condition: { label: "Condition", icon: GitFork, accent: "bg-amber-50 text-amber-700" },
  delay: { label: "Delay", icon: Clock, accent: "bg-violet-50 text-violet-600" },
  action: { label: "HTTPS action", icon: Globe, accent: "bg-sky-50 text-sky-600" },
  end: { label: "End", icon: Check, accent: "bg-slate-100 text-slate-700" },
};

const predicates = {
  contains: "Comment contains", equals: "Comment equals", keyword: "Matched keyword is", media: "Media ID is", interacted: "Button already tapped",
};

export function makeNode(kind: NodeKind, position: { x: number; y: number }): CanvasNode {
  const data: FlowNodeData = { label: stepTypes[kind].label, kind };
  if (kind === "condition") data.predicate = "contains";
  if (kind === "delay") data.minutes = 1;
  return { id: `${kind}-${crypto.randomUUID().slice(0, 8)}`, type: "step", data, position };
}

function summary(d: FlowNodeData) {
  switch (d.kind) {
    case "message": return d.text || "Write a message";
    case "button": return d.buttonLabel || "Set quick reply title";
    case "condition": return `${predicates[d.predicate ?? "contains"]} ${d.predicate === "interacted" ? "" : d.value ?? ""}`;
    case "action": return d.action || "Choose an endpoint";
    case "delay": return `${d.minutes ?? 0} min`;
    case "trigger": return "Matched comment";
    case "end": return "Finish run";
  }
}

function Step({ data, selected }: NodeProps<CanvasNode>) {
  const { icon: Icon, accent } = stepTypes[data.kind];
  return (
    <div className={cn("card relative w-60 p-3 text-[var(--fg)]", selected && "border-brand-400 ring-4 ring-brand-200/60")}>
      {data.kind !== "trigger" && <Handle type="target" position={Position.Top} style={{ width: 12, height: 12, background: "#a3aaff" }} />}
      <div className="flex items-center gap-3">
        <div className={cn("shrink-0 rounded-lg p-2", accent)}><Icon size={18} /></div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{data.label || stepTypes[data.kind].label}</p>
          <p className="muted mt-0.5 truncate text-xs">{summary(data)}</p>
        </div>
      </div>
      {data.kind === "condition" ? (
        <div className="mt-2 flex justify-around text-xs font-semibold">
          <span className="text-emerald-600">Yes</span><span className="text-rose-600">No</span>
          <Handle type="source" id="yes" position={Position.Bottom} style={{ left: "25%", width: 13, height: 13, background: "#2abf90" }} />
          <Handle type="source" id="no" position={Position.Bottom} style={{ left: "75%", width: 13, height: 13, background: "#dc4a5f" }} />
        </div>
      ) : data.kind !== "end" && <Handle type="source" position={Position.Bottom} style={{ width: 13, height: 13, background: "#6a5cff" }} />}
    </div>
  );
}

export const nodeTypes = { step: Step };

export type StepOptions = { resources: { id: string; label: string }[]; actions: string[] };
export function StepFields({ data, update, resources, actions }: StepOptions & {
  data: FlowNodeData; update: (patch: Partial<FlowNodeData>) => void;
}) {
  return (
    <>
      <label className="block"><span className="label">Label</span>
        <input className="input" maxLength={100} value={data.label} onChange={(e) => update({ label: e.target.value })} />
      </label>
      {data.kind === "trigger" && <p className="muted text-xs leading-5">Post scope, keywords, exclusions and reply rules come from the automation.</p>}
      {data.kind === "message" && <>
        <label className="block"><span className="label">Send as</span>
          <select className="input" value={data.channel ?? "dm"} onChange={(e) => update({ channel: e.target.value as FlowNodeData["channel"], resourceId: e.target.value === "public" ? "" : data.resourceId })}>
            <option value="dm">DM · private reply first</option><option value="public">Public comment reply</option><option value="follow_up">Follow-up DM after delay</option>
          </select>
        </label>
        <label className="block"><span className="label">Message text</span>
          <textarea className="textarea" rows={4} maxLength={data.channel === "public" ? 300 : 1000} value={data.text ?? ""} onChange={(e) => update({ text: e.target.value })} />
        </label>
        {data.channel !== "public" && <label className="block"><span className="label">Tracked resource</span>
          <select className="input" value={data.resourceId ?? ""} onChange={(e) => update({ resourceId: e.target.value })}>
            <option value="">No attachment</option>
            {data.resourceId && !resources.some((r) => r.id === data.resourceId) && <option disabled value={data.resourceId}>Resource not listed</option>}
            {resources.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <span className="muted mt-1.5 block text-xs leading-5">Links are appended or placed at <code>{"{resource_link}"}</code>. Add links in Resources.</span>
        </label>}
      </>}
      {data.kind === "button" && <label className="block"><span className="label">Quick reply title</span>
        <input className="input" maxLength={20} value={data.buttonLabel ?? ""} onChange={(e) => update({ buttonLabel: e.target.value })} />
        <span className="muted mt-1.5 block text-xs leading-5">Attached to the preceding DM. The run waits for this commenter to tap. A tap is not proof of following.</span>
      </label>}
      {data.kind === "condition" && <>
        <label className="block"><span className="label">Condition</span>
          <select className="input" value={data.predicate ?? ""} onChange={(e) => update({ predicate: e.target.value as FlowNodeData["predicate"] })}>
            {!data.predicate && <option value="">Choose a condition</option>}
            {Object.entries(predicates).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {data.predicate !== "interacted" && <label className="block"><span className="label">Value · case insensitive</span>
          <input className="input" maxLength={200} value={data.value ?? ""} onChange={(e) => update({ value: e.target.value })} />
        </label>}
      </>}
      {data.kind === "delay" && <label className="block"><span className="label">Delay in minutes</span>
        <input type="number" min={1} max={1439} className="input" value={data.minutes ?? ""} onChange={(e) => update({ minutes: e.target.value ? Number(e.target.value) : undefined })} />
        <span className="muted mt-1.5 block text-xs leading-5">The queue resumes the flow when due. Delays never extend the messaging window.</span>
      </label>}
      {data.kind === "action" && <label className="block"><span className="label">HTTPS POST action</span>
        <select className="input" value={data.action ?? ""} onChange={(e) => update({ action: e.target.value })}>
          <option value="">Choose an action</option>
          {data.action && !actions.includes(data.action) && <option disabled value={data.action}>{data.action} (not configured)</option>}
          {actions.map((a) => <option key={a}>{a}</option>)}
        </select>
        <span className="muted mt-1.5 block text-xs leading-5">Only names defined in the server’s FLOW_ACTIONS allowlist are available. Sends the action name and job, automation and run IDs. No comment text or contact details.</span>
      </label>}
      <details className="muted text-xs">
        <summary className="cursor-pointer">Internal description</summary>
        <textarea aria-label="Description" className="textarea mt-2" maxLength={300} value={data.description ?? ""} onChange={(e) => update({ description: e.target.value })} />
      </details>
    </>
  );
}
