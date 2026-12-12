import assert from "node:assert/strict";
import test from "node:test";
import { buildReport, metricsCsv, periodSchema, recentPeriod } from "../src/lib/analytics/metrics";
import { attributedAutomation, redirectUrl, renderDeliveryText } from "../src/lib/analytics/links";
import { database, migrate } from "./database";

const period = { from: "2024-03-01", to: "2024-03-03", automation: "" };
const automation = "bf260fea-485c-4deb-bfe0-725beae6dd7a";

test("UTC periods include today, cross leap days, and reject malformed or oversized inputs", () => {
  assert.equal(recentPeriod(3, Date.parse("2024-03-01T01:00:00Z")).from, "2024-02-28");
  for (const from of ["2023-02-29", "2022-03-01", "2024-03-04", "bad"]) {
    assert.equal(periodSchema.safeParse({ ...period, from }).success, false);
  }
  assert.equal(periodSchema.safeParse({ ...period, automation: "all" }).success, false);
});

test("redirect attribution is bound to a resource and automation, never caller-supplied alone", () => {
  const key = crypto.randomUUID();
  const params = new URL(redirectUrl("first", automation, "https://example.org", key)!).searchParams;
  assert.equal(attributedAutomation("first", params, key), automation);
  assert.equal(attributedAutomation("another", params, key), null);
  params.set("a", crypto.randomUUID());
  assert.equal(attributedAutomation("first", params, key), null);
  assert.equal(redirectUrl("first", automation, "http://example.org", key), null);
});

test("tracked links replace tokens or existing URLs without duplicating the destination", () => {
  const url = "https://example.org/doc";
  const tracked = redirectUrl("first", automation, "https://example.org", crypto.randomUUID())!;
  for (const token of ["{resource_link}", "{link}", url]) {
    assert.equal(renderDeliveryText(`Here: ${token}`, tracked, url), `Here: ${tracked}`);
  }
  assert.equal(renderDeliveryText("Here", tracked), `Here\n\n${tracked}`);
  assert.equal(renderDeliveryText("No link: {link}", null), "No link:");
});

test("service-only aggregates across >1000 events, history, sparse days, filters and redirect backfill", async (t) => {
  const db = await database();
  t.after(() => db.close());
  await db.exec(`
    insert into automations(id, name, status) values ('${automation}', 'Report test', 'active');
    insert into resource_links(label, url) values ('Test resource', 'https://example.org');
    insert into link_clicks(resource_link_id, target_url, created_at) select id,url,'2024-03-01 00:00Z' from resource_links;
  `);
  await migrate(db, "0002_event_analytics");
  await migrate(db, "0002_event_analytics");
  await db.exec(`set role anon`);
  await assert.rejects(db.query("select public.replyora_analytics('2024-03-01', '2024-03-03', null)"), /permission denied/);
  await db.exec(`set role service_role; set timezone = 'Asia/Kolkata';
    insert into link_clicks(resource_link_id, target_url, automation_id, created_at)
      select id,url,'${automation}','2024-03-03T23:59:59Z' from resource_links;
    insert into event_logs(source,event_type,status,summary,created_at)
      select 'instagram_webhook','comment.received','info','', '2024-03-01T00:00Z' from generate_series(1,1103);
    insert into event_logs(source,event_type,status,summary,created_at,automation_id,meta) values
      ('system','dm.private_reply_sent','ok','','2024-02-29T23:59:59Z','${automation}','{}'),
      ('system','dm.private_reply_sent','ok','','2024-03-04T00:00Z','${automation}','{}'),
      ('instagram_webhook','comment.keyword_matched','ok','','2024-03-01T02:00Z','${automation}','{"matchedKeyword":"test","mediaId":"123"}'),
      ('instagram_webhook','comment.keyword_matched','ok','','2024-03-01T03:00Z','${automation}','{"matchedKeyword":null}'),
      ('instagram_webhook','comment.any_matched','ok','','2024-03-01T03:00Z','${automation}','{"mediaId":"123"}'),
      ('system','dm.opening_dm_sent','ok','','2024-03-01T03:00Z','${automation}','{}'),
      ('system','dm.main_dm_sent','ok','','2024-03-01T03:00Z','${automation}','{}'),
      ('system','dm.public_comment_reply_sent','ok','','2024-03-01T05:00Z','${automation}','{}'),
      ('system','dm.main_dm_failed','error','Message failed (test_mode).','2024-03-01T06:00Z','${automation}','{}'),
      ('system','queue.retry_scheduled','warning','','2024-03-01T08:00Z','${automation}','{"category":"rate_limit"}'),
      ('system','dm.opening_dm_failed','error','','2024-03-03T10:00Z','${automation}','{"category":"auth"}');`);
  async function query(id: string) {
    const result = await db.query<{ report: unknown }>("select public.replyora_analytics($1,$2,$3) report", [period.from, period.to, id || null]);
    return buildReport({ ...period, automation: id }, result.rows[0].report);
  }
  const all = await query("");
  assert.equal(all.eventCount, 1114);
  assert.equal(all.totals.commentsReceived, 1103);
  assert.equal(all.totals.automationsTriggered, 3);
  assert.equal(all.totals.keywordMatches, 1);
  assert.equal(all.totals.linkClicks, 2);
  assert.equal(all.previous.privateRepliesSent, 1);
  assert.equal(all.daily[1].dmsSent, 0);
  assert.equal(all.daily[2].linkClicks, 1);
  assert.equal(all.totals.privateRepliesSent, 1);
  assert.equal(all.totals.openingDmsSent, 1);
  assert.equal(all.totals.dmsSent, 2);
  assert.equal(all.totals.dmsFailed, 1);
  assert.equal(all.totals.testBlocked, 1);
  assert.equal(all.totals.rateLimitedEvents, 1);
  assert.equal(all.breakdowns.find((b) => b.kind === "error")?.label, "auth");
  assert.equal(all.breakdowns.find((b) => b.kind === "media")?.label, "123");
  assert.equal(all.breakdowns.find((b) => b.kind === "media")?.n, 2);
  assert.equal(all.breakdowns.find((b) => b.kind === "hour")?.n, 2);
  assert.equal(all.performance[0].dmsSent, 2);
  const selected = await query(automation);
  assert.equal(selected.totals.linkClicks, 1);
  assert.equal(selected.eventCount, 10);
  const csv = metricsCsv(selected.daily, true).split("\r\n");
  assert.equal(csv.length, 4);
  assert.ok(!csv[0].includes("comments_received"));
  assert.equal(csv[1].split(",")[csv[0].split(",").indexOf("dms_sent")], "2");
  const { rows } = await db.query("select event_counts->>'dm.main_dm_sent' as main, clicks from automations_with_activity, resource_links");
  assert.deepEqual(rows, [{ main: "1", clicks: 2 }]);
});
