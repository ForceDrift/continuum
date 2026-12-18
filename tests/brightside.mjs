import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "continuum-bright-"));
process.env.CONTINUUM_DATA = dir;
const { snapshot, change, runJobs, courseSnapshot } = await import(
  "../lib/store.mjs"
);
const { courseClient } = await import("../lib/brightside.mjs");
const { expand } = await import("../lib/course-agent.mjs");
test.after(() => rmSync(dir, { recursive: true, force: true }));

const text =
  "Lab 0102 on Mondays 10:00 Jan 7 through Jan 28 2030 except Jan 21. zyBooks due Sundays 23:59 Jan 6 to 20 2030.";
const lab = {
  title: "In-person lab",
  date: "2030-01-07",
  time: "10:00",
  everyDays: 7,
  until: "2030-01-28",
  skip: ["2030-01-21"],
  location: "Room 102",
  evidence: "Lab 0102 on Mondays",
};
const zy = {
  title: "zyBooks",
  date: "2030-01-06",
  time: "23:59",
  everyDays: 7,
  until: "2030-01-20",
  evidence: "zyBooks due Sundays",
};
test("rejects unsupported quotes and unbounded recurring schedules", () => {
  for (const event of [
    { ...lab, until: null },
    { ...lab, evidence: "Something fictional" },
    { ...lab, date: "2030-02-30" },
    { ...lab, time: "25:30" },
  ])
    assert.throws(() => expand({ events: [event] }, text));
});
test("Local HTTP import, private provider settings, daily catch-up, completion and recovery", async (t) => {
  let calls = 0,
    scans = 0,
    authenticated = true,
    due = "2030-01-18T03:00:00Z",
    credits = 0;
  const bridge = (run) => run(courseClient(8765, "test-token"));
  function monitor(op, args) {
    if (op === "status") return { authenticated };
    if (op === "courses")
      return {
        courses: [
          { id: "a", name: "CIS*1300" },
          { id: "b", name: "HIST*1000" },
        ],
      };
    if (op === "deadline_digest") return { deadlines: [] };
    if (op === "items") {
      assert.equal(args.compact, false);
      if (args.offset)
        return {
          items: [{ id: "essay", course_id: "b", title: "Essay", due_at: due }],
          total: 2,
        };
      scans++;
      return {
        items: [
          { id: "outline", course_id: "a", title: "Syllabus", type: "file" },
        ],
        total: 2,
      };
    }
    if (op === "document") {
      assert.equal(args.item_id, "outline");
      return { text };
    }
    if (op === "login") {
      calls++;
      authenticated = true;
      return {};
    }
    throw Error("Unexpected operation " + op);
  }
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.startsWith("http://127.0.0.1:8765/api/")) {
      assert.equal(options.headers.Authorization, "Bearer test-token");
      assert.equal(options.redirect, "error");
      return Response.json(
        monitor(url.split("/").at(-1), JSON.parse(options.body)),
      );
    }
    credits++;
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    assert.equal(options.headers.Authorization, "Bearer private-key");
    assert(!options.body.includes("private-key"));
    assert(options.body.includes("0102"));
    return Response.json({
      choices: [
        { message: { content: JSON.stringify({ events: [lab, zy] }) } },
      ],
    });
  });
  assert.throws(() =>
    change("agent", {
      provider: "https://example.com",
      key: "abc",
      model: "test",
    }),
  );
  change("agent", {
    provider: "OpenAI",
    key: "private-key",
    model: "example",
    section: "0102",
  });
  assert.equal(
    statSync(join(dir, "private/course-agent.json")).mode & 0o777,
    0o600,
  );
  await runJobs("connect", bridge, async () => {});
  const state = snapshot();
  assert.equal(state.sync.count, 7, JSON.stringify(state.sync));
  assert(!JSON.stringify(state).includes("private-key"));
  assert(!state.items.some((i) => i.date === "2030-01-21"));
  assert.equal(state.items.find((i) => i.title === "Essay").dueTime, "22:00");
  const first = state.items.find((i) => i.title === "In-person lab");
  assert.equal(first.tag, "CIS*1300");
  change("save", { id: first.id, done: true, weight: "10%" });
  await runJobs("daily", bridge);
  assert.equal(scans, 1);
  due = "2030-01-23T17:00:00Z";
  await Promise.all([runJobs("run", bridge), runJobs("run", bridge)]);
  assert.equal(scans, 2);
  assert.equal(credits, 1);
  assert.equal(snapshot().items.length, 7);
  assert.equal(
    snapshot().items.find((i) => i.title === "Essay").date,
    "2030-01-23",
  );
  assert(
    snapshot().items.find(
      (i) => i.id === first.id && i.done && i.weight === "10%",
    ),
  );
  due = "2030-01-24T16:00:00Z";
  await runJobs("poll", bridge);
  assert.equal(credits, 1);
  assert.equal(courseSnapshot().events.length, 7);
  assert.equal(
    courseSnapshot().events.find((i) => i.title === "Essay").date,
    "2030-01-24",
  );
  assert.equal(
    courseSnapshot().courses.find((c) => c.name === "CIS*1300").documents,
    1,
  );
  assert.equal(snapshot().items.find((i) => i.id === first.id).done, true);
  assert(!JSON.stringify(courseSnapshot()).includes("private-key"));
  authenticated = false;
  await runJobs("run", bridge);
  assert(snapshot().sync.error);
  assert.equal(snapshot().items.length, 7);
  await runJobs("login", bridge);
  assert.equal(calls, 1);
  assert.equal(snapshot().sync.count, 7);
  change("removeAgent");
  assert(!snapshot().agent);
  change("feed", { url: "" });
  assert.equal(snapshot().connected, false);
});

