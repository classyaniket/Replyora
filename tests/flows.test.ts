import test from "node:test";
import assert from "node:assert/strict";
import { database, migrate } from "./database";
import { graphErrors, graphSchema, matchingConditions, planStep, type FlowGraph, type FlowNodeData } from "../src/lib/flows/graph";
import { windowEnd } from "../src/lib/flows/window";
import { isPrivateIp, validateOutboundUrl } from "../src/lib/security/ssrf";
import { normalizeWebhookPayload } from "../src/lib/automations/engine";

function node(id: string, data: Omit<FlowNodeData, "label">) {
  return { id, position: { x: 1, y: 2 }, data: { ...data, label: id } };
}
function edge(source: string, target: string, sourceHandle?: "yes" | "no") {
  return { id: `${source}_${target}`, source, target, sourceHandle };
}
const graph: FlowGraph = {
  version: 1,
  nodes: [
    node("trigger", { kind: "trigger" }), node("check", { kind: "condition", predicate: "contains", value: "please" }),
    node("opening", { kind: "message", text: "Confirm?" }), node("tap", { kind: "button", buttonLabel: "Confirm" }),
    node("main", { kind: "message", text: "Confirmed" }), node("delay", { kind: "delay", minutes: 30 }),
    node("later", { kind: "message", channel: "follow_up", text: "Checking in" }), node("action", { kind: "action", action: "notice" }),
    node("end", { kind: "end" }),
  ],
  edges: [edge("trigger", "check"), edge("check", "opening", "yes"), edge("check", "action", "no"), edge("action", "end"),
    edge("opening", "tap"), edge("tap", "main"), edge("main", "delay"), edge("delay", "later"), edge("later", "end")],
};

test("graph evaluator follows actual branches; commands stop at waits, sends and delays", () => {
  const parsed = graphSchema.parse(graph);
  assert.deepEqual(graphErrors(parsed), []);
  const hits = matchingConditions(parsed, { text: "Please!" });
  const yes = planStep(parsed, "trigger", hits, false);
  assert.ok(yes.type === "queue" && yes.kind === "opening_dm" && yes.after === "waiting" && yes.next.id === "tap");
  assert.deepEqual(yes.branches, [{ label: "check", pass: true }]);
  const no = planStep(parsed, "trigger", matchingConditions(parsed, { text: "Different" }), false);
  assert.ok(no.type === "queue" && no.kind === "flow_action" && no.after === "completed");
  assert.deepEqual(no.branches, [{ label: "check", pass: false }]);
  assert.throws(() => planStep(parsed, "tap", hits, false));
  const main = planStep(parsed, "main", hits, true);
  assert.ok(main.type === "queue" && main.kind === "main_dm" && main.after === "ready");
  const delay = planStep(parsed, "delay", hits, true);
  assert.ok(delay.type === "delay" && delay.minutes === 30);
  const follow = planStep(parsed, delay.next.id, hits, true);
  assert.ok(follow.type === "queue" && follow.kind === "follow_up_dm" && follow.after === "completed");
});

test("invalid graphs, loops, disconnected paths and non-interactive DM branches fail closed", () => {
  const dangling = { ...graph, edges: [...graph.edges, edge("main", "missing")] };
  assert.equal(graphSchema.safeParse(dangling).success, false);
  assert.equal(graphSchema.safeParse({ ...graph, nodes: [...graph.nodes, graph.nodes[0]] }).success, false);
  assert.ok(graphErrors(graph, "blocked").length);
  assert.ok(graphErrors({ ...graph, edges: graph.edges.slice(1) }).length);
  const cycle = { ...graph, edges: graph.edges.map((e) => e.source === "main" ? edge("main", "opening") : e) };
  assert.match(graphErrors(cycle).join(), /loop/);
  const orphan = { ...graph, nodes: [...graph.nodes, node("other", { kind: "end" })] };
  assert.match(graphErrors(orphan).join(), /reachable/);
  const bypass = { ...graph, edges: graph.edges.map((e) => e.source === "action" ? edge("action", "delay") : e) };
  assert.match(graphErrors(bypass).join(), /Follow-ups require/);
  const double = { ...graph, nodes: graph.nodes.filter((n) => n.id !== "tap"),
    edges: [...graph.edges.filter((e) => e.source !== "tap" && e.target !== "tap"), edge("opening", "main")] };
  assert.match(graphErrors(double).join(), /second DM/);
});

