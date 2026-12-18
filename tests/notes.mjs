import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
const dir = mkdtempSync(join(tmpdir(), "continuum-notes-"));
process.env.CONTINUUM_DATA = dir;
const { change, snapshot } = await import("../lib/store.mjs");
const { saveNoteAttachment, resolveNoteAsset, listNoteAttachments } =
  await import("../lib/note-files.mjs");
const {
  parseWikiLinks,
  resolveNoteTarget,
  extractBacklinks,
  extractMarkdownHeadings,
  toggleTaskAtLine,
  matchesSearchTerms,
  findMatchSnippet,
} = await import("../lib/note-links.mjs");
const { createVimState, handleVimKey } = await import("../lib/vim.mjs");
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

test("wiki-links, aliases, headings, backlinks, task toggles, and search work across notes", () => {
  const target = change("save", {
    kind: "projects",
    title: "Graph Engine",
    notes:
      "# Overview\n\n## Architecture\n\n- [ ] Index notes\n- [x] Render math\n",
  });
  const source = change("save", {
    kind: "research",
    title: "Literature Review",
    notes: [
      "See [[graph engine#Architecture|Engine Architecture]] for details.",
      "Also compare [Markdown ref](" +
        encodeURIComponent(target.noteFile) +
        ").",
      "`[[Ignored Inline Code]]`",
      "```md",
      "[[Ignored Fenced Link]]",
      "```",
    ].join("\n"),
  });
  const items = snapshot().items;
  const links = parseWikiLinks(source.notes);
  assert.equal(links.length, 1);
  assert.equal(links[0].target, "graph engine");
  assert.equal(links[0].heading, "Architecture");
  assert.equal(links[0].display, "Engine Architecture");

  const resolved = resolveNoteTarget(links[0].target, items);
  assert.equal(resolved.status, "resolved");
  assert.equal(resolved.match.id, target.id);

  const backlinks = extractBacklinks(target, items);
  assert.equal(backlinks.length, 1);
  assert.equal(backlinks[0].item.id, source.id);
  assert.equal(backlinks[0].occurrences.length, 2);

  const headings = extractMarkdownHeadings(target.notes);
  assert.deepEqual(
    headings.map((h) => [h.level, h.text, h.slug]),
    [
      [1, "Overview", "overview"],
      [2, "Architecture", "architecture"],
    ],
  );

  const toggled = toggleTaskAtLine(target.notes, 5);
  assert.match(toggled, /- \[x\] Index notes/);
  assert.match(toggled, /- \[x\] Render math/);

  assert.ok(matchesSearchTerms(source, "literature architecture"));
  assert.ok(!matchesSearchTerms(source, "literature nonexistent"));
  assert.match(
    findMatchSnippet(source.notes, "architecture"),
    /Engine Architecture/,
  );
});

test("attachments save uniquely, resolve safely, block traversal, and move to trash on delete", () => {
  const note = change("save", {
    kind: "ideas",
    title: "Sketchbook",
    notes: "Initial",
  });
  const first = saveNoteAttachment(note.id, "diagram.png", Buffer.from("png1"));
  const second = saveNoteAttachment(
    note.id,
    "diagram.png",
    Buffer.from("png2"),
  );
  assert.equal(first.path, `attachments/${note.id}/diagram.png`);
  assert.equal(second.path, `attachments/${note.id}/diagram-2.png`);
  assert.equal(first.isImage, true);
  assert.equal(listNoteAttachments(note.id).length, 2);

  assert.equal(
    readFileSync(resolveNoteAsset(first.path, note.id).fullPath, "utf8"),
    "png1",
  );
  assert.equal(
    readFileSync(resolveNoteAsset("diagram.png", note.id).fullPath, "utf8"),
    "png1",
  );
  assert.equal(resolveNoteAsset("../continuum.sqlite", note.id), null);
  assert.equal(resolveNoteAsset(".trash/something.md", note.id), null);
  assert.equal(resolveNoteAsset("/etc/passwd", note.id), null);

  const outside = join(dir, "secret.txt");
  writeFileSync(outside, "top-secret");
  symlinkSync(outside, join(dir, "notes", "attachments", note.id, "leak.txt"));
  assert.equal(
    resolveNoteAsset(`attachments/${note.id}/leak.txt`, note.id),
    null,
  );

  change("delete", { id: note.id });
  assert.ok(
    existsSync(
      join(dir, "notes", ".trash", "attachments-" + note.id, "diagram.png"),
    ),
  );
});

test("vim bindings handle motions, operators, yank/paste, visual mode, and Escape", () => {
  let state = {
    text: "alpha beta\ngamma delta",
    selectionStart: 0,
    selectionEnd: 0,
    vim: createVimState(),
  };
  const press = (key, extra = {}) => {
    const res = handleVimKey({ key, ...extra, ...state });
    state = {
      text: res.text,
      selectionStart: res.selectionStart,
      selectionEnd: res.selectionEnd,
      vim: res.vim,
    };
    return res;
  };

  // Word motion and delete word
  press("w");
  assert.equal(state.selectionStart, 6);
  press("d");
  press("w");
  assert.equal(state.text, "alpha gamma delta");

  // Yank line and paste below
  press("j");
  press("y");
  press("y");
  press("p");
  assert.equal(state.text, "alpha gamma delta\nalpha gamma delta");

  // Insert mode and Escape returns to Normal mode (handled: true so dialog stays open)
  press("i");
  assert.equal(state.vim.mode, "insert");
  const esc = press("Escape");
  assert.equal(esc.handled, true);
  assert.equal(state.vim.mode, "normal");

  // Visual mode delete
  press("g");
  press("g");
  assert.equal(state.selectionStart, 0);
  press("v");
  assert.deepEqual([state.selectionStart, state.selectionEnd], [0, 1]);
  press("e");
  assert.deepEqual([state.selectionStart, state.selectionEnd], [0, 5]);
  press("d");
  assert.equal(state.text, " gamma delta\nalpha gamma delta");
  assert.equal(state.vim.mode, "normal");
});
