import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  newTab,
  workspaceRegistry,
  initialRegistry,
} from "../lib/tab-registry.mjs";
import { day, datesForWeek, hasNotebook } from "../lib/model.mjs";
import { todoStack } from "../lib/todo-stack.mjs";
import {
  matchesSearchTerms,
  resolveNoteTarget,
  extractBacklinks,
} from "../lib/note-links.mjs";

const dir = mkdtempSync(join(tmpdir(), "continuum-tabs-"));
process.env.CONTINUUM_DATA = dir;
test.after(() => rmSync(dir, { recursive: true, force: true }));
const { change, snapshot, workspaceTabs } = await import("../lib/store.mjs");
const personal = {
  id: "group-personal",
  label: "Personal",
  icon: "Heart",
  shade: "rose",
};
const types = ["tasks", "pipeline", "notebook", "tracker", "schedule"];
function settings() {
  const { prefs } = snapshot();
  const { registry, ids } = workspaceRegistry(prefs);
  return structuredClone({
    registry,
    tabs: ids,
    off: prefs.off || [],
    hidden: prefs.hidden || [],
    version: prefs.tabVersion || 0,
  });
}
const create = (kind, title, data = {}) =>
  change("save", { kind: "tab-" + kind, title, ...data });
const byId = (id) => snapshot().items.find((i) => i.id === id);
function definition(type) {
  const t = newTab("tab-" + type, personal.id, type);
  t.label = "My " + type;
  t.defaults.tag = "Personal";
  t.defaults.priority = "High";
  if (type === "tasks") t.defaults.date = "None";
  if (type === "tracker") t.defaults.repeat = "Weekly";
  if (type === "notebook") t.defaults.notes = "## Abstract\n";
  if (type === "schedule") t.defaults.dueTime = "17:30";
  return t;
}

const legacy = change("save", {
  kind: "research",
  title: "Legacy paper",
  notes: "Keep this file",
});
const prefs = {
  tabs: ["projects", "research", "unknown"],
  widgets: ["research", "tasks"],
  hidden: ["posts"],
  off: ["ideas"],
  sizes: { tasks: [6, 301] },
  views: [{ name: "Old view", kind: "research" }],
  itemOrder: { research: [legacy.id] },
};
change("prefs", prefs);
const next = settings();
next.registry.groups.push(personal);
next.registry.tabs.push(...types.map(definition));
change("tabs", next);
test("original workspace order, widgets and partial preferences survive registration", () => {
  const original = workspaceRegistry({});
  assert.deepEqual(original.ids, [
    "school",
    "tasks",
    "bets",
    "research",
    "projects",
    "ideas",
    "talks",
    "posts",
  ]);
  assert.deepEqual(original.widgets, [
    "tasks",
    "bets",
    "projects",
    "school",
    "research",
    "talks",
    "ideas",
    "posts",
  ]);
  const state = snapshot();
  for (const key of ["views", "itemOrder", "sizes", "hidden", "off"])
    assert.deepEqual(state.prefs[key], prefs[key]);
  const resolved = workspaceRegistry(state.prefs);
  assert.deepEqual(resolved.groups.find((g) => g.id === "learning").members, [
    "projects",
    "research",
  ]);
  assert.deepEqual(resolved.widgets.slice(0, 2), prefs.widgets);
  assert(resolved.widgets.includes("tab-tracker"));
  assert.equal(resolved.widgets.length, 13);
  assert.deepEqual(byId(legacy.id), legacy);
  assert.deepEqual(
    initialRegistry().groups.map((g) => g.label),
    ["Academics", "Planning", "Learning", "Creative"],
  );
});

test("custom tasks, schedules and tracker projections use type defaults and real completion state", () => {
  const task = create("tasks", "Order cables");
  assert.equal(task.priority, "High");
  assert.equal(task.date, "");
  const event = create("schedule", "Sound check");
  assert.equal(event.dueTime, "17:30");
  assert.equal(event.date, day());
  const habit = create("tracker", "Rehearse");
  assert.equal(habit.repeat, "Weekly");
  change("completeBet", { id: habit.id, date: day() });
  const week = datesForWeek();
  const stack = todoStack(snapshot().items, week, day(), { hideBets: true });
  assert(stack.undated.some((i) => i.id === task.id));
  const today = stack.days.find((g) => g.date === day()).rows;
  assert(today.find((i) => i.source === habit.id).done);
  assert(today.some((i) => i.id === event.id));
  const future = todoStack(snapshot().items, [day(1), day(7)], day());
  assert(!future.days[0].rows.some((i) => i.id === habit.id));
  assert(future.days[1].rows.some((i) => i.id === habit.id));
  change("save", { id: habit.id, done: true });
  assert(
    !todoStack(snapshot().items, [day(7)], day()).days[0].rows.some(
      (i) => i.id === habit.id,
    ),
  );
  const repeat = create("tasks", "Repeat", { date: day(), repeat: "Daily" });
  const next = change("save", { id: repeat.id, done: true });
  assert.equal(next.date, day(1));
  assert.deepEqual(next.history, [day()]);
});

