import { env } from "@/lib/env";
import { safeFetchJson, validateOutboundUrl } from "@/lib/security/ssrf";

// No endpoints, headers, credentials or templates from the editor or a webhook.
function actions() {
  const targets = new Map<string, string>();
  if (!env.server.flowActions) return targets;
  try {
    const config = JSON.parse(env.server.flowActions);
    if (!config || typeof config !== "object" || Array.isArray(config)) return targets;
    for (const [name, url] of Object.entries(config)) {
      if (/^[\w-]{1,64}$/.test(name) && typeof url === "string" && URL.canParse(url)) {
        const parsed = new URL(url);
        if (parsed.protocol === "https:" && !parsed.port && !parsed.username && !parsed.password) targets.set(name, url);
      }
    }
  } catch { /* Invalid configuration disables actions. */ }
  return targets;
}

export const actionNames = () => [...actions().keys()];

export async function actionAllowed(name: string) {
  const target = actions().get(name);
  return Boolean(target && (await validateOutboundUrl(target)).ok);
}

export async function sendAction(jobId: string, payload: Record<string, unknown>) {
  const target = actions().get(String(payload.action));
  if (target) {
    try {
      const { status } = await safeFetchJson({
        url: target, method: "POST", timeoutMs: 5000, maxBytes: 32 * 1024,
        headers: { "Idempotency-Key": jobId },
        body: { event: payload.action, jobId, automationId: payload.automationId, runId: payload.runId },
      });
      if (status >= 200 && status < 300) return { ok: true, response: { status } } as const;
      if (status === 429 || status >= 500) {
        return { ok: false, error: `Action returned HTTP ${status}.`, category: status === 429 ? "rate_limit" : "server_error", retryable: true } as const;
      }
    } catch { /* Do not repeat ambiguous side effects or disclose the endpoint. */ }
  }
  return { ok: false, error: "HTTPS action blocked or not accepted.", category: "action_error", retryable: false } as const;
}
