"use client";
import { useState } from "react";
import { ArrowUpRight, Check, ChevronRight, RefreshCw } from "lucide-react";
import { CardSpotlight } from "./ui/card-spotlight";
import { Button } from "./ui/button";
import { day } from "../lib/model.mjs";
import type { academicDetails } from "../lib/academics.mjs";

export type Details = ReturnType<typeof academicDetails>;
type Assignment = {
  title: string;
  id: string;
  date: string;
  dueTime?: string;
  done: boolean;
  notes: string;
  feed?: boolean;
  checks: { text: string; done: boolean }[];
};
type CourseState = {
  connected: boolean;
  courseSchedule?: { frequency: "daily"; enabled: false };
  sync?: { time: number; count: number; error?: boolean };
};
type Action = (action: string, data?: unknown) => Promise<boolean>;

function CourseIcon() {
  const [loaded, setLoaded] = useState(false);
  return (
    <span className="course-logo">
      {!loaded && (
        <svg viewBox="0 0 96 43" role="img" aria-label="D2L" fill="#151515">
          <path
            fillRule="evenodd"
            d="M1 2h13c26 0 26 39 0 39H1zm8 7v25h5c15 0 15-25 0-25z"
          />
          <path d="M37 10C39 4 44 1 50 1c8 0 13 4 13 11 0 5-3 9-13 15h14v6H37v-6c13-9 18-12 18-15 0-5-8-6-12 1zM69 2h8v32h18v7H69z" />
          <path fill="#7fc241" d="M37 36h27v5H37z" />
        </svg>
      )}
      <img
        alt="D2L"
        hidden={!loaded}
        referrerPolicy="no-referrer"
        src="https://www.d2l.com/wp-content/uploads/2024/04/D2L-preferred.png"
        onLoad={() => setLoaded(true)}
      />
    </span>
  );
}
function External({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a className="course-link" href={href} target="_blank" rel="noreferrer">
      {children}
      <ArrowUpRight />
    </a>
  );
}
export function CoursePrompt({
  onConnect,
  onPreview,
}: {
  onConnect: (source: HTMLElement) => void;
  onPreview: () => void;
}) {
  return (
    <div className="course-prompt">
      <div className="course-intro">
        <svg
          className="course-stack"
          viewBox="0 0 82 94"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {[18, 9, 0].map((offset, i) => (
            <g
              key={offset}
              transform={`translate(0 ${offset})`}
              opacity={0.32 + i * 0.21}
            >
              <path d="M6 54v4q0 2 3 3l26 11q4 2 8 0l30-16q3-1 3-4v-3" />
              <path
                fill="var(--canvas)"
                d="M8 52 38 37q4-2 8 0l27 10q6 2 0 5L43 68q-4 2-8 0L8 57q-5-2 0-5Z"
              />
            </g>
          ))}
          <g className="course-lid" fill="var(--canvas)">
            <path d="m4 46 2 4q1 2 4 1l31-5q3-.5 5-4L64 9q1-2-2-5L30 14Z" />
            <path d="M5 44 24 11q1-2 4-2.5L60 3q4-.5 2 3L43 40q-1 2-4 2.5L7 48q-4 .5-2-4Z" />
          </g>
        </svg>
        <h2>CourseLink</h2>
        <p>
          Bring your University of Guelph deadlines into one checklist. Open
          assignments, check due dates and track what you’ve finished.
        </p>
        <p>
          Connect with your private calendar link, or try a sample week first.
        </p>
        <div className="course-actions">
          <Button onClick={(e) => onConnect(e.currentTarget)}>
            Connect CourseLink
          </Button>
          <Button variant="outline" onClick={onPreview}>
            Preview week
          </Button>
        </div>
      </div>
    </div>
  );
}
export function CourseSettings({
  state,
  api,
  busy,

  assignments,
}: {
  state: CourseState;
  api: Action;
  busy: boolean;

  assignments: () => void;
}) {
  const [url, setURL] = useState(""),
    [replacing, replace] = useState(false);
  const { connected, sync } = state;
  return (
    <div className="integration">
      <div className="integration-head">
        <CourseIcon />
        <div>
          <h2>CourseLink</h2>
          <small>University of Guelph</small>
        </div>
        <span className="connection">
          {!connected
            ? "Not connected"
            : sync?.error
              ? "Sync failed"
              : sync
                ? "Connected"
                : "Connecting…"}
        </span>
      </div>
      <p>
        Import deadlines when you connect or select Sync now. Checking off an
        item only updates Continuum.
      </p>
      {connected && state.courseSchedule && <small>Daily sync · Paused</small>}
      {connected &&
        sync &&
        (sync.error ? (
          <p role="alert">
            Couldn’t refresh the calendar. Check your subscription link and try
            again.
          </p>
        ) : (
          <p>
            {sync.count} events · Last synced{" "}
            {new Date(sync.time).toLocaleString()}
          </p>
        ))}
      {(!connected || replacing) && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await api("feed", { url: url.trim() })) {
              setURL("");
              replace(false);
            }
          }}
        >
          <label>
            Private calendar subscription URL
            <input
              type="password"
              autoComplete="off"
              required
              value={url}
              placeholder="https://courselink.uoguelph.ca/…"
              onChange={(e) => setURL(e.target.value)}
            />
          </label>
          <small>
            In{" "}
            <External href="https://courselink.uoguelph.ca/">
              CourseLink
            </External>
            , open Calendar → Subscribe → All Calendars and Tasks. Copy the
            subscription link. It stays on this Mac.
          </small>
          <div className="actions">
            <Button disabled={busy || !url.trim()}>
              {busy ? "Syncing…" : "Connect CourseLink"}
            </Button>
            {connected && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  replace(false);
                  setURL("");
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}
      {connected && !replacing && (
        <div className="actions">
          <Button onClick={assignments}>View assignments</Button>
          <Button disabled={busy} variant="outline" onClick={() => api("run")}>
            <RefreshCw />
            Sync now
          </Button>
          <Button variant="ghost" onClick={() => replace(true)}>
            Replace link
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => api("feed", { url: "" })}
          >
            Disconnect
          </Button>
        </div>
      )}
    </div>
  );
}