test("a merged branch may send follow-ups only on its interacted path; manual gates protect links", () => {
  const merged: FlowGraph = { ...graph,
    nodes: [...graph.nodes, node("merge", { kind: "condition", predicate: "interacted" })],
    edges: [
      ...graph.edges.filter((e) => e.source !== "action" && e.source !== "tap"),
      edge("action", "merge"), edge("tap", "merge"), edge("merge", "main", "yes"), edge("merge", "end", "no"),
    ],
  };
  assert.deepEqual(graphErrors(merged, "manual"), []);
  assert.equal(planStep(merged, "merge", [], false).type, "end");
  assert.equal(planStep(merged, "merge", [], true).node.id, "main");
  const bypass = { ...merged, edges: merged.edges.map((e) => e.source === "merge" && e.sourceHandle === "no" ? edge("merge", "delay", "no") : e) };
  assert.match(graphErrors(bypass).join(), /Follow-ups require/);
  const link = { ...graph, nodes: graph.nodes.map((n) => n.id === "opening" ? node(n.id, { kind: "message", text: "https://example.org/doc" }) : n) };
  assert.match(graphErrors(link, "manual").join(), /before sharing links/);
  assert.deepEqual(graphErrors(link, "off"), []);
});

test("policy windows use signed event timestamps, not worker arrival; reply comments are recognized", () => {
  const now = Date.parse("2025-04-20T12:00:00Z");
  assert.equal(windowEnd(String(now / 1000), "comment", now), "2025-04-27T12:00:00.000Z");
  assert.equal(windowEnd(String(now - 3600000), "interaction", now), "2025-04-21T11:00:00.000Z");
  for (const time of [null, "bad", String(now + 3600000), String(now - 86_400_000)]) assert.equal(windowEnd(time, "interaction", now), null);
  const [event] = normalizeWebhookPayload({ entry: [{ changes: [{ field: "comments", value: { id: "33", parent_id: "24", text: "reply" } }] }] });
  assert.ok(event.type === "comment" && event.isReply);
});

test("HTTPS actions refuse nonpublic hosts and credentials before I/O", async () => {
  for (const address of ["::ffff:7f00:1", "::1", "fe90::1", "169.254.169.254", "127.0.0.1"]) assert.ok(isPrivateIp(address));
  for (const url of ["https://[::1]", "https://localhost.", "https://127.0.0.1", "http://example.org", "https://user:pass@example.org"]) {
    assert.equal((await validateOutboundUrl(url)).ok, false);
  }
});

