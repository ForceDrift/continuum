import { academicDetails } from "./academics.mjs";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { day, modules, stages } from "./model.mjs";
import { feedURL, parseCalendar } from "./calendar.mjs";
const dir = process.env.CONTINUUM_DATA || ".data";
mkdirSync(dir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(dir + "/continuum.sqlite");
db.exec(
  "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,body TEXT); CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT)",
);
const get = (k) =>
  JSON.parse(
    db.prepare("SELECT v FROM settings WHERE k=?").get(k)?.v ?? "null",
  );
const set = (k, v) =>
  db
    .prepare("INSERT OR REPLACE INTO settings VALUES (?,?)")
    .run(k, JSON.stringify(v));
const all = () =>
  db
    .prepare("SELECT body FROM items ORDER BY rowid DESC")
    .all()
    .map((r) => JSON.parse(r.body));
const put = (item) => {
  db.prepare(
    "INSERT INTO items VALUES (?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body",
  ).run(item.id, JSON.stringify(item));
  return item;
};
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
function make(kind, title, date = "", tag = "", priority = "Normal") {
  return {
    id: randomUUID(),
    kind,
    title,
    date,
    tag,
    priority,
    notes: "",
    done: false,
    checks: [],
    repeat: kind === "bets" ? "Daily" : "Never",
    history: [],
  };
}
function generate() {
  const today = day();
  for (const source of all()) {
    if (source.kind !== "bets" || source.done || source.date > today) continue;
    if (
      source.repeat === "Weekly" &&
      source.date &&
      new Date(source.date + "T12:00").getDay() !== new Date().getDay()
    )
      continue;
    const task = {
      ...make("tasks", source.title, today, "Asymmetric Bets"),
      id: source.id + "_" + today,
      source: source.id,
    };
    db.prepare("INSERT OR IGNORE INTO items VALUES (?,?)").run(
      task.id,
      JSON.stringify(task),
    );
  }
}
export function tick() {
  transaction(generate);
}
// Keep the planned cadence with the connection. No calendar timer is registered.
const pausedSchedule = { frequency: "daily", enabled: false };
if (get("feed") && !get("courseSchedule"))
  set("courseSchedule", pausedSchedule);
export function snapshot() {
  tick();
  return {
    items: all(),
    prefs: get("prefs") || {},
    connected: !!get("feed"),
    courseSchedule: get("courseSchedule"),
    sync: get("sync"),
    lastRun: get("lastRun"),
  };
}
export function academicSnapshot(items) {
  const syllabi = get("syllabi") || [];
  return {
    syllabi: syllabi.map(({ course }) => course),
    details: Object.fromEntries(
      items
        .filter((i) => i.kind === "school")
        .map((i) => [i.id, academicDetails(i, syllabi)]),
    ),
  };
}
export function change(action, data = {}) {
  return transaction(() => {
    if (action === "syllabus" || action === "removeSyllabus") {
      const course = data.course.trim();
      if (!course || course.length > 140) throw Error("Invalid course");
      const list = (get("syllabi") || []).filter(
        (s) => s.course.toLowerCase() !== course.toLowerCase(),
      );
      if (action === "syllabus") {
        const text = data.text.trim();
        if (!text || text.length > 500000) throw Error("Invalid syllabus");
        list.push({ course, text });
      }
      return set("syllabi", list);
    }
    if (action === "prefs") return set("prefs", data);
    if (action === "samples") {
      for (const i of all())
        if (i.sample) db.prepare("DELETE FROM items WHERE id=?").run(i.id);
      return;
    }
    if (action === "feed") {
      set("feed", data.url ? feedURL(data.url) : null);
      set("sync", null);
      set("courseSchedule", data.url ? pausedSchedule : null);
      return;
    }
    const old = data.id ? all().find((i) => i.id === data.id) : null;
    if (data.id && !old) throw Error("Item missing");
    if (action === "delete" && old) {
      for (const i of all())
        if (i.id === old.id || i.source === old.id)
          db.prepare("DELETE FROM items WHERE id=?").run(i.id);
      return;
    }
    if (action !== "save") throw Error("Unknown action");
    const item = old || make(data.kind, "");
    for (const key of ["title", "tag", "date", "priority", "notes", "repeat"])
      if (typeof data[key] === "string") item[key] = data[key].trim();
    if (
      !Object.hasOwn(modules, item.kind) ||
      !item.title ||
      item.title.length > 500 ||
      (item.date && !/^\d{4}-\d\d-\d\d$/.test(item.date)) ||
      !["Never", "Daily", "Weekly"].includes(item.repeat) ||
      !["Normal", "High", "Low"].includes(item.priority)
    )
      throw Error("Invalid item");
    if (item.kind === "school") {
      for (const key of [
        "weight",
        "rubric",
        "location",
        "assignmentURL",
        "tips",
      ])
        if (typeof data[key] === "string") item[key] = data[key].trim();
      if (item.assignmentURL && !/^https:\/\//i.test(item.assignmentURL))
        throw Error("Invalid assignment URL");
    }
    if (data.stage && stages[item.kind].includes(data.stage))
      item.stage = data.stage;
    if (Array.isArray(data.checks))
      item.checks = data.checks.map((c) => ({
        text: String(c.text),
        done: !!c.done,
      }));
    if (typeof data.done === "boolean") item.done = data.done;
    if (item.kind === "tasks" && item.done && item.repeat !== "Never") {
      item.history.push(day());
      item.done = false;
      item.date = day(
        item.repeat === "Daily" ? 1 : 7,
        (item.date > day() ? item.date : day()) + "T12:00",
      );
      item.checks.forEach((c) => (c.done = false));
    }
    if (item.kind === "bets") {
      if (item.repeat === "Never") item.repeat = "Daily";
      for (const task of all())
        if (task.source === item.id && !task.done && task.date === day()) {
          if (item.done || item.date > day())
            db.prepare("DELETE FROM items WHERE id=?").run(task.id);
          else put({ ...task, title: item.title });
        }
    }
    delete item.sample;
    return put(item);
  });
}
export function mergeEvents(events) {
  transaction(() => {
    const existing = new Map(
      all()
        .filter((i) => i.feed)
        .map((i) => [i.id, i]),
    );
    for (const { uid, ...fields } of events) {
      const id = "ics-" + createHash("sha256").update(uid).digest("hex");
      put({
        ...(existing.get(id) || make("school", "", fields.date, "CourseLink")),
        ...fields,
        feed: true,
        id,
      });
      existing.delete(id);
    }
    for (const i of existing.values())
      if (!i.done && i.date >= day())
        db.prepare("DELETE FROM items WHERE id=?").run(i.id);
  });
}
export async function runJobs() {
  tick();
  set("lastRun", Date.now());
  const url = get("feed");
  if (!url) return;
  try {
    const r = await fetch(feedURL(url), {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (!r.ok) throw Error();
    const events = parseCalendar(await r.text());
    if (get("feed") !== url) return;
    mergeEvents(events);
    set("sync", { time: Date.now(), count: events.length });
  } catch {
    if (get("feed") === url) set("sync", { time: Date.now(), error: true });
  }
}
