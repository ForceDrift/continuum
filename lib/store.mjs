import { campusClock } from "./academic-dates.mjs";
import { backgroundEnabled, setBackground } from "./background.mjs";
import { agentStatus, readAgent, saveAgent, hash } from "./course-agent.mjs";
import { gather, setup, withCourseAPI, needsLogin } from "./brightside.mjs";
import {
  manualSchedule,
  effectiveSections,
  labEvents,
} from "./lab-schedule.mjs";
import { sectionFor } from "./course-outlines.mjs";
import { academicDetails, courseCode, courseTerm } from "./academics.mjs";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { betDetails, parsePicks } from "./bet-picks.mjs";
import { betOccursOn, occurrenceId } from "./todo-stack.mjs";
import { readNote, writeNote, removeNote } from "./note-files.mjs";
import { day, hasNotebook, isTracker, entryDefaults } from "./model.mjs";
import { builtin, workspaceRegistry } from "./tab-registry.mjs";
import { tabSettings, TabError } from "./tab-settings.mjs";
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
function betTask(source, date) {
  return {
    ...make("tasks", source.title, date, "Asymmetric Bets", source.priority),
    ...betDetails(source, date),
    id: occurrenceId(source, date),
    source: source.id,
    sourceKind: source.kind,
  };
}
function generate() {
  const today = day();
  for (const source of all()) {
    if (!betOccursOn(source, today)) continue;
    const task = betTask(source, today);
    db.prepare("INSERT OR IGNORE INTO items VALUES (?,?)").run(
      task.id,
      JSON.stringify(task),
    );
  }
}
export function tick() {
  transaction(generate);
}
const connected = () => !!(get("feed") || get("bright"));
function active() {
  const job = get("courseJob");
  if (!job || job.expires <= Date.now()) return false;
  if (job.pid && job.pid !== process.pid) {
    try {
      process.kill(job.pid, 0);
    } catch (error) {
      if (error.code === "ESRCH") return false;
    }
  }
  return true;
}
export function workspaceTabs() {
  return workspaceRegistry(get("prefs") || {}).definitions;
}
export function snapshot() {
  tick();
  const prefs = get("prefs") || {};
  const definitions = workspaceRegistry(prefs).definitions;
  const syncing = active();
  const job = syncing ? get("courseJob") : null;
  return {
    items: all()
      .map(readNote)
      .map((item) => {
        const tab = definitions[item.kind];
        if (
          tab &&
          (!builtin[item.kind] || tab.label !== builtin[item.kind].label)
        )
          item.tabLabel = tab.label;
        if (item.sourceKind && item.sourceKind !== "bets")
          item.tag = definitions[item.sourceKind]?.label || item.tag;
        return item;
      }),
    prefs,
    connected: connected(),
    bright: !!get("bright"),
    pagesEnabled: !!get("pagesEnabled"),
    scanningPages: job?.mode === "pages" && !job.pagesRead,
    analyzingPages: !!job?.pagesRead,
    timetable: effectiveSections(
      get("timetable") || [],
      get("manualLabs") || [],
    ),
    agent: agentStatus(),
    syncing,
    background: backgroundEnabled(),
    canSchedule: process.platform === "darwin",
    calendarOnly: process.platform === "win32",
    courseSchedule: connected()
      ? {
          frequency: "daily",
          enabled: true,
          ...(get("bright") ? { pollMinutes: 5 } : {}),
        }
      : null,
    sync: get("sync"),
    lastRun: get("lastRun"),
  };
}
// Deliberately exclude workspace notes, profile paths, provider settings and raw source text.
export function courseSnapshot() {
  const sync = get("sync");
  const online = !!get("bright");
  return {
    connected: online,
    syncing: active(),
    lastImport: online
      ? sync?.importedAt || (!sync?.error ? sync?.time : null)
      : null,
    lastReview: online ? sync?.reviewedAt : null,
    needsLogin: online && !!sync?.needsLogin,
    warning: online ? sync?.message || sync?.warning : undefined,
    courses: online ? sync?.courses || [] : [],
    timetable: online
      ? effectiveSections(get("timetable") || [], get("manualLabs") || [])
      : [],
    events: online
      ? all()
          .filter((i) => i.brightSource)
          .map(
            ({
              id,
              tag,
              title,
              date,
              dueTime,
              section,
              location,
              done,
              weight,
              inferred,
              scheduledLab,
            }) => ({
              id,
              course: tag,
              title,
              date,
              dueTime,
              section,
              location,
              done,
              weight,
              inferred,
              scheduledLab,
            }),
          )
      : [],
  };
}
export function academicSnapshot(items) {
  return {
    details: Object.fromEntries(
      items
        .filter((i) => i.kind === "school")
        .map((i) => [i.id, academicDetails(i)]),
    ),
  };
}
export function change(action, data = {}) {
  return transaction(() => {
    if (action === "background") {
      if (!connected() || active()) throw Error("CourseLink unavailable");
      setBackground(data.enabled);
      return;
    }
    if (action === "prefs") {
      const current = get("prefs") || {};
      const { registry, tabVersion } = current;
      if (tabVersion && data.tabVersion !== tabVersion)
        throw new TabError(
          "Your tabs changed in another window. Refresh and try again.",
        );
      return set("prefs", { ...data, registry, tabVersion });
    }
    if (action === "tabs") {
      const before = get("prefs") || {};
      const items = all();
      const prefs = tabSettings(before, data, items);
      const previous = workspaceRegistry(before).definitions;
      const next = workspaceRegistry(prefs).definitions;
      // Keep a stage by name when reordered, or by position when renamed.
      for (const item of items) {
        const t = next[item.kind];
        if (!t || !item.stage || t.stages.includes(item.stage)) continue;
        const index = previous[item.kind]?.stages.indexOf(item.stage);
        if (index >= 0) put({ ...item, stage: t.stages[index] || t.stages[0] });
      }
      return set("prefs", prefs);
    }
    if (action === "samples") {
      for (const i of all())
        if (i.sample) db.prepare("DELETE FROM items WHERE id=?").run(i.id);
      return;
    }
    if (action === "agent" || action === "removeAgent") {
      saveAgent(action === "agent" ? data : null);
      if (action === "removeAgent") {
        set("agentCache", null);
        set("outlineReview", null);
      }
      set("revision", randomUUID());
      return;
    }
    if (action === "stopPages" || action === "feed") {
      set("pagesEnabled", false);
      set("timetable", null);
      set("outlineReview", null);
      set("agentCache", null);
      set("revision", randomUUID());
      if (action === "stopPages") return;
    }
    if (action === "feed") {
      if (!data.url && backgroundEnabled()) setBackground(false);
      set("manualLabs", null);
      set("checkedDay", null);
      set("retryAt", null);
      set("bright", false);
      set("feed", data.url ? feedURL(data.url) : null);
      set("sync", null);

      return;
    }
    if (action === "labSchedule") {
      const sync = get("sync");
      if (
        !get("bright") ||
        active() ||
        !sync?.courses?.some((c) => c.name === data.name)
      )
        throw Error("Unknown course");
      const manual = (get("manualLabs") || []).filter(
        (m) =>
          m.course !== courseCode(data.name) ||
          m.term !== courseTerm(data.name),
      );
      if (!data.remove) manual.push(manualSchedule(data));
      const section = sectionFor(
        data.name,
        effectiveSections(get("timetable") || [], manual),
      );
      const rules = (get("outlineReview")?.labRules || []).filter(
        (r) => r.tag === data.name,
      );
      const labs = labEvents(data.name, section, rules, new Set());
      mergeBrightside(labs, false, new Set([data.name]));
      set("manualLabs", manual);
      const course = sync.courses.find((c) => c.name === data.name);
      course.section = section?.section;
      const imported = all().filter((i) => i.brightSource);
      course.count = imported.filter((i) => i.tag === data.name).length;
      set("sync", { ...sync, count: imported.length });
      return;
    }
    const saved = data.id ? all().find((i) => i.id === data.id) : null;
    const old = saved ? readNote(saved) : null;
    if (data.id && !old) throw Error("Item missing");
    if (action === "completeBet") {
      const date = data.date;
      if (
        !old ||
        typeof date !== "string" ||
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        day(0, date + "T12:00") !== date ||
        !betOccursOn(old, date)
      )
        throw Error("Invalid bet occurrence");
      const task = betTask(old, date);
      const existing = all().find((i) => i.id === task.id);
      return put({ ...(existing || task), done: true });
    }
    if (action === "delete" && old) {
      removeNote(old);
      for (const i of all())
        if (i.id === old.id || i.source === old.id)
          db.prepare("DELETE FROM items WHERE id=?").run(i.id);
      return;
    }
    if (action !== "save") throw Error("Unknown action");
    return saveItem(data, old);
  });
}

