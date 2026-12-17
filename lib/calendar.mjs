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
    events.push({
      uid: f.UID + "|" + (f["RECURRENCE-ID"] || ""),
      title: clean(f.SUMMARY),
      notes: clean(f.DESCRIPTION || ""),
      date: calendarDate(f[key], key),
    });
  }
  return events;
}
