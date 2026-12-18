"use client";
import {
  useState,
  useRef,
  useEffect,
  useMemo,
  useCallback,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Bold,
  Italic,
  List,
  ListChecks,
  Heading2,
  Quote,
  Link2,
  Code,
  FileCode2,
  Table2,
  Sigma,
  Paperclip,
  Download,
  X,
  Settings2,
  FileText,
  ArrowLeft,
  ArrowRight,
  GitMerge,
  ListTree,
  AtSign,
  Check,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import dynamic from "next/dynamic";
import { modules } from "../lib/model.mjs";
import {
  extractBacklinks,
  extractMarkdownHeadings,
  toggleTaskAtLine,
} from "../lib/note-links.mjs";
import { createVimState, handleVimKey } from "../lib/vim.mjs";
import { wordCount, type NoteItem } from "./note-cards";
import { Button } from "./ui/button";
import styles from "./notes.module.css";

const Preview = dynamic(() => import("./note-preview"), {
  loading: () => <p className={styles.hint}>Opening preview…</p>,
});

type ToolDef = {
  label: string;
  icon: typeof Heading2;
  before: string;
  after: string;
  block?: boolean;
};

const tools: ToolDef[] = [
  { label: "Heading", icon: Heading2, before: "## ", after: "", block: true },
  { label: "Bold", icon: Bold, before: "**", after: "**" },
  { label: "Italic", icon: Italic, before: "*", after: "*" },
  { label: "Bullet list", icon: List, before: "- ", after: "", block: true },
  {
    label: "Checklist",
    icon: ListChecks,
    before: "- [ ] ",
    after: "",
    block: true,
  },
  { label: "Quote", icon: Quote, before: "> ", after: "", block: true },
  { label: "Inline code", icon: Code, before: "`", after: "`" },
  {
    label: "Code block",
    icon: FileCode2,
    before: "```\n",
    after: "\n```",
    block: true,
  },
  {
    label: "Table",
    icon: Table2,
    before: "| Column 1 | Column 2 |\n| --- | --- |\n| ",
    after: " |  |",
    block: true,
  },
  {
    label: "Math block",
    icon: Sigma,
    before: "$$\n",
    after: "\n$$",
    block: true,
  },
  { label: "Link", icon: Link2, before: "[", after: "](https://)" },
];

export type SaveResult = {
  ok: boolean;
  status?: number;
  error?: string;
  currentNotes?: string;
};

type AttachmentInfo = {
  path: string;
  filename: string;
  size: number;
  isImage: boolean;
};

type SuggestionState = {
  query: string;
  start: number;
  end: number;
};

type SaveState =
  | "Saved"
  | "Saving…"
  | "Unsaved"
  | "Conflict"
  | "Save failed"
  | "Updated from file";

type Props<T extends NoteItem> = {
  item: T;
  items: T[];
  save: (text: string, previous: string) => Promise<SaveResult>;
  error: string;
  close: () => void;
  details: (item: T) => void;
  open: (item: T, heading?: string) => void;
  createLinkedNote?: (title: string, kind: T["kind"]) => Promise<T | null>;
  history?: {
    canBack: boolean;
    canForward: boolean;
    back: () => void;
    forward: () => void;
  };
  initialHeading?: string;
};

function draftStorageKey(id: string) {
  return "continuum.noteDraft." + id;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function readingTime(text: string) {
  const words = text.match(/\S+/g)?.length || 0;
  if (!words) return "0 min read";
  const mins = Math.max(1, Math.round(words / 220));
  return `${mins} min read`;
}

export function NoteEditor<T extends NoteItem>({
  item,
  items,
  save,
  close,
  details,
  open,
  createLinkedNote,
  history,
  initialHeading,
  error,
}: Props<T>) {
  const [mode, setMode] = useState<"Edit" | "Read">("Edit");
  const [text, setText] = useState(item.notes);
  const [vim, setVim] = useState(createVimState);
  const [vimPrompt, setVimPrompt] = useState<{
    kind: "ex" | "search";
    value: string;
  } | null>(null);
  const [vimNotice, setVimNotice] = useState("");
  const [state, status] = useState<SaveState>(
    item.noteFile ? "Saved" : "Unsaved",
  );
  const [savedAt, setSavedAt] = useState<string>("");
  const [conflictNotes, setConflictNotes] = useState<string | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [recoveredDraft, setRecoveredDraft] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [draggingFile, setDraggingFile] = useState(false);
  const [attachments, setAttachments] = useState<AttachmentInfo[]>([]);
  const [panel, setPanel] = useState<
    "none" | "backlinks" | "outline" | "attachments"
  >("none");
  const [suggestion, setSuggestion] = useState<SuggestionState | null>(null);
  const [activeSuggestion, setActiveSuggestion] = useState(0);

  const input = useRef<HTMLTextAreaElement>(null);
  const promptInput = useRef<HTMLInputElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const undoStack = useRef<{ text: string; pos: number }[]>([]);
  const redoStack = useRef<{ text: string; pos: number }[]>([]);
  const latest = useRef(text);
  const saved = useRef(item.notes);
  const exists = useRef(!!item.noteFile);
  const running = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const vimMode = useRef(vim.mode);

  const applyVimSelection = useCallback(() => {
    const el = input.current;
    if (!el || vimMode.current !== "normal") return;
    const caret = Math.min(el.selectionStart ?? 0, el.value.length);
    if (el.value[caret] && el.value[caret] !== "\n") {
      el.setSelectionRange(caret, caret + 1);
    } else {
      el.setSelectionRange(caret, caret);
    }
  }, []);

  useEffect(() => {
    vimMode.current = vim.mode;
    if (vim.mode === "normal") {
      applyVimSelection();
    } else if (vim.mode === "insert") {
      const el = input.current;
      if (el)
        el.setSelectionRange(el.selectionStart ?? 0, el.selectionStart ?? 0);
    }
  }, [vim.mode, applyVimSelection]);

  const dirty = useCallback(
    () => !exists.current || saved.current !== latest.current,
    [],
  );

  // Check for an unsaved local recovery draft on mount.
  useEffect(() => {
    try {
      const stored = localStorage.getItem(draftStorageKey(item.id));
      if (stored !== null && stored !== item.notes) {
        setRecoveredDraft(stored);
      } else if (stored === item.notes) {
        localStorage.removeItem(draftStorageKey(item.id));
      }
    } catch {}
  }, [item.id]);

  // Scroll to target heading when navigating via [[Note#Heading]].
  useEffect(() => {
    if (!initialHeading) return;
    setMode((m) => (m === "Edit" ? "Read" : m));
    const timerId = setTimeout(() => {
      const slug = initialHeading
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .replace(/\s+/g, "-");
      const el = document.getElementById("note-heading-" + slug);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => clearTimeout(timerId);
  }, [initialHeading]);

  const refreshAttachments = useCallback(async () => {
    try {
      const res = await fetch(
        "/api/note-assets?list=1&noteId=" + encodeURIComponent(item.id),
      );
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.attachments)) setAttachments(data.attachments);
    } catch {}
  }, [item.id]);

  useEffect(() => {
    void refreshAttachments();
  }, [refreshAttachments]);

  // Sync external file updates when polling/focus brings newer disk content.
  useEffect(() => {
    if (item.notes === saved.current) return;
    if (saved.current === latest.current && exists.current) {
      saved.current = item.notes;
      latest.current = item.notes;
      setText(item.notes);
      setConflictNotes(null);
      setShowCompare(false);
      status("Updated from file");
      const reset = setTimeout(() => {
        status((curr) => (curr === "Updated from file" ? "Saved" : curr));
      }, 2500);
      return () => clearTimeout(reset);
    } else {
      setConflictNotes(item.notes);
      status("Conflict");
    }
  }, [item.notes]);

  const persist = useCallback(async (): Promise<boolean> => {
    while (dirty()) {
      const value = latest.current;
      status("Saving…");
      const res = await save(value, saved.current);
      if (!res.ok) {
        if (res.status === 409) {
          setConflictNotes(
            typeof res.currentNotes === "string"
              ? res.currentNotes
              : item.notes,
          );
          status("Conflict");
        } else {
          status("Save failed");
        }
        return false;
      }
      saved.current = value;
      exists.current = true;
      setConflictNotes(null);
      setShowCompare(false);
      try {
        localStorage.removeItem(draftStorageKey(item.id));
      } catch {}
    }
    status("Saved");
    setSavedAt(
      new Date().toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      }),
    );
    return true;
  }, [dirty, item.id, item.notes, save]);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!running.current) {
      running.current = persist().finally(() => {
        running.current = null;
      });
    }
    return running.current;
  }, [persist]);

  const update = useCallback(
    (value: string, immediate = false) => {
      latest.current = value;
      setText(value);
      setRecoveredDraft(null);
      if (conflictNotes !== null) {
        status("Conflict");
      } else {
        status("Unsaved");
      }
      try {
        localStorage.setItem(draftStorageKey(item.id), value);
      } catch {}
      clearTimeout(timer.current);
      if (conflictNotes === null) {
        timer.current = setTimeout(flush, immediate ? 80 : 550);
      }
    },
    [conflictNotes, flush, item.id],
  );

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
      if (document.hidden && conflictNotes === null) void flush();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("beforeunload", guard);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [conflictNotes, dirty, flush]);

  async function leave(next: () => void) {
    if (conflictNotes !== null || state === "Conflict") return;
    if (await flush()) next();
  }

  function detectLinkTrigger(value: string, cursor: number) {
    const lineStart = value.lastIndexOf("\n", cursor - 1) + 1;
    const beforeCursor = value.slice(lineStart, cursor);
    const match = beforeCursor.match(/(?:^|[^\\])\[\[([^\]|\n#]*)$/);
    if (!match) {
      setSuggestion(null);
      return;
    }
    const query = match[1];
    const bracketIndex = beforeCursor.lastIndexOf("[[");
    setSuggestion({
      query,
      start: lineStart + bracketIndex,
      end: cursor,
    });
    setActiveSuggestion(0);
  }

  const linkCandidates = useMemo(() => {
    if (!suggestion) return [];
    const q = suggestion.query.trim().toLowerCase();
    const others = items.filter((entry) => entry.id !== item.id);
    if (!q) return others.slice(0, 8);
    return others
      .filter((entry) =>
        [entry.title, entry.tag, modules[entry.kind]]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q),
      )
      .sort((a, b) => {
        const aStarts = a.title.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.title.toLowerCase().startsWith(q) ? 0 : 1;
        return aStarts - bStarts || a.title.localeCompare(b.title);
      })
      .slice(0, 8);
  }, [suggestion, items, item.id]);

  function applySuggestion(title: string) {
    if (!suggestion) return;
    const el = input.current;
    const after = text.slice(suggestion.end);
    const hasClosing = after.startsWith("]]");
    const insertion = `[[${title}]]`;
    const nextValue =
      text.slice(0, suggestion.start) +
      insertion +
      (hasClosing ? after.slice(2) : after);
    const nextPos = suggestion.start + insertion.length;
    setSuggestion(null);
    update(nextValue);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(nextPos, nextPos);
    });
  }

  function insertTextAtCursor(snippet: string) {
    const el = input.current;
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    pushUndo(text, start);
    const nextValue = text.slice(0, start) + snippet + text.slice(end);
    const nextPos = start + snippet.length;
    update(nextValue);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(nextPos, nextPos);
    });
  }

  function format(tool: ToolDef) {
    const el = input.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end } = el;
    pushUndo(text, start);
    const selection = text.slice(start, end);
    const prefix =
      (tool.block && start && text[start - 1] !== "\n" ? "\n" : "") +
      tool.before;
    const value =
      text.slice(0, start) + prefix + selection + tool.after + text.slice(end);
    vimMode.current = "insert";
    setVim((v) => ({ ...v, mode: "insert", count: "", operator: "" }));
    update(value);
    el.focus();
    requestAnimationFrame(() =>
      el.setSelectionRange(start + prefix.length, end + prefix.length),
    );
  }

  function insertWikiTrigger() {
    const el = input.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end } = el;
    pushUndo(text, start);
    const selection = text.slice(start, end);
    if (selection) {
      const insertion = `[[${selection}]]`;
      update(text.slice(0, start) + insertion + text.slice(end));
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(
          start + insertion.length,
          start + insertion.length,
        );
      });
    } else {
      const insertion = "[[";
      const nextValue = text.slice(0, start) + insertion + text.slice(end);
      const nextPos = start + 2;
      vimMode.current = "insert";
      setVim((v) => ({ ...v, mode: "insert", count: "", operator: "" }));
      update(nextValue);
      detectLinkTrigger(nextValue, nextPos);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(nextPos, nextPos);
      });
    }
  }

  async function uploadFiles(files: File[]) {
    if (!files.length) return;
    setUploadError("");
    setUploading(true);
    try {
      const snippets: string[] = [];
      for (const file of files) {
        const form = new FormData();
        form.append("noteId", item.id);
        form.append("file", file);
        const res = await fetch("/api/note-assets", {
          method: "POST",
          body: form,
        });
        const data = await res.json();
        if (!res.ok) {
          throw Error(data.error || "Could not upload attachment.");
        }
        snippets.push(data.markdown);
      }
      if (snippets.length) {
        insertTextAtCursor(snippets.join("\n"));
        void refreshAttachments();
      }
    } catch (e) {
      setUploadError(
        e instanceof Error ? e.message : "Could not upload attachment.",
      );
    } finally {
      setUploading(false);
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.clipboardData?.files || []);
    if (!files.length) return;
    e.preventDefault();
    void uploadFiles(files);
  }

  function handleDrop(e: DragEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.dataTransfer?.files || []);
    setDraggingFile(false);
    if (!files.length) return;
    e.preventDefault();
    void uploadFiles(files);
  }

  function pushUndo(prevText: string, pos: number) {
    const stack = undoStack.current;
    const top = stack[stack.length - 1];
    if (top && top.text === prevText) return;
    stack.push({ text: prevText, pos });
    if (stack.length > 200) stack.shift();
    redoStack.current = [];
  }

  function performUndo() {
    const prev = undoStack.current.pop();
    if (!prev) {
      setVimNotice("Already at oldest change");
      return;
    }
    const pos = input.current?.selectionStart ?? latest.current.length;
    redoStack.current.push({ text: latest.current, pos });
    update(prev.text);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(prev.pos, prev.pos);
      applyVimSelection();
    });
  }

  function performRedo() {
    const next = redoStack.current.pop();
    if (!next) {
      setVimNotice("Already at newest change");
      return;
    }
    const pos = input.current?.selectionStart ?? latest.current.length;
    undoStack.current.push({ text: latest.current, pos });
    update(next.text);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(next.pos, next.pos);
      applyVimSelection();
    });
  }

  function jumpSearchMatch(query: string, reverse = false) {
    if (!query) return;
    const hay = text.toLowerCase();
    const needle = query.toLowerCase();
    const cur = input.current?.selectionStart ?? 0;
    let found = -1;
    if (!reverse) {
      found = hay.indexOf(needle, cur + 1);
      if (found === -1) found = hay.indexOf(needle, 0);
    } else {
      found = cur > 0 ? hay.lastIndexOf(needle, cur - 1) : -1;
      if (found === -1) found = hay.lastIndexOf(needle);
    }
    if (found === -1) {
      setVimNotice(`Pattern not found: ${query}`);
      return;
    }
    setVimNotice("");
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(found, found);
      applyVimSelection();
    });
  }

  function runVimPrompt(kind: "ex" | "search", raw: string) {
    setVimPrompt(null);
    if (kind === "search") {
      setVim((v) => ({ ...v, lastSearch: raw }));
      jumpSearchMatch(raw, false);
      return;
    }
    const cmd = raw.trim();
    if (!cmd) {
      input.current?.focus();
      return;
    }
    if (cmd === "w" || cmd === "write") {
      void leave(close);
    } else if (cmd === "q" || cmd === "quit") {
      void leave(close);
    } else if (cmd === "wq" || cmd === "x") {
      void leave(close);
    } else if (cmd === "q!") {
      try {
        localStorage.removeItem(draftStorageKey(item.id));
      } catch {}
      close();
    } else if (cmd === "read" || cmd === "r") {
      setMode("Read");
    } else if (cmd === "edit" || cmd === "e") {
      setMode("Edit");
      requestAnimationFrame(() => {
        input.current?.focus();
        applyVimSelection();
      });
    } else {
      setVimNotice(`Not an editor command: ${cmd}`);
    }
    if (
      cmd !== "w" &&
      cmd !== "write" &&
      cmd !== "q" &&
      cmd !== "quit" &&
      cmd !== "wq" &&
      cmd !== "x" &&
      cmd !== "q!"
    ) {
      requestAnimationFrame(() => {
        input.current?.focus();
        applyVimSelection();
      });
    }
  }

  function handleTextareaKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (suggestion && linkCandidates.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveSuggestion((i) => (i + 1) % linkCandidates.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveSuggestion(
          (i) => (i - 1 + linkCandidates.length) % linkCandidates.length,
        );
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const selected = linkCandidates[activeSuggestion] || linkCandidates[0];
        if (selected) applySuggestion(selected.title);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setSuggestion(null);
        return;
      }
    }

    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;

    const vimResult = handleVimKey({
      key: e.key,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      altKey: e.altKey,
      text,
      selectionStart: start,
      selectionEnd: end,
      vim,
    });

    if (vimResult.handled) {
      e.preventDefault();
      if (e.key === "Escape") e.stopPropagation();
      setVimNotice("");
      vimMode.current = vimResult.vim.mode;
      setVim(vimResult.vim);
      if (vimResult.text !== text) {
        pushUndo(text, start);
        update(vimResult.text);
      }
      if (vimResult.command) {
        if (vimResult.command.type === "undo") performUndo();
        else if (vimResult.command.type === "redo") performRedo();
        else if (vimResult.command.type === "prompt") {
          setVimPrompt({
            kind: vimResult.command.kind === "search" ? "search" : "ex",
            value: "",
          });
          requestAnimationFrame(() => promptInput.current?.focus());
        } else if (vimResult.command.type === "search-next") {
          jumpSearchMatch(vimResult.vim.lastSearch, vimResult.command.reverse);
        }
        return;
      }
      requestAnimationFrame(() => {
        el.setSelectionRange(vimResult.selectionStart, vimResult.selectionEnd);
        applyVimSelection();
      });
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      const lineStart = text.lastIndexOf("\n", start - 1) + 1;
      const lineEndIdx = text.indexOf("\n", end);
      const blockEnd = lineEndIdx === -1 ? text.length : lineEndIdx;
      const block = text.slice(lineStart, blockEnd);
      const lines = block.split("\n");
      if (e.shiftKey) {
        let removedFirst = 0;
        let removedTotal = 0;
        const updated = lines
          .map((line, idx) => {
            const match = line.match(/^( {1,2}|\t)/);
            if (!match) return line;
            if (idx === 0) removedFirst = match[1].length;
            removedTotal += match[1].length;
            return line.slice(match[1].length);
          })
          .join("\n");
        const nextValue =
          text.slice(0, lineStart) + updated + text.slice(blockEnd);
        update(nextValue);
        requestAnimationFrame(() => {
          el.setSelectionRange(
            Math.max(lineStart, start - removedFirst),
            Math.max(lineStart, end - removedTotal),
          );
        });
      } else if (start === end && !block.includes("\n")) {
        const nextValue = text.slice(0, start) + "  " + text.slice(end);
        update(nextValue);
        requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2));
      } else {
        const updated = lines.map((line) => "  " + line).join("\n");
        const nextValue =
          text.slice(0, lineStart) + updated + text.slice(blockEnd);
        update(nextValue);
        requestAnimationFrame(() =>
          el.setSelectionRange(start + 2, end + lines.length * 2),
        );
      }
      return;
    }

    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      start === end
    ) {
      const lineStart = text.lastIndexOf("\n", start - 1) + 1;
      const lineBefore = text.slice(lineStart, start);
      const listMatch = lineBefore.match(
        /^(\s*)((?:[-+*]\s+\[[ xX]\]|[-+*]|\d+[.)]|>)\s+)(.*)$/,
      );
      if (listMatch) {
        e.preventDefault();
        const [, indent, marker, content] = listMatch;
        if (
          !content.trim() &&
          text
            .slice(
              start,
              text.indexOf("\n", start) === -1
                ? text.length
                : text.indexOf("\n", start),
            )
            .trim() === ""
        ) {
          const nextValue = text.slice(0, lineStart) + text.slice(start);
          update(nextValue);
          requestAnimationFrame(() =>
            el.setSelectionRange(lineStart, lineStart),
          );
          return;
        }
        let nextMarker = marker;
        if (/^[-+*]\s+\[[ xX]\]\s+$/.test(marker)) {
          nextMarker = marker[0] + " [ ] ";
        } else {
          const numMatch = marker.match(/^(\d+)([.)])(\s+)$/);
          if (numMatch) {
            nextMarker = `${Number(numMatch[1]) + 1}${numMatch[2]}${numMatch[3]}`;
          }
        }
        const insertion = "\n" + indent + nextMarker;
        const nextValue = text.slice(0, start) + insertion + text.slice(end);
        const pos = start + insertion.length;
        update(nextValue);
        requestAnimationFrame(() => el.setSelectionRange(pos, pos));
      }
    }
  }

  async function resolveKeepMine() {
    if (conflictNotes === null) return;
    saved.current = conflictNotes;
    setConflictNotes(null);
    setShowCompare(false);
    await flush();
  }

  function resolveUseExternal() {
    if (conflictNotes === null) return;
    saved.current = conflictNotes;
    latest.current = conflictNotes;
    exists.current = true;
    setText(conflictNotes);
    setConflictNotes(null);
    setShowCompare(false);
    status("Saved");
    try {
      localStorage.removeItem(draftStorageKey(item.id));
    } catch {}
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

  const backlinks = useMemo(
    () =>
      extractBacklinks({ ...item, notes: text }, items) as {
        item: T;
        occurrences: { line: number; context: string; label: string }[];
      }[],
    [item, items, text],
  );

  function renderBacklinkCards() {
    return backlinks.map(({ item: source, occurrences }) => (
      <button
        key={source.id}
        type="button"
        className={styles.backlinkCard}
        onClick={() => void leave(() => open(source))}
      >
        <div className={styles.backlinkHead}>
          <strong>{source.title}</strong>
          <span>{modules[source.kind]}</span>
        </div>
        <p>{occurrences[0]?.context}</p>
      </button>
    ));
  }

  const headings = useMemo(() => extractMarkdownHeadings(text), [text]);

  function jumpToHeading(slug: string, line: number) {
    setPanel("none");
    if (mode !== "Edit") {
      requestAnimationFrame(() => {
        const el = document.getElementById("note-heading-" + slug);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else if (input.current) {
      const lines = text.split("\n");
      const offset =
        lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
      input.current.focus();
      input.current.setSelectionRange(offset, offset);
    }
  }

  async function handleCreateLink(title: string) {
    if (!createLinkedNote) return;
    const created = await createLinkedNote(title, item.kind);
    if (created) {
      await leave(() => open(created));
    }
  }

  const lineCount = text ? text.split("\n").length : 0;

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
          onEscapeKeyDown={(e) => {
            e.preventDefault();
          }}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            input.current?.focus();
          }}
          onKeyDown={(e) => {
            if (!e.metaKey && !e.ctrlKey) return;
            const key = e.key.toLowerCase();
            const tool = (
              { b: tools[1], i: tools[2], k: tools[10] } as Record<
                string,
                ToolDef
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
            {history && (history.canBack || history.canForward) && (
              <div className={styles.navButtons}>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={!history.canBack}
                  title="Previous note"
                  aria-label="Previous note"
                  onClick={() => leave(history.back)}
                >
                  <ArrowLeft />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={!history.canForward}
                  title="Next note"
                  aria-label="Next note"
                  onClick={() => leave(history.forward)}
                >
                  <ArrowRight />
                </Button>
              </div>
            )}
            <FileText />
            <span className={styles.filename}>
              {modules[item.kind]} / {item.title}.md
            </span>
            <span
              role="status"
              className={styles.statusPill}
              data-state={state}
              title={savedAt ? `Last saved at ${savedAt}` : state}
            >
              <i aria-hidden />
              {uploading ? "Uploading…" : state}
              {state === "Saved" && savedAt ? ` · ${savedAt}` : ""}
            </span>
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
              {(["Edit", "Read"] as const).map((m) => (
                <button
                  key={m}
                  aria-pressed={mode === m}
                  onClick={() => {
                    setMode(m);
                    if (m === "Edit") {
                      requestAnimationFrame(() => {
                        input.current?.focus();
                        applyVimSelection();
                      });
                    }
                  }}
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
                <Button
                  size="icon"
                  variant="ghost"
                  title="Link note ([["
                  aria-label="Link note"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={insertWikiTrigger}
                >
                  <AtSign />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  title="Attach image or file"
                  aria-label="Attach image or file"
                  disabled={uploading}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => filePicker.current?.click()}
                >
                  <Paperclip />
                </Button>
                <input
                  ref={filePicker}
                  type="file"
                  multiple
                  hidden
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = "";
                    void uploadFiles(files);
                  }}
                />
              </div>
            )}
          </div>

          {recoveredDraft !== null && (
            <div role="status" className={styles.recovery}>
              <AlertTriangle />
              <span>
                Unsaved edits from an earlier session were preserved locally.
              </span>
              <div className={styles.bannerActions}>
                <Button
                  variant="outline"
                  onClick={() => {
                    const draftValue = recoveredDraft;
                    setRecoveredDraft(null);
                    update(draftValue, true);
                  }}
                >
                  Restore draft
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setRecoveredDraft(null);
                    try {
                      localStorage.removeItem(draftStorageKey(item.id));
                    } catch {}
                  }}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          )}

          {uploadError && (
            <div role="alert" className={styles.failure}>
              <span>{uploadError}</span>
              <Button variant="ghost" onClick={() => setUploadError("")}>
                Dismiss
              </Button>
            </div>
          )}

          {state === "Conflict" && conflictNotes !== null && (
            <div role="alert" className={styles.conflict}>
              <div className={styles.conflictRow}>
                <GitMerge />
                <span>
                  This note changed on disk while you had unsaved edits. Choose
                  which version to keep.
                </span>
                <div className={styles.bannerActions}>
                  <Button variant="outline" onClick={resolveKeepMine}>
                    <Check />
                    Keep my draft
                  </Button>
                  <Button variant="outline" onClick={resolveUseExternal}>
                    <RefreshCw />
                    Use disk version
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setShowCompare((v) => !v)}
                  >
                    {showCompare ? "Hide disk text" : "Compare"}
                  </Button>
                  <Button variant="ghost" onClick={download}>
                    Download draft
                  </Button>
                </div>
              </div>
              {showCompare && (
                <div className={styles.compareGrid}>
                  <div>
                    <strong>Your draft</strong>
                    <pre>{text}</pre>
                  </div>
                  <div>
                    <strong>Version on disk</strong>
                    <pre>{conflictNotes}</pre>
                  </div>
                </div>
              )}
            </div>
          )}

          {state === "Save failed" && (
            <div role="alert" className={styles.failure}>
              <span>
                {error || "Could not save the note. Your draft is still open."}
              </span>
              <div className={styles.bannerActions}>
                <Button variant="outline" onClick={() => void flush()}>
                  Retry
                </Button>
                <Button variant="outline" onClick={download}>
                  Download draft
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    if (window.confirm("Discard unsaved note changes?")) {
                      try {
                        localStorage.removeItem(draftStorageKey(item.id));
                      } catch {}
                      close();
                    }
                  }}
                >
                  Discard draft
                </Button>
              </div>
            </div>
          )}

          <div
            className={styles.paper}
            data-mode={mode}
            data-dragging={draggingFile ? "true" : undefined}
          >
            <Dialog.Title>{item.title}</Dialog.Title>
            <div className={styles.panes}>
              {mode !== "Read" && (
                <div className={styles.editorPane}>
                  <textarea
                    aria-label="Markdown notes"
                    data-vim-mode={vim.mode}
                    onFocus={applyVimSelection}
                    onBlur={() => {
                      const el = input.current;
                      if (el) {
                        el.setSelectionRange(
                          el.selectionStart ?? 0,
                          el.selectionStart ?? 0,
                        );
                      }
                    }}
                    ref={input}
                    placeholder={
                      "Start writing…\n\nVim bindings active (i for Insert, Esc for Normal, :w to save and close, :q to close)."
                    }
                    value={text}
                    onChange={(e) => {
                      pushUndo(text, e.target.selectionStart);
                      update(e.target.value);
                      detectLinkTrigger(
                        e.target.value,
                        e.target.selectionStart,
                      );
                    }}
                    onClick={(e) => {
                      detectLinkTrigger(
                        e.currentTarget.value,
                        e.currentTarget.selectionStart,
                      );
                      applyVimSelection();
                    }}
                    onKeyUp={(e) => {
                      if (
                        ![
                          "ArrowUp",
                          "ArrowDown",
                          "Enter",
                          "Tab",
                          "Escape",
                        ].includes(e.key)
                      ) {
                        detectLinkTrigger(
                          e.currentTarget.value,
                          e.currentTarget.selectionStart,
                        );
                      }
                    }}
                    onKeyDown={handleTextareaKeyDown}
                    onPaste={handlePaste}
                    onDragOver={(e) => {
                      if (e.dataTransfer?.types?.includes("Files")) {
                        e.preventDefault();
                        setDraggingFile(true);
                      }
                    }}
                    onDragLeave={() => setDraggingFile(false)}
                    onDrop={handleDrop}
                  />
                  {suggestion && (
                    <div
                      className={styles.suggestions}
                      role="listbox"
                      aria-label="Link suggestions"
                    >
                      {linkCandidates.length > 0 ? (
                        linkCandidates.map((candidate, index) => (
                          <button
                            key={candidate.id}
                            type="button"
                            role="option"
                            aria-selected={index === activeSuggestion}
                            className={
                              index === activeSuggestion
                                ? styles.suggestionActive
                                : undefined
                            }
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applySuggestion(candidate.title);
                            }}
                          >
                            <span>{candidate.title}</span>
                            <small>
                              {modules[candidate.kind]}
                              {candidate.tag ? ` · ${candidate.tag}` : ""}
                            </small>
                          </button>
                        ))
                      ) : (
                        <div className={styles.suggestionEmpty}>
                          No matching notes
                          {suggestion.query.trim() && (
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                applySuggestion(suggestion.query.trim());
                              }}
                            >
                              Link &ldquo;{suggestion.query.trim()}&rdquo;
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className={styles.previewPane} data-mode={mode}>
                <Preview
                  text={text}
                  noteId={item.id}
                  items={items}
                  open={(next, heading) => {
                    const linked = items.find((i) => i.id === next.id);
                    if (linked) void leave(() => open(linked, heading));
                  }}
                  onCreateLink={createLinkedNote ? handleCreateLink : undefined}
                  onToggleTask={(line) => {
                    const next = toggleTaskAtLine(text, line);
                    if (next !== text) update(next, true);
                  }}
                />
                {mode === "Read" && backlinks.length > 0 && (
                  <section className={styles.backlinks} aria-label="Backlinks">
                    <h3>Backlinks ({backlinks.length})</h3>
                    <div className={styles.backlinkList}>
                      {renderBacklinkCards()}
                    </div>
                  </section>
                )}
              </div>
            </div>
          </div>

          {panel !== "none" && (
            <div className={styles.drawer}>
              <div className={styles.drawerHead}>
                <strong>
                  {panel === "backlinks"
                    ? `Backlinks (${backlinks.length})`
                    : panel === "outline"
                      ? `Outline (${headings.length})`
                      : `Attachments (${attachments.length})`}
                </strong>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Close panel"
                  onClick={() => setPanel("none")}
                >
                  <X />
                </Button>
              </div>
              {panel === "backlinks" &&
                (backlinks.length ? (
                  <div className={styles.drawerList}>
                    {renderBacklinkCards()}
                  </div>
                ) : (
                  <p className={styles.hint}>
                    No other notes link to this note yet. Use [[{item.title}]]
                    in another note to connect them.
                  </p>
                ))}
              {panel === "outline" &&
                (headings.length ? (
                  <div className={styles.drawerList}>
                    {headings.map((h) => (
                      <button
                        key={h.slug + "-" + h.line}
                        type="button"
                        className={styles.outlineItem}
                        style={{ paddingLeft: `${(h.level - 1) * 14 + 10}px` }}
                        onClick={() => jumpToHeading(h.slug, h.line)}
                      >
                        <span>{h.text}</span>
                        <small>L{h.line}</small>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className={styles.hint}>
                    Add Markdown headings (#, ##, ###) to build an outline.
                  </p>
                ))}
              {panel === "attachments" &&
                (attachments.length ? (
                  <div className={styles.drawerList}>
                    {attachments.map((att) => (
                      <div key={att.path} className={styles.attachmentRow}>
                        <a
                          href={
                            "/api/note-assets?path=" +
                            encodeURIComponent(att.path) +
                            "&noteId=" +
                            encodeURIComponent(item.id) +
                            (att.isImage ? "" : "&download=1")
                          }
                          target="_blank"
                          rel="noreferrer"
                        >
                          {att.filename}
                        </a>
                        <small>{formatBytes(att.size)}</small>
                        {mode !== "Read" && (
                          <Button
                            variant="ghost"
                            onClick={() => {
                              insertTextAtCursor(
                                att.isImage
                                  ? `![${att.filename}](${att.path})`
                                  : `[${att.filename}](${att.path})`,
                              );
                              setPanel("none");
                            }}
                          >
                            Insert link
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className={styles.hint}>
                    Paste an image, drop a file, or use the paperclip button to
                    attach local files.
                  </p>
                ))}
            </div>
          )}

          {vimPrompt && (
            <form
              className={styles.vimBar}
              onSubmit={(e) => {
                e.preventDefault();
                runVimPrompt(vimPrompt.kind, vimPrompt.value);
              }}
            >
              <span>{vimPrompt.kind === "ex" ? ":" : "/"}</span>
              <input
                ref={promptInput}
                aria-label={
                  vimPrompt.kind === "ex" ? "Vim command" : "Search in note"
                }
                value={vimPrompt.value}
                onChange={(e) =>
                  setVimPrompt({ ...vimPrompt, value: e.target.value })
                }
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    setVimPrompt(null);
                    requestAnimationFrame(() => input.current?.focus());
                  }
                }}
              />
            </form>
          )}

          <div className={styles.foot}>
            {mode === "Edit" && (
              <span className={styles.vimMode} data-mode={vim.mode}>
                {vim.mode === "normal"
                  ? `-- NORMAL --${vim.count || vim.operator ? ` (${vim.count}${vim.operator})` : ""}`
                  : vim.mode === "insert"
                    ? "-- INSERT --"
                    : vim.mode === "visual"
                      ? "-- VISUAL --"
                      : "-- V-LINE --"}
              </span>
            )}
            {vimNotice && <span className={styles.vimNotice}>{vimNotice}</span>}
            <button
              type="button"
              className={styles.footBtn}
              aria-pressed={panel === "outline"}
              onClick={() =>
                setPanel((p) => (p === "outline" ? "none" : "outline"))
              }
            >
              <ListTree />
              Outline ({headings.length})
            </button>
            <button
              type="button"
              className={styles.footBtn}
              aria-pressed={panel === "backlinks"}
              onClick={() =>
                setPanel((p) => (p === "backlinks" ? "none" : "backlinks"))
              }
            >
              <Link2 />
              Backlinks ({backlinks.length})
            </button>
            <button
              type="button"
              className={styles.footBtn}
              aria-pressed={panel === "attachments"}
              onClick={() =>
                setPanel((p) => (p === "attachments" ? "none" : "attachments"))
              }
            >
              <Paperclip />
              Attachments ({attachments.length})
            </button>
            <div className={styles.grow} />
            <span>{lineCount} lines</span>
            <span>{wordCount(text)}</span>
            <span>{readingTime(text)}</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
