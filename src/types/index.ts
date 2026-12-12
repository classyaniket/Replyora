export type AutomationStatus = "draft" | "active" | "paused" | "needs_attention" | "error" | "archived";

export type TriggerScope = "specific_post" | "next_post" | "all_posts";

export type MatchMode = "any" | "keywords";

export type KeywordMatchType = "contains" | "exact";

export type SendStatus =
  | "queued"
  | "retry"
  | "processing"
  | "sent"
  | "failed"
  | "dead_letter"
  | "cancelled"
  | "skipped";

export type EventSource =
  | "instagram_webhook"
  | "system"
  | "owner_action"
  | "redirect";

export type MessageKind =
  | "private_reply"
  | "public_comment_reply"
  | "opening_dm"
  | "postback_response"
  | "main_dm"
  | "follow_up_dm"
  | "flow_action";

export interface Automation {
  id: string;
  name: string;
  status: AutomationStatus;
  triggerScope: TriggerScope;
  postId?: string | null;
  postLabel?: string | null;
  matchMode: MatchMode;
  keywords: string[];
  keywordMatchType: KeywordMatchType;
  caseInsensitive: boolean;
  excludeKeywords: string[];
  ignoreCommentReplies: boolean;
  publicReplyEnabled: boolean;
  publicReplyVariants: string[];
  openingDmEnabled: boolean;
  openingDmTextVariants: string[];
  openingButtonLabel: string;
  openingButtonType: "quick_reply" | "url";
  openingButtonUrl?: string | null;
  mainDmEnabled: boolean;
  mainDmText: string;
  mainDmLinkUrl?: string | null;
  mainDmLinkTitle?: string | null;
  followGateEnabled: boolean;
  followGateMode: "unavailable" | "manual_confirm" | "official_verified";
  followUpEnabled: boolean;
  followUpDelayMinutes: number;
  followUpText?: string | null;
  safetyHourlyCap: number;
  createdAt: string;
  updatedAt: string;
  lastTriggeredAt?: string | null;
  stats: {
    triggered: number;
    keywordMatches: number;
    dmsSent: number;
    dmsFailed: number;
    buttonTaps: number;
    linkClicks: number;
  };
}

export interface Contact {
  id: string;
  igUserId?: string | null;
  username?: string | null;
  displayName?: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  lastEventType?: string | null;
  tags: string[];
  notes?: string | null;
  automationCount: number;
  messageCount: number;
}

export interface EventLogItem {
  id: string;
  createdAt: string;
  source: EventSource;
  eventType: string;
  automationId?: string | null;
  automationName?: string | null;
  contactId?: string | null;
  contactLabel?: string | null;
  status: "ok" | "info" | "warning" | "error" | "skipped";
  summary: string;
  detail?: string | null;
  idempotencyKey?: string | null;
}

export interface QueueItem {
  id: string;
  createdAt: string;
  runAt: string;
  kind: MessageKind;
  automationId?: string | null;
  contactLabel?: string | null;
  status: SendStatus;
  attempts: number;
  lastError?: string | null;
  payloadSummary: string;
}

export interface ConnectedAccount {
  id: string;
  platform: "instagram";
  igUserId: string;
  username: string;
  name?: string | null;
  accountType?: string | null;
  profilePictureUrl?: string | null;
  followersCount?: number | null;
  mediaCount?: number | null;
  tokenExpiresAt?: string | null;
  grantedScopes: string[];
  connectedAt: string;
  status: "connected" | "needs_reconnect" | "disconnected" | "error";
  lastCheckedAt?: string | null;
}

export interface HealthStatus {
  appMode: "live" | "test" | "setup";
  dbConfigured: boolean;
  metaConfigured: boolean;
  webhookConfigured: boolean;
  ownerAuthConfigured: boolean;
  tokenEncryptionConfigured: boolean;
  connectedAccount: ConnectedAccount | null;
  lastWebhookAt: string | null;
  lastSuccessfulSendAt: string | null;
  queueDepth: number;
  deadLetterCount: number;
  recentErrors: { at: string; message: string }[];
  warnings: string[];
}

export interface DailyMetric {
  date: string; // YYYY-MM-DD
  commentsReceived: number;
  dmsReceived: number;
  keywordMatches: number;
  automationsTriggered: number;
  privateRepliesSent: number;
  privateRepliesFailed: number;
  openingDmsSent: number;
  buttonTaps: number;
  mainDmsSent: number;
  mainDmsFailed: number;
  followUpsScheduled: number;
  followUpsSent: number;
  followUpsFailed: number;
  followUpsCancelled: number;
  linkClicks: number;
  duplicateEventsIgnored: number;
  rateLimitedEvents: number;
  dmsSent: number;
  dmsFailed: number;
  publicRepliesSent: number;
  publicRepliesFailed: number;
  retries: number;
  testBlocked: number;
  flowsStarted: number;
  flowsCompleted: number;
  flowsFailed: number;
  flowsCancelled: number;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  matchMode: "exact" | "contains";
  keywords: string[];
  enabled: boolean;
  updatedAt: string;
}

export interface ResourceLink {
  id: string;
  label: string;
  url: string;
  category?: string | null;
  notes?: string | null;
  createdAt: string;
  clicks: number;
}

export interface FormDef {
  id: string;
  name: string;
  status: "draft" | "published" | "closed";
  description?: string | null;
  fields: FormField[];
  submissionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FormField {
  id: string;
  type: "text" | "email" | "phone" | "dropdown" | "checkbox" | "url" | "date" | "rating" | "textarea";
  label: string;
  required: boolean;
  placeholder?: string;
  options?: string[];
  helpText?: string;
}
