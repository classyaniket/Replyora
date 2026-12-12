import type { Automation, Contact, DailyMetric, EventLogItem, FaqItem, FormDef, QueueItem, ResourceLink } from "@/types";

/**
 * SAMPLE / DEMO DATA ONLY.
 * This is used to make the UI reviewable before Supabase/Meta are connected.
 * The UI must label this as sample data. Never present it as real analytics.
 */

const now = Date.now();
const iso = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();
const day = (daysAgo: number) => {
  const d = new Date(now - daysAgo * 24 * 60 * 60_000);
  return d.toISOString().slice(0, 10);
};

export const demoAutomations: Automation[] = [
  {
    id: "auto_demo_1",
    name: "Free Guide — Comment \"GUIDE\"",
    status: "active",
    triggerScope: "specific_post",
    postId: "17890000000000001",
    postLabel: "Reel: 5 ways to grow on Instagram",
    matchMode: "keywords",
    keywords: ["GUIDE", "FREE", "LINK"],
    keywordMatchType: "contains",
    caseInsensitive: true,
    excludeKeywords: ["stop", "unsubscribe"],
    ignoreCommentReplies: true,
    publicReplyEnabled: true,
    publicReplyVariants: [
      "Sent you a DM! 💌",
      "Check your DMs — just sent it.",
      "DM on the way! ✨",
    ],
    openingDmEnabled: true,
    openingDmTextVariants: [
      "Hey! Here’s the free guide you asked for. Tap the button below and I’ll send it over.",
    ],
    openingButtonLabel: "Send me the guide",
    openingButtonType: "quick_reply",
    mainDmEnabled: true,
    mainDmText: "Here’s your guide 👇\n\n{resource_link}\n\nIf you need help, just reply to this message.",
    mainDmLinkUrl: "https://drive.google.com/file/d/EXAMPLE_DRIVE_FILE_ID/view?usp=sharing",
    mainDmLinkTitle: "Open the free guide",
    followGateEnabled: true,
    followGateMode: "manual_confirm",
    followUpEnabled: false,
    followUpDelayMinutes: 60,
    followUpText: null,
    safetyHourlyCap: 50,
    createdAt: iso(60 * 24 * 5),
    updatedAt: iso(45),
    lastTriggeredAt: iso(12),
    stats: { triggered: 128, keywordMatches: 143, dmsSent: 121, dmsFailed: 3, buttonTaps: 97, linkClicks: 84 },
  },
  {
    id: "auto_demo_2",
    name: "Price List — Any comment on product post",
    status: "paused",
    triggerScope: "specific_post",
    postId: "17890000000000002",
    postLabel: "Post: New collection launch",
    matchMode: "any",
    keywords: [],
    keywordMatchType: "contains",
    caseInsensitive: true,
    excludeKeywords: [],
    ignoreCommentReplies: true,
    publicReplyEnabled: false,
    publicReplyVariants: [],
    openingDmEnabled: true,
    openingDmTextVariants: [
      "Thanks for the love on our new collection! Want the price list?",
    ],
    openingButtonLabel: "Yes, send price list",
    openingButtonType: "quick_reply",
    mainDmEnabled: true,
    mainDmText: "Here’s the latest price list: {resource_link}",
    mainDmLinkUrl: "https://drive.google.com/file/d/EXAMPLE_PRICE_LIST_ID/view?usp=sharing",
    mainDmLinkTitle: "View price list",
    followGateEnabled: false,
    followGateMode: "unavailable",
    followUpEnabled: true,
    followUpDelayMinutes: 120,
    followUpText: "Just checking in — did you get the price list okay?",
    safetyHourlyCap: 30,
    createdAt: iso(60 * 24 * 2),
    updatedAt: iso(60 * 6),
    lastTriggeredAt: iso(60 * 26),
    stats: { triggered: 42, keywordMatches: 42, dmsSent: 39, dmsFailed: 1, buttonTaps: 28, linkClicks: 22 },
  },
  {
    id: "auto_demo_3",
    name: "DM keyword: \"COLLAB\" (inbox auto-reply)",
    status: "draft",
    triggerScope: "all_posts",
    postId: null,
    postLabel: null,
    matchMode: "keywords",
    keywords: ["COLLAB", "COLLABORATION"],
    keywordMatchType: "contains",
    caseInsensitive: true,
    excludeKeywords: [],
    ignoreCommentReplies: false,
    publicReplyEnabled: false,
    publicReplyVariants: [],
    openingDmEnabled: false,
    openingDmTextVariants: [],
    openingButtonLabel: "Get details",
    openingButtonType: "quick_reply",
    mainDmEnabled: true,
    mainDmText: "Thanks for reaching out about a collab! Please share your media kit and we’ll get back to you.",
    mainDmLinkUrl: null,
    mainDmLinkTitle: null,
    followGateEnabled: false,
    followGateMode: "unavailable",
    followUpEnabled: false,
    followUpDelayMinutes: 60,
    followUpText: null,
    safetyHourlyCap: 20,
    createdAt: iso(60 * 3),
    updatedAt: iso(60 * 3),
    lastTriggeredAt: null,
    stats: { triggered: 0, keywordMatches: 0, dmsSent: 0, dmsFailed: 0, buttonTaps: 0, linkClicks: 0 },
  },
];