test("Postgres coordinates competing workers, retries, waits, expiry, pause and one-shot execution", async (t) => {
  const db = await database();
  t.after(() => db.close());
  await migrate(db, "0002_event_analytics");
  await migrate(db, "0003_flow_engine");
  await migrate(db, "0003_flow_engine");
  const rule = crypto.randomUUID();
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select * from flow_runs"), /permission denied/);
  await assert.rejects(db.query("select claim_reply_job($1, 10, 0)", [rule]), /permission denied/);
  await db.exec("set role service_role");
  const sql = async (query: string, values: unknown[] = []) => (await db.query<Record<string, unknown>>(query, values)).rows;
  await sql("insert into connected_accounts(ig_user_id) values('ig')");
  await sql("insert into automations(id,name,status) values($1,'Flow test','active')", [rule]);
  await sql("insert into automation_steps(automation_id,step_type,config) values ($1,'flow',$2)", [rule, { draft: graph, published: graph }]);
  async function start() {
    const id = crypto.randomUUID();
    await sql(`insert into flow_runs(id,automation_id,idempotency_key,graph,cursor,ig_user_id,comment_id,commenter_id,expires_at,matched_revision)
      select $1,id,$2,$3,'trigger','ig','comment','sender',now()+interval '7 days',updated_at from automations where id=$4`, [id, id, graph, rule]);
    return id;
  }
  const state = async (run: string) => (await sql("select state, cursor from flow_runs where id=$1", [run]))[0];
  async function queue(run: string, cursor = "trigger", node = "opening", next = "tap", after = "waiting") {
    const id = crypto.randomUUID();
    await sql(`insert into send_queue(id,automation_id,flow_run_id,idempotency_key,kind,payload)
      values ($1,$2,$3,$4,'opening_dm',$5)`, [id, rule, run, id, { flow: { cursor, node, next, after } }]);
    return id;
  }
  const claim = async (job: string, cap = 10, attempts = 0) => (await sql("select claim_reply_job($1,$2,$3) outcome", [job, cap, attempts]))[0].outcome;
  const accept = async (job: string) => sql("update send_queue set status='sent', last_error_category=null, sent_at=now() where id=$1", [job]);
  const run = await start();
  const job = await queue(run);
  await assert.rejects(queue(run), /no longer eligible/);
  assert.equal(await claim(job), "claimed");
  assert.equal(await claim(job), "unavailable");
  await sql("update send_queue set status='retry', attempts=1, last_error_category='rate_limit', run_at=now()+interval '5 minutes' where id=$1", [job]);
  assert.equal(await claim(job), "unavailable");
  assert.deepEqual(await state(run), { state: "queued", cursor: "opening" });
  await sql("update send_queue set run_at=now() where id=$1", [job]);
  assert.equal(await claim(job), "unavailable"); // stale attempt count
  assert.equal(await claim(job, 10, 1), "claimed");
  await accept(job);
  assert.deepEqual(await state(run), { state: "waiting", cursor: "tap" });
  const resume = (who: string) => sql(`update flow_runs set state='ready', cursor='main', recipient_id=$2, run_at=now()
    where id=$1 and cursor='tap' and state='waiting' returning id`, [run, who]);
  await assert.rejects(resume("someone else"), /check constraint/);
  assert.equal((await resume("sender")).length, 1);
  assert.equal((await resume("sender")).length, 0);
  const main = await queue(run, "main", "main", "end", "completed");
  assert.equal(await claim(main, 1), "deferred");
  await sql("update send_queue set run_at=now() where id=$1", [main]);
  assert.equal(await claim(main), "claimed");
  await accept(main);
  assert.deepEqual(await state(run), { state: "completed", cursor: "end" });
  assert.deepEqual(await sql("select event_type from event_logs where meta->>'queueId'=$1 order by created_at", [job]),
    [{ event_type: "queue.retry_scheduled" }, { event_type: "dm.opening_dm_sent" }]);
  const disconnected = await start();
  await sql("update connected_accounts set status='disconnected'");
  assert.equal((await state(disconnected)).state, "cancelled");
  await assert.rejects(start(), /Account not connected/);
  await sql("update connected_accounts set status='connected'");
  const expired = await start();
  const late = await queue(expired);
  await sql("update flow_runs set expires_at=now() where id=$1", [expired]);
  assert.equal(await claim(late), "cancelled");
  assert.equal((await state(expired)).state, "cancelled");
  const paused = await start();
  const blocked = await queue(paused);
  await sql("update automations set status='paused'");
  assert.equal((await state(paused)).state, "cancelled");
  assert.equal(await claim(blocked), "cancelled");
  await sql("update automations set status='active', trigger_scope='next_post'");
  const once = await start();
  await assert.rejects(start(), /not eligible/);
  assert.equal(await claim(await queue(once)), "claimed");
  await sql(`update automation_steps set config=jsonb_set(config,'{published}','null')`);
  assert.equal((await state(once)).state, "cancelled");
  assert.deepEqual(await sql("select event_type from event_logs where event_type = 'flow.completed'"), [{ event_type: "flow.completed" }]);
});

test("queue results count only committed API outcomes and reject legacy jobs with no verified window", async (t) => {
  const db = await database();
  t.after(() => db.close());
  await migrate(db, "0002_event_analytics");
  await migrate(db, "0003_flow_engine");
  await db.exec(`set role service_role;
    insert into automations(name,status) values ('Queue test','active');
    insert into send_queue(automation_id,kind,idempotency_key,status)
      select id,kind,category,'processing' from automations cross join (values
        ('private_reply','test_mode'), ('opening_dm','permission'), ('main_dm','unknown_outcome'),
        ('flow_action','accepted'), ('follow_up_dm','rate_limit')) inputs(kind,category);
    update send_queue set last_error_category = nullif(idempotency_key,'accepted'),
      status = case idempotency_key when 'test_mode' then 'skipped' when 'accepted' then 'sent'
        when 'rate_limit' then 'failed' else 'dead_letter' end;
    update send_queue set status=status;
    insert into send_queue(automation_id,kind,idempotency_key) select id,'private_reply','legacy' from automations;
    select claim_reply_job(id,10,0) from send_queue where idempotency_key='legacy';`);
  const events = await db.query<{ event_type: string }>("select event_type from event_logs order by event_type");
  assert.deepEqual(events.rows.map((row) => row.event_type), [
    "dm.follow_up_dm_failed", "dm.opening_dm_failed", "flow.action_sent", "queue.cancelled", "queue.unknown_outcome", "send.test_blocked",
  ]);
});
