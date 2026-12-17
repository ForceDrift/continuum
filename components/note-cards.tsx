"use client";
import { Check, CircleCheck, Settings2 } from "lucide-react";
import { stages } from "../lib/model.mjs";
import { CardSpotlight } from "./ui/card-spotlight";
import { Button } from "./ui/button";
import styles from "./notes.module.css";

export type NoteItem = {
  id: string;
  kind: keyof typeof stages;
  title: string;
  notes: string;
  noteFile?: string;
  stage?: string;
  tag: string;
  date: string;
  priority: string;
  done: boolean;
  checks: { done: boolean }[];
};

export function wordCount(text: string) {
  const count = text.match(/\S+/g)?.length || 0;
  return count + " " + (count === 1 ? "word" : "words");
}

function excerpt(value: string) {
  return value
    .replace(/^\s*(?:#{1,6}|>|[-+*](?: \[[ xX]\])?)\s+/gm, "")
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/[*_`~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function NoteCards<T extends NoteItem>({
  items,
  open,
  details,
  toggle,
  busy,
}: {
  items: T[];
  open: (item: T, source: HTMLElement) => void;
  details: (item: T) => void;
  toggle: (item: T) => void;
  busy: boolean;
}) {
  return (
    <div className={styles.cards}>
      {items.map((item) => {
        const stage = item.stage || stages[item.kind][0];
        const progress = (stages[item.kind] as string[]).indexOf(stage);
        return (
          <CardSpotlight key={item.id} className={styles.card}>
            <button
              className={styles.face}
              aria-label={"Open notes for " + item.title}
              onClick={(e) => open(item, e.currentTarget)}
            >
              <span className={styles.identity}>
                <strong>{item.title}</strong>
                <span className={styles.preview}>
                  {excerpt(item.notes) || "Start writing in Markdown…"}
                </span>
              </span>
              <span className={styles.meta}>
                <span
                  className={styles.stage}
                  data-stage={item.done ? 3 : progress}
                >
                  {item.done ? <Check /> : <i />}
                  {item.done ? "Completed" : stage}
                </span>
                {item.tag && <span>{item.tag}</span>}
                {item.date && (
                  <time dateTime={item.date}>
                    {new Date(item.date + "T12:00").toLocaleDateString(
                      "en-US",
                      { month: "short", day: "numeric", year: "numeric" },
                    )}
                  </time>
                )}
                {item.priority === "High" && <span>High priority</span>}
                {!!item.checks.length && (
                  <span>
                    {item.checks.filter((c) => c.done).length}/
                    {item.checks.length} steps
                  </span>
                )}
              </span>
              <span className={styles.words}>{wordCount(item.notes)}</span>
            </button>
            <div className={styles.actions}>
              <Button
                size="icon"
                variant="ghost"
                title={item.done ? "Reopen" : "Complete"}
                aria-label={(item.done ? "Reopen " : "Complete ") + item.title}
                aria-pressed={item.done}
                disabled={busy}
                onClick={() => toggle(item)}
              >
                <CircleCheck />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                title="Edit details"
                aria-label={"Edit details for " + item.title}
                onClick={() => details(item)}
              >
                <Settings2 />
              </Button>
            </div>
          </CardSpotlight>
        );
      })}
    </div>
  );
}
