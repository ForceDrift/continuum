"use client";

import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { day } from "../lib/model.mjs";
import { Button } from "./ui/button";
import { Dropdown } from "./ui/select";
import { CardSpotlight } from "./ui/card-spotlight";
import styles from "./job-preview.module.css";

function GmailMark() {
  return (
    <svg viewBox="0 0 44 34" aria-hidden="true" className={styles.gmail}>
      <path fill="#4285F4" d="M3 34a3 3 0 0 1-3-3V8l10 7.5V34z" />
      <path fill="#34A853" d="M34 34V15.5L44 8v23a3 3 0 0 1-3 3z" />
      <path fill="#EA4335" d="M10 3.5l12 9 12-9v12l-12 9-12-9z" />
      <path fill="#C5221F" d="M0 8V4.5A4.5 4.5 0 0 1 7.2.8L10 3.5v12z" />
      <path fill="#FBBC04" d="M34 3.5 36.8.8A4.5 4.5 0 0 1 44 4.5V8l-10 7.5z" />
    </svg>
  );
}

export function Integrations() {
  return (
    <section className={styles.catalog}>
      <div className={styles.heading}>
        <h1>Integrations</h1>
        <span className={styles.badge}>Preview</span>
      </div>
      <p className={styles.description}>
        Connect the tools you use with Continuum.
      </p>
      <div className={styles.grid}>
        <CardSpotlight className={styles.integration}>
          <div className={styles.identity}>
            <div className={styles.logo}>
              <GmailMark />
            </div>
            <div>
              <h2>Gmail</h2>
              <p>By Google</p>
            </div>
          </div>
          <p>
            Update JobMQ when you receive application confirmations, interview
            invites, and decisions.
          </p>
          <div className={styles.connect}>
            <Button variant="outline" disabled>
              Connect Gmail
            </Button>
            <span>Coming soon</span>
          </div>
        </CardSpotlight>
      </div>
    </section>
  );
}

const statuses = [
  "Saved",
  "Applied",
  "Interview",
  "Offer",
  "Rejected",
] as const;
type Status = (typeof statuses)[number];
type Application = {
  id: string;
  role: string;
  company: string;
  location: string;
  position: string;
  posted: string;
  applied: string;
  status: Status;
};

export function sampleApplications(): Application[] {
  return [
    {
      id: "1",
      role: "Software Engineering Intern",
      company: "Northline",
      location: "Toronto, ON",
      position: "Internship",
      posted: day(-4),
      applied: day(-2),
      status: "Applied",
    },
    {
      id: "2",
      role: "Product Designer",
      company: "Fieldwork",
      location: "Remote",
      position: "Full-time",
      posted: day(-7),
      applied: "",
      status: "Saved",
    },
    {
      id: "3",
      role: "Data Analyst",
      company: "Alder Labs",
      location: "Waterloo, ON",
      position: "Co-op",
      posted: day(-12),
      applied: day(-10),
      status: "Interview",
    },
  ];
}

