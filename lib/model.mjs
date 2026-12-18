import { builtin, builtinTabs } from "./tab-registry.mjs";
export const modules = Object.fromEntries(
  builtinTabs.map((t) => [t.id, t.label]),
);
export const stages = Object.fromEntries(
  builtinTabs.map((t) => [t.id, t.stages]),
);
export function itemType(item) {
  if (typeof item === "string") return builtin[item]?.type;
  return builtin[item.kind]?.type || item.tabType;
}
export function hasNotebook(item) {
  return itemType(item) === "notebook";
}
export function isTracker(item) {
  return itemType(item) === "tracker";
}
export function isTask(item) {
  return ["tasks", "schedule"].includes(itemType(item));
}
export function itemLabel(item) {
  return item.tabLabel || modules[item.kind] || item.kind;
}
/** @param {Date|string} now */
export function day(offset = 0, now = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function datesForWeek(now = new Date()) {
  return Array.from({ length: 7 }, (_, i) =>
    day(i - ((now.getDay() + 6) % 7), now),
  );
}

// Resolve relative defaults when creating an entry, never when loading existing work.
export function entryDefaults(tab) {
  const { date, tag, priority, notes, repeat, dueTime } = tab.defaults;
  return {
    date: date === "None" ? "" : day(date === "Tomorrow" ? 1 : 0),
    priority,
    notes,
    tag,
    repeat,
    ...(tab.type === "schedule" && { dueTime }),
    ...(tab.stages.length && { stage: tab.stages[0] }),
  };
}
