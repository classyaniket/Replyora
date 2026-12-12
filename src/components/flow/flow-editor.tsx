"use client";

import { useCallback, useMemo, useState, type CSSProperties } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
  type Node,
  MarkerType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Plus, Save, Download, AlertTriangle } from "lucide-react";

type NodeKind = "trigger" | "message" | "button" | "condition" | "delay" | "action" | "end";

type FlowNodeData = {
  label: string;
  kind: NodeKind;
  description?: string;
};

const starterNodes: Node<FlowNodeData>[] = [
  { id: "trigger-1", position: { x: 40, y: 180 }, data: { label: "Comment trigger", kind: "trigger", description: "When a comment matches keyword(s)" }, type: "input", style: nodeStyle("trigger") },
  { id: "msg-1", position: { x: 320, y: 140 }, data: { label: "Opening DM", kind: "message", description: "Send private reply with a button" }, style: nodeStyle("message") },
  { id: "btn-1", position: { x: 600, y: 140 }, data: { label: "Button tap", kind: "button", description: "User taps quick reply" }, style: nodeStyle("button") },
  { id: "cond-1", position: { x: 860, y: 140 }, data: { label: "Follow gate (optional)", kind: "condition", description: "Only if officially verified; otherwise manual confirmation" }, style: nodeStyle("condition") },
  { id: "msg-2", position: { x: 1140, y: 140 }, data: { label: "Send resource link", kind: "message", description: "Main DM with Drive/HTTPS link" }, style: nodeStyle("message") },
  { id: "end-1", position: { x: 1400, y: 160 }, data: { label: "End", kind: "end", description: "Flow complete" }, type: "output", style: nodeStyle("end") },
];

const starterEdges: Edge[] = [
  { id: "e1", source: "trigger-1", target: "msg-1", animated: true, markerEnd: { type: MarkerType.ArrowClosed } },
  { id: "e2", source: "msg-1", target: "btn-1", markerEnd: { type: MarkerType.ArrowClosed } },
  { id: "e3", source: "btn-1", target: "cond-1", markerEnd: { type: MarkerType.ArrowClosed } },
  { id: "e4", source: "cond-1", target: "msg-2", label: "allowed", markerEnd: { type: MarkerType.ArrowClosed } },
  { id: "e5", source: "msg-2", target: "end-1", markerEnd: { type: MarkerType.ArrowClosed } },
];

function nodeStyle(kind: NodeKind): CSSProperties {
  const base: CSSProperties = {
    borderRadius: 16,
    padding: 14,
    border: "1px solid var(--border)",
    background: "var(--bg-elevated)",
    color: "var(--fg)",
    width: 220,
    boxShadow: "0 1px 2px rgba(16,23,42,0.04), 0 8px 24px rgba(16,23,42,0.06)",
    fontSize: 13,
  };
  const accents: Record<NodeKind, CSSProperties> = {
    trigger: { borderColor: "#c9ceff", background: "#f7f7ff" },
    message: { borderColor: "#d7dcf0" },
    button: { borderColor: "#cfeee3", background: "#f6fcfa" },
    condition: { borderColor: "#f3dfb8", background: "#fffaf0" },
    delay: { borderColor: "#e7d9ff", background: "#fbf8ff" },
    action: { borderColor: "#d7dcf0" },
    end: { borderColor: "#d7dcf0", background: "#f8fafc" },
  };
  return { ...base, ...accents[kind] };
}

function makeNode(kind: NodeKind, index: number): Node<FlowNodeData> {
  const labels: Record<NodeKind, string> = {
    trigger: "Trigger",
    message: "Send DM",
    button: "Button tap",
    condition: "Condition",
    delay: "Smart delay",
    action: "HTTP action",
    end: "End",
  };
  const descriptions: Record<NodeKind, string> = {
    trigger: "Choose a supported trigger event.",
    message: "Send a message (within policy/window).",
    button: "Wait for a quick-reply/postback.",
    condition: "Branch based on available data.",
    delay: "Delay (policy-aware; does not extend Meta window).",
    action: "Call an owner-configured HTTPS endpoint (SSRF-guarded).",
    end: "End the flow.",
  };
  return {
    id: `${kind}-${Date.now()}-${index}`,
    position: { x: 120 + index * 30, y: 120 + index * 30 },
    data: { label: labels[kind], kind, description: descriptions[kind] },
    style: nodeStyle(kind),
    type: kind === "trigger" ? "input" : kind === "end" ? "output" : undefined,
  };
}