test("posted due date overrides the outline and one unsupported entry leaves other work intact", async (t) => {
  const { gather } = await import("../lib/brightside.mjs");
  const call = async (name) =>
    ({
      brightside_status: { authenticated: true },
      list_courses: { courses: [{ id: "a", name: "CIS*1300" }] },
      list_items: {
        items: [
          { id: "outline", course_id: "a", title: "Syllabus", type: "file" },
          {
            id: "hw1",
            title: "Assignment 1",
            course_id: "a",
            due_at: "2030-01-10T18:00:00Z",
          },
        ],
      },
      read_document: { text: "Assignment 1, worth 10%, due January 8." },
    })[name];
  const events = [
    {
      title: "Assignment 1",
      date: "2030-01-08",
      weight: "10%",
      evidence: "Assignment 1, worth 10%",
    },
    { title: "Assignment 2", date: "2030-01-13", evidence: "missing quote" },
  ];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      content: [{ type: "text", text: JSON.stringify({ events }) }],
    }),
  );
  const result = await gather(call, {
    provider: "Anthropic",
    model: "fixture",
    key: "fake",
  });
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].date, "2030-01-10");
  assert.equal(result.events[0].weight, "10%");
  assert.match(result.warning, /skipped/);
  assert.equal(result.courses[0].documents, 1);
});

