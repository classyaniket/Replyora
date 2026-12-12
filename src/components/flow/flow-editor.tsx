"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
  type ReactFlowInstance,
  MarkerType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Plus, Save, Download, Upload, Trash2, CheckCircle2, AlertTriangle, Play } from "lucide-react";
import { graphErrors, graphSchema, nodeKinds, type FlowGraph, type FlowNodeData, type Gate, type NodeKind } from "@/lib/flows/graph";
import type { TriggerRule } from "@/lib/flows/starter";
import { makeNode, nodeTypes, StepFields, stepTypes, type CanvasNode, type StepOptions } from "./steps";
import { PathTest } from "./path-test";

const browserKey = "replyora_flow_draft";
const arrow = { type: MarkerType.ArrowClosed, color: "#7c7cff" };
function canvasNodes(graph: FlowGraph): CanvasNode[] {
  const firstMessage = graph.nodes.find((n) => n.data.kind === "message") ?? graph.nodes[0];
  return graph.nodes.map((node) => ({ ...node, type: "step", selected: node.id === firstMessage.id, deletable: node.data.kind !== "trigger" }));
}
function canvasEdges(graph: FlowGraph): Edge[] {
  return graph.edges.map((edge) => ({ ...edge, markerEnd: arrow }));
}

type Props = Partial<StepOptions> & {
  initial: FlowGraph;
  trigger?: TriggerRule;
  initialRevision?: string | null;
  published?: FlowGraph | null;
  gate?: Gate;
};

