"use client";
import { useState } from "react";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { campusClock, displayTime } from "../lib/academic-dates.mjs";
import { Brand, providers } from "./brand";
import { Dropdown } from "./ui/select";
import { Button } from "./ui/button";
import { day } from "../lib/model.mjs";
import {
  type academicDetails,
  courseCode,
  courseTerm,
} from "../lib/academics.mjs";

export type Details = ReturnType<typeof academicDetails>;
export type Assignment = {
  title: string;
  id: string;
  date: string;
  dueTime?: string;
  done: boolean;
  notes: string;
  feed?: boolean;
  enriched?: boolean;
  inferred?: boolean;
  sourceTitle?: string;
  section?: string;
  recurring?: boolean;
  checks: { text: string; done: boolean }[];
};
export type CourseState = {
  canSchedule?: boolean;
  calendarOnly?: boolean;
  background?: boolean;
  connected: boolean;
  courseSchedule?: { frequency: "daily"; enabled: boolean };
  bright?: boolean;
  pagesEnabled?: boolean;
  scanningPages?: boolean;
  analyzingPages?: boolean;
  timetable?: {
    course: string;
    term: string;
    section: string;
    labs: string[];
    manual?: boolean;
    meetings?: {
      weekday: number;
      start: string;
      end?: string;
      from?: string;
      until?: string;
      room?: string;
      skip?: string[];
    }[];
  }[];
  syncing?: boolean;
  agent?: { provider: string; model: string; section: string };
  sync?: {
    courses?: {
      name: string;
      count: number;
      documents: number;
      outline?: boolean;
      outlineFound?: boolean;
      section?: string;
    }[];
    reviewedAt?: number;
    needsLogin?: boolean;
    message?: string;
    warning?: string;
    time: number;
    count: number;
    error?: boolean;
  };
};
type Action = (action: string, data?: unknown) => Promise<boolean>;

function D2LMark({ outlined = false }: { outlined?: boolean }) {
  return (
    <>
      {" "}
      <path
        fillRule="evenodd"
        d="M1 2h13c26 0 26 39 0 39H1zm8 7v25h5c15 0 15-25 0-25z"
      />
      <path d="M37 10C39 4 44 1 50 1c8 0 13 4 13 11 0 5-3 9-13 15h14v6H37v-6c13-9 18-12 18-15 0-5-8-6-12 1zM69 2h8v32h18v7H69z" />
      <path fill={outlined ? undefined : "#7fc241"} d="M37 36h27v5H37z" />
    </>
  );
}

export function CourseLogo() {
  return (
    <svg
      className="d2l-logo"
      viewBox="0 0 96 43"
      fill="currentColor"
      aria-hidden
    >
      <D2LMark />
    </svg>
  );
}

function CourseIllustration() {
  return (
    <svg
      className="course-mark"
      viewBox="0 0 115 84"
      stroke="currentColor"
      strokeLinejoin="round"
      fill="var(--canvas)"
      aria-hidden="true"
    >
      <g className="course-depth">
        <g transform="matrix(1 -.28 0 1.08 14 29)">
          <g transform="translate(-10 7)" opacity=".45">
            <D2LMark outlined />
          </g>
          <path
            opacity=".56"
            fill="none"
            d="M1 2l-10 7M1 41l-10 7M37 33l-10 7M37 41l-10 7M64 41l-10 7M69 2l-10 7M69 41l-10 7M95 41l-10 7M95 34l-10 7M37 10l-10 7"
          />
          <g transform="translate(-5 3.5)" opacity=".65">
            <D2LMark outlined />
          </g>
          <D2LMark outlined />
        </g>
      </g>
    </svg>
  );
}

