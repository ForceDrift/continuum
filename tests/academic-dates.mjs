import test from "node:test";
import assert from "node:assert/strict";
import {
  academicWeek,
  campusClock,
  pastDue,
  displayTime,
} from "../lib/academic-dates.mjs";
import { parseCalendar } from "../lib/calendar.mjs";

test("current week starts on Monday and includes Sunday across the year boundary", () => {
  const days = [
    "2026-12-28",
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
  ];
  for (const d of days) assert.deepEqual(academicWeek(d), days);
  assert.equal(academicWeek("2027-01-04")[0], "2027-01-04");
  assert.equal(academicWeek("2028-02-29")[1], "2028-02-29");
});

test("late Sunday in Guelph is still the same week when UTC reaches Monday", () => {
  const before = campusClock(new Date("2026-12-21T04:59:00Z"));
  const after = campusClock(new Date("2026-12-21T05:00:00Z"));
  assert.deepEqual(before, { date: "2026-12-20", time: "23:59" });
  assert.deepEqual(after, { date: "2026-12-21", time: "00:00" });
  assert.equal(displayTime(after.time), "12:00 AM");
  assert.equal(displayTime("12:00"), "12:00 PM");
  assert.equal(pastDue({ date: before.date, dueTime: "23:59" }, before), false);
  assert.equal(pastDue({ date: before.date, dueTime: "10:20" }, before), true);
  assert.equal(pastDue({ date: before.date }, before), false);
  assert.equal(pastDue({ date: before.date }, after), true);
  assert.equal(pastDue({ date: before.date, done: true }, after), false);
  assert.equal(pastDue({ date: "" }, after), false);
});

test("CourseLink feed and weekly view agree on summer and winter campus deadlines", () => {
  for (const [due, date] of [
    ["20260706T035900Z", "2026-07-05"],
    ["20261221T045900Z", "2026-12-20"],
  ]) {
    const [entry] = parseCalendar(`BEGIN:VCALENDAR
BEGIN:VEVENT
UID:example
SUMMARY:zyBooks
DUE:${due}
END:VEVENT
END:VCALENDAR`);
    assert.equal(entry.date, date);
    assert.equal(displayTime(entry.dueTime), "11:59 PM");
    assert.equal(academicWeek(date)[6], date);
  }
});