export const demoContacts: Contact[] = [
  { id: "ct_1", igUserId: "ig_1001", username: "designbyria", displayName: "Ria", firstSeenAt: iso(60 * 24 * 7), lastSeenAt: iso(20), lastEventType: "button_tap", tags: ["guide", "engaged"], notes: "Asked about pricing after guide.", automationCount: 1, messageCount: 3 },
  { id: "ct_2", igUserId: "ig_1002", username: "arjun.creates", displayName: "Arjun", firstSeenAt: iso(60 * 24 * 3), lastSeenAt: iso(60 * 5), lastEventType: "comment_keyword_match", tags: ["guide"], notes: null, automationCount: 1, messageCount: 1 },
  { id: "ct_3", igUserId: "ig_1003", username: "smallbiz.neha", displayName: "Neha", firstSeenAt: iso(60 * 24 * 2), lastSeenAt: iso(60 * 26), lastEventType: "main_dm_sent", tags: ["price-list"], notes: "Requested wholesale info.", automationCount: 1, messageCount: 2 },
  { id: "ct_4", igUserId: "ig_1004", username: "thefitnessedit", displayName: "Fitness Edit", firstSeenAt: iso(60 * 24 * 1), lastSeenAt: iso(60 * 2), lastEventType: "comment_received", tags: [], notes: null, automationCount: 1, messageCount: 0 },
  { id: "ct_5", igUserId: "ig_1005", username: "studio.mira", displayName: "Mira Studio", firstSeenAt: iso(60 * 30), lastSeenAt: iso(60 * 30), lastEventType: "private_reply_failed", tags: ["needs-follow-up"], notes: "Private reply failed due to window/permission constraint.", automationCount: 1, messageCount: 0 },
];

