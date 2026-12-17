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
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";

const dir = mkdtempSync(join(tmpdir(), "continuum-bright-"));
process.env.CONTINUUM_DATA = dir;
const { snapshot, change, runJobs } = await import("../lib/store.mjs");
const { withBrightside } = await import("../lib/brightside.mjs");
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
test("MCP import, private provider settings, daily catch-up, completion and recovery", async (t) => {
  let calls = 0,
    scans = 0,
    authenticated = true,
    due = "2030-01-18T03:00:00Z",
    credits = 0;
  const bridge = async (run) => {
    const server = new McpServer({ name: "fixture", version: "1" });
    const register = (name, inputSchema, handler) =>
      server.registerTool(name, { inputSchema }, (args) => ({
        content: [{ type: "text", text: JSON.stringify(handler(args)) }],
      }));
    register("brightside_status", {}, () => ({ authenticated }));
    register("list_courses", {}, () => ({
      courses: [
        { id: "a", name: "CIS*1300" },
        { id: "b", name: "HIST*1000" },
      ],
    }));
    register(
      "list_items",
      { compact: z.boolean(), cursor: z.string().optional() },
      ({ compact, cursor }) => {
        assert.equal(compact, false);
        if (cursor)
          return {
            items: [
              { id: "essay", course_id: "b", title: "Essay", due_at: due },
            ],
          };
        scans++;
        return {
          items: [
            { id: "outline", course_id: "a", title: "Syllabus", type: "file" },
          ],
          next_cursor: "p2",
        };
      },
    );
    register("read_document", { item_id: z.string() }, ({ item_id }) => {
      assert.equal(item_id, "outline");
      return { text };
    });
    register("open_login", {}, () => {
      calls++;
      authenticated = true;
      return {};
    });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await server.connect(a);
    return withBrightside(run, b);
  };
  t.mock.method(globalThis, "fetch", async (url, options) => {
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
          { course_id: "100", id: "abc", title: "Week0", kind: "content" },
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
      material.title === "Week0"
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
  assert.deepEqual(sent[0].timetable, sections[0]);
  assert.equal(sent[0].section, "0102");
  assert.equal(sent[0].title, "Course outline");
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