test("course pages match registered sections by term, read later pages and reuse cached extractions", async (t) => {
  const { gather } = await import("../lib/brightside.mjs");
  const { sectionFor } = await import("../lib/course-outlines.mjs");
  const sections = [
    {
      course: "CIS1300",
      term: "W30",
      section: "0102",
      labs: ["Lab Mon 2:30 PM"],
    },
    {
      course: "CIS1300",
      term: "F29",
      section: "0101",
      labs: ["Lab Thu 9:00 AM"],
    },
  ];
  assert.equal(sectionFor("CIS*1300 (01.02) F29", sections).section, "0101");
  assert.equal(sectionFor("CIS*1300 (01.02) W29", sections), undefined);
  assert.equal(
    sectionFor("CIS*1300 (01.02) W30", [...sections, sections[0]]),
    undefined,
  );
  const courses = [
    { id: "100", name: "CIS*1300 (01.02) W30", monitored: true },
  ];
  const offsets = [];
  const call = async (name, args) => {
    if (name === "read_document") {
      offsets.push(args.offset);
      return args.offset === 0
        ? { text: "Introduction ", eof: false, next_offset: 13 }
        : { text: "zyBooks due Sundays 23:59 Jan 6 to 20 2030.", eof: true };
    }
    return {
      brightside_status: {},
      list_courses: { courses },
      list_items: {
        items: [
          { course_id: "100", id: "abc", title: "Syllabus", kind: "content" },
          {
            course_id: "100",
            id: "news",
            title: "Syllabus news",
            kind: "announcement",
            body: "Never share this.",
          },
          {
            course_id: "100",
            id: "quiz",
            title: "Quiz",
            kind: "quiz",
            description: "Never share this.",
          },
        ],
      },
      search_documents: {
        matches: args?.query === "zyBook" ? [{ id: "abc" }] : [],
      },
    }[name];
  };
  call.supports = (name) => name === "search_documents";
  const sent = [];
  t.mock.method(globalThis, "fetch", async (_, options) => {
    const material = JSON.parse(
      JSON.parse(options.body).messages.at(-1).content,
    );
    sent.push(material);
    const meeting = { ...lab, meeting: true, section: "0102", time: null };
    const events =
      material.title === "Syllabus"
        ? [zy]
        : [meeting, { ...meeting, title: "Wrong section", section: "0101" }];
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ events }) } }],
    });
  });
  const agent = {
    provider: "OpenAI",
    model: "test",
    section: "MATH*1200 section 1200",
  };
  const opts = {
    enabled: true,
    browser: async () => ({
      sections,
      outlines: {
        100: "Lab 0102 on Mondays Jan 7 through Jan 28 2030 except Jan 21.",
      },
    }),
  };
  const first = await gather(call, agent, {}, undefined, opts);
  assert.deepEqual(offsets, [0, 13]);
  assert.equal(sent.length, 2);
  const page = sent.find((m) => m.title === "Course outline");
  assert.deepEqual(page.timetable, sections[0]);
  assert.equal(page.section, "0102");
  assert(!JSON.stringify(sent).includes("Never share this."));
  assert.equal(first.courses[0].outline, true);
  assert.equal(first.events.length, 6);
  assert(!first.events.some((i) => i.title === "Wrong section"));
  assert.equal(
    first.events.find((i) => i.title === lab.title).dueTime,
    "14:30",
  );
  assert.equal(first.events.find((i) => i.title === zy.title).dueTime, "23:59");
  const second = await gather(call, agent, first.cache, undefined, opts);
  assert.deepEqual(second.events, first.events);
  assert.equal(sent.length, 2);
  const partial = await gather(call, agent, first.cache, undefined, {
    enabled: true,
    sections,
    browser: async () => {
      throw Error("expired");
    },
  });
  assert.match(partial.warning, /sign in again/);
  assert.equal(partial.courses[0].section, "0102");
  assert.equal(partial.events.length, 3);
});

