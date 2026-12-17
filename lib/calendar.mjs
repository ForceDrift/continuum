import { campusClock } from "./academic-dates.mjs";
import { courseCode } from "./academics.mjs";
import { day } from "./model.mjs";
export function feedURL(value) {
  const url = new URL(value.replace(/^webcal:/i, "https:"));
  if (
    url.protocol !== "https:" ||
    url.hostname !== "courselink.uoguelph.ca" ||
    url.port ||
    url.username ||
    url.password
  )
    throw Error("Use a CourseLink HTTPS calendar subscription URL.");
  return url.toString();
}
function calendarDate(value, field) {
  const m = value.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)Z?)?$/);
  if (!m) throw Error("Invalid event date");
  const date = m.slice(1, 4).join("-");
  if (!m[4]) return field === "DTEND" ? day(-1, date + "T12:00") : date;
  return value.endsWith("Z")
    ? campusClock(new Date(date + "T" + m.slice(4).join(":") + "Z")).date
    : date;
}

// Apply exceptions to original start dates, even if a lab moves to another day.
function occurrences(fields, overrides) {
  const { UID, DTSTART, RRULE, EXDATE } = fields;
  const replacement = fields["RECURRENCE-ID"];
  if (replacement)
    return [{ offset: 0, key: calendarDate(replacement, "DTSTART") }];
  if (!RRULE || !DTSTART) return [{ offset: 0, key: "" }];
  const rule = Object.fromEntries(RRULE.split(";").map((s) => s.split("=")));
  const weekdays = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  const next = new Date(calendarDate(DTSTART, "DTSTART") + "T12:00");
  const start = next.getDay();
  const byDay = rule.BYDAY?.split(",").map((s) => weekdays.indexOf(s)) || [
    start,
  ];
  if (
    !["DAILY", "WEEKLY"].includes(rule.FREQ) ||
    byDay.includes(-1) ||
    Object.keys(rule).some(
      (k) =>
        !["FREQ", "COUNT", "UNTIL", "BYDAY", "WKST", "INTERVAL"].includes(k),
    )
  )
    return [{ offset: 0, key: "" }];
  const weekStart = weekdays.indexOf(rule.WKST || "MO");
  const firstWeekOffset = (start - weekStart + 7) % 7;
  const interval = Number(rule.INTERVAL || 1);
  const until = rule.UNTIL ? calendarDate(rule.UNTIL, "DTSTART") : day(180);
  const skip = new Set((EXDATE || []).map((d) => calendarDate(d, "DTSTART")));
  const result = [];
  let remaining = Number(rule.COUNT || Infinity);
  for (
    let offset = 0;
    offset <= 3660 && remaining > 0;
    offset++, next.setDate(next.getDate() + 1)
  ) {
    const key = day(0, next);
    if (key > until && (!rule.COUNT || rule.UNTIL)) break;
    if (rule.FREQ === "WEEKLY") {
      if (
        !byDay.includes(next.getDay()) ||
        Math.floor((offset + firstWeekOffset) / 7) % interval
      )
        continue;
    } else if (
      offset % interval ||
      (rule.BYDAY && !byDay.includes(next.getDay()))
    )
      continue;
    remaining--;
    if (!skip.has(key) && !overrides.has(UID + "|" + key))
      result.push({ offset, key });
  }
  return result;
}
export function parseCalendar(raw) {
  const text = raw.replace(/\r?\n[ \t]/g, "").replaceAll("\r", "");
  if (!text.includes("BEGIN:VCALENDAR") || !text.includes("END:VCALENDAR"))
    throw Error("Invalid feed");
  const events = [],
    blocks = [],
    overrides = new Set();
  for (const block of text.split("BEGIN:VEVENT").slice(1)) {
    if (!block.includes("END:VEVENT")) throw Error("Incomplete feed");
    const f = {};
    for (const line of block.split("END:VEVENT")[0].split("\n")) {
      const i = line.indexOf(":");
      if (i <= 0) continue;
      const name = line.slice(0, i).split(";")[0];
      if (name === "EXDATE")
        (f.EXDATE ??= []).push(...line.slice(i + 1).split(","));
      else f[name] = line.slice(i + 1);
    }
    if (f["RECURRENCE-ID"])
      overrides.add(f.UID + "|" + calendarDate(f["RECURRENCE-ID"], "DTSTART"));
    if (f.STATUS !== "CANCELLED") blocks.push(f);
  }
  for (const f of blocks) {
    const isLab =
      /\b(?:lab|laboratory|tutorial|seminar)\b/i.test(f.SUMMARY || "") &&
      !/\b(?:due|report|submit)\b/i.test(f.SUMMARY);
    const key = (
      isLab ? ["DUE", "DTSTART", "DTEND"] : ["DUE", "DTEND", "DTSTART"]
    ).find((k) => f[k]);
    if (!key || !f.UID || !f.SUMMARY) continue;
    const clean = (s) => s.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
    const title = clean(f.SUMMARY);
    const notes = clean(f.DESCRIPTION || f["X-ALT-DESC"] || "")
      .replace(
        /<a\b[^>]*href=["'](https:\/\/[^"']+)["'][^>]*>(.*?)<\/a>/gi,
        "$2 $1",
      )
      .replace(/<br\s*\/?>|<\/p>/gi, "\n")
      .replace(/<[^>]*>/g, "")
      .replaceAll("&amp;", "&")
      .replaceAll("&nbsp;", " ");
    const course =
      clean(f["X-COURSE-NAME"] || f.CATEGORIES || "")
        .split(",")
        .find((c) => courseCode(c)) ||
      notes.match(/^Course:\s*(.+)/im)?.[1] ||
      title.match(/\[([^\]]*?[A-Z]{2,5}\s*\*?\s*\d{4}[^\]]*)\]/i)?.[1] ||
      courseCode(title) ||
      title.match(/\[([^\]]+)\]/)?.[1] ||
      clean(f.CATEGORIES || "");
    for (const instance of occurrences(f, overrides)) {
      const rawDate = calendarDate(f[key].slice(0, 8), "DTSTART");
      const shifted =
        day(instance.offset, rawDate + "T12:00").replaceAll("-", "") +
        f[key].slice(8);
      const time = shifted.match(/T(\d\d)(\d\d)(\d\d)(Z)?$/);
      const dueTime = time
        ? time[4]
          ? campusClock(
              new Date(
                calendarDate(shifted.slice(0, 8), "DTSTART") +
                  "T" +
                  time.slice(1, 4).join(":") +
                  "Z",
              ),
            ).time
          : time[1] + ":" + time[2]
        : "";
      events.push({
        uid: f.UID + "|" + instance.key,
        recurring: !!instance.key,
        title,
        notes,
        dueTime,
        calendarCourse: course.trim(),
        calendarURL: clean(f.URL || ""),
        calendarLocation: clean(f.LOCATION || ""),
        date: calendarDate(shifted, key),
      });
    }
  }
  return events;
}
