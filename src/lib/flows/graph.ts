import { z } from "zod";

// Only serializable execution properties are kept. XYFlow selection, styles and
// measured dimensions are presentation details, not part of a published graph.
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const coordinate = z.number().finite().min(-100000).max(100000);
export const nodeKinds = ["trigger", "message", "button", "condition", "delay", "action", "end"] as const;
const nodeData = z.object({
  kind: z.enum(nodeKinds),
  label: z.string().max(100),
  description: z.string().max(300).optional(),
  channel: z.enum(["dm", "public", "follow_up"]).optional(),
  text: z.string().max(1000).optional(),
  resourceId: z.union([z.string().uuid(), z.literal("")]).optional(),
  buttonLabel: z.string().max(20).optional(),
  predicate: z.enum(["contains", "equals", "keyword", "media", "interacted"]).optional(),
  value: z.string().max(200).optional(),
  minutes: z.number().int().optional(),
  action: z.string().max(64).optional(),
});
export const graphSchema = z.object({
  version: z.literal(1),
  nodes: z.array(z.object({ id, position: z.object({ x: coordinate, y: coordinate }), data: nodeData })).min(1).max(40),
  edges: z.array(z.object({ id: z.string().min(1).max(200), source: id, target: id, sourceHandle: z.enum(["yes", "no"]).nullish() })).max(80),
}).superRefine((graph, ctx) => {
  const ids = new Set(graph.nodes.map((n) => n.id));
  if (ids.size !== graph.nodes.length || new Set(graph.edges.map((e) => e.id)).size !== graph.edges.length) {
    ctx.addIssue({ code: "custom", message: "Each node and connection needs a unique ID." });
  }
  if (graph.edges.some((e) => !ids.has(e.source) || !ids.has(e.target))) {
    ctx.addIssue({ code: "custom", message: "A connection points to a missing node." });
  }
});

export type FlowGraph = z.infer<typeof graphSchema>;
export type FlowNode = FlowGraph["nodes"][number];
export type FlowNodeData = FlowNode["data"];
export type NodeKind = FlowNodeData["kind"];
export type Branch = "yes" | "no" | null;
export type Gate = "off" | "manual" | "blocked";

export function gateMode(enabled: boolean, mode: string): Gate {
  if (!enabled) return "off";
  return mode === "manual_confirm" ? "manual" : "blocked";
}

export function entryNode(graph: FlowGraph) {
  return graph.nodes.find((n) => n.data.kind === "trigger")!;
}

export function nextNode(graph: FlowGraph, from: string, branch: Branch = null) {
  const edge = graph.edges.find((e) => e.source === from && (e.sourceHandle ?? null) === branch);
  const target = graph.nodes.find((n) => n.id === edge?.target);
  if (!target) throw new Error("Missing flow connection.");
  return target;
}