test("interactive timetable import opts into subsequent scans, and stopping clears the match", async (t) => {
  const bridge = async (run) =>
    run(
      async (name) =>
        ({
          brightside_status: {},
          list_courses: {
            courses: [
              { id: "123", name: "CIS*1300 (01.02) W30", monitored: true },
            ],
          },
          list_items: {
            items: [
              {
                course_id: "123",
                id: "event",
                title: "Project",
                due_at: "2030-01-21T16:00:00Z",
              },
            ],
          },
        })[name],
    );
  const bin = join(dir, "brightside", "venv", "bin");
  mkdirSync(bin, { recursive: true });
  // Stand in for the separate browser process without opening a login window.
  writeFileSync(
    join(bin, "python"),
    `#!${process.execPath}
 let raw="";
 process.stdin.on("data",part=>raw+=part).on("end",()=>{
 const data=JSON.parse(raw);
 if(data.courses.length!==1||data.courses[0].id!=="123")process.exit(1);
 if(!data.interactive&&data.terms[0]!=="W30")process.exit(2);
 console.log(JSON.stringify({sections:[{course:"CIS1300",term:"W30",section:"0102",labs:[]},{course:"MATH1200",term:"W30",section:"01",labs:[]}],outlines:{123:"Lab 0102 on Mondays"}}));
 });
 `,
    { mode: 0o700 },
  );
  await runJobs("connect", bridge, async () => {});
  assert.equal(snapshot().pagesEnabled, false);
  await runJobs("pages", bridge);
  assert.equal(snapshot().pagesEnabled, true, JSON.stringify(snapshot().sync));
  assert.equal(snapshot().timetable.length, 1);
  assert.equal(snapshot().sync.courses[0].outlineFound, true);
  change("agent", { provider: "OpenAI", key: "fake", model: "test" });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify({ events: [lab] }) } }],
    }),
  );
  await runJobs("run", bridge);
  assert.equal(snapshot().sync.courses[0].outline, true);
  assert.equal(snapshot().sync.courses[0].section, "0102");
  assert.equal(snapshot().sync.count, 4);
  change("stopPages");
  assert.equal(snapshot().pagesEnabled, false);
  assert.deepEqual(snapshot().timetable, []);
  assert.equal(snapshot().connected, true);
  change("removeAgent");
  change("feed", { url: "" });
});

test("dated WebAdvisor labs work offline without an agent, survive polls and respect manual exceptions", async (t) => {
  const name = "CIS*1300 (01.02) W30";
  const bridge = (run) =>
    run(
      async (op) =>
        ({
          brightside_status: { authenticated: true },
          list_courses: { courses: [{ name, monitored: true, id: "123" }] },
          list_items: {
            items: [
              {
                id: "a",
                title: "Lab report",
                course_id: "123",
                due_date: "2030-01-07T18:00",
              },
            ],
          },
        })[op],
    );
  t.mock.method(globalThis, "fetch", () => {
    throw Error("Unexpected provider request");
  });
  const sections = [
    {
      course: "CIS1300",
      term: "W30",
      section: "0102",
      labs: ["Lab Mon 2:30 PM"],
      meetings: [
        {
          weekday: 1,
          start: "14:30",
          end: "15:20",
          from: "2030-01-05",
          until: "2030-01-31",
          room: "REYN 123",
        },
      ],
    },
  ];
  writeFileSync(
    join(dir, "brightside", "venv", "bin", "python"),
    `#!${process.execPath}
process.stdin.resume();process.stdin.on("end",()=>console.log(JSON.stringify({sections:${JSON.stringify(sections)}, outlines:{}})))`,
    { mode: 0o700 },
  );
  await runJobs("connect", bridge, async () => {});
  await runJobs("pages", bridge);
  const labs = () =>
    courseSnapshot().events.filter((e) => e.scheduledLab && e.course === name);
  assert.equal(labs().length, 4);
  assert(
    labs().every((e) => e.dueTime === "14:30" && e.location === "REYN 123"),
  );
  const first = labs().find((e) => e.date === "2030-01-07");
  change("save", { id: first.id, done: true });
  change("labSchedule", {
    name,
    section: "0102",
    start: "14:30",
    from: "2030-01-07",
    until: "2030-01-28",
    skip: ["2030-01-14"],
  });
  await runJobs("poll", bridge);
  assert.equal(labs().length, 3);
  assert(labs().some((e) => e.id === first.id && e.done));
  assert(!labs().some((e) => e.date === "2030-01-14"));
  change("labSchedule", { name, remove: true });
  assert.equal(labs().length, 4);
  assert.equal(globalThis.fetch.mock.callCount(), 0);
  change("feed", { url: "" });
  assert.deepEqual(courseSnapshot().events, []);
});

