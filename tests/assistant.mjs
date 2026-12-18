import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { day, datesForWeek } from "../lib/model.mjs";

const dir = mkdtempSync(join(tmpdir(), "continuum-assistant-"));
process.env.CONTINUUM_DATA = dir;
test.after(() => rmSync(dir, { recursive: true, force: true }));
const { assist } = await import("../lib/assistant.mjs");
const { change, snapshot } = await import("../lib/store.mjs");
const { testAgent, readAgent } = await import("../lib/course-agent.mjs");
const agent = {
  provider: "OpenAI",
  model: "test",
  key: "local-fixture-secret",
};
const chat = (message) => ({ requestId: randomUUID(), message });
function mock(t, ...responses) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    const { messages } = JSON.parse(opts.body);
    calls.push(JSON.parse(messages.at(-1).content));
    const result = responses.shift();
    if (result instanceof Response) return result;
    const content = JSON.stringify(result);
    return Response.json({
      choices: [{ message: { content } }],
      content: [{ type: "text", text: content }],
    });
  });
  return calls;
}
test("missing credentials, connection tests, key rotation and removal", async (t) => {
  await assert.rejects(assist(chat("Help")), /API key/);
  const calls = mock(t, { ok: true }, { ok: true });
  await testAgent({ ...agent, provider: "Anthropic" });
  assert.equal(readAgent(), null);
  change("agent", agent);
  await testAgent({ ...agent, key: "" });
  assert.deepEqual(calls, ["Test connection", "Test connection"]);
  change("agent", { ...agent, key: "replacement-secret" });
  assert(!JSON.stringify(snapshot()).includes("replacement-secret"));
  await assert.rejects(
    testAgent({ ...agent, provider: "Gemini", key: "" }),
    /API key/,
  );
  change("removeAgent");
  assert(!snapshot().agent);
});
test("weekly summaries send dated facts and link actual records without unrelated notes", async (t) => {
  change("agent", agent);
  const week = datesForWeek();
  const due = change("save", {
    kind: "school",
    date: week[4],
    title: "Report",
    dueTime: "15:00",
    tag: "CIS*1500",
    notes: "not relevant",
  });
  const done = change("save", {
    kind: "tasks",
    date: week[2],
    title: "Read",
    done: true,
  });
  change("save", { kind: "school", title: "Outside range", date: day(10) });
  change("save", {
    kind: "ideas",
    title: "Private",
    date: day(),
    notes: "secret",
  });
  const calls = mock(
    t,
    {
      action: "lookup",
      kinds: ["school", "tasks"],
      from: week[0],
      to: week[6],
    },
    { answer: "Read is complete. Report is due Friday.", sources: [1, 2] },
  );
  const result = await assist(chat("What's due this week?"));
  assert.deepEqual(new Set(result.ids), new Set([due.id, done.id]));
  assert(!calls[0].records);
  assert(
    !/secret|Private|Outside range|not relevant|noteFile|assignmentURL/.test(
      JSON.stringify(calls),
    ),
  );
  assert.equal(
    calls[1].records.find((r) => r.title === "Report").dueTime,
    "15:00",
  );
  assert.equal(calls[1].records.find((r) => r.title === "Read").done, true);
});
test("only matching note excerpts within selected scope reach the read-only summarizer", async (t) => {
  const project = change("save", { kind: "projects", title: "Field study" });
  writeFileSync(
    join(dir, "notes", project.noteFile),
    "Field notes: unusual frogs",
  );
  change("save", {
    kind: "research",
    title: "Other",
    notes: "frogs outside scope",
  });
  const query = {
    action: "lookup",
    kinds: ["projects", "research"],
    notes: true,
    term: "frogs",
  };
  const calls = mock(
    t,
    query,
    { answer: "Unusual frogs.", sources: [1] },
    query,
    { answer: "Invalid", sources: [2] },
  );
  const input = { ...chat("Find my frog notes"), scope: "projects" };
  assert.deepEqual((await assist(input)).ids, [project.id]);
  assert.match(calls[1].records[0].excerpt, /unusual frogs/);
  assert.equal(calls[1].records.length, 1);
  await assert.rejects(assist(input), /verify/);
});
test("multi-create is atomic and retrying a request returns the same links", async (t) => {
  const action = {
    action: "create",
    entries: [
      {
        kind: "ideas",
        title: "Reinforcement learning",
        notes: "Compare policy gradients",
        stage: "Captured",
      },
      {
        kind: "tasks",
        title: "Read paper",
        date: day((5 - new Date().getDay() + 7) % 7),
        dateQuote: "Friday",
        priority: "High",
      },
    ],
  };
  const calls = mock(t, action, action, action);
  const input = chat(
    "Add a reinforcement learning idea and a high priority task to read the paper Friday",
  );
  const [a, b] = await Promise.all([assist(input), assist(input)]);
  assert.deepEqual(a, b);
  assert.deepEqual(await assist(input), a);
  assert.equal(calls.length, 2);
  assert.equal(a.ids.length, 2);
  assert.equal(
    snapshot().items.filter((i) => i.title === "Read paper").length,
    1,
  );
  assert.equal(
    snapshot().items.find((i) => i.id === a.ids[0]).notes,
    "Compare policy gradients",
  );
  assert.equal(
    snapshot().items.find((i) => i.id === a.ids[1]).priority,
    "High",
  );
  const read = await assist({ ...chat(input.message), readOnly: true });
  assert(!read.created);
});
test("clarifies missing or unsupported dates and course, rejects injected fields and rolls back invalid batches", async (t) => {
  const school = { kind: "school", title: "Exam" };
  const create = (...entries) => ({ action: "create", entries });
  mock(
    t,
    create(school),
    create({ ...school, date: day(), dateQuote: "today" }),
    create({ ...school, date: day(), tag: "Invented", dateQuote: "today" }),
    create({ ...school, id: "overwrite" }),
    create(
      { kind: "projects", title: "Rollback" },
      { kind: "bets", title: "x".repeat(300), pickList: "One\nTwo" },
    ),
  );
  const count = snapshot().items.length;
  assert.match((await assist(chat("Add Exam"))).answer, /When/);
  assert.match((await assist(chat("Add Exam"))).answer, /date/);
  assert.match((await assist(chat("Add Exam today"))).answer, /course/);
  await assert.rejects(assist(chat("Add exam")), /invalid response/);
  await assert.rejects(assist(chat("Add two entries")), /Could not save/);
  assert.equal(snapshot().items.length, count);
});
test("provider failures report actionable messages without echoing provider content", async (t) => {
  const cases = [
    [401, "", /Invalid API key/],
    [404, "", /Model unavailable/],
    [429, "", /rate limit/],
    [429, "insufficient_quota", /credits/],
    [402, "", /credits/],
    [400, "invalid_api_key", /Invalid API key/],
  ];
  mock(
    t,
    ...cases.map(([status, code]) =>
      Response.json({ code, secret: agent.key }, { status }),
    ),
  );
  for (const [, , expected] of cases) {
    await assert.rejects(
      testAgent(agent),
      (e) => expected.test(e.message) && !e.message.includes(agent.key),
    );
  }
});
test("follow-up keeps supplied fields and rejects a mismatched relative date", async (t) => {
  const assignment = {
    kind: "school",
    title: "Lab 2",
    tag: "CIS*1300",
    weight: "10%",
    dueTime: "12:00",
    notes: "Bring laptop",
    dateQuote: "tomorrow",
    date: day(1),
  };
  const create = (entry) => ({ action: "create", entries: [entry] });
  const calls = mock(
    t,
    create({ ...assignment, date: day(3) }),
    create(assignment),
  );
  const first = chat(
    "Add Lab 2 for CIS*1300 tomorrow at noon, 10%, note Bring laptop",
  );
  const { answer } = await assist(first);
  assert.match(answer, /date/);
  const second = await assist({
    ...chat("Yes, tomorrow"),
    history: [{ user: first.message, answer }],
  });
  assert.equal(calls[1].history[0].user, first.message);
  const saved = snapshot().items.find((i) => i.id === second.ids[0]);
  for (const key of ["title", "date", "tag", "weight", "dueTime", "notes"])
    assert.equal(saved[key], assignment[key]);
});
test("daily bet progress uses the completed occurrence and the next projected day", async (t) => {
  const bet = change("save", {
    kind: "bets",
    title: "Practice",
    date: day(),
    repeat: "Daily",
  });
  change("completeBet", { id: bet.id, date: day() });
  const calls = mock(
    t,
    {
      action: "lookup",
      kinds: ["bets"],
      from: day(),
      to: day(1),
      progress: true,
    },
    { answer: "Practice is done today.", sources: [1, 2] },
  );
  const result = await assist(chat("How are my bets today and tomorrow?"));
  assert.deepEqual(
    calls[1].records.map((r) => [r.date, r.done]),
    [
      [day(), true],
      [day(1), false],
    ],
  );
  assert(result.ids.includes(bet.id));
});