/** Drafts may be incomplete. Both publish and execution must pass these checks. */
export function graphErrors(graph: FlowGraph, gate: Gate = "off"): string[] {
  const { nodes, edges } = graph;
  const errors = new Set<string>();
  if (gate === "blocked") errors.add("Verified following is unavailable. Disable the gate or use manual confirmation.");
  if (nodes.filter((n) => n.data.kind === "trigger").length !== 1) errors.add("Use exactly one trigger.");
  if (!nodes.some((n) => n.data.kind === "end")) errors.add("Add an end node.");
  if (!nodes.some((n) => ["message", "action"].includes(n.data.kind))) errors.add("Add a message or an HTTPS action.");
  for (const { id, data: d } of nodes) {
    const fail = (why: string) => errors.add(`${d.label.trim() || id}: ${why}`);
    const outgoing = edges.filter((e) => e.source === id);
    const parents = edges.filter((e) => e.target === id).map((e) => nodes.find((n) => n.id === e.source)!.data);
    if (!d.label.trim()) fail("add a label.");
    if (d.kind === "trigger" && parents.length) fail("triggers cannot have incoming connections.");
    if (d.kind === "condition") {
      if (!d.predicate || (d.predicate !== "interacted" && !d.value?.trim())) fail("configure a condition.");
      if (outgoing.length !== 2 || !["yes", "no"].every((b) => outgoing.some((e) => e.sourceHandle === b)) || outgoing[0].target === outgoing[1].target) {
        fail("connect Yes and No to different steps.");
      }
    } else if (d.kind === "end") {
      if (outgoing.length) fail("end nodes cannot have outgoing connections.");
    } else if (outgoing.length !== 1 || outgoing[0].sourceHandle) fail("connect exactly one next step.");
    if (d.kind === "message") {
      if (!d.text?.trim()) fail("write a message.");
      if (/\bhttp:\/\//i.test(d.text ?? "")) fail("use HTTPS for links.");
      if (gate === "manual" && d.channel === "public" && /https?:\/\/|www\./i.test(d.text ?? "")) fail("do not share links publicly before manual confirmation.");
      if (d.channel === "public" && (d.resourceId || (d.text?.length ?? 0) > 300)) fail("public replies are limited to 300 characters and cannot attach a resource.");
      if (d.channel === "follow_up" && parents.some((p) => p.kind !== "delay")) fail("put a delay immediately before a follow-up.");
      if (!d.resourceId && /\{(resource_link|link)\}/.test(d.text ?? "")) fail("pick a resource for the link token.");
    }
    if (d.kind === "button") {
      if (!d.buttonLabel?.trim()) fail("add a quick reply title.");
      if (parents.some((p) => p.kind !== "message" || p.channel === "public")) fail("place a button directly after a DM.");
    }
    if (d.kind === "delay" && (!d.minutes || d.minutes < 1 || d.minutes > 1439)) fail("use a delay of 1–1439 minutes.");
    if (d.kind === "action" && !/^[\w-]{1,64}$/.test(d.action ?? "")) fail("choose a server-configured HTTPS action.");
  }
  if (errors.size) return [...errors];

  // Check *all* branches for loops, including ones an interaction predicate
  // might rule out at runtime. Validate consent separately on possible paths.
  const path = new Set<string>();
  const reached = new Set<string>();
  function checkConnections({ id }: FlowNode) {
    if (path.has(id)) { errors.add("Remove the loop. Every branch must finish."); return; }
    if (reached.has(id)) return;
    reached.add(id);
    path.add(id);
    for (const edge of edges.filter((e) => e.source === id)) {
      checkConnections(nodes.find((n) => n.id === edge.target)!);
    }
    path.delete(id);
  }
  checkConnections(entryNode(graph));
  if (reached.size !== nodes.length) errors.add("Connect or remove every step not reachable from the trigger.");
  if (errors.size) return [...errors];

  // Memoize the policy state as well as the node. A merged branch may have
  // consent on one path but not another. This stays bounded even on diamond DAGs.
  const visited = new Set<string>();
  function visit(node: FlowNode, phase: "comment" | "replied" | "interacted", publicSent: boolean) {
    const { id, data } = node;
    const key = `${id}:${phase}:${publicSent}`;
    if (visited.has(key)) return;
    visited.add(key);
    if (data.kind === "condition" && data.predicate === "interacted") {
      visit(nextNode(graph, id, phase === "interacted" ? "yes" : "no"), phase, publicSent);
      return;
    }
    if (data.kind === "message") {
      if (data.channel === "public") {
        if (publicSent || phase === "interacted") errors.add("Use at most one public reply, before interaction.");
        publicSent = true;
      } else {
        if (phase === "replied") errors.add("A second DM needs a quick reply from the commenter first.");
        if (phase !== "interacted") {
          if (data.channel === "follow_up") errors.add("Follow-ups require a button interaction.");
          if (gate === "manual" && (nextNode(graph, id).data.kind !== "button" || data.resourceId || /https?:\/\/|www\./i.test(data.text ?? ""))) {
            errors.add("Manual confirmation requires a button before sharing links.");
          }
          phase = "replied";
        }
      }
    }
    if (data.kind === "button") phase = "interacted";
    for (const edge of edges.filter((e) => e.source === id)) {
      visit(nodes.find((n) => n.id === edge.target)!, phase, publicSent);
    }
  }
  visit(entryNode(graph), "comment", false);
  return [...errors];
}

export type MatchFacts = { text: string; mediaId?: string | null; matchedKeyword?: string | null };

/** Evaluate comment conditions once. Runs store only matched node IDs, never the comment body. */
export function matchingConditions(graph: FlowGraph, input: MatchFacts): string[] {
  const text = input.text.trim().toLowerCase();
  return graph.nodes.filter(({ data }) => {
    if (data.kind !== "condition") return false;
    const value = data.value?.trim().toLowerCase();
    if (!value) return false;
    switch (data.predicate) {
      case "contains": return text.includes(value);
      case "equals": return text === value;
      case "media": return input.mediaId?.toLowerCase() === value;
      case "keyword": return input.matchedKeyword?.toLowerCase() === value;
      default: return false;
    }
  }).map((n) => n.id);
}

/** Advance through pure nodes only. A queued side effect never advances on enqueue or retry. */
export function planStep(graph: FlowGraph, cursor: string, hits: string[], interacted: boolean) {
  let node = graph.nodes.find((n) => n.id === cursor);
  const branches: { label: string; pass: boolean }[] = [];
  for (let i = 0; node && i < graph.nodes.length; i++) {
    const { data, id } = node;
    switch (data.kind) {
      case "trigger": node = nextNode(graph, id); break;
      case "condition": {
        const pass = data.predicate === "interacted" ? interacted : hits.includes(id);
        branches.push({ label: data.label, pass });
        node = nextNode(graph, id, pass ? "yes" : "no");
        break;
      }
      case "end": return { type: "end", node, branches } as const;
      case "delay": return { type: "delay", node, branches, next: nextNode(graph, id), minutes: data.minutes! } as const;
      case "message":
      case "action": {
        const next = nextNode(graph, id);
        const button = next.data.kind === "button";
        const kind = data.kind === "action" ? "flow_action" : data.channel === "public" ? "public_comment_reply"
          : data.channel === "follow_up" ? "follow_up_dm" : interacted ? "main_dm" : button ? "opening_dm" : "private_reply";
        const after = button ? "waiting" : next.data.kind === "end" ? "completed" : "ready";
        return { type: "queue", node, next, kind, after, branches } as const;
      }
      case "button": throw new Error("A button must be resumed by an interaction.");
    }
  }
  throw new Error("Invalid flow cursor or cycle.");
}