function deadline(item: Assignment) {
  if (!item.date) return "No due date";
  const d =
    item.date === day()
      ? "Today"
      : item.date === day(1)
        ? "Tomorrow"
        : new Date(item.date + "T12:00").toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            ...(item.date.slice(0, 4) !== day().slice(0, 4)
              ? { year: "numeric" }
              : {}),
          });
  return [d, item.dueTime].filter(Boolean).join(" · ");
}
export function GradeWeight({ weight }: { weight: string }) {
  return (
    <span className="grade" title={weight + " of course grade"}>
      {weight}
      <span className="weight-label"> of grade</span>
    </span>
  );
}
export function AssignmentCard({
  item,
  details,
  open,
  toggle,
}: {
  item: Assignment;
  details?: Details;
  open: (source: HTMLElement) => void;
  toggle: () => void;
}) {
  return (
    <CardSpotlight className={"assignment-card" + (item.done ? " done" : "")}>
      <button
        role="checkbox"
        aria-checked={item.done}
        aria-label={item.title}
        className="box"
        onClick={toggle}
      >
        {item.done && <Check />}
      </button>
      <button
        className="assignment-body"
        onClick={(event) => open(event.currentTarget)}
      >
        <span>
          <strong>{item.title}</strong>
          <small>{details?.course || "Course not set"}</small>
        </span>
        {details?.weight && <GradeWeight weight={details.weight} />}
        <span
          className={
            "deadline" +
            (!item.done && item.date && item.date < day() ? " late" : "")
          }
        >
          {deadline(item)}
        </span>
        <ChevronRight />
      </button>
    </CardSpotlight>
  );
}
export function AssignmentDetail({
  item,
  details,
  edit,
  toggle,
  check,
}: {
  item: Assignment;
  details: Details;
  edit: () => void;
  toggle: () => void;
  check: (index: number) => void;
}) {
  return (
    <div className="assignment-detail">
      <small>
        {details.course || "Course not set"} · {deadline(item)}
        {details.weight && " · " + details.weight + " of grade"}
      </small>
      {item.notes && (
        <>
          <h3>Assignment details</h3>
          <p>{item.notes}</p>
        </>
      )}
      <h3>Where to submit</h3>
      {details.location && <p>{details.location}</p>}
      {details.assignmentURL ? (
        <External href={details.assignmentURL}>Open assignment</External>
      ) : item.feed ? (
        <External href="https://courselink.uoguelph.ca/">
          Open CourseLink
        </External>
      ) : (
        !details.location && <small>No submission location provided.</small>
      )}
      <h3>Rubric</h3>
      {details.rubric ? (
        <p>{details.rubric}</p>
      ) : (
        <small>No rubric provided.</small>
      )}
      {details.rubricURL && (
        <External href={details.rubricURL}>Open rubric</External>
      )}
      <h3>Before you submit</h3>
      {details.tips && <p>{details.tips}</p>}
      {!item.checks.length && !details.tips && (
        <small>
          Check the rubric, file format and submission receipt. Add
          course-specific steps in Edit.
        </small>
      )}
      {item.checks.map((c, i) => (
        <label key={i} className="assignment-step">
          <input type="checkbox" checked={c.done} onChange={() => check(i)} />
          {c.text}
        </label>
      ))}
      <div className="actions">
        <Button onClick={toggle}>
          {item.done ? "Reopen assignment" : "Mark complete"}
        </Button>
        <Button variant="outline" onClick={edit}>
          Edit
        </Button>
      </div>
    </div>
  );
}
