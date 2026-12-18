"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarRange, ChevronLeft, ChevronRight, X } from "lucide-react";
import { day } from "../lib/model.mjs";
import styles from "./date-range-picker.module.css";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function parseYmd(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

function toYmd(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}

function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1, 12);
  const mondayOffset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - mondayOffset, 12);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return {
      ymd: toYmd(d),
      dayNum: d.getDate(),
      outside: d.getMonth() !== month,
    };
  });
}

export function formatDateRange(start: string, end?: string) {
  if (!start) return "";
  const fmt = (ymd: string, includeYear: boolean) =>
    parseYmd(ymd).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      ...(includeYear ? { year: "numeric" } : {}),
    });
  if (!end || end <= start) return fmt(start, true);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${fmt(start, !sameYear)} – ${fmt(end, true)}`;
}

type Props = {
  start: string;
  end?: string;
  onChange: (range: { date: string; endDate: string }) => void;
  placeholder?: string;
};

export function DateRangePicker({
  start,
  end = "",
  onChange,
  placeholder = "Select expected date range",
}: Props) {
  const today = day();
  const [open, setOpen] = useState(false);
  const initialMonth = parseYmd(start || today);
  const [cursor, setCursor] = useState(() => ({
    year: initialMonth.getFullYear(),
    month: initialMonth.getMonth(),
  }));
  const [dragAnchor, setDragAnchor] = useState<string | null>(null);
  const [dragHover, setDragHover] = useState<string | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    function updatePosition() {
      const trigger = wrapRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const width = 288;
      const estHeight = popoverRef.current?.offsetHeight || 310;
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      const top =
        spaceBelow >= estHeight || rect.top < estHeight + 12
          ? Math.min(rect.bottom + 6, window.innerHeight - estHeight - 8)
          : Math.max(8, rect.top - estHeight - 6);
      const left = Math.max(
        8,
        Math.min(rect.left, window.innerWidth - width - 8),
      );
      setPos({ top, left });
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDocDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        wrapRef.current &&
        !wrapRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!dragAnchor) return;
    function finishDrag() {
      if (!dragAnchor) return;
      const target = dragHover || dragAnchor;
      if (target !== dragAnchor) {
        const [a, b] =
          dragAnchor <= target ? [dragAnchor, target] : [target, dragAnchor];
        onChange({ date: a, endDate: b });
      } else {
        // Single click: if we already have a single start date and user clicked a different date, complete the range
        if (start && !end && target !== start) {
          const [a, b] = start <= target ? [start, target] : [target, start];
          onChange({ date: a, endDate: b });
        } else {
          onChange({ date: target, endDate: "" });
        }
      }
      setDragAnchor(null);
      setDragHover(null);
    }
    window.addEventListener("pointerup", finishDrag);
    return () => window.removeEventListener("pointerup", finishDrag);
  }, [dragAnchor, dragHover, start, end, onChange]);

  const activeStart =
    dragAnchor && dragHover
      ? dragAnchor <= dragHover
        ? dragAnchor
        : dragHover
      : start;
  const activeEnd =
    dragAnchor && dragHover
      ? dragAnchor <= dragHover
        ? dragHover
        : dragAnchor
      : end;

  const cells = monthGrid(cursor.year, cursor.month);
  const monthTitle = new Date(
    cursor.year,
    cursor.month,
    1,
    12,
  ).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  function stepMonth(delta: number) {
    setCursor((c) => {
      const next = new Date(c.year, c.month + delta, 1, 12);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!dragAnchor) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const ymd = el?.closest("[data-ymd]")?.getAttribute("data-ymd");
    if (ymd && ymd !== dragHover) setDragHover(ymd);
  }

  const label = formatDateRange(start, end);

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <div className={styles.triggerRow}>
        <button
          type="button"
          className={styles.trigger}
          aria-expanded={open}
          onClick={() => {
            if (!open) {
              const base = parseYmd(start || today);
              setCursor({
                year: base.getFullYear(),
                month: base.getMonth(),
              });
            }
            setOpen((v) => !v);
          }}
        >
          <CalendarRange />
          <span
            className={
              styles.triggerText + (label ? "" : " " + styles.placeholder)
            }
          >
            {label || placeholder}
          </span>
        </button>
        {start && (
          <button
            type="button"
            className={styles.clearBtn}
            aria-label="Clear date range"
            title="Clear date range"
            onClick={() => onChange({ date: "", endDate: "" })}
          >
            <X />
          </button>
        )}
      </div>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            data-date-range-popover="true"
            className={styles.popover}
            style={
              pos
                ? { top: pos.top, left: pos.left }
                : { top: -9999, left: -9999, visibility: "hidden" }
            }
            role="dialog"
            aria-label="Expected date range calendar"
          >
          <div className={styles.header}>
            <span className={styles.monthLabel}>{monthTitle}</span>
            <div className={styles.navGroup}>
              <button
                type="button"
                className={styles.todayBtn}
                onClick={() => {
                  const t = parseYmd(today);
                  setCursor({ year: t.getFullYear(), month: t.getMonth() });
                }}
              >
                Today
              </button>
              <button
                type="button"
                className={styles.navBtn}
                aria-label="Previous month"
                onClick={() => stepMonth(-1)}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                className={styles.navBtn}
                aria-label="Next month"
                onClick={() => stepMonth(1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>

          <div className={styles.weekdays} aria-hidden="true">
            {WEEKDAYS.map((w) => (
              <div key={w} className={styles.weekday}>
                {w}
              </div>
            ))}
          </div>

          <div className={styles.grid} onPointerMove={handlePointerMove}>
            {cells.map(({ ymd, dayNum, outside }) => {
              const isStart = !!activeStart && ymd === activeStart;
              const isEnd =
                !!activeEnd && activeEnd >= activeStart && ymd === activeEnd;
              const inRange =
                !!activeStart &&
                !!activeEnd &&
                ymd >= activeStart &&
                ymd <= activeEnd;
              const classes = [
                styles.day,
                outside ? styles.outside : "",
                ymd === today ? styles.today : "",
                inRange ? styles.inRange : "",
                isStart ? styles.rangeStart : "",
                isEnd || (isStart && !activeEnd) ? styles.rangeEnd : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <button
                  key={ymd}
                  type="button"
                  data-ymd={ymd}
                  className={classes}
                  aria-label={ymd}
                  aria-pressed={isStart || isEnd || inRange}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setDragAnchor(ymd);
                    setDragHover(ymd);
                  }}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          <div className={styles.footer}>
            <span className={styles.hint}>
              {dragAnchor
                ? formatDateRange(activeStart, activeEnd)
                : label || "Drag or click two dates"}
            </span>
            <div className={styles.actions}>
              {start && (
                <button
                  type="button"
                  className={styles.footerBtn}
                  onClick={() => onChange({ date: "", endDate: "" })}
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                className={styles.footerBtn + " " + styles.doneBtn}
                onClick={() => setOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}
