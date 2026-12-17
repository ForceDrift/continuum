import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { day } from "../lib/model.mjs";
import { parseCalendar, feedURL } from "../lib/calendar.mjs";
import { matchesCron } from "../lib/cron.mjs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const dir = mkdtempSync(join(tmpdir(), "continuum-test-"));
process.env.CONTINUUM_DATA = dir;
const { change, snapshot, runJobs, mergeEvents } = await import(
  "../lib/store.mjs"
);
test.after(() => rmSync(dir, { recursive: true, force: true }));
test("new workspaces stay empty after scheduling", async () => {
  assert.deepEqual(snapshot().items, []);
  await runJobs();
  assert.deepEqual(snapshot().items, []);
});
test("daily practice is idempotent and stays completed", async () => {
  change("save", { kind: "bets", title: "Practice", date: day() });
  await runJobs();
  await runJobs();
  const tasks = snapshot().items.filter((i) => i.source);
  assert.equal(tasks.length, 1);
  change("save", { id: tasks[0].id, done: true });
  await runJobs();
  assert.ok(snapshot().items.find((i) => i.source).done);
});
test("weekly to-do rolls over and resets checklist", () => {
  const item = change("save", {
    kind: "tasks",
    title: "Review",
    date: day(),
    checks: [{ text: "Read", done: true }],
    repeat: "Weekly",
  });
  const next = change("save", { id: item.id, done: true });
  assert.equal(next.date, day(7));
  assert.equal(next.done, false);
  assert.equal(next.checks[0].done, false);
});
test("CourseLink folding, dates, deduplication, changes, and completion", () => {
  assert.throws(() => feedURL("https://example.com/"));
  const events = parseCalendar(
    "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Test\\, fol\r\n ded\r\nDTEND;VALUE=DATE:20280202\r\nEND:VEVENT\r\nEND:VCALENDAR",
  );
  assert.equal(events[0].title, "Test, folded");
  assert.equal(events[0].date, "2028-02-01");
  mergeEvents(events);
  change("save", { id: snapshot().items.find((i) => i.feed).id, done: true });
  mergeEvents([{ ...events[0], title: "Updated" }]);
  const imported = snapshot().items.filter((i) => i.feed);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].title, "Updated");
  assert.ok(imported[0].done);
});
test("cron triggers at half hours", () => {
  assert.ok(matchesCron("*/30 * * * *", new Date(2026, 1, 2, 3, 30)));
  assert.ok(!matchesCron("*/30 * * * *", new Date(2026, 1, 2, 3, 31)));
});
test("MCP client can create, read, update and refresh the same DB", async () => {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["scripts/mcp.mjs"],
      env: { CONTINUUM_DATA: dir },
    }),
  );
  try {
    const call = async (name, args = {}) => {
      const r = await client.callTool({ name, arguments: args });
      assert.ok(!r.isError);
      return JSON.parse(r.content[0].text);
    };
    const item = await call("create_item", {
      title: "Via assistant",
      kind: "ideas",
    });
    await call("update_item", { id: item.id, done: true });
    assert.ok(
      (await call("list_items", { kind: "ideas" })).find(
        (i) => i.id === item.id,
      ).done,
    );
    await call("refresh_daily_plan");
    assert.ok(snapshot().items.some((i) => i.id === item.id));
  } finally {
    await client.close();
  }
});