test("custom Markdown files retain links, edits, tab labels and saved views across moves", () => {
  const note = create("notebook", "Rehearsal notes");
  assert(hasNotebook(note));
  const file = join(dir, "notes", note.noteFile);
  assert.equal(readFileSync(file, "utf8"), "## Abstract\n");
  writeFileSync(file, "A [[Legacy paper]] and headphones.");
  const old = snapshot().items.find((i) => i.title === "Legacy paper");
  const items = snapshot().items;
  assert.equal(resolveNoteTarget("Rehearsal notes", items).match.id, note.id);
  assert.equal(extractBacklinks(old, items).length, 1);
  const prefs = snapshot().prefs;
  change("prefs", {
    ...prefs,
    views: [
      ...prefs.views,
      { kind: note.kind, name: "My filter", q: "headphones" },
    ],
  });
  const next = settings();
  const tab = next.registry.tabs.find((t) => t.id === note.kind);
  tab.label = "Studio book";
  tab.group = "creative";
  change("tabs", next);
  assert(matchesSearchTerms(byId(note.id), "studio headphones"));
  assert.equal(byId(note.id).noteFile, note.noteFile);
  assert.equal(byId(note.id).notes, "A [[Legacy paper]] and headphones.");
  assert.equal(snapshot().prefs.views.at(-1).kind, note.kind);
  assert.throws(
    () => change("save", { id: note.id, previousNotes: "", notes: "Stale" }),
    /Note changed/,
  );
});
test("changing pipeline stages preserves names on reorder and positions on rename", () => {
  const card = create("pipeline", "Mix");
  assert.equal(card.stage, "Backlog");
  change("save", { id: card.id, stage: "In progress" });
  const next = settings();
  next.registry.tabs.find((t) => t.type === "pipeline").stages = [
    "New",
    "Recording",
    "Mixed",
  ];
  change("tabs", next);
  assert.equal(byId(card.id).stage, "Recording");
  const ordered = settings();
  ordered.registry.tabs.find((t) => t.type === "pipeline").stages.reverse();
  change("tabs", ordered);
  assert.equal(byId(card.id).stage, "Recording");
});
test("invalid changes cannot orphan items, replace built-ins, or overwrite a newer registry", () => {
  create("notebook", "Keep me");
  create("schedule", "Important event");
  for (const fn of [
    (r) => r.tabs.pop(),
    (r) => (r.tabs[0].type = "tasks"),
    (r) => (r.tabs.at(-1).group = "missing"),
    (r) => (r.tabs.at(-1).label = "research"),
    (r) => (r.tabs.find((t) => t.type === "pipeline").stages = ["one", "ONE"]),
    (r) => (r.tabs.find((t) => t.id === "tab-notebook").type = "tasks"),
    (r) => r.groups.pop(),
  ]) {
    const next = settings();
    fn(next.registry);
    assert.throws(() => change("tabs", next));
  }
  const next = settings();
  change("tabs", { ...next, reset: true, hidden: [], off: [], tabs: [] });
  assert.throws(() => change("tabs", next), /another window/);
  assert(workspaceTabs()["tab-notebook"]);
  assert.throws(
    () =>
      change("save", {
        kind: "tab-unknown",
        title: "fake",
        tabType: "notebook",
      }),
    /Invalid tab/,
  );
  assert(
    !change("save", {
      kind: "tasks",
      title: "Safe",
      tabType: "notebook",
      noteFile: "fake.md",
    }).noteFile,
  );
});

test("a saved view protects an empty tab, and layout toggles survive other preference writes", () => {
  const next = settings();
  const tab = { ...definition("tasks"), id: "tab-temp", label: "Archive" };
  next.registry.tabs.push(tab);
  next.hidden.push(tab.id);
  next.off.push(tab.id);
  change("tabs", next);
  const prefs = snapshot().prefs;
  change("prefs", {
    ...prefs,
    small: true,
    views: [...prefs.views, { kind: tab.id, name: "Archived" }],
  });
  assert(snapshot().prefs.hidden.includes(tab.id));
  assert(snapshot().prefs.off.includes(tab.id));
  const remove = settings();
  remove.registry.tabs = remove.registry.tabs.filter((t) => t.id !== tab.id);
  assert.throws(() => change("tabs", remove), /saved views/);
  change("prefs", prefs);
  change("tabs", remove);
  assert(!workspaceTabs()[tab.id]);
  assert(!snapshot().prefs.off.includes(tab.id));
  assert.throws(() => change("prefs", prefs), /another window/);
});

test("assistant resolves custom tab types without sending default notes", async (t) => {
  const { assist } = await import("../lib/assistant.mjs");
  change("agent", {
    provider: "OpenAI",
    model: "test",
    key: "test-agent-secret",
  });
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    const input = JSON.parse(JSON.parse(opts.body).messages.at(-1).content);
    const tab = input.tabs.find((t) => t.id === "tab-notebook");
    assert.equal(tab.type, "notebook");
    assert(!("defaults" in tab));
    const content = JSON.stringify({
      action: "create",
      entries: [{ kind: tab.id, title: "Verse" }],
    });
    return Response.json({ choices: [{ message: { content } }] });
  });
  const result = await assist({
    requestId: crypto.randomUUID(),
    message: "Create a note named Verse",
    scope: "tab-notebook",
  });
  const note = byId(result.ids[0]);
  assert.equal(note.kind, "tab-notebook");
  assert.equal(note.notes, "## Abstract\n");
});