export function FlowEditor({ initial, trigger, initialRevision = null, published = null, gate = "off", resources = [], actions = [] }: Props) {
  const router = useRouter();
  const canvas = useRef<ReactFlowInstance<CanvasNode, Edge> | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Refit after the canvas width changes (including phone rotation).
    let frame: number;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => void canvas.current?.fitView({ padding: 0.15, maxZoom: 1.1 }));
    });
    if (viewport.current) observer.observe(viewport.current);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  const [nodes, setNodes, onNodesChange] = useNodesState(canvasNodes(initial));
  const [edges, setEdges, onEdgesChange] = useEdgesState(canvasEdges(initial));
  const [selectedNodeId, setSelectedNodeId] = useState(initial.nodes.find((n) => n.data.kind === "message")?.id ?? initial.nodes[0].id);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(initialRevision);
  const [live, setLive] = useState(published);
  const [lastSave, setLastSave] = useState(initial);
  const [saving, setSaving] = useState(false);
  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const parsed = useMemo(() => graphSchema.safeParse({ version: 1, nodes, edges }), [nodes, edges]);
  const graph = parsed.success ? parsed.data : null;
  const errors = parsed.success ? graphErrors(parsed.data, gate) : parsed.error.issues.map((e) => e.message);
  const savedJson = useMemo(() => JSON.stringify(graphSchema.safeParse(lastSave).data), [lastSave]);
  const dirty = JSON.stringify(graph) !== savedJson;

  useEffect(() => {
    if (!dirty) return;
    function warnOnExit(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = true; }
    window.addEventListener("beforeunload", warnOnExit);
    return () => window.removeEventListener("beforeunload", warnOnExit);
  }, [dirty]);

  const onConnect = useCallback((connection: Connection) => {
    const { source, sourceHandle, target } = connection;
    if (source === target) return;
    setEdges((eds) => {
      const remaining = eds.filter((e) => e.source !== source || (sourceHandle && e.sourceHandle && e.sourceHandle !== sourceHandle));
      if (!target) return remaining;
      return addEdge({ ...connection, id: `edge-${crypto.randomUUID()}`, markerEnd: arrow }, remaining);
    });
  }, [setEdges]);

  function add(kind: NodeKind) {
    const origin = selectedNode?.position ?? { x: 0, y: 0 };
    const position = { x: origin.x + 290, y: origin.y + 40 };
    while (nodes.some((n) => Math.abs(n.position.x - position.x) < 250 && Math.abs(n.position.y - position.y) < 100)) position.y += 130;
    const n = makeNode(kind, position);
    setNodes((prev) => [...prev.map((node) => ({ ...node, selected: false })), { ...n, selected: true }]);
    setSelectedNodeId(n.id);
    void canvas.current?.setCenter(position.x + 120, position.y + 35, { zoom: 1, duration: 250 });
  }

  function updateSelected(patch: Partial<FlowNodeData>) {
    setNodes((prev) => prev.map((n) => n.id === selectedNodeId ? { ...n, data: { ...n.data, ...patch } } : n));
  }

  function removeSelected() {
    setEdges((prev) => prev.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId));
    const remaining = nodes.filter((n) => n.id !== selectedNodeId);
    const next = remaining.find((n) => n.data.kind === "trigger") ?? remaining[0];
    setNodes(remaining.map((n) => ({ ...n, selected: n.id === next?.id })));
    setSelectedNodeId(next?.id ?? "");
  }

  function exportJson() {
    if (!graph) return;
    const payload = { ...graph, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "replyora-flow.json";
    a.click();
    URL.revokeObjectURL(url);
    setNotice("Flow exported as JSON.");
  }

  function load(input: unknown) {
    const next = graphSchema.safeParse(input);
    if (!next.success) { setError("Invalid graph: " + next.error.issues[0].message); return; }
    if (dirty && !window.confirm("Replace your unsaved changes?")) return;
    setError("");
    setNodes(canvasNodes(next.data));
    setEdges(canvasEdges(next.data));
    setSelectedNodeId(next.data.nodes.find((n) => n.data.kind === "message")?.id ?? next.data.nodes[0].id);
    setNotice("Loaded onto the canvas only. Save to keep these changes.");
    requestAnimationFrame(() => void canvas.current?.fitView({ padding: 0.15 }));
  }

  function loadLocal() {
    try {
      const saved = localStorage.getItem(browserKey);
      if (!saved) { setError("No browser draft found. Save one from the starter flow first."); return; }
      load({ version: 1, ...JSON.parse(saved) }); // Also accepts drafts from the original editor.
    } catch { setError("Could not read the local draft."); }
  }

  async function save(action: "draft" | "publish" | "unpublish") {
    if (saving || (!graph && action !== "unpublish")) return;
    setError(""); setNotice("");
    if (!trigger && graph) {
      try {
        localStorage.setItem(browserKey, JSON.stringify({ ...graph, savedAt: new Date().toISOString() }));
        setLastSave(graph);
        setNotice("Draft saved in this browser. Load it inside an automation to publish.");
      } catch { setError("Browser storage unavailable. Export the JSON instead."); }
      return;
    }
    if (!trigger) return;
    if (action === "publish" && !window.confirm("Use this flow instead of standard messages for new matches? An active automation can send immediately.")) return;
    if (action === "unpublish" && !window.confirm("Cancel outstanding flow runs and restore standard messages for new matches? Your saved draft is kept.")) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/flows/${trigger.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, revision, graph: action === "unpublish" ? undefined : graph }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) { setError(result.error ?? "Could not save flow."); return; }
      setRevision(result.revision);
      if (action !== "unpublish" && graph) setLastSave(graph);
      if (action !== "draft") setLive(action === "publish" ? graph : null);
      setNotice(action === "draft" ? "Draft saved. Execution is unchanged." : action === "publish"
        ? "Published. Only active automations can start this flow." : "Unpublished. Standard replies restored.");
      router.refresh();
    } catch { setError("Could not confirm the save. Check your connection and reload before retrying."); }
    finally { setSaving(false); }
  }

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0 space-y-1 text-sm">
          <p className="font-semibold">{trigger ? live ? "Published flow" : "Standard replies" : "Browser draft"} {dirty ? "· Unsaved edits" : revision && "· Draft saved"}</p>
          {trigger && <p className="muted break-words text-xs">{trigger.triggerScope.replace(/_/g, " ")} · {trigger.matchMode === "any" ? "Any comment" : `Keywords: ${trigger.keywords.join(", ")}`}</p>}
          {trigger && !revision && <p className="muted text-xs leading-5">Starting with the first configured variants. Review the steps before publishing.</p>}
          {gate === "manual" && <p className="muted text-xs">Manual confirmation only · no verified follow check</p>}
        </div>
        <div className="flex flex-wrap gap-1 sm:gap-2">
          {live && <button className="btn-ghost btn-sm px-2" disabled={saving} onClick={() => void save("unpublish")}>Unpublish</button>}
          <button type="button" className="btn-secondary btn-sm" onClick={() => void save("draft")} disabled={!graph || saving}><Save size={14} /> {trigger ? "Save draft" : "Save in browser"}</button>
          {trigger && <button type="button" className="btn-primary btn-sm" disabled={!!errors.length || saving} onClick={() => void save("publish")}><Play size={14} /> Publish</button>}
        </div>
      </div>
      {(error || notice) && <p role="status" className={`rounded-xl px-4 py-3 text-sm ${error ? "bg-[var(--danger-soft)] text-[var(--danger)]" : "bg-[var(--success-soft)] text-[var(--success)]"}`}>{error || notice}</p>}
      <div className="flex flex-wrap gap-2">
        {nodeKinds.filter((kind) => kind !== "trigger" || !nodes.some((n) => n.data.kind === "trigger")).map((kind) => (
          <button key={kind} type="button" className="btn-secondary btn-sm" disabled={nodes.length >= 40} onClick={() => add(kind)}><Plus size={14} /> {stepTypes[kind].label}</button>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div ref={viewport} className="card h-[460px] min-w-0 overflow-hidden sm:h-[620px]">
          <ReactFlow<CanvasNode, Edge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onInit={(instance) => { canvas.current = instance; }}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            fitView
            fitViewOptions={{ padding: 0.15, maxZoom: 1.1 }}
            minZoom={0.15}
            className="bg-[var(--bg-muted)]/20"
          >
            <Background gap={20} size={1} />
            <MiniMap pannable zoomable className="hidden sm:block" />
            <Controls />
          </ReactFlow>
        </div>
        <div className="card card-pad min-w-0">
          <label className="block"><span className="label">Node properties</span>
            <select className="input" value={selectedNode?.id ?? ""} onChange={(e) => {
              const id = e.target.value;
              setSelectedNodeId(id);
              setNodes((prev) => prev.map((node) => ({ ...node, selected: node.id === id })));
              void canvas.current?.fitView({ nodes: [{ id }], maxZoom: 1, duration: 200 });
            }}>
              {!selectedNode && <option value="">Select a step</option>}
              {nodes.map((n, i) => <option key={n.id} value={n.id}>{i + 1}. {n.data.label || n.id}</option>)}
            </select>
          </label>
          {selectedNode && <div className="mt-4 space-y-4" key={selectedNodeId}>
            <StepFields data={selectedNode.data} update={updateSelected} resources={resources} actions={actions} />
            {selectedNode.data.kind !== "end" && (selectedNode.data.kind === "condition" ? ["yes", "no"] : [null]).map((branch) => (
              <label key={branch ?? "next"} className="block"><span className="label">{branch === "yes" ? "Yes →" : branch === "no" ? "No →" : "Next step"}</span>
                <select className="input" value={edges.find((e) => e.source === selectedNodeId && (e.sourceHandle ?? null) === branch)?.target ?? ""}
                  onChange={(e) => onConnect({ source: selectedNodeId, sourceHandle: branch, target: e.target.value, targetHandle: null })}>
                  <option value="">Not connected</option>
                  {nodes.map((n, i) => n.id !== selectedNodeId && n.data.kind !== "trigger" ? <option key={n.id} value={n.id}>{i + 1}. {n.data.label || n.id}</option> : null)}
                </select>
              </label>
            ))}
            <p className="subtle break-all font-mono text-xs">ID: {selectedNode.id}</p>
            {(selectedNode.data.kind !== "trigger" || nodes.filter((n) => n.data.kind === "trigger").length > 1) && <button className="btn-ghost btn-sm text-[var(--danger)]" onClick={removeSelected}><Trash2 size={14} /> Remove step</button>}
          </div>}
        </div>
      </div>
      {!!errors.length ? <div className="rounded-xl border bg-[var(--warning-soft)] p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold"><AlertTriangle size={16} /> Before publishing</p>
        <ul className="ml-5 mt-2 list-disc space-y-1 break-words">{errors.map((message, i) => <li key={i}>{message}</li>)}</ul>
      </div> : <p className="flex items-center gap-2 text-sm text-[var(--success)]"><CheckCircle2 size={16} /> Graph valid · linked resources and actions are checked on publish</p>}
      <div className="flex flex-wrap items-center gap-2">
        {live && <button className="btn-ghost btn-sm" onClick={() => load(live)}>Load published version</button>}
        <button type="button" className="btn-ghost btn-sm" onClick={loadLocal}>Load browser draft</button>
        <label className="btn-secondary btn-sm cursor-pointer focus-within:ring-2"><Upload size={14} /> Import JSON
          <input type="file" accept=".json,application/json" className="sr-only" onChange={async (e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            if (file.size > 256 * 1024) { setError("File too large. Choose a JSON file up to 256 KB."); return; }
            try { load(JSON.parse(await file.text())); } catch { setError("Could not read JSON."); }
          }} />
        </label>
        <button type="button" disabled={!graph} className="btn-secondary btn-sm" onClick={exportJson}><Download size={14} /> Export JSON</button>
      </div>
      {trigger && <PathTest trigger={trigger} graph={!errors.length ? graph : null} />}
    </div>
  );
}
