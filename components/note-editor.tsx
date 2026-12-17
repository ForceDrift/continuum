"use client";
import { useState, useRef, useEffect } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Bold,
  Italic,
  ListChecks,
  Heading2,
  Link2,
  Code,
  Download,
  X,
  Settings2,
  FileText,
} from "lucide-react";
import dynamic from "next/dynamic";
import { modules } from "../lib/model.mjs";
import { wordCount, type NoteItem } from "./note-cards";
import { Button } from "./ui/button";
import styles from "./notes.module.css";

const Preview = dynamic(() => import("./note-preview"), {
  loading: () => <p>Opening preview…</p>,
});
const tools = [
  { label: "Heading", icon: Heading2, before: "## ", after: "" },
  { label: "Bold", icon: Bold, before: "**", after: "**" },
  { label: "Italic", icon: Italic, before: "*", after: "*" },
  { label: "Checklist", icon: ListChecks, before: "- [ ] ", after: "" },
  { label: "Link", icon: Link2, before: "[", after: "](https://)" },
  { label: "Inline code", icon: Code, before: "`", after: "`" },
];
type Props<T extends NoteItem> = {
  item: T;
  items: T[];
  save: (text: string, previous: string) => Promise<boolean>;
  error: string;
  close: () => void;
  details: (item: T) => void;
  open: (item: T) => void;
  animate: (e: Event) => void;
};
export function NoteEditor<T extends NoteItem>({
  item,
  items,
  save,
  close,
  details,
  open,
  error,
  animate,
}: Props<T>) {
  const [mode, setMode] = useState<"Edit" | "Split" | "Read">("Edit");
  const [text, setText] = useState(item.notes);
  const [state, status] = useState<
    "Saved" | "Saving…" | "Unsaved" | "Save failed"
  >(item.noteFile ? "Saved" : "Unsaved");
  const input = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(text),
    saved = useRef(text),
    exists = useRef(!!item.noteFile);
  const running = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dirty = () => !exists.current || saved.current !== latest.current;
  // Serialize writes so a slow save can never roll back newer typing.
  async function persist() {
    while (dirty()) {
      const value = latest.current;
      status("Saving…");
      if (!(await save(value, saved.current))) {
        status("Save failed");
        return false;
      }
      saved.current = value;
      exists.current = true;
    }
    status("Saved");
    return true;
  }
  function flush() {
    clearTimeout(timer.current);
    if (!running.current)
      running.current = persist().finally(() => {
        running.current = null;
      });
    return running.current;
  }
  function update(value: string) {
    latest.current = value;
    setText(value);
    status("Unsaved");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 550);
  }
  useEffect(() => {
    if (!exists.current) void flush();
    const guard = (event: BeforeUnloadEvent) => {
      if (dirty()) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", guard);
    const hide = () => {
      if (document.hidden) void flush();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("beforeunload", guard);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  async function leave(next: () => void) {
    if (await flush()) next();
  }
  function format(tool: (typeof tools)[number]) {
    const el = input.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end } = el;
    const selection = text.slice(start, end);
    const prefix =
      (!tool.after && start && text[start - 1] !== "\n" ? "\n" : "") +
      tool.before;
    const value =
      text.slice(0, start) + prefix + selection + tool.after + text.slice(end);
    update(value);
    el.focus();
    requestAnimationFrame(() =>
      el.setSelectionRange(start + prefix.length, end + prefix.length),
    );
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/markdown;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = item.title.replace(/[\\/:*?"<>|]/g, "-") + ".md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) void leave(close);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className={styles.editor}
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            animate(e);
            input.current?.focus();
          }}
          onKeyDown={(e) => {
            if (!e.metaKey && !e.ctrlKey) return;
            const key = e.key.toLowerCase();
            const tool = (
              { b: tools[1], i: tools[2], k: tools[4] } as Record<
                string,
                (typeof tools)[number]
              >
            )[key];
            if (tool || key === "s" || key === "e") {
              e.preventDefault();
              e.stopPropagation();
              if (key === "s") void flush();
              else if (key === "e") setMode(mode === "Read" ? "Edit" : "Read");
              else format(tool);
            }
          }}
        >
          <div className={styles.top}>
            <FileText />
            <span className={styles.filename}>
              {modules[item.kind]} / {item.title}.md
            </span>
            <span role="status">{state}</span>
            <Button
              size="icon"
              variant="ghost"
              title="Edit details"
              aria-label="Edit details"
              onClick={() =>
                leave(() => details({ ...item, notes: latest.current }))
              }
            >
              <Settings2 />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              title="Download Markdown"
              aria-label="Download Markdown"
              onClick={download}
            >
              <Download />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              title="Close note"
              aria-label="Close note"
              onClick={() => leave(close)}
            >
              <X />
            </Button>
          </div>
          <div className={styles.bar}>
            <div className={styles.modes}>
              {(["Edit", "Split", "Read"] as const).map((m) => (
                <button
                  key={m}
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                >
                  {m}
                </button>
              ))}
            </div>
            {mode !== "Read" && (
              <div className={styles.actions}>
                {tools.map((tool) => (
                  <Button
                    key={tool.label}
                    size="icon"
                    variant="ghost"
                    title={tool.label}
                    aria-label={tool.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => format(tool)}
                  >
                    <tool.icon />
                  </Button>
                ))}
              </div>
            )}
          </div>
          {state === "Save failed" && (
            <div role="alert" className={styles.failure}>
              {error || "Could not save the note. Your draft is still open."}
              <Button variant="outline" onClick={flush}>
                Retry
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  if (window.confirm("Discard unsaved note changes?")) close();
                }}
              >
                Discard draft
              </Button>
            </div>
          )}
          <div className={styles.paper} data-mode={mode}>
            <Dialog.Title>{item.title}</Dialog.Title>
            <div className={styles.panes}>
              {mode !== "Read" && (
                <textarea
                  aria-label="Markdown notes"
                  ref={input}
                  placeholder={
                    "Start writing…\n\nUse ## for headings, - [ ] for tasks, or [[Note title]] to link a note."
                  }
                  value={text}
                  onChange={(e) => update(e.target.value)}
                />
              )}
              {mode !== "Edit" && (
                <Preview
                  text={text}
                  items={items}
                  open={(next) => {
                    const linked = items.find((i) => i.id === next.id);
                    if (linked) void leave(() => open(linked));
                  }}
                />
              )}
            </div>
          </div>
          <div className={styles.foot}>
            <span>Markdown</span>
            <span>{wordCount(text)}</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