test("apply quoted outline exclusions to the registered slot across the DST transition", async (t) => {
  const { gather } = await import("../lib/brightside.mjs");
  const name = "CIS*1300 (01.02) Fall 2026";
  const section = {
    course: "CIS1300",
    term: "F26",
    section: "0102",
    labs: ["Lab Mon 2:30 PM"],
    meetings: [
      {
        weekday: 1,
        start: "14:30",
        room: "REYN 102",
        from: "2026-09-10",
        until: "2026-12-03",
      },
    ],
  };
  const evidence = "Weekly labs Oct 19 to Nov 16 except November 9.";
  const provider = t.mock.method(globalThis, "fetch", async (_, opts) => {
    assert(!opts.body.includes("REYN"));
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              labRules: [
                {
                  from: "2026-10-19",
                  until: "2026-11-16",
                  skip: ["2026-11-09"],
                  section: "0102",
                  evidence,
                },
                {
                  from: "2026-09-10",
                  until: "2026-12-03",
                  section: "0103",
                  evidence,
                },
              ],
              events: [
                {
                  title: "Lab report",
                  date: "2026-11-02",
                  time: "23:00",
                  evidence,
                },
              ],
            }),
          },
        },
      ],
    });
  });
  const call = async (op) =>
    ({
      brightside_status: {},
      list_courses: { courses: [{ name, id: "42", monitored: true }] },
      list_items: {
        items: [
          {
            course_id: "42",
            kind: "content",
            id: "doc",
            title: "Course outline.pdf",
          },
        ],
      },
      read_document: { text: evidence },
    })[op];
  const agent = { provider: "OpenAI", model: "test" };
  const result = await gather(call, agent, {}, undefined, {
    sections: [section],
  });
  const labs = result.events.filter((e) => e.scheduledLab);
  assert.deepEqual(
    labs.map((l) => l.date),
    ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-16"],
  );
  assert(labs.every((l) => l.dueTime === "14:30" && l.location === "REYN 102"));
  assert.equal(result.events.length, 5);
  const poll = await gather(call, null, {}, undefined, {
    sections: [section],
    previous: result.review,
    poll: true,
  });
  assert.deepEqual(poll.events, result.events);
  assert.equal(provider.mock.callCount(), 1);
});

test("scheduled checks poll during the day without re-reading a changed outline", async (t) => {
  let title = "Course outline",
    reads = 0;
  const bridge = (run) =>
    run(async (op) => {
      if (op === "read_document") {
        reads++;
        return { text };
      }
      return {
        brightside_status: {},
        list_courses: {
          courses: [{ id: "a", name: "CIS*1300 W30", monitored: true }],
        },
        list_items: {
          items: [
            { course_id: "a", id: "doc", title },
            {
              course_id: "a",
              id: "quiz",
              title: "Quiz",
              due_date: "2030-01-07",
            },
          ],
        },
      }[op];
    });
  const now = new Date(2029, 11, 20, 10).getTime();
  const clock = t.mock.method(Date, "now", () => now);
  change("agent", { provider: "OpenAI", model: "test", key: "test-key" });
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify({ events: [zy] }) } }],
    }),
  );
  await runJobs("connect", bridge, async () => {});
  assert.equal(reads, 1);
  title = "Revised syllabus";
  clock.mock.mockImplementation(() => now + 300000);
  await runJobs("scheduled", bridge);
  assert.equal(snapshot().sync.time, now + 300000);
  assert.equal(snapshot().sync.reviewedAt, now);
  assert.equal(reads, 1);
  assert.equal(mock.mock.callCount(), 1);
  change("removeAgent");
  change("feed", { url: "" });
});
