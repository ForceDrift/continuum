import { z } from "zod";
import { courseCode, courseTerm } from "./academics.mjs";

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const date = z.iso.date();
const meeting = z.object({
  weekday: z.number().int().min(0).max(6),
  start: clock,
  end: clock.optional(),
  room: z.string().trim().max(150).default(""),
  from: date.optional(),
  until: date.optional(),
  skip: z.array(date).default([]),
});
const weekday = (d) => new Date(d + "T12:00Z").getUTCDay();
const add = (d, days) =>
  new Date(Date.parse(d) + days * 86400000).toISOString().slice(0, 10);

function bounded(term, from, until) {
  const [start, end] = { W: [1, 5], S: [4, 9], F: [8, 12] }[term[0]] || [];
  return (
    from &&
    until &&
    from <= until &&
    until <= add(from, 180) &&
    from.startsWith("20" + term.slice(1)) &&
    until.startsWith("20" + term.slice(1)) &&
    Number(from.slice(5, 7)) >= start &&
    Number(until.slice(5, 7)) <= end
  );
}

export function manualSchedule(input) {
  const { name, section, from, until, start, end, room, skip } = z
    .object({
      name: z.string(),
      section: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9]{1,6}$/),
      from: date,
      until: date,
      start: clock,
      end: clock.optional(),
      room: z.string().optional(),
      skip: z.array(date).max(30).default([]),
    })
    .parse(input);
  const course = courseCode(name),
    term = courseTerm(name);
  if (
    !course ||
    !term ||
    !bounded(term, from, until) ||
    weekday(from) !== weekday(until) ||
    (end && end <= start) ||
    skip.some((d) => d < from || d > until || weekday(d) !== weekday(from))
  )
    throw Error("Invalid lab range");
  const slot = meeting.parse({
    weekday: weekday(from),
    start,
    end,
    room,
    from,
    until,
    skip,
  });
  return { course, term, section, manual: true, labs: [], meetings: [slot] };
}

export function effectiveSections(registered, manual = []) {
  return [
    ...registered.filter(
      (r) => !manual.some((m) => m.course === r.course && m.term === r.term),
    ),
    ...manual,
  ];
}

// Older saved WebAdvisor timetables only contain a display string.
export function labSlots(timetable) {
  if (!timetable) return [];
  if (timetable.meetings?.length) return timetable.meetings;
  const slots = [];
  for (const label of timetable.labs || []) {
    const parts = label.match(
      /^(?:IP\s*)?lab(?:oratory)?\s+(\w+)\s+(\d{1,2}):(\d{2})\s*(am|pm)?$/i,
    );
    if (!parts) continue;
    const weekday = [
      ["sun"],
      ["mon", "m"],
      ["tue", "t"],
      ["wed", "w"],
      ["thu", "th", "r"],
      ["fri", "f"],
      ["sat"],
    ].findIndex((days) => days.includes(parts[1].slice(0, 3).toLowerCase()));
    const hour = parts[4]
      ? (Number(parts[2]) % 12) + (/pm/i.test(parts[4]) ? 12 : 0)
      : Number(parts[2]);
    if (weekday >= 0)
      slots.push({
        weekday,
        start: String(hour).padStart(2, "0") + ":" + parts[3],
      });
  }
  return slots;
}

export function labEvents(
  tag,
  timetable,
  rules,
  warnings,
  labCourses = new Set(),
) {
  const rows = new Map();
  for (const raw of labSlots(timetable)) {
    const parsed = meeting.safeParse(raw);
    if (!parsed.success) continue;
    const slot = parsed.data;
    const matching = timetable.manual
      ? []
      : rules.filter((r) => r.section === timetable.section);
    const schedules = matching.filter((r) =>
      bounded(timetable.term, r.from, r.until),
    );
    const skip = new Set([...slot.skip, ...matching.flatMap((r) => r.skip)]);
    for (const rule of schedules.length ? schedules : [{}]) {
      const from = !slot.from || rule.from > slot.from ? rule.from : slot.from;
      const until =
        !slot.until || rule.until < slot.until ? rule.until : slot.until;
      if (!bounded(timetable.term, from, until)) {
        warnings.add(
          timetable.course +
            " · Check the lab date range in Manage CourseLink.",
        );
        continue;
      }
      labCourses.add(tag);
      const first = add(from, (slot.weekday - weekday(from) + 7) % 7);
      const interval = rule.interval === 14 ? 14 : 7;
      const anchor =
        rule.from &&
        add(rule.from, (slot.weekday - weekday(rule.from) + 7) % 7);
      const begin =
        interval === 14 &&
        (Date.parse(first) - Date.parse(anchor)) % (14 * 86400000)
          ? add(first, 7)
          : first;
      for (let date = begin; date <= until; date = add(date, interval)) {
        if (skip.has(date)) continue;
        const source = timetable.manual ? "Saved lab schedule" : "WebAdvisor";
        const brightSource = [
          "lab",
          timetable.course,
          timetable.term,
          timetable.section,
        ].join(":");
        const uid = [brightSource, date, slot.start].join(":");
        rows.set(uid, {
          uid,
          brightSource,
          tag,
          date,
          dueTime: slot.start,
          location: slot.room,
          section: timetable.section,
          sourceTitle: source,
          scheduledLab: true,
          inferred: true,
          recurring: true,
          meeting: true,
          title: "In-person lab",
          notes: [
            source +
              " · Section " +
              timetable.section +
              " · " +
              slot.start +
              (slot.end ? "–" + slot.end : "") +
              " ET",
            rule.evidence,
          ]
            .filter(Boolean)
            .join("\n"),
        });
      }
    }
  }
  return [...rows.values()];
}