// Keep created IDs and the retry receipt in one SQLite transaction. Never persist chat text.
export function assistantReceipt(requestId) {
  return get("assistant:" + requestId);
}
export function createEntries(requestId, entries) {
  const files = [];
  try {
    return transaction(() => {
      const receipt = assistantReceipt(requestId);
      if (receipt) return receipt;
      const ids = entries.map((entry) => {
        const item = saveItem(entry, null, files);
        return item.id;
      });
      set("assistant:" + requestId, ids);
      return ids;
    });
  } catch (error) {
    for (const item of files) removeNote(item);
    throw error;
  }
}

function saveItem(data, old, files = undefined) {
  const kind = old?.kind || data.kind;
  const definitions = workspaceTabs();
  if (typeof kind !== "string" || !Object.hasOwn(definitions, kind))
    throw Error("Invalid tab");
  const tab = definitions[kind];
  const item = old || make(kind, "");
  if (!old) {
    const defaults = entryDefaults(tab);
    if (!builtin[kind]) item.tabType = tab.type;
    else {
      // Direct API callers historically create undated entries unless a date is supplied.
      if (tab.defaults.date === builtin[kind].defaults.date) defaults.date = "";
      delete defaults.stage;
    }
    Object.assign(item, defaults);
  }
  const notebook = hasNotebook(item);
  if (
    notebook &&
    typeof data.previousNotes === "string" &&
    item.notes !== data.previousNotes &&
    item.notes !== data.notes
  ) {
    const conflict = Error("Note changed");
    conflict.currentNotes = item.notes;
    throw conflict;
  }
  const previousNotes = item.notes;
  if (typeof data.notes === "string")
    item.notes = notebook ? data.notes : data.notes.trim();
  for (const key of ["title", "tag", "date", "endDate", "priority", "repeat"])
    if (typeof data[key] === "string") item[key] = data[key].trim();
  if (
    !item.title ||
    item.title.length > 500 ||
    (item.date && !/^\d{4}-\d\d-\d\d$/.test(item.date)) ||
    (item.endDate && !/^\d{4}-\d\d-\d\d$/.test(item.endDate)) ||
    !["Never", "Daily", "Weekly"].includes(item.repeat) ||
    !["Normal", "High", "Low"].includes(item.priority)
  )
    throw Error("Invalid item");
  if (item.endDate && (!item.date || item.endDate <= item.date))
    item.endDate = "";
  if (tab.type === "schedule") {
    if (typeof data.dueTime === "string") {
      if (data.dueTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.dueTime))
        throw Error("Invalid time");
      item.dueTime = data.dueTime;
    }
    for (const key of ["weight", "rubric", "location", "assignmentURL", "tips"])
      if (typeof data[key] === "string") item[key] = data[key].trim();
    if (item.assignmentURL && !/^https:\/\//i.test(item.assignmentURL))
      throw Error("Invalid assignment URL");
  }
  if (data.stage && tab.stages.includes(data.stage)) item.stage = data.stage;
  if (Array.isArray(data.checks))
    item.checks = data.checks.map((c) => ({
      text: String(c.text),
      done: !!c.done,
    }));
  if (typeof data.done === "boolean") item.done = data.done;
  if (tab.type === "tasks" && item.done && item.repeat !== "Never") {
    item.history.push(day());
    item.done = false;
    item.date = day(
      item.repeat === "Daily" ? 1 : 7,
      (item.date > day() ? item.date : day()) + "T12:00",
    );
    item.checks.forEach((c) => (c.done = false));
  }
  if (isTracker(item)) {
    if (item.repeat === "Never") item.repeat = "Daily";
    if (data.pickList === null) delete item.pickList;
    else if (data.pickList !== undefined) {
      parsePicks(data.pickList);
      item.pickList = data.pickList;
    }
    if (item.pickList && item.title.length > 295)
      throw Error("Bet title too long");
    for (const task of all())
      if (task.source === item.id && !task.done && task.date >= day()) {
        if (!betOccursOn(item, task.date))
          db.prepare("DELETE FROM items WHERE id=?").run(task.id);
        else
          put({
            ...task,
            pick: undefined,
            ...betDetails(item, task.date),
            priority: item.priority,
          });
      }
  }
  delete item.sample;
  if (notebook && (!item.noteFile || previousNotes !== item.notes)) {
    writeNote(item);
    files?.push(item);
  }
  return put(item);
}
export function mergeEvents(events) {
  transaction(() => {
    const existing = new Map(
      all()
        .filter((i) => i.feed && !i.brightSource)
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
      if (!i.done && i.date >= campusClock().date)
        db.prepare("DELETE FROM items WHERE id=?").run(i.id);
  });
}
async function syncFeed() {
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

// The Next route and local scheduler can run in different module instances.
// The 6 AM run covers the previous scheduled day until today's 6 AM.
function scheduledDay() {
  return day(new Date().getHours() < 6 ? -1 : 0);
}
function claim(mode) {
  return transaction(() => {
    if (
      active() ||
      (mode === "daily" &&
        (!connected() ||
          get("checkedDay") === scheduledDay() ||
          get("retryAt") > Date.now()))
    )
      return;
    const id = randomUUID();
    set("courseJob", {
      id,
      mode,
      pid: process.pid,
      expires: Date.now() + 3600000,
    });
    return id;
  });
}
const importedFields = [
  "weight",
  "rubric",
  "location",
  "tips",
  "tag",
  "title",
  "date",
  "dueTime",
  "notes",
];
export function mergeBrightside(events, complete, labCourses = new Set()) {
  const old = all().filter((i) => i.brightSource);
  const byId = new Map(old.map((i) => [i.id, i]));
  const reviewed = new Set(
    complete
      ? get("outlineReview")
          ?.courses?.filter((c) => c.outline)
          .map((c) => c.name)
      : [],
  );
  const seen = new Set();
  for (const { uid, ...data } of events) {
    const id = "bright-" + hash(uid);
    const prev = byId.get(id);
    const row = {
      ...(prev || make("school", data.title)),
      ...data,
      id,
      feed: true,
    };
    row.enriched = !!data.enriched;
    row.scheduledLab = !!data.scheduledLab;
    row.meeting = !!data.meeting;
    row.inferred = !!data.inferred;
    for (const field of importedFields) {
      if (prev?.imported && prev[field] !== prev.imported[field])
        row[field] = prev[field];
    }
    row.imported = Object.fromEntries(importedFields.map((k) => [k, data[k]]));
    if (JSON.stringify(row) !== JSON.stringify(prev)) put(row);
    seen.add(id);
  }
  for (const item of old) {
    if (
      !seen.has(item.id) &&
      !item.done &&
      item.date >= campusClock().date &&
      !item.checks.length &&
      (item.scheduledLab || item.meeting
        ? labCourses.has(item.tag)
        : complete && (!item.inferred || reviewed.has(item.tag))) &&
      !importedFields.some((k) => item[k] !== item.imported?.[k])
    )
      db.prepare("DELETE FROM items WHERE id=?").run(item.id);
  }
}
export async function runJobs(
  mode = "run",
  bridge = withCourseAPI,
  initialize = setup,
) {
  if (mode === "pages" && !get("bright")) return;
  if (mode === "scheduled") {
    mode =
      get("checkedDay") !== scheduledDay() && !(get("retryAt") > Date.now())
        ? "daily"
        : "poll";
    if (mode === "poll" && Date.now() - (get("lastRun") || 0) < 240000) return;
  }
  const poll = mode === "poll";
  if (poll && !get("bright")) return;
  const id = claim(mode);
  if (!id) return;
  const revision = get("revision");
  const valid = () =>
    get("courseJob")?.id === id && get("revision") === revision;
  try {
    tick();
    set("lastRun", Date.now());
    if (mode === "connect") {
      await initialize();
      if (!valid()) return;
      set("bright", true);
      set("feed", null);
      set("sync", null);
    }
    if (!get("bright")) {
      await syncFeed();
      return;
    }
    const result = await bridge(async (call) => {
      if (mode === "login") {
        await call("open_login");
        // Some versions return as soon as the browser opens.
        for (let attempt = 0; attempt < 36 && valid(); attempt++) {
          const status = await call("brightside_status");
          if (!needsLogin(status)) break;
          if (attempt === 35) throw Error("login");
          await new Promise((resolve) => setTimeout(resolve, 5000));
        }
      }
      for (let attempt = 0; ; attempt++) {
        try {
          const agent = poll ? null : readAgent();
          return await gather(
            call,
            agent,
            agent ? get("agentCache") || {} : {},
            valid,
            {
              poll,
              previous: get("outlineReview"),
              manual: get("manualLabs") || [],
              enabled: !poll && (mode === "pages" || !!get("pagesEnabled")),
              interactive: mode === "pages",
              sections: get("timetable") || [],
              onPages(sections, success) {
                transaction(() => {
                  if (!valid()) return;
                  set("courseJob", { ...get("courseJob"), pagesRead: true });
                  if (success) {
                    set("timetable", sections);
                    set("pagesEnabled", true);
                  }
                });
              },
            },
          );
        } catch (error) {
          if (
            mode !== "connect" ||
            error.message !== "empty" ||
            attempt >= 6 ||
            !valid()
          )
            throw error;
          await new Promise((resolve) => setTimeout(resolve, 5000));
        }
      }
    });
    if (!result) return;
    transaction(() => {
      if (!valid()) return;
      const oldSync = get("sync");
      const labCourses = new Set(result.labCourses);
      const reviewWarning = poll
        ? oldSync?.reviewWarning
        : result.reviewWarning;
      mergeBrightside(
        result.events,
        !result.warning && !reviewWarning && result.events.length > 0,
        labCourses,
      );
      if (!poll) {
        set(
          "agentCache",
          result.retry || result.warning
            ? { ...get("agentCache"), ...result.cache }
            : result.cache,
        );
        set("outlineReview", result.review);
      }
      set("sync", {
        time: Date.now(),
        count: result.events.length,
        importedAt: Date.now(),
        reviewedAt: poll ? oldSync?.reviewedAt : Date.now(),
        reviewWarning,
        warning: [result.warning, poll && reviewWarning]
          .filter(Boolean)
          .join(" "),
        refreshing: result.retry,
        courses: result.courses,
      });
    });
  } catch (error) {
    if (valid())
      set("sync", {
        ...get("sync"),
        time: Date.now(),
        error: true,
        needsLogin: error.message === "login",
        message: !get("bright")
          ? "Brightside setup failed. Check Python 3, Git, network access and browser sign-in."
          : error.message === "empty"
            ? "Waiting for the first Brightside scan. Try Sync now in a few minutes."
            : error.message === "login"
              ? "CourseLink needs a new sign-in."
              : "Brightside could not read the course catalog. Check sign-in and retry.",
      });
  } finally {
    transaction(() => {
      if (valid() && !poll) {
        const sync = get("sync");
        // Catalog freshness is handled by the next five-minute poll. Never
        // reopen the browser or call a provider just because a scan is busy.
        const retry = sync?.error && !sync?.needsLogin;
        set("checkedDay", retry ? null : scheduledDay());
        set("retryAt", retry ? Date.now() + 30 * 60 * 1000 : null);
      }
      if (get("courseJob")?.id === id) set("courseJob", null);
    });
  }
}