function displayDate(value: string) {
  return value
    ? new Date(value + "T12:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—";
}

function updateStatus(job: Application, status: Status): Application {
  return {
    ...job,
    status,
    applied: status === "Saved" ? "" : job.applied || day(),
  };
}

export function ApplicationForm({
  add,
  cancel,
}: {
  add: (item: Application) => void;
  cancel: () => void;
}) {
  const [position, setPosition] = useState("Full-time");
  const [status, setStatus] = useState<Status>("Applied");
  const [posted, setPosted] = useState(day());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const field = (key: string) => String(data.get(key) ?? "").trim();
        add({
          id: crypto.randomUUID(),
          company: field("company"),
          role: field("role"),
          location: field("location"),
          position,
          posted,
          applied: field("applied"),
          status,
        });
      }}
    >
      <small>Preview only. Applications disappear when you reload.</small>
      <label>
        Role
        <input
          name="role"
          autoFocus
          required
          maxLength={120}
          pattern=".*\S.*"
          placeholder="Software Engineer"
        />
      </label>
      <label>
        Company
        <input
          name="company"
          required
          maxLength={100}
          pattern=".*\S.*"
          placeholder="Company name"
        />
      </label>
      <div className="pair">
        <label>
          Position type
          <Dropdown
            label="Position type"
            value={position}
            onChange={setPosition}
            options={[
              "Full-time",
              "Part-time",
              "Internship",
              "Co-op",
              "Contract",
            ]}
          />
        </label>
        <label>
          Location
          <input name="location" maxLength={90} placeholder="City or remote" />
        </label>
      </div>
      <div className="pair">
        <label>
          Date posted
          <input
            type="date"
            required
            value={posted}
            max={day()}
            onChange={(e) => setPosted(e.target.value)}
          />
        </label>
        <label>
          Status
          <Dropdown
            label="Application status"
            value={status}
            options={statuses}
            onChange={(value) => setStatus(value as Status)}
          />
        </label>
      </div>
      {status !== "Saved" && (
        <label>
          Date applied
          <input
            name="applied"
            type="date"
            required
            min={posted}
            max={day()}
            defaultValue={day()}
          />
        </label>
      )}
      <div className="actions">
        <span className="grow" />
        <Button type="button" variant="outline" onClick={cancel}>
          Cancel
        </Button>
        <Button>Add application</Button>
      </div>
    </form>
  );
}

export function JobMQ({
  jobs,
  update,
  add,
  integrations,
}: {
  jobs: Application[];
  update: (jobs: Application[]) => void;
  add: () => void;
  integrations: () => void;
}) {
  const [query, search] = useState("");
  const [filter, filterBy] = useState("All statuses");
  const visible = jobs.filter(
    (job) =>
      (filter === "All statuses" || filter === job.status) &&
      [job.role, job.company, job.position, job.location]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  return (
    <section className={styles.jobs}>
      <div className={styles.heading}>
        <h1>JobMQ</h1>
        <span className={styles.badge}>Preview</span>
        <div className="grow" />
        <Button
          variant="outline"
          onClick={integrations}
          title="Preview the Gmail integration"
        >
          <GmailMark />
          Gmail updates
        </Button>
        <Button onClick={add}>
          <Plus />
          Add application
        </Button>
      </div>
      <p className={styles.description}>
        Sample applications. Changes reset on reload. Gmail is disconnected.
      </p>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search />
          <input
            type="search"
            aria-label="Search applications"
            placeholder="Search roles or companies…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <Dropdown
          label="Filter by status"
          options={["All statuses", ...statuses]}
          value={filter}
          onChange={filterBy}
        />
      </div>
      <div className={styles.list}>
        {visible.map((job) => (
          <article
            key={job.id}
            className={styles.application}
            aria-label={job.role + " at " + job.company}
          >
            <div className={styles.identity}>
              <span aria-hidden className={styles.initial}>
                {job.company.slice(0, 1).toUpperCase()}
              </span>
              <div>
                <h2>{job.role}</h2>
                <p>{[job.company, job.location].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            <dl>
              <div>
                <dt>Position type</dt>
                <dd>{job.position}</dd>
              </div>
              <div>
                <dt>Date posted</dt>
                <dd>
                  <time dateTime={job.posted}>{displayDate(job.posted)}</time>
                </dd>
              </div>
              <div>
                <dt>Date applied</dt>
                <dd>
                  {job.applied ? (
                    <time dateTime={job.applied}>
                      {displayDate(job.applied)}
                    </time>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            </dl>
            <div className={styles.status} data-status={job.status}>
              <Dropdown
                label={"Status for " + job.role + " at " + job.company}
                options={statuses}
                value={job.status}
                onChange={(value) =>
                  update(
                    jobs.map((i) =>
                      i.id === job.id ? updateStatus(i, value as Status) : i,
                    ),
                  )
                }
              />
            </div>
          </article>
        ))}
        {!visible.length && (
          <div className="empty">
            No matching applications
            <Button
              variant="outline"
              onClick={() => {
                search("");
                filterBy("All statuses");
              }}
            >
              Clear filters
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
