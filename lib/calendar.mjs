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
    ? day(0, date + "T" + m.slice(4).join(":") + "Z")
    : date;
}
export function parseCalendar(raw) {
  const text = raw.replace(/\r?\n[ \t]/g, "").replaceAll("\r", "");
  if (!text.includes("BEGIN:VCALENDAR") || !text.includes("END:VCALENDAR"))
    throw Error("Invalid feed");
  const events = [];
  for (const block of text.split("BEGIN:VEVENT").slice(1)) {
    if (!block.includes("END:VEVENT")) throw Error("Incomplete feed");
    const f = {};
    for (const line of block.split("END:VEVENT")[0].split("\n")) {
      const i = line.indexOf(":");
      if (i > 0) f[line.slice(0, i).split(";")[0]] = line.slice(i + 1);
    }
    if (f.STATUS === "CANCELLED") continue;
    const key = ["DUE", "DTEND", "DTSTART"].find((k) => f[k]);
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
    const time = f[key].match(/T(\d\d)(\d\d)(\d\d)(Z)?$/);
    const dueTime = time
      ? time[4]
        ? new Date(
            calendarDate(f[key].slice(0, 8), "DTSTART") +
              "T" +
              time.slice(1, 4).join(":") +
              "Z",
          )
            .toTimeString()
            .slice(0, 5)
        : time[1] + ":" + time[2]
      : "";
    events.push({
      uid: f.UID + "|" + (f["RECURRENCE-ID"] || ""),
      title,
      notes,
      dueTime,
      calendarCourse: course.trim(),
      calendarURL: clean(f.URL || ""),
      calendarLocation: clean(f.LOCATION || ""),
      date: calendarDate(f[key], key),
    });
  }
  return events;
}
