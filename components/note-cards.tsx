"use client";
import { useState } from "react";
import {
  Check,
  CircleCheck,
  GripVertical,
  Link2,
  Settings2,
} from "lucide-react";
import { stages } from "../lib/model.mjs";
import {
  countOutgoingLinks,
  extractBacklinks,
  findMatchSnippet,
} from "../lib/note-links.mjs";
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
    .replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/^\s*(?:#{1,6}|>|[-+*](?: \[[ xX]\])?)\s+/gm, "")
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/!?\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/!?\[\[([^\]]+)\]\]/g, "$1")
    .replace(/[*_`~$]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function NoteCards<T extends NoteItem>({
  items,
  allNotes,
  query = "",
  open,
  details,
  reorder,
  toggle,
  busy,
}: {
  items: T[];
  allNotes?: T[];
  query?: string;
  open: (item: T, source: HTMLElement) => void;
  details: (item: T) => void;
  reorder?: (from: string, to: string) => void;
  toggle: (item: T) => void;
  busy: boolean;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const pool = allNotes || items;
  return (
    <div className={styles.cards}>
      {items.map((item) => {
        const stage = item.stage || stages[item.kind][0];
        const progress = (stages[item.kind] as string[]).indexOf(stage);
        const matchSnippet = query.trim()
          ? findMatchSnippet(item.notes, query)
          : "";
        const backlinks = extractBacklinks(item, pool).length;
        const outgoing = countOutgoingLinks(item, pool);
        const totalLinks = backlinks + outgoing;
        return (
          <div
            key={item.id}
            className={styles.cardWrap}
            draggable={!!reorder}
            title={reorder ? "Drag to reorder" : undefined}
            data-dragging={dragId === item.id ? "true" : undefined}
            data-over={overId === item.id ? "true" : undefined}
            onDragStart={
              reorder
                ? (e) => {
                    setDragId(item.id);
                    e.dataTransfer.setData("text/plain", item.id);
                    e.dataTransfer.effectAllowed = "move";
                  }
                : undefined
            }
            onDragOver={
              reorder
                ? (e) => {
                    if (!dragId || dragId === item.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setOverId(item.id);
                  }
                : undefined
            }
            onDragLeave={reorder ? () => setOverId(null) : undefined}
            onDrop={
              reorder
                ? (e) => {
                    e.preventDefault();
                    const from = e.dataTransfer.getData("text/plain") || dragId;
                    if (from && from !== item.id) reorder(from, item.id);
                    setDragId(null);
                    setOverId(null);
                  }
                : undefined
            }
            onDragEnd={
              reorder
                ? () => {
                    setDragId(null);
                    setOverId(null);
                  }
                : undefined
            }
          >
            <CardSpotlight className={styles.card}>
              <button
                className={styles.face}
                aria-label={"Open notes for " + item.title}
                onClick={(e) => open(item, e.currentTarget)}
              >
                <span className={styles.identity}>
                  <strong>{item.title}</strong>
                  <span className={styles.preview}>
                    {matchSnippet ||
                      excerpt(item.notes) ||
                      "Start writing in Markdown…"}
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
                  {totalLinks > 0 && (
                    <span className={styles.stage}>
                      <Link2 />
                      {backlinks > 0
                        ? `${backlinks} backlink${backlinks === 1 ? "" : "s"}`
                        : `${outgoing} link${outgoing === 1 ? "" : "s"}`}
                    </span>
                  )}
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
                {reorder && (
                  <span className={styles.dragHandle} aria-hidden>
                    <GripVertical />
                  </span>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  title={item.done ? "Reopen" : "Complete"}
                  aria-label={
                    (item.done ? "Reopen " : "Complete ") + item.title
                  }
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
          </div>
        );
      })}
    </div>
  );
}
