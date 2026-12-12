import type { Automation } from "@/types";
import type { FlowGraph, FlowNodeData } from "./graph";

export type TriggerRule = Pick<Automation, "id" | "triggerScope" | "postId" | "matchMode" | "keywords" | "keywordMatchType" | "caseInsensitive" | "excludeKeywords" | "ignoreCommentReplies">;

/** Seed only the unsaved canvas, using the owner's first configured variants. */
export function starterGraph(rule?: Automation, resources: { id: string; url: string }[] = []): FlowGraph {
  const nodes: FlowGraph["nodes"] = [];
  const edges: FlowGraph["edges"] = [];
  function add(id: string, data: FlowNodeData) {
    if (nodes.length) edges.push({ id: `to-${id}`, source: nodes[nodes.length - 1].id, target: id });
    nodes.push({ id, position: { x: 40, y: 132 * nodes.length }, data });
  }
  add("trigger-1", { kind: "trigger", label: "Comment trigger" });
  if (rule?.publicReplyEnabled) {
    add("public", { kind: "message", label: "Public reply", channel: "public", text: rule.publicReplyVariants[0] ?? "" });
  }
  const opening = !rule || rule.openingDmEnabled;
  const button = opening && (!rule || rule.openingButtonType === "quick_reply");
  if (opening) {
    const text = [rule?.openingDmTextVariants[0], !button && rule?.openingButtonUrl].filter(Boolean).join("\n\n");
    add("msg-1", { kind: "message", label: "Opening DM", text });
    if (button) add("btn-1", { kind: "button", label: "Wait for tap", buttonLabel: rule?.openingButtonLabel ?? "" });
  }
  if ((!rule || rule.mainDmEnabled) && (!opening || button)) {
    let text = rule?.mainDmText ?? "";
    const url = rule?.mainDmLinkUrl;
    const resource = url ? resources.find((r) => r.url === url) : null;
    if (resource && url) text = text.replaceAll(url, "{resource_link}");
    if (!resource && url) {
      text = text.replace(/\{(link|resource_link)\}/g, () => url);
      if (!text.includes(url)) text = `${text}\n\n${url}`.trim();
    }
    add("msg-2", { kind: "message", label: "Send resource", text, resourceId: resource?.id ?? "" });
  }
  if (button && rule?.followUpEnabled) {
    add("delay", { kind: "delay", label: "Wait", minutes: rule.followUpDelayMinutes });
    add("follow-up", { kind: "message", label: "Follow-up DM", channel: "follow_up", text: rule.followUpText ?? "" });
  }
  add("end-1", { kind: "end", label: "End" });
  return { version: 1, nodes, edges };
}
