"use client";
import { Check, Plus } from "lucide-react";
import { courseCode } from "../lib/academics.mjs";
import { displayTime, pastDue } from "../lib/academic-dates.mjs";
import { modules, isTracker, itemLabel } from "../lib/model.mjs";
import { betDetails } from "../lib/bet-picks.mjs";
import { PickLink, type Pick } from "./bet-picks";
import { formatDateRange } from "./date-range-picker";
import { todoStack } from "../lib/todo-stack.mjs";
import { WeekPicker } from "./assignment-schedule";
import { deadline } from "./academics";
import { Button } from "./ui/button";
import styles from "./todo-stack.module.css";

function StackMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={styles.mark}
    >
      <path d="M0 3h5l8 18H8z" />
      <path d="M7 3h5l8 18h-5z" />
      <path d="M14 3h5l5 11h-5z" />
    </svg>
  );
}

export function StackButton({
  active,
  small,
  onClick,
}: {
  active: boolean;
  small: boolean;
  onClick: () => void;
}) {
  return (
    <button
      title="To-do stack (\)"
      aria-label="To-do stack"
      aria-keyshortcuts={"\\"}
      aria-current={active ? "page" : undefined}
      className={styles.shortcut + (active ? " active" : "")}
      onClick={onClick}
    >
      <StackMark />
      <span>To-do stack</span>
      {!small && <kbd aria-hidden="true">{"\\"}</kbd>}
    </button>
  );
}

type StackItem = {
  id: string;
  title: string;
  date: string;
  endDate?: string;
  kind: string;
  sourceKind?: string;
  done: boolean;
  source?: string;
  pick?: Pick;
  priority: string;
  tag: string;
  dueTime?: string;
  checks: { done: boolean }[];
};
type Props<T extends StackItem> = {
  items: T[];
  today: string;
  week: string[];
  clock: { date: string; time: string };
  changeWeek: (date: string) => void;
  create: (date: string) => void;
  addBet: () => void;
  open: (item: T) => void;
  toggle: (item: T, date: string) => void;
  hideBets?: boolean;
  toggleBets?: () => void;
  busy: boolean;
};

export function TodoStack<T extends StackItem>({
  items,
  today,
  week,
  clock,
  changeWeek,
  create,
  addBet,
  open,
  toggle,
  hideBets = false,
  toggleBets,
  busy,
}: Props<T>) {
  const { days, overdue, undated } = todoStack(items, week, today, {
    hideBets,
  });
  const rows = days.flatMap((group) => group.rows);
  const complete = rows.filter((item) => item.done).length;
  const current = week.includes(today);
  function entry(item: T, date: string, showDate = false) {
    const bet = isTracker(item) || !!item.source;
    const { title, pick } = isTracker(item) ? betDetails(item, date) : item;
    const label = bet
      ? item.source
        ? item.sourceKind && item.sourceKind !== "bets"
          ? item.tag
          : modules.bets
        : itemLabel(item)
      : item.kind === "school"
        ? courseCode(item.tag) || item.tag || "Assignment"
        : item.kind === "tasks"
          ? item.tag
          : itemLabel(item);
    const hasRange = !!item.endDate && item.endDate > item.date;
    const late =
      item.kind === "school" && !hasRange
        ? pastDue(item, clock)
        : !item.done &&
          !!(hasRange ? item.endDate : date) &&
          (hasRange ? item.endDate! : date) < today;
    return (
      <div key={item.id} className={styles.row + (item.done ? " done" : "")}>
        <button
          className="box"
          aria-label={
            (item.done ? "Reopen " : "Complete ") + title + " " + date
          }
          aria-pressed={item.done}
          disabled={busy}
          onClick={() => toggle(item, date)}
        >
          {item.done && <Check />}
        </button>
        <button
          className={styles.open}
          onClick={() => open(item)}
          title={isTracker(item) ? "Edit recurring item" : item.title}
        >
          <strong>{title}</strong>
          {!!item.checks.length && (
            <span>
              {item.checks.filter((c) => c.done).length}/{item.checks.length}
            </span>
          )}
          {label && (
            <span className={styles.tag} data-bet={bet}>
              {bet && <StackMark />}
              {label}
            </span>
          )}
          {(showDate || hasRange || item.dueTime) && (
            <time className={late ? "late" : undefined}>
              {hasRange
                ? formatDateRange(item.date, item.endDate)
                : showDate
                  ? deadline(item, today)
                  : displayTime(item.dueTime)}
            </time>
          )}
        </button>
        <PickLink pick={pick} compact />
      </div>
    );
  }
  return (
    <section className={styles.page}>
      <div className="title">
        <h1>To-do stack</h1>
        <div className="grow" />
        <Button variant="outline" onClick={addBet}>
          New bet
        </Button>
        <Button onClick={() => create(current ? today : week[0])}>
          <Plus />
          New to-do
        </Button>
      </div>
      <div className={styles.toolbar}>
        <WeekPicker week={week} current={current} change={changeWeek} />
        <div className={styles.toolbarRight}>
          {toggleBets && (
            <button
              type="button"
              className={styles.betToggle}
              aria-pressed={!hideBets}
              onClick={toggleBets}
              title={
                hideBets
                  ? "Show Asymmetric Bets in To-do stack"
                  : "Hide Asymmetric Bets from To-do stack"
              }
            >
              <StackMark />
              <span>{hideBets ? "Bets hidden" : "Asymmetric Bets"}</span>
            </button>
          )}
          {!!rows.length && (
            <div className={styles.summary}>
              <progress
                value={complete}
                max={rows.length}
                aria-label="Week progress"
              />
              {complete} of {rows.length} done
            </div>
          )}
        </div>
      </div>
      {!!overdue.length && (
        <details className={styles.extra}>
          <summary>Overdue from earlier weeks · {overdue.length}</summary>
          {overdue.map((item) => entry(item, item.date, true))}
        </details>
      )}
      <div key={week[0]} className={styles.days}>
        {days.map(({ date, rows }) => {
          const d = new Date(date + "T12:00");
          const weekday = d.toLocaleDateString("en-US", { weekday: "long" });
          const short = d.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          });
          const addLabel = "Add to-do for " + weekday + ", " + short;
          return (
            <div
              className={styles.day}
              key={date}
              data-today={date === today}
              role="group"
              aria-label={weekday + ", " + short}
            >
              <h2>
                {weekday}
                <time dateTime={date}>{short}</time>
                {date === today && <span>Today</span>}
              </h2>
              <div className={styles.list}>
                {rows.length ? (
                  rows.map((item) => entry(item, date))
                ) : (
                  <button
                    className={styles.empty}
                    onClick={() => create(date)}
                    aria-label={addLabel}
                  >
                    <Plus />
                    Add to-do
                  </button>
                )}
              </div>
              {!!rows.length && (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={addLabel}
                  title={addLabel}
                  onClick={() => create(date)}
                >
                  <Plus />
                </Button>
              )}
            </div>
          );
        })}
      </div>
      {!!undated.length && (
        <details className={styles.extra}>
          <summary>No due date · {undated.length}</summary>
          {undated.map((item) => entry(item, ""))}
        </details>
      )}
    </section>
  );
}