export const demoEvents: EventLogItem[] = [
  { id: "ev_1", createdAt: iso(12), source: "instagram_webhook", eventType: "comment.keyword_matched", automationId: "auto_demo_1", automationName: "Free Guide — Comment \"GUIDE\"", contactId: "ct_1", contactLabel: "@designbyria", status: "ok", summary: "Keyword \"GUIDE\" matched on Reel: 5 ways to grow on Instagram.", detail: "Matched in comment text. Public reply queued.", idempotencyKey: "ig:comment:90001" },
  { id: "ev_2", createdAt: iso(12), source: "system", eventType: "dm.private_reply_sent", automationId: "auto_demo_1", automationName: "Free Guide — Comment \"GUIDE\"", contactId: "ct_1", contactLabel: "@designbyria", status: "ok", summary: "Private reply (opening DM) sent successfully.", detail: "Meta API returned success. Message type: private_reply.", idempotencyKey: "send:private_reply:90001" },
  { id: "ev_3", createdAt: iso(11), source: "instagram_webhook", eventType: "dm.postback_received", automationId: "auto_demo_1", automationName: "Free Guide — Comment \"GUIDE\"", contactId: "ct_1", contactLabel: "@designbyria", status: "ok", summary: "Recipient tapped \"Send me the guide\".", detail: "Postback payload received. Main DM queued.", idempotencyKey: "ig:postback:90001" },
  { id: "ev_4", createdAt: iso(11), source: "system", eventType: "dm.main_sent", automationId: "auto_demo_1", automationName: "Free Guide — Comment \"GUIDE\"", contactId: "ct_1", contactLabel: "@designbyria", status: "ok", summary: "Main DM with resource link sent.", detail: "Link: drive.google.com (redirect logged).", idempotencyKey: "send:main_dm:90001" },
  { id: "ev_5", createdAt: iso(10), source: "redirect", eventType: "link.redirect_clicked", automationId: "auto_demo_1", automationName: "Free Guide — Comment \"GUIDE\"", contactId: "ct_1", contactLabel: "@designbyria", status: "info", summary: "Resource redirect link clicked.", detail: "Redirect click logged. This is not proof of download.", idempotencyKey: "redirect:click:90001" },
  { id: "ev_6", createdAt: iso(30), source: "instagram_webhook", eventType: "comment.received", automationId: "auto_demo_1", automationName: "Free Guide — Comment \"GUIDE\"", contactId: "ct_5", contactLabel: "@studio.mira", status: "info", summary: "Comment received (no matching keyword).", detail: "Evaluated against active automations.", idempotencyKey: "ig:comment:89990" },
  { id: "ev_7", createdAt: iso(32), source: "system", eventType: "dm.private_reply_failed", automationId: "auto_demo_1", automationName: "Free Guide — Comment \"GUIDE\"", contactId: "ct_5", contactLabel: "@studio.mira", status: "error", summary: "Private reply failed (permission/window constraint).", detail: "Meta API error category: permissions_or_window. Not retried automatically.", idempotencyKey: "send:private_reply:89990" },
  { id: "ev_8", createdAt: iso(90), source: "system", eventType: "queue.duplicate_ignored", automationId: "auto_demo_1", automationName: "Free Guide — Comment \"GUIDE\"", contactId: null, contactLabel: null, status: "skipped", summary: "Duplicate webhook event ignored.", detail: "Idempotency key already processed.", idempotencyKey: "ig:comment:89980" },
];

export const demoQueue: QueueItem[] = [
  { id: "q_1", createdAt: iso(2), runAt: iso(0), kind: "private_reply", automationId: "auto_demo_1", contactLabel: "@new.follower", status: "queued", attempts: 0, lastError: null, payloadSummary: "Private reply for comment 90055 (keyword: GUIDE)" },
  { id: "q_2", createdAt: iso(15), runAt: iso(15), kind: "main_dm", automationId: "auto_demo_1", contactLabel: "@designbyria", status: "sent", attempts: 1, lastError: null, payloadSummary: "Main DM with Drive link after postback" },
  { id: "q_3", createdAt: iso(35), runAt: iso(35), kind: "private_reply", automationId: "auto_demo_1", contactLabel: "@studio.mira", status: "failed", attempts: 1, lastError: "Meta API permission/window error (not retried).", payloadSummary: "Private reply for comment 89990" },
  { id: "q_4", createdAt: iso(60 * 26), runAt: iso(60 * 24), kind: "follow_up_dm", automationId: "auto_demo_2", contactLabel: "@smallbiz.neha", status: "cancelled", attempts: 0, lastError: "Cancelled: automation paused.", payloadSummary: "Follow-up DM (scheduled)" },
];

export const demoDailyMetrics: DailyMetric[] = Array.from({ length: 14 }).map((_, idx) => {
  const daysAgo = 13 - idx;
  const base = Math.max(0, Math.round(18 - daysAgo * 0.6 + (idx % 3) * 4));
  const matches = Math.round(base * 0.72);
  const triggered = Math.round(matches * 0.95);
  const sent = Math.round(triggered * 0.93);
  const taps = Math.round(sent * 0.74);
  const main = Math.round(taps * 0.9);
  const clicks = Math.round(main * 0.82);
  return {
    date: day(daysAgo),
    commentsReceived: base,
    keywordMatches: matches,
    automationsTriggered: triggered,
    privateRepliesSent: sent,
    privateRepliesFailed: Math.max(0, triggered - sent),
    openingDmsSent: sent,
    buttonTaps: taps,
    mainDmsSent: main,
    mainDmsFailed: Math.max(0, taps - main),
    followUpsScheduled: idx % 4 === 0 ? 2 : 0,
    followUpsSent: idx % 4 === 0 ? 1 : 0,
    followUpsCancelled: idx % 4 === 0 ? 1 : 0,
    linkClicks: clicks,
    duplicateEventsIgnored: idx % 5 === 0 ? 2 : idx % 3 === 0 ? 1 : 0,
    rateLimitedEvents: idx === 10 ? 1 : 0,
  };
});

