"use client";

import { CardSpotlight } from "./ui/card-spotlight";
import { GradeWeight } from "./academics";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import {
  BookOpen,
  Check,
  FileText,
  FlaskConical,
  Upload,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import { day } from "../lib/model.mjs";
import styles from "./assignment-preview.module.css";

const actions = {
  dropbox: { title: "Dropbox", icon: Upload },
  assignment: { title: "Assignment page", icon: FileText },
  prep: { title: "Prep materials", icon: BookOpen },
  lab: { title: "Lab instructions", icon: FlaskConical },
};
type Action = keyof typeof actions;
type Entry = {
  course: string;
  title: string;
  when: string;
  weight: string;
  location?: string;
  instructions: string;
  prep?: string;
  file?: string;
};
const schedule: Entry[][] = [
  [
    {
      course: "CIS1300",
      title: "Assignment 4",
      weight: "15%",
      when: "Due 11:59 PM",
      file: "assignment4.c",
      instructions:
        "Build a C program that reads a file and reports word counts. Include tests for empty files and repeated words.",
    },
    {
      course: "CIS1300",
      title: "Test 2",
      weight: "20%",
      when: "10:30–11:20 AM",
      location: "ROZH 101",
      instructions:
        "Review arrays, strings and file input. Bring your student card and a pencil.",
    },
    {
      course: "CIS1300",
      title: "Lab 8",
      weight: "3%",
      when: "2:30–4:20 PM",
      location: "THRN 2420",
      prep: "Read the pointers handout and trace a swap function on paper before lab.",
      instructions:
        "Implement the swap function in C, test it with two integers and demonstrate the result to your TA.",
    },
  ],
  [
    {
      course: "MATH1200",
      title: "Problem set 6",
      weight: "5%",
      when: "Due 5:00 PM",
      file: "solutions.pdf",
      instructions:
        "Solve problems 1–8 on integration by parts. Show your working and combine the pages into one PDF.",
    },
    {
      course: "PHYS1300",
      title: "Optics lab",
      weight: "10%",
      when: "1:00–2:50 PM",
      location: "MACN 201",
      prep: "Review Snell’s law and prepare a table for the incidence and refraction angles.",
      instructions:
        "Measure the refraction angle for five different incident angles. Plot your results and estimate the refractive index.",
    },
  ],
];

function PreviewRow({ entry }: { entry: Entry }) {
  const reduced = useReducedMotion();
  const [done, setDone] = useState(false);
  const [active, setActive] = useState<Action | null>(null);
  const name = entry.course + " " + entry.title;
  const shortcuts: Action[] = entry.file
    ? ["dropbox", "assignment"]
    : entry.prep
      ? ["prep", "lab"]
      : [];
  function toggle(action: Action) {
    setActive(active === action ? null : action);
  }
  return (
    <CardSpotlight className={styles.card}>
      <div className={styles.row}>
        <button
          className={styles.check}
          role="checkbox"
          aria-checked={done}
          aria-label={name}
          onClick={() => setDone(!done)}
        >
          {done && <Check />}
        </button>
        <button
          className={styles.summary}
          aria-expanded={active !== null}
          onClick={() =>
            setActive(active ? null : entry.prep ? "lab" : "assignment")
          }
        >
          <span className={styles.name}>
            <span>{entry.course}</span> {entry.title}
          </span>
          <GradeWeight weight={entry.weight} />
          <span className={styles.when}>
            {entry.when}
            {entry.location && <small>{entry.location}</small>}
          </span>
        </button>
        {shortcuts.length > 0 && (
          <div className={styles.tools}>
            {shortcuts.map((key) => {
              const { title, icon: Icon } = actions[key];
              return (
                <Button
                  key={key}
                  size="icon"
                  variant="outline"
                  aria-label={title + " for " + name}
                  title={title}
                  aria-expanded={active === key}
                  onClick={() => toggle(key)}
                >
                  <Icon />
                </Button>
              );
            })}
          </div>
        )}
      </div>
      <AnimatePresence initial={false}>
        {active && (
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
            <div className={styles.detail} key={active}>
              <strong>
                {shortcuts.length ? actions[active].title : "Test details"}
              </strong>
              {active === "dropbox" ? (
                <>
                  <p>{entry.file} · Sample file</p>
                  <Button variant="outline" onClick={() => setDone(!done)}>
                    {done ? "Undo mock submission" : "Simulate submission"}
                  </Button>
                </>
              ) : (
                <p>{active === "prep" ? entry.prep : entry.instructions}</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </CardSpotlight>
  );
}

export function AssignmentPreview({ exit }: { exit: () => void }) {
  const monday = (8 - new Date().getDay()) % 7;
  return (
    <section className={styles.preview}>
      <div className="title">
        <h1>Assignments</h1>
        <div className="grow" />
        <Button variant="outline" onClick={exit}>
          <X /> Exit preview
        </Button>
      </div>
      <div className={styles.notice}>
        <strong>Preview</strong> Sample data only. Changes reset when you leave.
      </div>
      {schedule.map((entries, index) => {
        const date = new Date(day(monday + index) + "T12:00");
        return (
          <div className={styles.group} key={index}>
            <h2>
              {date.toLocaleDateString("en-US", { weekday: "long" })}
              <span>
                {date.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
              </span>
            </h2>
            {entries.map((entry) => (
              <PreviewRow key={entry.course + entry.title} entry={entry} />
            ))}
          </div>
        );
      })}
    </section>
  );
}
