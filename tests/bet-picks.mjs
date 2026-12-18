import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  betDetails,
  parsePicks,
  pickFor,
  pickPresets,
} from "../lib/bet-picks.mjs";
import { day, datesForWeek } from "../lib/model.mjs";
import { todoStack } from "../lib/todo-stack.mjs";

const dir = mkdtempSync(join(tmpdir(), "continuum-picks-"));
process.env.CONTINUUM_DATA = dir;
const { change, snapshot } = await import("../lib/store.mjs");
test.after(() => rmSync(dir, { recursive: true, force: true }));

test("presets rotate through each link once, including across DST and weekly intervals", () => {
  for (const preset of pickPresets) {
    const entries = parsePicks(preset.list);
    assert(entries.every((p) => p.url?.startsWith("https://")));
    for (const interval of [1, 7]) {
      const bet = {
        id: "test",
        title: preset.name,
        pickList: preset.list,
        repeat: interval === 7 ? "Weekly" : "Daily",
      };
      const picks = entries.map((_, i) =>
        pickFor(bet, day(i * interval, "2026-03-05T12:00")),
      );
      assert.equal(new Set(picks.map((p) => p.url)).size, entries.length);
      assert.deepEqual(pickFor(bet, "2026-03-05"), picks[0]);
      assert.deepEqual(
        pickFor(bet, day(entries.length * interval, "2026-03-05T12:00")),
        picks[0],
      );
    }
  }
});

test("LeetCode VC assigns a past weekly or biweekly contest each day", () => {
  const preset = pickPresets.find((p) => p.name === "LeetCode VC");
  const entries = parsePicks(preset.list);
  assert.equal(entries.length, 300);
  assert(entries.some((p) => p.label.startsWith("Weekly Contest ")));
  assert(entries.some((p) => p.label.startsWith("Biweekly Contest ")));
  for (const { label, url } of entries) {
    assert.match(label, /^(Weekly|Biweekly) Contest \d+$/);
    assert.equal(
      url,
      `https://leetcode.com/contest/${label.toLowerCase().replaceAll(" ", "-")}/`,
    );
  }
  const bet = change("save", {
    kind: "bets",
    title: preset.name,
    date: day(),
    pickList: preset.list,
  });
  assert.equal(bet.repeat, "Daily");
  const today = () => snapshot().items.find((i) => i.source === bet.id);
  const task = today();
  assert.equal(task.title, "LeetCode VC · " + task.pick.label);
  assert.deepEqual(task.pick, pickFor(bet, day()));
  assert.deepEqual(today(), task);
  assert.notEqual(pickFor(bet, day(1)).url, task.pick.url);
  change("delete", { id: bet.id });
});

test("projected bets agree with the generated to-do and a completed day keeps its original pick", () => {
  const bet = change("save", {
    kind: "bets",
    title: "Practice",
    date: day(),
    pickList: pickPresets[0].list,
  });
  const tasks = () => snapshot().items.filter((i) => i.source === bet.id);
  const first = tasks()[0];
  assert.deepEqual(first.pick, pickFor(bet, day()));
  assert.equal(first.title, betDetails(bet, day()).title);
  assert.deepEqual(tasks(), [first]);
  const date = day(2);
  const stack = todoStack(
    snapshot().items,
    datesForWeek(new Date(date + "T12:00")),
    day(),
  );
  const preview = stack.days
    .find((g) => g.date === date)
    .rows.find((i) => i.id === bet.id);
  const { title, pick } = betDetails(preview, date);
  const checked = change("completeBet", { id: bet.id, date });
  assert.equal(checked.title, title);
  assert.deepEqual(checked.pick, pick);
  change("save", { id: bet.id, pickList: pickPresets[1].list });
  assert.deepEqual(
    tasks().find((i) => i.done),
    checked,
  );
  assert.notEqual(tasks().find((i) => !i.done).pick.url, first.pick.url);
  change("save", { id: bet.id, done: true });
  assert.deepEqual(tasks(), [checked]);
  change("save", { id: bet.id, done: false, pickList: null });
  const plain = tasks().find((i) => !i.done);
  assert.equal(plain.title, "Practice");
  assert.equal(plain.pick, undefined);
  change("delete", { id: bet.id });
  assert.equal(tasks().length, 0);
});

test("custom choices work with or without links, and plain bets remain unchanged", () => {
  const choices = parsePicks(
    " Read a paper \n\n Sketch https://example.com/\nRead a paper",
  );
  assert.equal(choices.length, 2);
  assert.equal(choices[0].url, undefined);
  assert.equal(choices[1].label, "Sketch");
  assert.equal(choices[1].url, "https://example.com/");
  assert.deepEqual(betDetails({ title: "Walk" }, day()), { title: "Walk" });
  for (const pickList of [
    "",
    "Only one\nOnly one",
    "One\nTwo https://",
    "One\nTwo https://user:secret@example.com",
  ]) {
    assert.throws(() =>
      change("save", { kind: "bets", title: "Bad list", pickList }),
    );
  }
  assert.deepEqual(snapshot().items, []);
});
