"use client";
import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  FileText,
  RefreshCw,
  X,
} from "lucide-react";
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
  syllabi?: string[];
};
type Action = (action: string, data?: unknown) => Promise<boolean>;

function CourseIcon() {
  const [loaded, setLoaded] = useState(false);
  return (
    <span className="course-logo" aria-hidden>
      {!loaded && <b className="cl-fallback">CL</b>}
      <img
        width="28"
        height="28"
        alt=""
        hidden={!loaded}
        referrerPolicy="no-referrer"
        src="https://courselink.uoguelph.ca/favicon.ico"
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
export function CoursePrompt({ onConnect }: { onConnect: () => void }) {
  return (
    <div className="course-prompt">
      <CourseIcon />
      <div>
        <h2>Connect CourseLink</h2>
        <p>
          Bring your course deadlines into one checklist. Add a syllabus to see
          grade weights and rubric details.
        </p>
      </div>
      <Button onClick={onConnect}>Connect CourseLink</Button>
    </div>
  );
}
export function CourseSettings({
  state,
  api,
  busy,
  courses,
  assignments,
}: {
  state: CourseState;
  api: Action;
  busy: boolean;
  courses: string[];
  assignments: () => void;
}) {
  const [url, setURL] = useState(""),
    [course, setCourse] = useState(""),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [reading, setReading] = useState(false),
    [replacing, replace] = useState(false);
  const { connected, sync, syllabi = [] } = state;
  async function read(file: File) {
    setReading(true);
    setError("");
    try {
      if (file.size > 10 * 1024 * 1024)
        throw Error("Choose a file under 10 MB.");
      let content;
      if (file.name.toLowerCase().endsWith(".pdf")) {
        const result = await fetch("/api/syllabus", {
          method: "POST",
          headers: { "Content-Type": "application/pdf" },
          body: file,
        });
        if (!result.ok)
          throw Error(
            result.status === 503
              ? "PDF import requires Poppler. Paste your syllabus below instead."
              : "No readable PDF text. Paste the syllabus below.",
          );
        content = (await result.json()).text;
      } else content = await file.text();
      if (!content.trim() || content.length > 500000)
        throw Error("Paste the relevant assessment section below.");
      setText(content);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this file.");
    } finally {
      setReading(false);
    }
  }
  return (
    <div className="academic-settings">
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
        {connected && state.courseSchedule && (
          <small>Daily sync · Paused</small>
        )}
        {connected &&
          sync &&
          (sync.error ? (
            <p role="alert">
              Couldn’t refresh the calendar. Check your subscription link and
              try again.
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
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => api("run")}
            >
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
      <div className="integration">
        <div className="integration-head">
          <span className="course-logo">
            <FileText />
          </span>
          <div>
            <h2>Course syllabi</h2>
            <small>Stored on this Mac</small>
          </div>
        </div>
        <p>
          Add a syllabus for each course. Continuum matches assignment titles to
          the text and looks for weights, rubric links and instructions. Save
          again with the same course name to replace it.
        </p>
        {syllabi.map((name) => (
          <div className="syllabus-row" key={name}>
            {name}
            <Button
              variant="ghost"
              size="icon"
              title={"Remove syllabus for " + name}
              aria-label={"Remove syllabus for " + name}
              onClick={() => api("removeSyllabus", { course: name })}
            >
              <X />
            </Button>
          </div>
        ))}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await api("syllabus", { course, text })) {
              setText("");
              setCourse("");
              setError("");
            }
          }}
        >
          <label>
            Course name or code
            <input
              list="course-options"
              value={course}
              maxLength={140}
              required
              placeholder="e.g. CIS*1500"
              onChange={(e) => setCourse(e.target.value)}
            />
          </label>
          <datalist id="course-options">
            {courses.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <label>
            Syllabus text
            <textarea
              rows={5}
              placeholder="Paste the assessment section here or import a file below."
              value={text}
              maxLength={500000}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          {error && <small role="alert">{error}</small>}
          <div className="actions">
            <Button
              disabled={busy || reading || !course.trim() || !text.trim()}
            >
              Save syllabus
            </Button>
            <label className="upload">
              {reading ? "Reading…" : "Import PDF or text"}
              <input
                type="file"
                accept=".pdf,.txt,.md"
                disabled={reading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) read(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </form>
      </div>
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
export function AssignmentCard({
  item,
  details,
  open,
  toggle,
}: {
  item: Assignment;
  details?: Details;
  open: () => void;
  toggle: () => void;
}) {
  return (
    <div className={"assignment-card" + (item.done ? " done" : "")}>
      <button
        role="checkbox"
        aria-checked={item.done}
        aria-label={item.title}
        className="box"
        onClick={toggle}
      >
        {item.done && <Check />}
      </button>
      <button className="assignment-body" onClick={open}>
        <span>
          <strong>{item.title}</strong>
          <small>{details?.course || "Course not set"}</small>
        </span>
        {details?.weight && <span className="grade">{details.weight}</span>}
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
    </div>
  );
}
export function AssignmentDetail({
  item,
  details,
  edit,
  toggle,
  check,
  manageCourses,
}: {
  item: Assignment;
  details: Details;
  edit: () => void;
  toggle: () => void;
  check: (index: number) => void;
  manageCourses: () => void;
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
      {details.excerpt ? (
        <details open>
          <summary>Syllabus excerpts · {details.syllabus}</summary>
          <p>{details.excerpt}</p>
          <small>
            Matched by title. Verify the weight and requirements against the
            original syllabus.
          </small>
        </details>
      ) : (
        <p>
          {details.syllabus
            ? "No matching title in this syllabus."
            : "No matching syllabus."}{" "}
          <button className="course-link" onClick={manageCourses}>
            Manage syllabi
          </button>
        </p>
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
