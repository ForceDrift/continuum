import {
  scanBrowser,
  readDocument,
  sectionFor,
  isOutline,
} from "./course-outlines.mjs";
import { campusClock } from "./academic-dates.mjs";
import { labEvents, effectiveSections } from "./lab-schedule.mjs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { hash, extract } from "./course-agent.mjs";
import { courseCode } from "./academics.mjs";

// Keep setup's browser, downloads, and auto-detected client configs separate.
const profileDir = resolve(process.env.CONTINUUM_DATA || ".data", "brightside");
const env = {
  HOME: profileDir,
  PATH: "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:" + process.env.PATH,
  BRIGHTSIDE_STATE_DIR: resolve(profileDir, "state"),
  LANG: "en_US.UTF-8",
  PLAYWRIGHT_BROWSERS_PATH: resolve(profileDir, "browsers"),
};
const venv = resolve(profileDir, "venv");
const binary = resolve(venv, "bin/brightside");
const exec = promisify(execFile);
export async function setup() {
  mkdirSync(profileDir, { recursive: true, mode: 0o700 });
  const opts = { env, timeout: 900000, cwd: profileDir };
  if (!existsSync(binary)) {
    await exec("python3", ["-m", "venv", venv], opts);
    await exec(
      resolve(venv, "bin/python"),
      [
        "-m",
        "pip",
        "install",
        "git+https://github.com/hamza-paracha/brightside.git",
      ],
      opts,
    );
  }
  await exec(
    binary,
    [
      "setup",
      "--school",
      "https://courselink.uoguelph.ca",
      "--all-current-courses",
      "--yes",
    ],
    opts,
  );
}
// Brightside owns the authenticated university session. Only the server can
// reach its local monitor. Never proxy arbitrary operations or return its token.
const operations = new Map(
  Object.entries({
    brightside_status: "status",
    list_courses: "courses",
    list_items: "items",
    deadline_digest: "deadline_digest",
    read_document: "document",
    get_item: "item",
    open_login: "login",
  }),
);
export function courseClient(port, token) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || !token)
    throw Error("Invalid monitor configuration");
  async function call(name, args = {}) {
    const operation = operations.get(name);
    if (!operation) throw Error("Unsupported CourseLink request");
    const response = await fetch(`http://127.0.0.1:${port}/api/${operation}`, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) throw Error("Monitor unavailable");
    const result = await response.json();
    if (!result || result.error || result.ok === false)
      throw Error("Monitor request failed");
    return result;
  }
  call.supports = (name) => operations.has(name);
  return call;
}
export async function withCourseAPI(run) {
  await exec(binary, ["start"], { env, cwd: profileDir, timeout: 30000 });
  const read = (name) =>
    readFileSync(resolve(env.BRIGHTSIDE_STATE_DIR, name), "utf8");
  const { port = 8765 } = JSON.parse(read("config.json"));
  return run(courseClient(port, read("server-token").trim()));
}

// Keep table rows separate so section numbers stay with their meeting times.
const materialText = (s) =>
  typeof s === "string"
    ? s
        .replace(/<(?:br|\/tr|\/p|\/li)\b[^>]*>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/https?:\/\/\S+/gi, "[link]")
        .replace(/[^\S\n]+/g, " ")
        .replace(/ *\n(?: *\n)* */g, "\n")
        .trim()
    : "";
const clean = (s) => materialText(s).replace(/\n/g, " ");
function when(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\d/.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    return;
  if (!/(Z|[+-]\d\d:?\d\d)$/i.test(value))
    return { date: value.slice(0, 10), dueTime: value.slice(11, 16) };
  const { date, time } = campusClock(new Date(value));
  return { date, dueTime: time };
}
function safeURL(value) {
  try {
    const url = new URL(value, "https://courselink.uoguelph.ca");
    if (
      value &&
      url.origin === "https://courselink.uoguelph.ca" &&
      url.pathname.startsWith("/d2l/") &&
      !url.username &&
      !url.password &&
      !/token|feed|password/i.test(url.href)
    )
      return url.href;
  } catch {}
  return "";
}
const keyOf = (i) =>
  [
    courseCode(i.tag) || i.tag,
    i.title
      .toLowerCase()
      .replace(/\s*[-–:]?\s*due$/, "")
      .replace(/\W/g, ""),
    i.date,
  ].join("|");
