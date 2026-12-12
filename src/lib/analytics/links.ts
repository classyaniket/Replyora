import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "@/lib/env";
import { requireSupabaseAdmin } from "@/lib/supabase/admin";
import { isHttpsUrl } from "@/lib/utils";

function signature(resource: string, automation: string, secret: string) {
  return createHmac("sha256", secret).update(`resource:v1:${resource}:${automation}`).digest("hex");
}

// An attribution tag is valid for this resource only. It contains no recipient identifiers.
export function redirectUrl(resource: string, automation: string, origin = env.public.appUrl, secret = env.server.sessionSecret) {
  if (!isHttpsUrl(origin) || !secret) return null;
  const url = new URL(`/api/links/r/${resource}`, origin);
  url.searchParams.set("a", automation);
  url.searchParams.set("sig", signature(resource, automation, secret));
  return url.toString();
}

export function attributedAutomation(resource: string, params: URLSearchParams, secret = env.server.sessionSecret) {
  const automation = params.get("a");
  const sig = params.get("sig");
  if (!secret || !automation || !z.string().uuid().safeParse(automation).success || !sig || !/^[a-f0-9]{64}$/.test(sig)) return null;
  return timingSafeEqual(Buffer.from(sig), Buffer.from(signature(resource, automation, secret))) ? automation : null;
}

/** Never redirect arbitrary input. Only library links can be tracked. */
export async function deliveryUrl(target: string | null | undefined, automation: string) {
  if (!target || !isHttpsUrl(target) || !isHttpsUrl(env.public.appUrl)) return target;
  const { data } = await requireSupabaseAdmin().from("resource_links").select("id")
    .eq("url", target).order("created_at").limit(1).maybeSingle();
  return data ? redirectUrl(data.id, automation) ?? target : target;
}

// Replace an already-pasted library URL too; otherwise a tracked link would
// be appended alongside the original and the first click would go uncounted.
export function renderDeliveryText(template: string, link?: string | null, original?: string | null) {
  const target = link?.trim() || "";
  let text = template;
  if (target && original && target !== original) text = text.replaceAll(original, () => target);
  text = text.replace(/\{(link|resource_link)\}/g, () => target).replace(/\n{3,}/g, "\n\n").trim();
  if (target && !text.includes(target)) return text ? `${text}\n\n${target}` : target;
  return text;
}
