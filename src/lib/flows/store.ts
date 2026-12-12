import { z } from "zod";
import { requireSupabaseAdmin } from "@/lib/supabase/admin";
import { redirectUrl } from "@/lib/analytics/links";
import { isHttpsUrl } from "@/lib/utils";
import { actionAllowed } from "./actions";
import { graphErrors, graphSchema, type FlowGraph, type FlowNodeData, type Gate } from "./graph";

const documentSchema = z.object({
  draft: graphSchema,
  published: graphSchema.nullable(),
  publishedAt: z.string().nullable(),
});

export async function readFlow(automationId: string) {
  const { data, error } = await requireSupabaseAdmin().from("automation_steps").select("config, updated_at")
    .eq("automation_id", automationId).eq("step_type", "flow").maybeSingle();
  if (error) throw new Error("Flow unavailable.");
  return data ? { ...documentSchema.parse(data.config), revision: String(data.updated_at) } : null;
}

export type SavedFlow = NonNullable<Awaited<ReturnType<typeof readFlow>>>;

export function messageText(node: FlowNodeData, automationId: string) {
  const text = node.text?.trim() ?? "";
  if (!node.resourceId) return text;
  const link = redirectUrl(node.resourceId, automationId);
  if (!link) return null;
  return /\{(link|resource_link)\}/.test(text) ? text.replace(/\{(link|resource_link)\}/g, link) : `${text}\n\n${link}`;
}

export async function publishingError(graph: FlowGraph, automationId: string, gate: Gate) {
  const [error] = graphErrors(graph, gate);
  if (error) return error;
  const messages = graph.nodes.filter((n) => n.data.kind === "message");
  const resources = new Set<string>();
  for (const { data } of messages) {
    if (data.resourceId) resources.add(data.resourceId);
    const text = messageText(data, automationId);
    if (!text) return "Tracked links require an HTTPS NEXT_PUBLIC_APP_URL and owner login.";
    if (text.length > 1000) return `${data.label}: shorten the message, including the attached link, to 1000 characters.`;
  }
  if (resources.size) {
    const { data, error } = await requireSupabaseAdmin().from("resource_links").select("id, url").in("id", [...resources]);
    if (error || data?.length !== resources.size || !data.every((r) => isHttpsUrl(r.url))) return "A linked resource is missing or invalid.";
  }
  const actions = new Set(graph.nodes.filter((n) => n.data.kind === "action").map((n) => n.data.action!));
  if (!(await Promise.all([...actions].map(actionAllowed))).every(Boolean)) return "Check the HTTPS action names and server allowlist.";
  return null;
}

// Compare-and-set prevents a stale browser tab from overwriting another publish.
export async function writeFlow(automationId: string, revision: string | null, document: z.infer<typeof documentSchema>) {
  const steps = requireSupabaseAdmin().from("automation_steps");
  const query = revision
    ? steps.update({ config: document }).eq("automation_id", automationId).eq("step_type", "flow").eq("updated_at", revision)
    : steps.insert({ automation_id: automationId, step_type: "flow", config: document });
  const { data, error } = await query.select("updated_at").maybeSingle();
  if (error && error.code !== "23505") throw new Error("Could not persist flow.");
  return data ? String(data.updated_at) : null;
}
