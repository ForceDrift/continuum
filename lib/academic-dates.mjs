import { day, datesForWeek } from "./model.mjs";

// CourseLink timestamps and local syllabus times use the Guelph campus clock.
// Keep date-only fields as calendar days, including across DST transitions.
const campus = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function campusClock(now = new Date()) {
  const parts = Object.fromEntries(
    campus.formatToParts(now).map((p) => [p.type, p.value]),
  );
  return {
    date: [parts.year, parts.month, parts.day].join("-"),
    time: parts.hour + ":" + parts.minute,
  };
}
export function academicWeek(date) {
  return datesForWeek(new Date(date + "T12:00"));
}
export function pastDue(item, clock) {
  return (
    !!item.date &&
    !item.done &&
    (item.date < clock.date ||
      (item.date === clock.date && !!item.dueTime && item.dueTime < clock.time))
  );
}
export function displayTime(value) {
  if (!value) return "";
  const [hour, minute] = value.split(":");
  return (
    (Number(hour) % 12 || 12) +
    ":" +
    minute +
    " " +
    (Number(hour) < 12 ? "AM" : "PM")
  );
}
export function weekLabel(week) {
  const first = new Date(week[0] + "T12:00");
  const last = new Date(week[6] + "T12:00");
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).formatRange(first, last);
}
