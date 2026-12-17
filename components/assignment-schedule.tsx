"use client";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Upload,
  BookOpen,
} from "lucide-react";
import { courseCode } from "../lib/academics.mjs";
import { displayTime, pastDue, weekLabel } from "../lib/academic-dates.mjs";
import { day } from "../lib/model.mjs";
import { Button } from "./ui/button";
import { CardSpotlight } from "./ui/card-spotlight";
import {
  AssignmentDetail,
  GradeWeight,
  type Assignment,
  type Details,
} from "./academics";
import styles from "./assignment-schedule.module.css";

export function WeekPicker({
  week,
  current,
  change,
}: {
  week: string[];
  current: boolean;
  change: (date: string) => void;
}) {
  return (
    <div className={styles.picker}>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Previous week"
        onClick={() => change(day(-7, week[0] + "T12:00"))}
      >
        <ChevronLeft />
      </Button>
      <span aria-live="polite">{weekLabel(week)}</span>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Next week"
        onClick={() => change(day(7, week[0] + "T12:00"))}
      >
        <ChevronRight />
      </Button>
      {!current && (
        <Button variant="outline" onClick={() => change("")}>
          This week
        </Button>
      )}
    </div>
  );
}

type ScheduleProps<T extends Assignment> = {
  items: T[];
  details?: Record<string, Details>;
  clock: { date: string; time: string };
  edit: (item: T) => void;
  save: (
    change: Pick<Assignment, "id"> &
      Partial<Pick<Assignment, "checks" | "done">>,
  ) => void;
};
export function AssignmentSchedule<T extends Assignment>({
  items,
  details,
  clock,
  edit,
  save,
}: ScheduleProps<T>) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const entries = groups.get(item.date) || [];
    entries.push(item);
    groups.set(item.date, entries);
  }
  return (
    <>
      {Array.from(groups, ([date, entries]) => {
        const d = new Date(date + "T12:00");
        return (
          <div className={styles.group} key={date}>
            <h2>
              {date ? (
                <>
                  <time dateTime={date}>
                    {d.toLocaleDateString("en-US", { weekday: "long" })}
                  </time>
                  <span>
                    {d.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      ...(date.slice(0, 4) !== clock.date.slice(0, 4)
                        ? { year: "numeric" }
                        : {}),
                    })}
                  </span>
                  {date === clock.date && (
                    <span className={styles.today}>Today</span>
                  )}
                </>
              ) : (
                "No due date"
              )}
            </h2>
            {entries.map((item) => (
              <AssignmentRow
                key={item.id}
                item={item}
                details={details?.[item.id]}
                late={pastDue(item, clock)}
                edit={() => edit(item)}
                toggle={() => save({ id: item.id, done: !item.done })}
                check={(index) =>
                  save({
                    id: item.id,
                    checks: item.checks.map((c, i) =>
                      i === index ? { ...c, done: !c.done } : c,
                    ),
                  })
                }
              />
            ))}
          </div>
        );
      })}
    </>
  );
}
function AssignmentRow({
  item,
  details,
  edit,
  toggle,
  check,
  late,
}: {
  item: Assignment;
  details?: Details;
  edit: () => void;
  toggle: () => void;
  check: (index: number) => void;
  late: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const reduced = useReducedMotion();
  const course = details?.course || "";
  const name = [course, item.title].filter(Boolean).join(" ");
  const isSession =
    /\b(lab|tutorial|seminar|test|midterm|exam)\b/i.test(item.title) &&
    !/\b(report|submit|due)\b/i.test(item.title);
  const location = details?.location?.replace(/^(?:Location|Where):\s*/i, "");
  const href = details?.assignmentURL;
  const dropbox = href && /\/dropbox\//i.test(href);
  const LinkIcon = dropbox ? Upload : FileText;
  return (
    <CardSpotlight className={styles.card}>
      <div className={styles.row}>
        <button
          className={styles.check}
          role="checkbox"
          aria-checked={item.done}
          aria-label={name}
          onClick={toggle}
        >
          {item.done && <Check />}
        </button>
        <button
          className={styles.summary}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <span className={styles.name}>
            {course && (
              <span title={course}>{courseCode(course) || course}</span>
            )}
            {item.title}
            {(item.recurring || item.inferred || item.enriched) && (
              <small>
                {[
                  item.recurring && "Repeats",
                  (item.inferred || item.enriched) && "Verify with CourseLink",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            )}
          </span>
          {details?.weight && <GradeWeight weight={details.weight} />}
          <span className={styles.when}>
            {item.date && (
              <span className={late ? "late" : ""}>
                {item.dueTime
                  ? (isSession ? "" : "Due ") + displayTime(item.dueTime)
                  : "No time listed"}
              </span>
            )}
            {location && !location.includes("https://") && (
              <small title={location}>{location}</small>
            )}
          </span>
        </button>
        {(href || details?.rubricURL) && (
          <div className={styles.tools}>
            {href && (
              <Button asChild size="icon" variant="outline">
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={
                    "Open " +
                    (dropbox ? "Dropbox" : "course material") +
                    " for " +
                    name
                  }
                  title={dropbox ? "Dropbox" : "Course material"}
                >
                  <LinkIcon />
                </a>
              </Button>
            )}
            {details?.rubricURL && details.rubricURL !== href && (
              <Button asChild size="icon" variant="outline">
                <a
                  href={details.rubricURL}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={"Open rubric for " + name}
                  title="Rubric"
                >
                  <BookOpen />
                </a>
              </Button>
            )}
          </div>
        )}
      </div>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            className={styles.expansion}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{
              duration: reduced ? 0 : 0.26,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <div className={styles.detail}>
              {details ? (
                <AssignmentDetail
                  item={item}
                  details={details}
                  edit={edit}
                  toggle={toggle}
                  check={check}
                />
              ) : (
                <Button variant="outline" onClick={edit}>
                  Edit assignment
                </Button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </CardSpotlight>
  );
}