export function FlowEditor() {
  const [nodes, setNodes, onNodesChange] = useNodesState(starterNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(starterEdges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>("msg-1");
  const [notice, setNotice] = useState<string | null>(null);

  const selectedNode = useMemo(() => nodes.find((n) => n.id === selectedNodeId) ?? null, [nodes, selectedNodeId]);

  const onConnect = useCallback((connection: Connection) => {
    setEdges((eds) => addEdge({ ...connection, markerEnd: { type: MarkerType.ArrowClosed } }, eds));
  }, [setEdges]);

  function add(kind: NodeKind) {
    const n = makeNode(kind, nodes.length + 1);
    setNodes((prev) => [...prev, n]);
    setSelectedNodeId(n.id);
  }

  function updateSelected(patch: Partial<FlowNodeData>) {
    if (!selectedNodeId) return;
    setNodes((prev) => prev.map((n) => n.id === selectedNodeId ? { ...n, data: { ...n.data, ...patch } } : n));
  }

  function exportJson() {
    const payload = { version: 1, exportedAt: new Date().toISOString(), nodes, edges };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "replyora-flow.json";
    a.click();
    URL.revokeObjectURL(url);
    setNotice("Flow exported as JSON.");
  }

  function saveLocal() {
    localStorage.setItem("replyora_flow_draft", JSON.stringify({ nodes, edges, savedAt: new Date().toISOString() }));
    setNotice("Flow draft saved in this browser (local only). DB persistence can be added next.");
  }

  return (
    <div className="space-y-4">
      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300">
          {notice}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={() => add("trigger")}><Plus size={14} /> Trigger</button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => add("message")}><Plus size={14} /> Send DM</button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => add("button")}><Plus size={14} /> Button</button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => add("condition")}><Plus size={14} /> Condition</button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => add("delay")}><Plus size={14} /> Delay</button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => add("action")}><Plus size={14} /> HTTP action</button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => add("end")}><Plus size={14} /> End</button>
        <div className="ml-auto flex gap-2">
          <button type="button" className="btn-secondary btn-sm" onClick={exportJson}><Download size={14} /> Export JSON</button>
          <button type="button" className="btn-primary btn-sm" onClick={saveLocal}><Save size={14} /> Save draft</button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="card overflow-hidden" style={{ height: 620 }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            fitView
            className="bg-[var(--bg-muted)]/20"
          >
            <Background gap={20} size={1} />
            <MiniMap pannable zoomable />
            <Controls />
          </ReactFlow>
        </div>

        <div className="card card-pad">
          <h3 className="text-sm font-semibold text-[var(--fg)]">Node properties</h3>
          {selectedNode ? (
            <div className="mt-4 space-y-4">
              <div>
                <label className="label">Label</label>
                <input className="input" value={selectedNode.data.label} onChange={(e) => updateSelected({ label: e.target.value })} />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="textarea" rows={4} value={selectedNode.data.description ?? ""} onChange={(e) => updateSelected({ description: e.target.value })} />
              </div>
              <div className="rounded-xl border bg-[var(--bg-muted)]/30 p-3 text-xs text-[var(--fg-muted)]">
                <p><span className="font-medium text-[var(--fg)]">Type:</span> {selectedNode.data.kind}</p>
                <p className="mt-1"><span className="font-medium text-[var(--fg)]">ID:</span> <span className="font-mono">{selectedNode.id}</span></p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-[var(--fg-muted)]">Select a node to edit its properties.</p>
          )}

          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs leading-5 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
            <div className="flex gap-2">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">MVP note</p>
                <p className="mt-1">This visual editor is functional for designing flows and exporting JSON. Server-side execution, validation, and DB persistence for custom flows are the next implementation step (schema is ready).</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
