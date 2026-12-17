import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
} from "node:fs";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
const dir = mkdtempSync(join(tmpdir(), "continuum-notes-"));
process.env.CONTINUUM_DATA = dir;
const { change, snapshot } = await import("../lib/store.mjs");
test.after(() => rmSync(dir, { recursive: true, force: true }));
const get = (id) => snapshot().items.find((item) => item.id === id);
const file = (item) => join(dir, "notes", item.noteFile);

test("notebooks write unique local Markdown files and preserve indentation and trailing spaces", () => {
  const text = "    code block\n\nA line  \nnext line\n";
  const paths = new Set();
  for (const kind of ["research", "ideas", "projects", "talks"]) {
    const item = change("save", {
      kind,
      title: "../../Paper: 1",
      notes: text,
      noteFile: "../ignored",
    });
    assert.equal(basename(item.noteFile), item.noteFile);
    assert.match(item.noteFile, /\.md$/);
    assert.equal(readFileSync(file(item), "utf8"), text);
    paths.add(item.noteFile);
    assert.equal(get(item.id).notes, text);
  }
  assert.equal(paths.size, 4);
  for (const kind of ["school", "tasks", "bets"])
    assert.equal(
      change("save", { kind, title: "Work", notes: "Details" }).noteFile,
      undefined,
    );
});

test("external edits survive details changes, stale autosaves and conflict retries", () => {
  const item = change("save", {
    kind: "research",
    title: "Paper",
    notes: "Initial",
  });
  const id = item.id;
  writeFileSync(file(item), "External changes");
  assert.equal(get(id).notes, "External changes");
  change("save", { id, title: "Paper notes", stage: "Analyzing", done: true });
  assert.throws(
    () =>
      change("save", { id, previousNotes: "Initial", notes: "Stale changes" }),
    /Note changed/,
  );
  assert.equal(readFileSync(file(item), "utf8"), "External changes");
  for (let i = 0; i < 2; i++)
    change("save", {
      id,
      previousNotes: "External changes",
      notes: "## Fresh\n",
    });
  assert.equal(get(id).notes, "## Fresh\n");
  assert.equal(get(id).title, "Paper notes");
  assert.equal(get(id).done, true);
  assert.equal(get(id).stage, "Analyzing");
  change("delete", { id });
  assert(!get(id));
  assert(!existsSync(file(item)));
  assert.equal(
    readFileSync(join(dir, "notes", ".trash", item.noteFile), "utf8"),
    "## Fresh\n",
  );
});

test("older SQLite items can open without losing existing notes or checklist data", () => {
  const db = new DatabaseSync(join(dir, "continuum.sqlite"));
  const legacy = {
    id: "old-test",
    kind: "projects",
    title: "Experiment",
    priority: "Normal",
    notes: "Research",
    date: "",
    repeat: "Never",
    checks: [{ text: "Review", done: false }],
  };
  db.prepare("INSERT INTO items VALUES (?,?)").run(
    legacy.id,
    JSON.stringify(legacy),
  );
  db.close();
  assert.equal(get(legacy.id).notes, "Research");
  const opened = change("save", {
    id: legacy.id,
    notes: "Research",
    previousNotes: "Research",
  });
  assert.equal(readFileSync(file(opened), "utf8"), "Research");
  assert.deepEqual(get(legacy.id).checks, legacy.checks);
});
