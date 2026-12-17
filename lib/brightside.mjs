import {
  scanBrowser,
  readDocument,
  findMaterials,
  sectionFor,
  isOutline,
} from "./course-outlines.mjs";
import { campusClock } from "./academic-dates.mjs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, mkdirSync } from "node:fs";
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
export async function withBrightside(
  run,
  transport = new StdioClientTransport({
    command: binary,
    args: ["stdio", "--start-service"],
    env,
    stderr: "ignore",
  }),
) {
  const client = new Client({ name: "continuum", version: "1.0.0" });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    async function call(name, args = {}) {
      const schema = tools.find((t) => t.name === name)?.inputSchema;
      if (!schema) throw Error("Unavailable tool");
      if (args.item_id !== undefined && !schema.properties?.item_id) {
        const alias = ["id", "item_key", "document_id"].find(
          (k) => schema.properties?.[k],
        );
        if (alias) args[alias] = args.item_id;
      }
      const params = {};
      for (const [k, v] of Object.entries(args)) {
        const prop = schema.properties?.[k];
        if (!prop) continue;
        params[k] =
          prop.type === "integer" ||
          (prop.anyOf?.some((t) => t.type === "integer") && /^\d+$/.test(v))
            ? Number(v)
            : v;
      }
      const result = await client.callTool(
        { name, arguments: params },
        undefined,
        { timeout: 120000 },
      );
      if (result.isError) throw Error("Brightside request failed");
      let data = result.structuredContent;
      if (!data) {
        const text = result.content.map((c) => c.text).join("\n");
        try {
          data = JSON.parse(text);
        } catch {
          if (name === "open_login") return {};
          throw Error("Expected JSON");
        }
      }
      data = data.result ?? data;
      if (data.error || data.ok === false) throw Error("Brightside error");
      return data;
    }
    call.supports = (name) => tools.some((t) => t.name === name);
    return await run(call);
  } finally {
    await client.close();
  }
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
      const digest = await call("deadline_digest");
      for (const row of [
        digest.deadlines,
        digest.upcoming,
        digest.items,
        digest,
      ]
        .filter(Array.isArray)
        .flat()) {
        const id = row.item_id ?? row.id;
        if (id != null) deadlines.set(String(id), row);
      }
    } catch {
      warnings.add("Deadline digest unavailable. Using the course catalog.");
    }
  }
  const catalog = new Map();
  do {
    const page = await call("list_items", {
      compact: false,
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

  const entries = [...catalog.values()];
  const monitored = (courses.courses || []).filter((c) => c.monitored);
  let sections = options.sections || [],
    browserSuccess = false;
  const browserOutlines = new Set();
  if (options.enabled && valid()) {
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
  if (options.enabled && valid()) options.onPages?.(sections, browserSuccess);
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
  let indexed = new Set();
  if (agent && call.supports?.("search_documents")) {
    try {
      indexed = await findMaterials(call);
    } catch {
      warnings.add("Brightside document search was unavailable.");
    }
  }
  // Spend the first provider calls on outlines and documents with schedule clues.
  const priority = (item) =>
    isOutline(item) ? 0 : indexed.has(String(item.id)) ? 1 : 2;
  if (agent) entries.sort((a, b) => priority(a) - priority(b));
  for (const entry of entries) {
    if (!valid()) throw Error("Cancelled");
    const item = {
      ...deadlines.get(String(entry.item_id ?? entry.id)),
      ...entry,
    };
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
    if (
      !agent ||
      (!isOutline(item) &&
        !indexed.has(id) &&
        !/syllab|outline|schedule|calendar|assessment|assignment|dropbox|quiz|exam|announcement|news|ip\s*labs?|labs?\b|zybooks?|deadline|course plan|weekly|reading|tutorial|midterm|project|homework|due date/i.test(
          [title, kind, item.module, item.module_path, text.slice(0, 300)].join(
            " ",
          ),
        ))
    )
      continue;
    if (
      !item.fromBrowser &&
      (indexed.has(id) ||
        /file|topic|document|content/i.test(kind + " " + item.content_type) ||
        item.file_name ||
        /syllab|outline|schedule|\.pdf/i.test(title))
    ) {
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
    if (isOutline(item)) report.outlineFound = true;
    // A generic event, lecture or announcement rarely adds a second deadline.
    // The posted date above still imports without any provider call.
    if (
      !isOutline(item) &&
      !indexed.has(id) &&
      !/assignment|quiz|syllab|outline|schedule|assessment|midterm|exam/i.test(
        title + " " + kind,
      ) &&
      !/\b(?:due|deadlines?|weekly|every|submit|submissions?|ip\s*labs?|in[- ]person labs?|zybooks?|attendance|mandatory|lab (?:times?|sessions?|schedule)|rescheduled|cancelled|postponed)\b/i.test(
        title + " " + text,
      )
    )
      continue;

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
    const sourceText = text;
    for (let from = 0; from < sourceText.length; from += 58000) {
      if (!valid()) throw Error("Cancelled");
      const material = {
        course: tag,
        title,
        due,
        timetable,
        text: sourceText.slice(from, from + 60000),
      };
      const digest = hash(
        JSON.stringify([
          "outline-v2",
          agent.provider,
          agent.model,
          matchedAgent.section,
          material,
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
      if (isOutline(item)) report.outline = true;
      nextCache[digest] = analysis;
      for (const row of analysis.rows) {
        const data = {
          ...base,
          ...row,
          inferred: true,
          sourceTitle: title,
          section: timetable?.section,
        };
        if (
          due &&
          !row.recurring &&
          keyOf({ ...data, title, date: due.date }) ===
            keyOf({ ...data, date: due.date })
        ) {
          data.date = due.date;
        }
        addRecord(records, { ...data, uid: source + ":" + keyOf(data) });
      }
      if (from + 60000 >= sourceText.length) break;
    }
  }
  if (!seen.size) throw Error("empty");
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
    courses: [...coverage.values()],
    sections,
    browserSuccess,
    events: [...records.values()],
    cache: nextCache,
    warning: [...warnings].join(" "),
  };
}