function addRecord(records, row) {
  const key = keyOf(row);
  const other = records.get(key);
  if (!other) {
    records.set(key, row);
    return;
  }
  const [main, extra] = other.inferred ? [row, other] : [other, row];
  if (extra.inferred && !main.inferred) {
    for (const k of [
      "location",
      "tips",
      "rubric",
      "weight",
      "dueTime",
      "section",
      "sourceTitle",
    ])
      if (!main[k] && extra[k]) main[k] = extra[k];
    main.notes = [main.notes, extra.notes].filter(Boolean).join("\n");
    main.enriched = true;
  }
  records.set(key, main);
}
export function needsLogin(status) {
  return (
    status.authenticated === false ||
    status.session?.authenticated === false ||
    status.auth?.authenticated === false ||
    !!status.needs_login ||
    !!status.login_required ||
    ["expired", "signed_out", "login_required"].includes(
      status.session?.state || status.auth_status,
    )
  );
}
export async function gather(
  call,
  agent,
  cache = {},
  valid = () => true,
  options = {},
) {
  const status = await call("brightside_status");
  if (needsLogin(status)) throw Error("login");
  const courses = await call("list_courses");
  const names = new Map();
  for (const c of [
    courses.courses,
    courses.monitored_courses,
    courses.available_courses,
    courses,
  ]
    .filter(Array.isArray)
    .flat()) {
    names.set(
      String(c.course_id ?? c.id ?? c.org_unit_id),
      clean(c.name || c.title || c.course_name || c.code),
    );
  }
  let retry = false,
    providerBlocked = false;
  const coverage = new Map();
  const records = new Map(),
    seen = new Set(),
    nextCache = {},
    warnings = new Set();
  if (
    status.scanning ||
    status.scan_running ||
    status.scan_in_progress ||
    status.freshness?.refresh_due ||
    status.freshness?.latest_scan_complete === false
  ) {
    retry = true;
    warnings.add("Brightside is still refreshing its catalog.");
  }
  let cursor,
    offset = 0;
  const deadlines = new Map();
  if (call.supports?.("deadline_digest")) {
    try {
      const { deadlines: rows } = await call("deadline_digest");
      for (const row of rows) deadlines.set(String(row.item_id ?? row.id), row);
    } catch {
      warnings.add("Deadline digest unavailable. Using the course catalog.");
    }
  }
  const catalog = new Map();
  do {
    const page = await call("list_items", {
      compact: false,
      limit: 500,
      ...(cursor ? { cursor } : {}),
      offset,
    });
    const items = page.items ?? page.data ?? page;
    if (!Array.isArray(items)) throw Error("Unexpected catalog");
    if (
      page.freshness?.refresh_due ||
      page.freshness?.latest_scan_complete === false ||
      page.partial
    ) {
      retry = true;
      warnings.add("The Brightside scan is incomplete or overdue.");
    }
    for (const row of items)
      catalog.set(
        String(row.course_id) +
          ":" +
          (row.item_id ?? row.id ?? row.key ?? row.item_key ?? offset),
        row,
      );
    offset += items.length;
    const next = page.next_cursor ?? page.pagination?.next_cursor;
    if (
      !next &&
      !page.has_more &&
      !page.pagination?.has_more &&
      !(offset < (page.total ?? page.pagination?.total))
    )
      break;
    if (
      !items.length ||
      offset > 10000 ||
      (next && next === cursor) ||
      catalog.size < offset
    ) {
      warnings.add("Incomplete CourseLink catalog.");
      break;
    }
    cursor = next;
  } while (true);

  const disabled = new Set(
    (courses.courses || [])
      .filter((c) => c.monitored === false)
      .map((c) => String(c.id ?? c.course_id ?? c.org_unit_id)),
  );
  const entries = [...catalog.values()].filter(
    (item) => !disabled.has(String(item.course_id ?? item.org_unit_id)),
  );
  const catalogWarnings = new Set(warnings);
  const monitored = (courses.courses || [])
    .filter((c) => c.monitored !== false)
    .map((c) => ({ ...c, id: c.id ?? c.course_id ?? c.org_unit_id }));
  let sections = options.sections || [],
    browserSuccess = false;
  const browserOutlines = new Set();
  if (!options.poll && options.enabled && valid()) {
    try {
      const result = await (options.browser || scanBrowser)(
        monitored,
        entries,
        options.interactive,
        {
          env,
          profileDir,
          venv,
          terms: [...new Set(sections.map((s) => s.term))],
        },
      );
      const matched = monitored
        .map((c) => sectionFor(names.get(String(c.id)) || "", result.sections))
        .filter(Boolean);
      if (!options.interactive) {
        for (const [i, row] of matched.entries()) {
          const saved = sections.find(
            (s) =>
              s.course === row.course &&
              s.term === row.term &&
              s.section === row.section,
          );
          if (saved?.labs.length && !row.labs.length) {
            matched[i] = saved;
            warnings.add(
              row.course +
                " · WebAdvisor did not display meetings. Kept the saved times.",
            );
          }
        }
      }
      if (matched.length) {
        const terms = new Set(matched.map((r) => r.term));
        sections = [
          ...sections.filter(
            (s) =>
              !terms.has(s.term) ||
              (!options.interactive &&
                !matched.some(
                  (m) => m.course === s.course && m.term === s.term,
                )),
          ),
          ...matched,
        ];
      } else if (!result.skipped && (sections.length || options.interactive))
        warnings.add(
          sections.length
            ? "Could not refresh WebAdvisor. Using the last saved sections."
            : "No matching registered sections detected. Check WebAdvisor or enter your section in Settings.",
        );
      browserSuccess = !!(
        Object.keys(result.outlines).length || matched.length
      );
      for (const course of monitored) {
        const text = result.outlines[course.id];
        if (text) {
          browserOutlines.add(String(course.id));
          entries.push({
            id: "outline-page",
            course_id: course.id,
            kind: "outline",
            title: "Course outline",
            body: text,
            fromBrowser: true,
            url: course.url,
          });
        }
      }
      if (!browserSuccess)
        warnings.add("Sign in and try scanning course pages again.");
    } catch {
      warnings.add(
        "The course browser could not finish. Reopen the scan and sign in again.",
      );
    }
  }
  if (!options.poll && options.enabled && valid())
    options.onPages?.(sections, browserSuccess);
  sections = effectiveSections(sections, options.manual);
  const previous = options.previous || {};
  const outlines = [];
  const labRules = [];
  const analyzed = new Set();
  for (const course of monitored) {
    const name = names.get(String(course.id));
    if (name)
      coverage.set(name, {
        name,
        count: 0,
        documents: 0,
        section: sectionFor(name, sections)?.section,
        outline: false,
        outlineFound: browserOutlines.has(String(course.id)),
      });
  }
  // Handle all posted dates first, so merging an outline never changes their IDs.
  for (const entry of entries) {
    const item = {
      ...deadlines.get(String(entry.item_id ?? entry.id)),
      ...entry,
    };
    if (!valid()) throw Error("Cancelled");
    const id = String(
      item.item_id ?? item.id ?? item.item_key ?? item.key ?? "",
    );
    const cid = String(
      item.course_id ??
        item.org_unit_id ??
        item.course?.id ??
        item.course ??
        "",
    );
    const source = cid + ":" + id;
    if (!id) {
      warnings.add("Some records lack an item ID.");
      continue;
    }
    if (seen.has(source)) continue;
    seen.add(source);
    const title = clean(item.title || item.name);
    const tag =
      clean(
        item.course_name ||
          item.course?.name ||
          names.get(cid) ||
          item.course_folder ||
          cid,
      ) || "CourseLink";
    if (!coverage.has(tag))
      coverage.set(tag, { name: tag, count: 0, documents: 0 });
    const report = coverage.get(tag);
    const timetable = sectionFor(names.get(cid) || tag, sections);
    report.section = timetable?.section;
    const kind = clean(item.kind || item.type || item.item_type);
    if (!title || /grade|submission|attempt|feedback/i.test(kind)) continue;
    const url = safeURL(item.url || item.web_url || item.source_url);
    const base = { tag, calendarURL: url, brightSource: source };
    const due = when(
      item.due_at ||
        item.due_date ||
        item.due ||
        item.due_datetime ||
        item.dates?.due ||
        item.metadata?.due_at ||
        item.due_at_utc ||
        item.due_date_utc ||
        item.dates?.due_at ||
        item.metadata?.due_date ||
        item.end_date_due ||
        item.DueDate ||
        (/calendar|event/i.test(kind)
          ? item.start_at || item.start_date
          : null),
    );
    let text = materialText(
      item.description ||
        item.instructions ||
        item.text ||
        item.body ||
        item.summary ||
        item.content,
    );
    if (due) {
      const row = { ...base, ...due, title, notes: text.slice(0, 5000) };
      addRecord(records, { ...row, uid: source });
    }
    if (options.poll || !agent || !isOutline(item)) continue;
    if (!item.fromBrowser) {
      try {
        const doc = await readDocument(call, id);
        const body = materialText(doc.text);
        if (body) {
          if (body !== text) text += "\n" + body;
        } else if (!text) warnings.add("Some materials have no readable text.");
        if (doc.refresh_queued) retry = true;
        if (doc.truncated || doc.refresh_queued)
          warnings.add("Some documents are partial or refreshing.");
      } catch {
        if (!text || /syllab|outline|schedule/i.test(title))
          warnings.add("Some course documents could not be read.");
      }
    }
    if (!text && call.supports?.("get_item")) {
      try {
        const result = await call("get_item", { item_id: id });
        const detail = result.item || result;
        text = materialText(
          detail.description ||
            detail.instructions ||
            detail.body ||
            detail.text,
        );
      } catch {
        warnings.add("Some instructions were unavailable.");
      }
    }
    if (!text) continue;
    report.outlineFound = true;
    // Browser and catalog can resolve to the same PDF.
    const documentKey = hash(cid + ":" + text.trim().replace(/\s+/g, " "));
    if (analyzed.has(documentKey)) continue;
    analyzed.add(documentKey);
    if (!valid()) throw Error("Cancelled");
    const manualSection = (agent.section || "")
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter((s) => !courseCode(s) || courseCode(s) === courseCode(tag))
      .join(", ");
    const matchedAgent = {
      ...agent,
      section: timetable?.section || manualSection,
    };
    const sourceText = text.trim();
    for (let from = 0; from < sourceText.length; from += 58000) {
      if (!valid()) throw Error("Cancelled");
      const material = {
        course: tag,
        title,
        timetable: timetable && {
          course: timetable.course,
          term: timetable.term,
          section: timetable.section,
          labs: timetable.labs,
          meetings: timetable.meetings?.map(
            ({ weekday, start, end, from, until }) => ({
              weekday,
              start,
              end,
              from,
              until,
            }),
          ),
        },
        text: sourceText.slice(from, from + 60000),
      };
      const digest = hash(
        JSON.stringify([
          "outline-v3",
          agent.provider,
          agent.model,
          matchedAgent.section,
          { ...material, title: undefined },
        ]),
      );
      let analysis = nextCache[digest] || cache[digest];
      if (!analysis) {
        if (providerBlocked) continue;
        try {
          analysis = await extract(matchedAgent, material);
        } catch (error) {
          if ([400, 401, 402, 403, 404, 429].includes(error.status)) {
            providerBlocked = true;
            warnings.add(
              error.status === 429
                ? "Provider rate limit reached. Try syncing later."
                : "Your provider rejected the request. Check the model, key and account credits.",
            );
          } else {
            warnings.add(
              "Some materials could not be analyzed. Check the provider and try again.",
            );
          }
          continue;
        }
      }
      if (Array.isArray(analysis)) analysis = { rows: analysis, skipped: 0 };
      if (analysis.skipped)
        warnings.add(
          "Some entries were skipped because their date, recurrence, section or source quote could not be verified.",
        );
      if (!from) report.documents++;
      report.outline = true;
      for (const rule of analysis.labRules || [])
        labRules.push({ ...rule, tag, section: timetable?.section });
      nextCache[digest] = analysis;
      for (const row of analysis.rows) {
        const data = {
          ...base,
          ...row,
          inferred: true,
          sourceTitle: title,
          section: timetable?.section,
        };
        outlines.push({ ...data, uid: source + ":" + keyOf(data) });
      }
      if (from + 60000 >= sourceText.length) break;
    }
  }
  if (!seen.size && !sections.length) throw Error("empty");
  // Polls replay verified outline data locally. A missing page keeps the
  // previous course's extraction until a successful review replaces it.
  const reuse = (row) => {
    const report = coverage.get(row.tag);
    return report && !report.outline && report.section === row.section;
  };
  outlines.push(...(previous.outlines || []).filter(reuse));
  labRules.push(...(previous.labRules || []).filter(reuse));
  const review = {
    outlines,
    labRules,
    courses: [...coverage.values()].map((c) => ({ ...c })),
  };
  if (options.poll) {
    for (const c of coverage.values()) {
      const old = previous.courses?.find(
        (x) => x.name === c.name && x.section === c.section,
      );
      if (old)
        Object.assign(c, {
          documents: old.documents,
          outline: old.outline,
          outlineFound: old.outlineFound,
        });
    }
  }
  const labCourses = new Set();
  const scheduleWarnings = new Set();
  for (const report of coverage.values()) {
    const tag = report.name;
    const timetable = sectionFor(tag, sections);
    const labs = labEvents(
      tag,
      timetable,
      labRules.filter((r) => r.tag === tag),
      scheduleWarnings,
      labCourses,
    );
    for (const row of outlines.filter((r) => r.tag === tag)) {
      if (row.meeting && labCourses.has(tag)) {
        const candidates = labs.filter((l) => l.date === row.date);
        const lab =
          candidates.length === 1
            ? candidates[0]
            : candidates.find((l) => l.dueTime === row.dueTime);
        if (lab) {
          lab.notes += "\n" + row.notes;
          lab.weight ||= row.weight;
          lab.tips ||= row.tips;
          lab.location ||= row.location;
        }
        continue;
      }
      addRecord(records, { ...row });
    }
    for (const lab of labs) {
      const posted = [...records.values()].find(
        (r) =>
          r.tag === tag &&
          !r.inferred &&
          r.date === lab.date &&
          r.dueTime === lab.dueTime &&
          /^(?:in[- ]person |ip[ -]?)?lab(?:oratory)?(?: (?:session|attendance|#?\d+))?$/i.test(
            r.title,
          ),
      );
      if (posted) {
        addRecord(records, { ...lab, title: posted.title });
      } else {
        // Distinct lab slots on the same date must keep separate checkboxes.
        records.set(lab.uid, lab);
      }
    }
  }
  if (
    options.enabled &&
    agent &&
    [...coverage.values()].some((c) => !c.outline)
  )
    warnings.add("Some outlines were unavailable. Review coverage by course.");
  // A uniquely named posted assignment takes precedence over an older outline date.
  const byTitle = new Map();
  for (const record of records.values()) {
    const name = keyOf({ ...record, date: "" });
    if (!byTitle.has(name)) byTitle.set(name, []);
    byTitle.get(name).push(record);
  }
  for (const rows of byTitle.values()) {
    if (rows.length !== 2 || rows.some((row) => row.recurring)) continue;
    const posted = rows.find((row) => !row.inferred);
    const outline = rows.find((row) => row.inferred);
    if (
      !posted ||
      !outline ||
      !/(?:assignment|quiz|lab|midterm|exam|project|essay|test)\s*#?\d+\b/i.test(
        posted.title,
      )
    )
      continue;
    records.delete(keyOf(outline));
    addRecord(records, {
      ...outline,
      date: posted.date,
      dueTime: posted.dueTime,
    });
  }
  if (!records.size)
    warnings.add(
      "No dated items found. Check scan status and your course materials.",
    );
  for (const row of records.values()) coverage.get(row.tag).count++;
  return {
    retry,
    labCourses: [...labCourses],
    courses: [...coverage.values()],
    sections,
    browserSuccess,
    events: [...records.values()],
    cache: nextCache,
    review,
    reviewWarning: [...warnings]
      .filter((w) => !catalogWarnings.has(w))
      .join(" "),
    warning: [...warnings, ...scheduleWarnings].join(" "),
  };
}
