import test from "node:test";
import assert from "node:assert/strict";
import { buildReport } from "../src/lib/analytics/metrics";
import { buildFacts, resolveAnswer } from "../src/lib/assistant/facts";
import { assistantInput, requestAnswer } from "../src/lib/assistant/provider";

const id = crypto.randomUUID();
const period = { from: "2024-10-15", to: "2024-10-15", automation: id };
const report = buildReport(period, {
  days: { [period.from]: { "dm.main_dm_sent": 3, "dm.private_reply_failed": 1 } },
  automations: [{ id, name: "Fall sale", status: "active", triggerScope: "specific_post", matchMode: "keywords", counts: { "dm.main_dm_sent": 3 } }],
  breakdowns: [{ kind: "media", n: 1, label: "private media ID" }, { kind: "resource", n: 3, label: "private resource label" }],
});
const facts = buildFacts(report, { pending: 4, failed: 2 });

test("assistant only accepts the bounded question, period and prior questions, not client-supplied facts", () => {
  assert.equal(assistantInput.safeParse({ period, question: "   " }).success, false);
  assert.equal(assistantInput.safeParse({ period, question: "Who?", facts }).success, false);
  assert.equal(assistantInput.safeParse({ period, question: "Why?", previousQuestions: Array(4).fill("question") }).success, false);
});

test("uses server-side values, rejects missing references, invented keys and literal numbers", () => {
  assert.equal(resolveAnswer("Acceptance: {{current.acceptance}}.", facts).answer, "Acceptance: 75%.");
  for (const answer of ["Unknown", "{{constructor}}", "{{current.reads}}", "{{scope}} had 80 clicks", "{{scope}}: {{bad"]) {
    assert.throws(() => resolveAnswer(answer, facts));
  }
});

test("provider request includes only scoped aggregates and questions; response cites actual source values", async (t) => {
  const key = crypto.randomUUID();
  const url = "https://example.org/ai/contract";
  const provider = t.mock.method(globalThis, "fetch", async (endpoint: string, init: RequestInit) => {
    assert.equal(endpoint, url);
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("authorization"), `Bearer ${key}`);
    const body = String(init.body);
    for (const forbidden of [id, key, "private media ID", "private resource label", "current.commentsReceived"]) {
      assert.ok(!body.includes(forbidden));
    }
    const context = JSON.parse(JSON.parse(body).messages[1].content);
    assert.equal(context.facts["current.dmsSent"], 3);
    assert.equal(context.facts.pending, 4);
    assert.equal(context.facts["rule1.name"], "Fall sale");
    return Response.json({ choices: [{ message: { content: "Accepted DMs for {{scope}}: {{current.dmsSent}}." } }] });
  });
  const res = await requestAnswer({ question: "How many DMs?", period, previousQuestions: [] }, facts,
    { endpoint: url, model: "contract-test", key }, AbortSignal.timeout(1000));
  assert.equal(provider.mock.callCount(), 1);
  assert.equal(res.answer, "Accepted DMs for Fall sale: 3.");
  assert.equal(res.evidence[1].value, 3);
});
