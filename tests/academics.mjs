import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { academicDetails } from "../lib/academics.mjs";
import { parseCalendar } from "../lib/calendar.mjs";

const dir = mkdtempSync(join(tmpdir(), "academic-test-"));
process.env.CONTINUUM_DATA = dir;
const { change, snapshot, runJobs, academicSnapshot } = await import(
  "../lib/store.mjs"
);
test.after(() => rmSync(dir, { recursive: true, force: true }));
const feed = String.raw`BEGIN:VCALENDAR
BEGIN:VEVENT
UID:lab1
SUMMARY:Lab report - Due
CATEGORIES:CIS*1500*0101 - Introduction to Programming
DESCRIPTION:Submit: CourseLink Dropbox\nInstructions: Include the code and test output.\nWeight: 15%\nRubric: https://example.org/rubric
URL:https://courselink.uoguelph.ca/d2l/assignment/1
DTSTART:20300401T150000
DUE:20300403T235900
END:VEVENT
END:VCALENDAR`;
test("CourseLink sync combines course material, deadlines and local edits", async (t) => {
  let body = feed;
  const requests = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(body),
  );
  change("feed", {
    url: "webcal://courselink.uoguelph.ca/test.ics?key=private",
  });
  assert.deepEqual(snapshot().courseSchedule, {
    frequency: "daily",
    enabled: true,
  });
  assert.equal(requests.mock.callCount(), 0);

  await runJobs();
  const first = snapshot();
  assert.equal(first.sync.count, 1);
  assert(!JSON.stringify(first).includes("private"));
  const [item] = first.items;
  assert.equal(item.date, "2030-04-03");
  assert.equal(item.dueTime, "23:59");
  const detail = academicSnapshot(first.items).details[item.id];
  assert.equal(detail.weight, "15%");
  assert.equal(detail.rubricURL, "https://example.org/rubric");

  assert.match(detail.assignmentURL, /assignment\/1/);
  assert.match(detail.tips, /test output/);
  assert.match(detail.location, /Dropbox/);
  change("save", {
    id: item.id,
    done: true,
    weight: "20%",
    checks: [{ text: "Tests", done: true }],
  });
  body = feed.replace("20300403", "20300407");
  await runJobs();
  const updated = snapshot().items;
  assert.equal(updated.length, 1);
  assert.equal(updated[0].date, "2030-04-07");
  assert(updated[0].done && updated[0].checks[0].done);
  assert.equal(academicSnapshot(updated).details[item.id].weight, "20%");
  body = "invalid";
  await runJobs();
  assert(snapshot().sync.error);
  assert.equal(snapshot().items.length, 1);
  assert.equal(requests.mock.callCount(), 3);
  change("feed", { url: "" });
  assert.equal(snapshot().courseSchedule, null);
  assert.equal(snapshot().connected, false);
});
test("no guessed grades for ambiguous weights or unsafe links", () => {
  const [event] = parseCalendar(feed);
  assert.equal(
    academicDetails({ ...event, notes: "Weight: 10% or 15%" }).weight,
    "",
  );
  assert.equal(
    academicDetails({ ...event, notes: "", calendarURL: "javascript:invalid" })
      .assignmentURL,
    "",
  );
});
test("preserves assignment links in HTML and reads a separate weight line", () => {
  const [item] = parseCalendar(
    feed
      .replace("Lab report - Due", "[CIS*1500] Lab report - Due")
      .replace(
        /DESCRIPTION:.*/,
        'DESCRIPTION:<a href="https://example.org/submit">Submit</a>',
      )
      .replace(/URL:.*/, ""),
  );
  const details = academicDetails({
    ...item,
    notes: item.notes + "\nWeight: 12.5%\nRubric: Clarity",
  });
  assert.equal(details.assignmentURL, "https://example.org/submit");
  assert.equal(details.weight, "12.5%");
  assert.match(details.rubric, /Clarity/);
});
test("calendar labs use start time and honor breaks, moves and cancellations", () => {
  const labs = parseCalendar(`BEGIN:VCALENDAR
BEGIN:VEVENT
UID:lab
SUMMARY:CIS 1300 lab
DTSTART:20300107T093000
DTEND:20300107T110000
RRULE:FREQ=WEEKLY;COUNT=5;BYDAY=MO
EXDATE:20300114T093000
END:VEVENT
BEGIN:VEVENT
UID:lab
RECURRENCE-ID:20300121T093000
STATUS:CANCELLED
END:VEVENT
BEGIN:VEVENT
UID:lab
SUMMARY:CIS 1300 lab
RECURRENCE-ID:20300128T093000
DTSTART:20300129T140000
END:VEVENT
END:VCALENDAR`);
  assert.deepEqual(labs.map((i) => [i.date, i.dueTime]).sort(), [
    ["2030-01-07", "09:30"],
    ["2030-01-29", "14:00"],
    ["2030-02-04", "09:30"],
  ]);
  assert.equal(new Set(labs.map((i) => i.uid)).size, 3);
});