function CourseIcon() {
  const [loaded, setLoaded] = useState(false);
  return (
    <span className="course-logo">
      {!loaded && (
        <svg viewBox="0 0 96 43" role="img" aria-label="D2L" fill="#151515">
          <D2LMark />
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
}: {
  onConnect: (source: HTMLElement) => void;
}) {
  return (
    <div className="course-prompt">
      <div className="course-intro">
        <CourseIllustration />
        <h2>CourseLink</h2>
        <p>
          Bring your University of Guelph deadlines into one checklist. Open
          assignments, check due dates and track what you’ve finished.
        </p>
        <p>Sign in through Brightside or add assignments manually.</p>
        <div className="course-actions">
          <Button onClick={(e) => onConnect(e.currentTarget)}>
            Connect CourseLink
          </Button>
        </div>
      </div>
    </div>
  );
}
export function CourseAgent({
  state,
  api,
  busy,
}: {
  state: CourseState;
  api: Action;
  busy: boolean;
}) {
  const { agent } = state;
  const [provider, choose] = useState(agent?.provider || "OpenAI");
  const [model, setModel] = useState(agent?.model || "");
  const [key, setKey] = useState("");
  const [section, setSection] = useState(agent?.section || "");
  const [result, report] = useState("");
  const [testing, setTesting] = useState(false);
  async function test() {
    setTesting(true);
    try {
      const response = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "testAgent",
          data: { provider, key, model, section },
        }),
      });
      const value = await response.json();
      report(response.ok ? "Connection successful." : value.error);
    } catch {
      report("Could not reach the local server.");
    } finally {
      setTesting(false);
    }
  }
  return (
    <div className="integration">
      <h3>Course agent & AI assistant</h3>
      {agent && (
        <p>
          <Brand name={agent.provider} />
          {agent.provider} · {agent.model} · Key saved ••••••••
        </p>
      )}
      <p>
        Use one provider for course outlines, dashboard summaries, chat and
        creating entries.
      </p>
      <form
        onChange={() => report("")}
        onSubmit={async (e) => {
          e.preventDefault();
          if (await api("agent", { provider, key, model, section })) {
            setKey("");
            report("Settings saved.");
          }
        }}
      >
        <fieldset disabled={testing || busy} className="grid gap-3 min-w-0">
          <div className="agent-fields">
            <label>
              Provider
              <Dropdown
                label="Provider"
                options={providers}
                icon={(name) => <Brand name={name} />}
                value={provider}
                onChange={(v) => {
                  report("");
                  choose(v);
                  setKey("");
                  setModel("");
                }}
              />
            </label>
            <label>
              Model ID
              <input
                required
                placeholder="Provider model ID"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            </label>
          </div>
          <label>
            API key
            <input
              type="password"
              required={agent?.provider !== provider}
              autoComplete="off"
              placeholder={
                agent?.provider === provider
                  ? "Leave blank to keep the saved key"
                  : "Paste provider key"
              }
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </label>
          <label>
            Lab sections (optional)
            <input
              placeholder="CIS*1300 section 0102"
              value={section}
              maxLength={500}
              onChange={(e) => setSection(e.target.value)}
            />
          </label>
          <small>
            Course analysis sends outline text, sections and lab times. Chat
            sends your recent messages and relevant entries or note excerpts.
            API charges may apply. The key stays in a private, unencrypted file
            on this computer.
          </small>
          <div className="actions">
            <Button disabled={busy || state.syncing}>Save agent</Button>
            <Button type="button" variant="outline" onClick={test}>
              {testing ? "Testing…" : "Test connection"}
            </Button>
            {agent && (
              <Button
                type="button"
                variant="outline"
                disabled={busy || state.syncing}
                onClick={() => {
                  setKey("");
                  api("removeAgent");
                }}
              >
                Remove key
              </Button>
            )}
          </div>
        </fieldset>
        {result && <div role="status">{result}</div>}
      </form>
    </div>
  );
}
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function LabSchedule({
  state,
  api,
  busy,
}: {
  state: CourseState;
  api: Action;
  busy: boolean;
}) {
  const courses =
    state.sync?.courses?.filter(
      (c) => courseCode(c.name) && courseTerm(c.name),
    ) || [];
  const [selected, select] = useState("");
  const [message, setMessage] = useState("");
  const course = courses.find((c) => c.name === selected) || courses[0];
  if (!course) return null;
  const name = course.name;
  const term = courseTerm(name);
  const current = state.timetable?.find(
    (r) => r.course === courseCode(name) && r.term === term,
  );
  const slot = current?.meetings?.[0];
  // WebAdvisor may report the term boundaries instead of the lab weekdays.
  function labDate(value: string | undefined, direction: number) {
    if (!slot || !value) return;
    const offset = slot.weekday - new Date(value + "T12:00Z").getUTCDay();
    return day((offset + direction * 7) % 7, value + "T12:00");
  }
  return (
    <details className="course-report">
      <summary>Set a weekly lab schedule</summary>
      <small>
        Use this if WebAdvisor misses a lab. Your dates override the timetable
        for this course and term.
      </small>
      <form
        key={name + !!current?.manual}
        onSubmit={async (e) => {
          e.preventDefault();
          const data = Object.fromEntries(
            new FormData(e.currentTarget),
          ) as Record<string, string>;
          const skip = data.skip
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          if (
            await api("labSchedule", {
              ...data,
              name,
              skip,
              end: data.end || undefined,
            })
          )
            setMessage("Lab schedule saved.");
          else
            setMessage(
              "Check that all dates fall on the same weekday in this term.",
            );
        }}
      >
        <Dropdown
          label="Lab course"
          value={name}
          options={courses.map((c) => ({
            value: c.name,
            label: courseCode(c.name) + " · " + courseTerm(c.name),
          }))}
          onChange={(v) => {
            select(v);
            setMessage("");
          }}
        />
        <div className="agent-fields">
          <label>
            Section
            <input
              required
              name="section"
              maxLength={6}
              defaultValue={current?.section}
              placeholder="0102"
            />
          </label>
          <label>
            Room
            <input name="room" defaultValue={slot?.room} />
          </label>
          <label>
            First lab
            <input
              type="date"
              required
              name="from"
              defaultValue={labDate(slot?.from, 1)}
            />
          </label>
          <label>
            Last lab
            <input
              type="date"
              required
              name="until"
              defaultValue={labDate(slot?.until, -1)}
            />
          </label>
          <label>
            Start (ET)
            <input
              type="time"
              required
              name="start"
              defaultValue={slot?.start}
            />
          </label>
          <label>
            End (ET)
            <input type="time" name="end" defaultValue={slot?.end} />
          </label>
        </div>
        <label>
          Skip dates (comma separated)
          <input
            name="skip"
            placeholder="YYYY-MM-DD"
            defaultValue={slot?.skip?.join(", ")}
          />
        </label>
        <div className="actions">
          <Button disabled={busy}>Save schedule</Button>
          {current?.manual && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={async () => {
                if (await api("labSchedule", { name, remove: true }))
                  setMessage("Override removed.");
              }}
            >
              Remove override
            </Button>
          )}
        </div>
        {message && <small role="status">{message}</small>}
      </form>
    </details>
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
  const { connected, sync, bright, syncing, calendarOnly } = state;
  busy = busy || !!syncing;
  return (
    <div className="integration">
      <div className="integration-head">
        <CourseIcon />
        <div>
          <h2>CourseLink</h2>
          <small>University of Guelph</small>
        </div>
        <span className="connection">
          {syncing
            ? "Syncing…"
            : sync?.needsLogin
              ? "Sign in required"
              : !connected
                ? "Not connected"
                : sync?.error
                  ? "Sync failed"
                  : sync
                    ? "Connected"
                    : "Connecting…"}
        </span>
      </div>
      {calendarOnly ? (
        <p>On Windows, use a private CourseLink calendar to import deadlines.</p>
      ) : (
        <p>
          Brightside opens a dedicated browser for Guelph sign-in and MFA. It
          keeps your session locally and monitors current courses. Checking off
          work only updates Continuum. Disconnecting stops imports but keeps the
          Brightside session and downloaded files.
        </p>
      )}
      {!calendarOnly && !state.agent && (
        <small>
          Add a course agent in Settings to include syllabus-only dates and
          repeating work.
        </small>
      )}
      {connected && (
        <p>
          {bright
            ? "CourseLink every 5 minutes · Outline review at 6 AM"
            : "Calendar daily at 6 AM"}{" "}
          ·
          {state.background
            ? "Runs even when Continuum is closed."
            : "Catches up when you reopen Continuum."}
        </p>
      )}
      {bright && (
        <section className="course-pages">
          <h3>Course outlines & WebAdvisor</h3>
          <p>
            In WebAdvisor, open Student Planning, select your term and expand
            the registered meeting details. Choose{" "}
            <strong>Use this timetable</strong>. Sign in to CourseLink if
            prompted.
          </p>
          <small>
            Each dated lab gets a checkbox at its scheduled start time. Daily
            scans reuse this browser. Only changed outlines need the agent.
          </small>
          {!!state.timetable?.length && (
            <details className="course-report">
              <summary>
                {state.timetable.length} saved{" "}
                {state.timetable.length === 1 ? "section" : "sections"}
              </summary>
              {state.timetable.map((row) => (
                <div key={[row.term, row.course, row.section].join("-")}>
                  <span>
                    {row.course} · {row.term} · Section {row.section}
                  </span>
                  {row.meetings?.length ? (
                    row.meetings.map((slot, i) => (
                      <small key={i}>
                        {row.manual ? "Manual" : "WebAdvisor"} ·{" "}
                        {weekdays[slot.weekday]} {displayTime(slot.start)}
                        {slot.end && " – " + displayTime(slot.end)}
                        {slot.room && " · " + slot.room} ·{" "}
                        {slot.from && slot.until
                          ? slot.from + " to " + slot.until
                          : "Check date range"}
                        {!!slot.skip?.length &&
                          " · Skips " + slot.skip.join(", ")}
                      </small>
                    ))
                  ) : (
                    <small>
                      {row.labs.join(" · ") || "No lab times detected"}
                    </small>
                  )}
                </div>
              ))}
            </details>
          )}
          <div className="actions">
            <Button
              disabled={busy || sync?.needsLogin}
              onClick={() => api("pages")}
            >
              {state.scanningPages
                ? "Scanning course pages…"
                : state.analyzingPages
                  ? "Reading materials…"
                  : state.pagesEnabled
                    ? "Update timetable"
                    : "Scan course pages"}
            </Button>
            {state.pagesEnabled && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => api("stopPages")}
              >
                Stop scans
              </Button>
            )}
          </div>
          {state.pagesEnabled && <small>Daily timetable scans on</small>}
          <LabSchedule state={state} api={api} busy={busy} />
        </section>
      )}
      {connected && state.canSchedule && (
        <label className="assignment-step">
          <input
            type="checkbox"
            checked={!!state.background}
            disabled={busy}
            onChange={(e) =>
              api("background", { enabled: e.currentTarget.checked })
            }
          />
          Sync while Continuum is closed
        </label>
      )}
      {busy && (
        <p role="status">
          Working… Complete sign-in in the browser if prompted. Initial setup
          may take a few minutes.
        </p>
      )}
      {sync?.error ? (
        <p role="alert">
          {sync.message ||
            "Calendar refresh failed. Check your subscription URL."}
        </p>
      ) : (
        sync && (
          <p>
            {sync.count} events · Last import{" "}
            {new Date(sync.time).toLocaleString()}
            {bright && sync.reviewedAt && (
              <small>
                Last full sync {new Date(sync.reviewedAt).toLocaleString()}
              </small>
            )}
          </p>
        )
      )}
      {sync?.warning && <p role="alert">{sync.warning}</p>}
      {!!sync?.courses?.length && (
        <details className="course-report">
          <summary>
            {sync.courses.length}{" "}
            {sync.courses.length === 1 ? "course" : "courses"} in the last
            import
          </summary>
          {sync.courses.map((c) => (
            <div key={c.name}>
              <span>{c.name}</span>
              <small>
                {c.count} {c.count === 1 ? "deadline" : "deadlines"}
                {state.agent ? " · " + c.documents + " outlines analyzed" : ""}
                {state.pagesEnabled && c.section && " · Section " + c.section}
                {state.pagesEnabled &&
                  (c.outline
                    ? " · Outline analyzed"
                    : c.outlineFound
                      ? " · Outline found"
                      : " · Outline unavailable")}
              </small>
            </div>
          ))}
        </details>
      )}
      {!bright && !calendarOnly && (
        <>
          <p>
            First use installs Brightside and Chromium locally with Python 3 and
            Git.{" "}
            {connected &&
              "This replaces calendar sync and keeps earlier imports."}
          </p>
          <div className="actions">
            <Button disabled={busy} onClick={() => api("connect")}>
              Set up and sign in
            </Button>
            {!connected && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => replace(!replacing)}
              >
                Calendar only
              </Button>
            )}
          </div>
        </>
      )}
      {(replacing || (calendarOnly && !connected)) && !bright && (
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
            subscription link. It stays on this computer.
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
      {connected && (!replacing || bright) && (
        <div className="actions">
          <Button onClick={assignments}>View assignments</Button>
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => api(bright ? "poll" : "run")}
          >
            <RefreshCw />
            Sync now
          </Button>
          {bright && state.agent && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => api("run")}
            >
              Review outlines
            </Button>
          )}
          {bright ? (
            <Button
              disabled={busy}
              variant="ghost"
              onClick={() => api("login")}
            >
              Sign in again
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => replace(true)}>
              Replace link
            </Button>
          )}
          {bright && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => api("connect")}
            >
              Refresh course list
            </Button>
          )}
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

export function deadline(
  item: Pick<Assignment, "date" | "dueTime">,
  today = campusClock().date,
) {
  if (!item.date) return "No due date";
  const d =
    item.date === today
      ? "Today"
      : item.date === day(1, today + "T12:00")
        ? "Tomorrow"
        : new Date(item.date + "T12:00").toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            ...(item.date.slice(0, 4) !== today.slice(0, 4)
              ? { year: "numeric" }
              : {}),
          });
  return [d, displayTime(item.dueTime)].filter(Boolean).join(" · ");
}
export function GradeWeight({ weight }: { weight: string }) {
  return (
    <span className="grade" title={weight + " of course grade"}>
      {weight}
      <span className="weight-label"> of grade</span>
    </span>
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
        {item.section && " · Section " + item.section}
        {item.sourceTitle && " · " + item.sourceTitle}
      </small>
      {item.notes && (
        <>
          <h3>Assignment details</h3>
          <p>{item.notes}</p>
        </>
      )}
      <h3>Location or submission</h3>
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
