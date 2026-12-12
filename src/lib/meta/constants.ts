/**
 * Meta / Instagram API constants.
 *
 * IMPORTANT: Review these against current official Meta docs before production use.
 * Meta changes permission names and endpoints across API versions/products.
 *
 * Preferred route: Instagram Login for Instagram Business/Creator accounts.
 * Docs:
 * - https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login
 * - https://developers.facebook.com/docs/instagram-platform/webhooks
 * - https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-instagram
 */

import { env } from "@/lib/env";

export function getGraphApiVersion(): string {
  return env.server.metaGraphApiVersion || "v21.0";
}

export function getGraphBaseUrl(): string {
  return `https://graph.instagram.com/${getGraphApiVersion()}`;
}

// Instagram Login (Business Login) OAuth endpoints.
// If Meta changes these, update here only.
export const INSTAGRAM_OAUTH_AUTHORIZE_URL = "https://www.instagram.com/oauth/authorize";
export const INSTAGRAM_OAUTH_TOKEN_URL = "https://api.instagram.com/oauth/access_token";
export const INSTAGRAM_OAUTH_LONG_LIVED_URL = "https://graph.instagram.com/access_token";
export const INSTAGRAM_OAUTH_REFRESH_URL = "https://graph.instagram.com/refresh_access_token";

// Minimum scopes for Replyora's core comment-to-DM flow.
// Review against current Meta docs and request only what is needed.
export const DEFAULT_INSTAGRAM_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_comments",
  "instagram_business_manage_messages",
] as const;

// Optional scopes (only request when the feature is enabled/approved).
export const OPTIONAL_INSTAGRAM_SCOPES = [
  "instagram_business_content_publish",
  "instagram_business_manage_insights",
] as const;

export const META_WEBHOOK_OBJECT = "instagram";

// Current platform constraint (verify against docs at implementation time):
// Meta docs state a 200 DM-per-hour rate limit context for Instagram messaging
// and also document a private-replies-per-hour limit in relevant contexts.
// We treat all limits as platform-enforced and keep our own safety caps conservative.
export const PLATFORM_LIMITS = {
  privateRepliesPerHourNote:
    "Meta enforces platform rate limits for private replies/messaging. Confirm the current per-account hourly cap in Meta docs before going live.",
  messagingWindowNote:
    "Comment private replies are constrained by Meta (single private reply per comment and time-window rules). Additional DMs require a valid user interaction and must stay within the allowed messaging window.",
  standardMessagingWindowHours: 24,
} as const;
