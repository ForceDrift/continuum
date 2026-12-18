import { day, isTracker, isTask } from "./model.mjs";

export function betOccursOn(bet, date) {
  if (!isTracker(bet) || bet.done || date < bet.date) return false;
  if (bet.repeat !== "Weekly") return true;
  return (
    new Date((bet.date || day()) + "T12:00").getDay() ===
    new Date(date + "T12:00").getDay()
  );
}

export const occurrenceId = (bet, date) => bet.id + "_" + date;

/**
 * Future bets are projections. Opening the stack never writes to the store.
 * @template {{id:string,kind:string,date:string,endDate?:string,done:boolean,priority:string,dueTime?:string,source?:string,sourceKind?:string}} T
 * @param {T[]} items
 * @param {string[]} week
 * @param {string} today
 * @param {{hideBets?: boolean}} [options]
 */
export function todoStack(items, week, today, { hideBets = false } = {}) {
  const current = week.includes(today);
  const existing = new Set(items.map((item) => item.id));
  const days = week.map((date) => ({
    date,
    rows: /** @type {T[]} */ ([]),
  }));
  const overdue = /** @type {T[]} */ ([]);
  const undated = /** @type {T[]} */ ([]);
  for (const item of items) {
    if (
      hideBets &&
      (item.kind === "bets" ||
        (item.source && (!item.sourceKind || item.sourceKind === "bets")))
    )
      continue;
    if (isTracker(item)) {
      for (const group of days) {
        if (group.date < (item.date || today) || !betOccursOn(item, group.date))
          continue;
        if (!existing.has(occurrenceId(item, group.date)))
          group.rows.push(item);
      }
      continue;
    }
    if (!item.date) {
      if (current && !item.done && isTask(item)) undated.push(item);
      continue;
    }
    if (item.endDate && item.endDate > item.date) {
      let matched = false;
      for (const group of days) {
        if (group.date >= item.date && group.date <= item.endDate) {
          group.rows.push(item);
          matched = true;
        }
      }
      if (!matched && current && !item.done && item.endDate < week[0])
        overdue.push(item);
      continue;
    }
    const group = days.find((g) => g.date === item.date);
    if (group) group.rows.push(item);
    else if (current && !item.done && item.date < week[0]) overdue.push(item);
  }
  const order = (item) =>
    item.source || isTracker(item) ? 2 : item.priority === "High" ? 0 : 1;
  for (const group of days)
    group.rows.sort(
      (a, b) =>
        order(a) - order(b) ||
        (a.dueTime || "z").localeCompare(b.dueTime || "z"),
    );
  overdue.sort((a, b) => b.date.localeCompare(a.date));
  return { days, overdue, undated };
}