export const demoFaqs: FaqItem[] = [
  { id: "faq_1", question: "What is the price?", answer: "Our latest price list is available here: [add your link]. If you tell me what you’re looking for, I can point you to the right option.", matchMode: "contains", keywords: ["price", "cost", "how much"], enabled: true, updatedAt: iso(60 * 24) },
  { id: "faq_2", question: "Do you ship internationally?", answer: "We currently ship within India. For international orders, please DM us your location and we’ll confirm options.", matchMode: "contains", keywords: ["ship", "international", "delivery"], enabled: true, updatedAt: iso(60 * 24) },
  { id: "faq_3", question: "Collaboration", answer: "Thanks for your interest in collaborating! Please share your media kit and a short proposal, and the owner will review it.", matchMode: "contains", keywords: ["collab", "collaboration", "partnership"], enabled: true, updatedAt: iso(60 * 20) },
];

export const demoResources: ResourceLink[] = [
  { id: "res_1", label: "Free Instagram Growth Guide (PDF)", url: "https://drive.google.com/file/d/EXAMPLE_DRIVE_FILE_ID/view?usp=sharing", category: "Lead magnets", notes: "Public/anyone-with-link Google Drive file. Verify sharing before using.", createdAt: iso(60 * 24 * 8), clicks: 84 },
  { id: "res_2", label: "Product Price List", url: "https://drive.google.com/file/d/EXAMPLE_PRICE_LIST_ID/view?usp=sharing", category: "Sales", notes: "Update monthly.", createdAt: iso(60 * 24 * 4), clicks: 22 },
  { id: "res_3", label: "Booking / Contact Page", url: "https://example.com/contact", category: "Links", notes: "Replace with your real page.", createdAt: iso(60 * 24 * 10), clicks: 9 },
];

export const demoForms: FormDef[] = [
  {
    id: "form_1",
    name: "Collaboration inquiry",
    status: "published",
    description: "Collect collaboration requests. Do not promise a DM follow-up unless the user has an eligible Instagram conversation.",
    fields: [
      { id: "f1", type: "text", label: "Full name", required: true, placeholder: "Your name" },
      { id: "f2", type: "email", label: "Email address", required: true, placeholder: "you@example.com" },
      { id: "f3", type: "url", label: "Instagram / portfolio link", required: true, placeholder: "https://" },
      { id: "f4", type: "textarea", label: "Proposal", required: true, placeholder: "Tell us about the collaboration..." },
      { id: "f5", type: "checkbox", label: "I consent to be contacted about this inquiry", required: true },
    ],
    submissionCount: 7,
    createdAt: iso(60 * 24 * 9),
    updatedAt: iso(60 * 24),
  },
];

export function getDemoSummary() {
  const automations = demoAutomations;
  const active = automations.filter((a) => a.status === "active").length;
  const totals = demoDailyMetrics.reduce(
    (acc, d) => {
      acc.comments += d.commentsReceived;
      acc.triggered += d.automationsTriggered;
      acc.sent += d.privateRepliesSent + d.mainDmsSent;
      acc.failed += d.privateRepliesFailed + d.mainDmsFailed;
      acc.taps += d.buttonTaps;
      acc.linkClicks += d.linkClicks;
      acc.duplicates += d.duplicateEventsIgnored;
      return acc;
    },
    { comments: 0, triggered: 0, sent: 0, failed: 0, taps: 0, linkClicks: 0, duplicates: 0 },
  );
  return { active, total: automations.length, totals };
}
