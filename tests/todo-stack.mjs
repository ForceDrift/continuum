import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { datesForWeek, day } from "../lib/model.mjs";
import { todoStack } from "../lib/todo-stack.mjs";

const today = "2026-12-31";
const week = datesForWeek(new Date(today + "T12:00"));
const item = (id, kind, date, extra = {}) => ({
  id,
  kind,
  date,
  done: false,
  priority: "Normal",
  ...extra,
});

test("stack groups workspace dates Monday to Sunday and separates earlier and undated work", () => {
  const items = [
    item("a", "tasks", today),
    item("b", "school", today, { dueTime: "09:00" }),
    item("c", "projects", week[6]),
    item("d", "research", ""),
    item("e", "school", ""),
    item("f", "tasks", day(-6, today + "T12:00")),
    item("g", "tasks", week[0], { done: true }),
    item("h", "tasks", "2027-01-04"),
  ];
  const stack = todoStack(items, week, today);
  assert.equal(stack.days[0].date, "2026-12-28");
  assert.equal(stack.days[6].date, "2027-01-03");
  assert.deepEqual(
    stack.days.map((d) => d.rows.map((i) => i.id)),
    [["g"], [], [], ["b", "a"], [], [], ["c"]],
  );
  assert.deepEqual(stack.overdue, [items[5]]);
  assert.deepEqual(stack.undated, [items[4]]);
  const next = todoStack(
    items,
    datesForWeek(new Date("2027-01-04T12:00")),
    today,
  );
  assert.deepEqual(next.overdue, []);
  assert.deepEqual(next.undated, []);
  assert.deepEqual(next.days[0].rows, [items[7]]);
});

test("bets start on schedule, respect pauses and weekly cadence, and never duplicate saved days", () => {
  const daily = item("d", "bets", week[1], { repeat: "Daily" });
  const weekly = item("w", "bets", "2026-12-25", { repeat: "Weekly" });
  const completed = item("d_" + today, "tasks", today, {
    done: true,
    source: "d",
  });
  const stack = todoStack(
    [daily, weekly, completed, item("paused", "bets", week[0], { done: true })],
    week,
    today,
  );
  assert.deepEqual(
    stack.days.map((d) => d.rows.map((i) => i.id)),
    [[], ["d"], ["d"], [completed.id], ["d", "w"], ["d"], ["d"]],
  );
  assert.equal(stack.days[3].rows[0].done, true);
  assert.equal(stack.days[4].rows[0].done, false);
});

test("checking a future bet persists just that day across reads and schedule changes", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "continuum-stack-"));
  process.env.CONTINUUM_DATA = dir;
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { change, snapshot } = await import("../lib/store.mjs");
  const bet = change("save", { kind: "bets", title: "Write", date: day() });
  const date = day(2);
  const nextWeek = datesForWeek(new Date(date + "T12:00"));
  const rows = () =>
    todoStack(snapshot().items, nextWeek, day()).days.find(
      (d) => d.date === date,
    ).rows;
  assert.deepEqual(rows(), [bet]);
  assert.equal(snapshot().items.length, 2);
  assert.throws(() => change("completeBet", { id: bet.id, date: day(-1) }));
  for (let i = 0; i < 2; i++) change("completeBet", { id: bet.id, date });
  assert.equal(rows().length, 1);
  assert.equal(rows()[0].done, true);
  assert.equal(snapshot().items.length, 3);
  assert.equal(
    snapshot().items.find((i) => i.source && i.date === day()).done,
    false,
  );
  change("save", { id: rows()[0].id, done: false });
  assert.equal(rows()[0].done, false);
  change("save", { id: bet.id, repeat: "Weekly" });
  assert.equal(rows().length, 0);
  assert.throws(() => change("completeBet", { id: bet.id, date }));
  change("save", { id: bet.id, done: true });
  assert.equal(snapshot().items.length, 1);
});

test("expected date ranges span matching days and hideBets filters out bets", () => {
  const week = datesForWeek(new Date("2026-12-16T12:00"));
  const today = "2026-12-18";
  const items = [
    {
      id: "proj",
      kind: "projects",
      title: "Build calendar",
      date: "2026-12-16",
      endDate: "2026-12-18",
      done: false,
      priority: "Normal",
    },
    {
      id: "old-range",
      kind: "school",
      title: "Past range",
      date: "2026-12-01",
      endDate: "2026-12-05",
      done: false,
      priority: "Normal",
    },
    {
      id: "bet",
      kind: "bets",
      title: "Daily practice",
      date: "2026-12-14",
      done: false,
      priority: "Normal",
    },
    {
      id: "bet-task",
      kind: "tasks",
      title: "Daily practice",
      date: "2026-12-18",
      source: "bet",
      done: false,
      priority: "Normal",
    },
  ];
  const withBets = todoStack(items, week, today);
  assert.deepEqual(
    withBets.days.map((d) => d.rows.map((i) => i.id)),
    [
      ["bet"],
      ["bet"],
      ["proj", "bet"],
      ["proj", "bet"],
      ["proj", "bet", "bet-task"],
      ["bet"],
      ["bet"],
    ],
  );
  assert.deepEqual(
    withBets.overdue.map((i) => i.id),
    ["old-range"],
  );

  const withoutBets = todoStack(items, week, today, { hideBets: true });
  assert.deepEqual(
    withoutBets.days.map((d) => d.rows.map((i) => i.id)),
    [[], [], ["proj"], ["proj"], ["proj"], [], []],
  );
});
