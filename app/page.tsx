"use client";
import { useEffect, useState, useRef } from "react";
import {
  CourseSettings,
  CourseLogo,
  CourseAgent,
  deadline,
  CoursePrompt,
  AssignmentDetail,
  type Details,
  type CourseState,
} from "../components/academics";
import {
  ApplicationForm,
  Integrations,
  JobMQ,
  sampleApplications,
} from "../components/job-preview";
import { NoteEditor, type SaveResult } from "../components/note-editor";
import { NoteCards } from "../components/note-cards";
import { Breadcrumbs } from "../components/breadcrumbs";
import {
  findMatchSnippet,
  matchesSearchTerms,
  searchScore,
} from "../lib/note-links.mjs";
import {
  AssignmentSchedule,
  WeekPicker,
} from "../components/assignment-schedule";
import { academicWeek, campusClock, pastDue } from "../lib/academic-dates.mjs";
import { themes, type Theme } from "../lib/themes";
import { Dropdown } from "../components/ui/select";
import {
  PickChoices,
  PickField,
  PickLink,
  type Pick as BetPick,
} from "../components/bet-picks";
import { parsePicks } from "../lib/bet-picks.mjs";
import { StackButton, TodoStack } from "../components/todo-stack";
import { DateRangePicker } from "../components/date-range-picker";
import { Assistant } from "../components/assistant";
import { Brand } from "../components/brand";
import { AssistantButton } from "../components/ui/moving-border";
import { motion, useReducedMotion } from "motion/react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Home,
  BriefcaseBusiness,
  Blocks,
  Bell,
  ChevronDown,
  ListFilter,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleDashed,
  CircleDot,
  CirclePause,
  CheckCircle2,
  Search,
  Plus,
  Check,
  CalendarDays,
  Settings2,
  SlidersHorizontal,
  ArrowUpRight,
  GripVertical,
  X,
  LibraryBig,
  Presentation,
  Layers3,
  Lightbulb,
  PenLine,
  GraduationCap,
  CircleCheckBig,
  ChartNoAxesCombined,
  Keyboard,
  Bookmark,
  Trash2,
  RefreshCw,
  Flag,
  Repeat2,
  ArrowUp,
  ArrowDown,
  Settings,
  MoreHorizontal,
} from "lucide-react";
import { Tabs } from "../components/ui/tabs";
import { Button } from "../components/ui/button";
import {
  day,
  modules,
  datesForWeek,
  stages,
  hasNotebook,
} from "../lib/model.mjs";
type Kind = keyof typeof modules;
const tabNames = { ...modules, integrations: "Integrations", jobmq: "JobMQ" };
type Tab = keyof typeof tabNames;
function isPreview(tab: Tab | "home") {
  return tab === "integrations" || tab === "jobmq";
}
type Item = {
  id: string;
  kind: Kind;
  stage?: string;
  title: string;
  notes: string;
  noteFile?: string;
  date: string;
  endDate?: string;
  tag: string;
  done: boolean;
  priority: string;
  repeat: string;
  checks: { text: string; done: boolean }[];
  history: string[];
  sample?: boolean;
  source?: string;
  pickList?: string | null;
  pick?: BetPick;
  feed?: boolean;
  brightSource?: string;
  calendarCourse?: string;
  dueTime?: string;
  weight?: string;
  rubric?: string;
  location?: string;
  assignmentURL?: string;
  tips?: string;
};
type Filter = {
  kind: Tab | "home";
  status: string;
  priority: string;
  q: string;
};
type View = Filter & { name: string };
type Prefs = {
  small?: boolean;
  hideBetsInStack?: boolean;
  tabs?: Tab[];
  hidden?: Tab[];
  widgets?: Kind[];
  off?: Kind[];
  sizes?: Partial<Record<Kind, number[]>>;
  views?: View[];
  itemOrder?: Partial<Record<string, string[]>>;
};
type State = CourseState & {
  items: Item[];
  prefs: Prefs;
  details?: Record<string, Details>;
  lastRun?: number;
};
const icons = {
  tasks: CircleCheckBig,
  research: LibraryBig,
  talks: Presentation,
  projects: Layers3,
  ideas: Lightbulb,
  posts: PenLine,
  school: GraduationCap,
  bets: ChartNoAxesCombined,
  integrations: Blocks,
  jobmq: BriefcaseBusiness,
};
const firstItems = {
  tasks: {
    title: "Create your first task",
    description: "Add something you want to get done today.",
    action: "Create task",
    examples: ["Read a paper", "Plan the week", "Draft an outline"],
  },
  projects: {
    title: "Start your first project",
    description: "Track a project from planning to launch.",
    action: "Create project",
    examples: ["Field guide", "Portfolio site", "Campus radio"],
  },
  research: {
    title: "Add your first research item",
    description: "Save a paper or question and keep your notes with it.",
    action: "Add research",
    examples: ["Reading list", "Urban forests", "Field notes"],
  },
  talks: {
    title: "Plan your first talk",
    description:
      "Keep your outline, rehearsal notes, and presentation date together.",
    action: "Add talk",
    examples: ["Lab update", "Design review", "Guest lecture"],
  },
  ideas: {
    title: "Capture your first idea",
    description: "Write down a thought you want to revisit.",
    action: "Add idea",
    examples: ["Photo essay", "A map of sounds", "Book exchange"],
  },
  posts: {
    title: "Draft your first post",
    description: "Write, revise, and organize posts before publishing.",
    action: "Add post",
    examples: ["Release notes", "Project recap", "Weekly reflection"],
  },
  school: {
    title: "Add your first deadline",
    description: "Track assignments and exams alongside your to-dos.",
    action: "Add deadline",
    examples: ["Lab report", "Final exam", "Term paper"],
  },
  bets: {
    title: "Set up your first bet",
    description:
      "Repeat a habit or get a daily LeetCode problem or virtual contest.",
    action: "Create bet",
    examples: ["LeetCode", "Write one page", "LeetCode VC"],
  },
};

function FirstItem({ kind, onCreate }: { kind: Kind; onCreate: () => void }) {
  const { title, description, action, examples } = firstItems[kind];
  const Glyph = icons[kind];
  return (
    <div className="first-item">
      <div className="preview-fan" aria-hidden="true">
        {examples.map((example) => (
          <div className="preview-sheet" key={example}>
            <Glyph />
            <span>{example}</span>
            <i />
            <i />
            <i />
          </div>
        ))}
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      <Button onClick={onCreate}>{action}</Button>
    </div>
  );
}

const shades = {
  tasks: "slate",
  research: "blue",
  talks: "rose",
  projects: "slate",
  ideas: "sand",
  posts: "sand",
  school: "blue",
  bets: "sand",
};
const groups: { label: string; icon: typeof Home; members: Tab[] }[] = [
  { label: "Academics", icon: GraduationCap, members: ["school"] },
  {
    label: "Planning",
    icon: CircleCheckBig,
    members: ["tasks", "bets"],
  },
  {
    label: "Learning",
    icon: LibraryBig,
    members: ["research", "projects"],
  },
  {
    label: "Creative",
    icon: Lightbulb,
    members: ["ideas", "talks", "posts"],
  },
];
const kinds = groups.flatMap((g) => g.members);
type Place = {
  label: string;
  filter: Filter;
  group?: (typeof groups)[number];
  view?: string;
  week?: string;
};
const groupOf = (kind: Tab) => groups.find((g) => g.members.includes(kind));
const layout: Kind[] = [
  "tasks",
  "bets",
  "projects",
  "school",
  "research",
  "talks",
  "ideas",
  "posts",
];
const statuses = ["All", "Open", "Today", "Upcoming", "Overdue", "Completed"];
const start: Filter = { kind: "home", status: "All", priority: "All", q: "" };
const blank = (kind: Kind): Item => ({
  kind,
  id: "",
  title: "",
  date: ["tasks", "bets"].includes(kind) ? day() : "",
  notes: "",
  priority: "Normal",
  tag: "",
  repeat: kind === "bets" ? "Daily" : "Never",
  done: false,
  checks: [],
  history: [],
});
function Icon({ kind }: { kind: Kind }) {
  const I = icons[kind];
  return (
    <span className={"tile " + shades[kind]}>
      <I />
    </span>
  );
}
function Tool({
  disabled,
  label,
  children,
  onClick,
}: {
  disabled?: boolean;
  label: string;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
function toggle<T>(a: T[], v: T) {
  return a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
}
function move<T>(a: T[], from: T, to: T) {
  const copy = a.slice();
  copy.splice(a.indexOf(from), 1);
  copy.splice(a.indexOf(to), 0, from);
  return copy;
}
function moveId(ids: string[], from: string, to: string) {
  const next = ids.filter((id) => id !== from);
  next.splice(ids.indexOf(to), 0, from);
  return next;
}
function savedOrder<T extends { id: string }>(list: T[], order?: string[]) {
  if (!order?.length) return list;
  const rank = new Map(order.map((id, index) => [id, index]));
  return list.slice().sort((a, b) => {
    const ar = rank.get(a.id);
    const br = rank.get(b.id);
    if (ar !== undefined && br !== undefined) return ar - br;
    if (ar !== undefined) return -1;
    if (br !== undefined) return 1;
    return 0;
  });
}
function sortedItems(list: Item[], kind: Kind) {
  return list
    .slice()
    .sort(
      (a, b) =>
        (kind === "school" ? 0 : Number(a.done) - Number(b.done)) ||
        (a.date || "z").localeCompare(b.date || "z") ||
        (a.dueTime || "z").localeCompare(b.dueTime || "z") ||
        Number(b.priority === "High") - Number(a.priority === "High"),
    );
}
function matches(i: Item, f: Filter, clock = campusClock()) {
  const today = i.kind === "school" ? clock.date : day();
  return (
    (f.kind === "home" ||
      i.kind === f.kind ||
      (f.kind === "tasks" && i.kind === "school")) &&
    (f.priority === "All" || i.priority === f.priority) &&
    matchesSearchTerms(i, f.q) &&
    (f.status === "All" ||
      f.status === "Week" ||
      (f.status === "Completed"
        ? i.done
        : !i.done &&
          (f.status === "Open" ||
            (f.status === "Today" && i.date === today) ||
            (f.status === "Upcoming" && i.date > today) ||
            (f.status === "Overdue" &&
              (i.kind === "school"
                ? pastDue(i, clock)
                : !!i.date && i.date < today)))))
  );
}
export default function Workspace() {
  const [state, set] = useState<State>({
    items: [],
    prefs: {},
    connected: false,
  });
  const [filter, filterBy] = useState(start),
    [modal, show] = useState(""),
    [chat, setChat] = useState(false),
    [draft, edit] = useState(blank("tasks")),
    [query, search] = useState(""),
    [error, warn] = useState(""),
    [busy, spin] = useState(false),
    [view, select] = useState(""),
    [name, rename] = useState(""),
    [sub, subtask] = useState(""),
    [loaded, ready] = useState(false);
  const drag = useRef<Kind | null>(null),
    seq = useRef(0),
    pending = useRef(0);
  const { items, prefs: p } = state,
    { kind, status } = filter,
    home = kind === "home";
  const [jobs, setJobs] = useState(sampleApplications);
  const preview = isPreview(kind);
  const [weekDate, setWeekDate] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const clock = campusClock();
  const stack = kind === "tasks" && status === "Stack";
  const weekToday = stack ? day() : clock.date;
  const week = academicWeek(weekDate || weekToday);
  const weekly = kind === "school" && status === "Week";
  function changeWeek(date: string) {
    setWeekDate(academicWeek(weekToday).includes(date) ? "" : date);
  }
  const [overview, setOverview] = useState<Place["group"]>();
  const [forward, setForward] = useState<Place[]>([]);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [theme, setTheme] = useState<Theme>("Default");
  const [noteNav, setNoteNav] = useState<{
    stack: string[];
    index: number;
    heading?: string;
  }>({ stack: [], index: -1 });
  const [searchIndex, setSearchIndex] = useState(0);
  const openAfterCreate = useRef(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    const saved = document.documentElement.dataset.theme as Theme;
    if (themes.includes(saved)) setTheme(saved);
  }, []);
  function applyTheme(value: string) {
    const next = themes.find((t) => t === value);
    if (!next) return;
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem("continuum.theme", next);
    } catch {}
  }
  useEffect(() => {
    if (kind === "home" || stack) return;
    setCollapsed((current) =>
      current.filter((label) => label !== groupOf(kind)?.label),
    );
  }, [kind, stack]);
  // Include new pages when loading an older saved tab order.
  const orderedTabs = [...new Set([...(p.tabs || []), ...kinds])];
  const tabs = groups.flatMap((group) =>
      orderedTabs.filter((tab) => group.members.includes(tab)),
    ),
    widgets = p.widgets || layout,
    views = p.views || [],
    hidden = p.hidden || [],
    off = p.off || [];
  async function api(action = "read", data: unknown = {}) {
    const id = ++seq.current;
    if (action !== "read") {
      pending.current++;
      spin(true);
    }
    try {
      const res = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, data }),
      });
      const value = await res.json();
      if (!res.ok) throw Error(value.error);
      if (id === seq.current) {
        set(value);
        ready(true);
        warn("");
      }
      return true;
    } catch (e) {
      warn(e instanceof Error ? e.message : "Local server unavailable");
      return false;
    } finally {
      if (action !== "read") {
        pending.current--;
        spin(!!pending.current);
      }
    }
  }
  useEffect(() => {
    if (!pending.current) api();
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const timer = setInterval(
      () => {
        if (!document.hidden && !pending.current) api();
      },
      state.syncing ? 3000 : 30000,
    );
    const focus = () => {
      if (!pending.current) api();
    };
    window.addEventListener("focus", focus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", focus);
    };
  }, [state.syncing]);
  function prefs(change: Prefs) {
    const prefs = { ...p, ...change };
    set({ ...state, prefs });
    api("prefs", prefs);
  }
  function reorderNotes(from: string, to: string) {
    if (!hasNotebook(kind) || from === to) return;
    const full = savedOrder(
      sortedItems(
        items.filter((i) => i.kind === kind),
        kind as Kind,
      ),
      p.itemOrder?.[kind],
    );
    const ids = full.map((i) => i.id);
    if (!ids.includes(from) || !ids.includes(to)) return;
    prefs({ itemOrder: { ...p.itemOrder, [kind]: moveId(ids, from, to) } });
  }
  const path: Place[] = [{ label: "Home", filter: start }];
  const group = overview || (home || stack ? undefined : groupOf(kind));
  if (group) path.push({ label: group.label, group, filter: start });
  if (!home)
    path.push({
      label: stack ? "To-do stack" : tabNames[kind],
      filter:
        view && !stack
          ? { ...start, kind, status: kind === "school" ? "Week" : "All" }
          : filter,
      week: weekDate,
    });
  if (view) path.push({ label: view, filter, view, week: weekDate });
  function navigate(index: number) {
    const trail = [...path, ...forward];
    const next = trail[index];
    if (!next) return;
    setForward(trail.slice(index + 1));
    setOverview(next.group);
    filterBy(next.filter);
    select(next.view || "");
    setWeekDate(next.week || "");
    setShowFilters(false);
    document.querySelector("main")?.scrollTo(0, 0);
  }
  function clearPath() {
    document.querySelector("main")?.scrollTo(0, 0);
    setOverview(undefined);
    setWeekDate("");
    setShowFilters(false);
    setForward([]);
  }
  function go(
    next: Filter["kind"],
    status = next === "school" ? "Week" : "All",
  ) {
    clearPath();

    filterBy({ ...start, kind: next, status });
    select("");
    show("");
  }
  function manageCourses() {
    show("courses");
  }
  function editDetails(item: Item) {
    edit(item);
    subtask("");
    show("item");
  }
  async function saveNote(
    noteId: string,
    notes: string,
    previousNotes: string,
  ): Promise<SaveResult> {
    const id = ++seq.current;
    pending.current++;
    spin(true);
    try {
      const res = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          data: { id: noteId, notes, previousNotes },
        }),
      });
      const value = await res.json();
      if (!res.ok) {
        warn(value.error || "Could not save note");
        return {
          ok: false,
          status: res.status,
          error: value.error,
          currentNotes: value.currentNotes,
        };
      }
      if (id === seq.current) {
        set(value);
        ready(true);
        warn("");
      }
      return { ok: true };
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Local server unavailable";
      warn(msg);
      return { ok: false, error: msg };
    } finally {
      pending.current--;
      spin(!!pending.current);
    }
  }
  async function createLinkedNote(
    title: string,
    noteKind: Kind,
  ): Promise<Item | null> {
    const beforeIds = new Set(items.map((i) => i.id));
    const id = ++seq.current;
    pending.current++;
    spin(true);
    try {
      const res = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          data: { kind: noteKind, title, notes: "" },
        }),
      });
      const value: State & { error?: string } = await res.json();
      if (!res.ok) throw Error(value.error);
      if (id === seq.current) {
        set(value);
        ready(true);
        warn("");
      }
      return (
        value.items.find(
          (i) => !beforeIds.has(i.id) && i.title === title.trim(),
        ) || null
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Could not create note");
      return null;
    } finally {
      pending.current--;
      spin(!!pending.current);
    }
  }
  function open(
    item = blank(home || preview ? "tasks" : kind),
    heading?: string,
    fromHistory = false,
  ) {
    if (item.id && hasNotebook(item.kind)) {
      edit(item);
      warn("");
      if (!fromHistory) {
        setNoteNav((prev) => {
          const base =
            modal === "note" ? prev.stack.slice(0, prev.index + 1) : [];
          const stack =
            base[base.length - 1] === item.id ? base : [...base, item.id];
          return { stack, index: stack.length - 1, heading };
        });
      } else {
        setNoteNav((prev) => ({ ...prev, heading }));
      }
      show("note");
      return;
    }
    if (
      stack &&
      !item.id &&
      item.kind === "tasks" &&
      item.date === weekToday &&
      !week.includes(weekToday)
    )
      item = { ...item, date: week[0] };
    if (item.kind === "school" && !item.id && !item.date)
      item = {
        ...item,
        date: weekly && !week.includes(clock.date) ? week[0] : clock.date,
      };
    edit(item);
    subtask("");
    show(
      item.kind === "school" && item.id && state.details?.[item.id]
        ? "assignment"
        : "item",
    );
  }
  function find() {
    search("");
    setSearchIndex(0);
    show("search");
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (modal === "note") return;
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        find();
        return;
      }
      if (
        document.querySelector('[role="listbox"]') ||
        (e.target as HTMLElement).closest?.('[role="combobox"]') ||
        modal ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (
        e.key.toLowerCase() === "m" &&
        !e.repeat &&
        !e.isComposing &&
        !e.defaultPrevented &&
        !(e.target as HTMLElement).isContentEditable
      ) {
        e.preventDefault();
        setDrawer(false);
        setChat(true);
        if (chat) document.getElementById("assistant-message")?.focus();
        return;
      }
      if (e.key === "n") {
        if (kind === "jobmq") show("job");
        else if (!preview) open();
      }
      if (e.key === "\\") {
        e.preventDefault();
        setDrawer(false);
        go("tasks", "Stack");
      }

      if (e.key === "?") show("keys");
      if (e.key === "[") toggleSidebar();
      if (e.key === "Escape") setDrawer(false);
      if (e.key === "1") go("home");
      if (/^[02-9]$/.test(e.key)) {
        const tab = tabs.filter((k) => !hidden.includes(k))[
          (e.key === "0" ? 10 : Number(e.key)) - 2
        ];
        if (tab) go(tab);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
  const list = savedOrder(
    sortedItems(
      items.filter(
        (i) => matches(i, filter, clock) && (!weekly || week.includes(i.date)),
      ),
      kind as Kind,
    ),
    hasNotebook(kind) ? p.itemOrder?.[kind] : undefined,
  );
  const due =
    modal === "notifications"
      ? items
          .filter(
            (i) =>
              !i.done &&
              i.kind !== "bets" &&
              i.date &&
              i.date <= (i.kind === "school" ? clock.date : day()),
          )
          .sort((a, b) => a.date.localeCompare(b.date))
      : [];
  const openTasks = items.filter(
    (i) => ["tasks", "school"].includes(i.kind) && !i.done,
  ).length;
  const todays = items.filter(
    (i) =>
      ["tasks", "school"].includes(i.kind) &&
      i.date === (i.kind === "school" ? clock.date : day()),
  );
  const done = todays.filter((i) => i.done).length;
  const [mobile, setMobile] = useState(false);
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 720px)");
    const update = () => {
      setMobile(media.matches);
      setDrawer(false);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const small = !mobile && p.small;
  function toggleSidebar() {
    if (mobile) setDrawer(!drawer);
    else prefs({ small: !small });
  }
  const localToday = day();
  const dailyPicks = new Map(
    items
      .filter((i) => i.source && i.pick && i.date === localToday)
      .map((i) => [i.source, i]),
  );
  function row(i: Item, global = false) {
    const bet = i.kind === "bets",
      task = i.kind === "tasks" || i.kind === "school";
    const todayPick =
      bet && i.pickList && !i.done ? dailyPicks.get(i.id) : undefined;
    const stage = i.stage || stages[i.kind][0];
    const StageIcon =
      stage === "On hold"
        ? CirclePause
        : stage === stages[i.kind].at(-1)
          ? CheckCircle2
          : stage === stages[i.kind][0]
            ? CircleDashed
            : CircleDot;
    return (
      <div key={i.id} className={"row " + (i.done ? "done" : "")}>
        {task && !global ? (
          <button
            aria-label={(i.done ? "Reopen " : "Complete ") + i.title}
            className="box"
            onClick={() => api("save", { id: i.id, done: !i.done })}
          >
            {i.done && <Check />}
          </button>
        ) : global ? (
          <Icon kind={i.kind} />
        ) : null}
        {todayPick && !global && (
          <button
            className="box"
            aria-pressed={todayPick.done}
            aria-label={
              (todayPick.done ? "Reopen " : "Complete ") + todayPick.title
            }
            onClick={() =>
              api("save", { id: todayPick.id, done: !todayPick.done })
            }
          >
            {todayPick.done && <Check />}
          </button>
        )}
        <button className="rowmain" onClick={() => open(i)}>
          <strong>{i.title}</strong>
          {(!home || global) && (
            <small>
              {[
                global ? modules[i.kind] : "",
                todayPick && "Today · " + todayPick.pick?.label,
                i.notes.split("\n")[0],
                i.checks.length
                  ? i.checks.filter((c) => c.done).length +
                    "/" +
                    i.checks.length +
                    " steps"
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          )}
        </button>
        <PickLink pick={todayPick?.pick ?? i.pick} compact />
        {i.priority === "High" && (
          <Flag className="flag" aria-label="High priority" />
        )}
        {i.repeat !== "Never" && !bet && <Repeat2 />}
        {!!stages[i.kind].length && (
          <span className="stage">
            <StageIcon />
            {stage}
          </span>
        )}
        {i.tag && (
          <span
            className={
              "pill " +
              (i.tag === "Research"
                ? "blue"
                : i.tag === "Asymmetric Bets"
                  ? "sand"
                  : i.tag === "Talks"
                    ? "rose"
                    : shades[i.kind])
            }
          >
            {i.tag}
          </span>
        )}
        {!bet && (i.date || kind === "tasks") && (
          <span
            className={
              "date " +
              ((
                i.kind === "school"
                  ? pastDue(i, clock)
                  : !i.done && i.date && i.date < day()
              )
                ? "late"
                : "")
            }
          >
            <CalendarDays />
            {deadline(i, i.kind === "school" ? clock.date : day())}
          </span>
        )}
        {!home && !global && !task && (
          <button
            className="pill neutral"
            onClick={() => api("save", { id: i.id, done: !i.done })}
          >
            {i.done ? (bet ? "Paused" : "Completed") : bet ? "Active" : "Open"}
          </button>
        )}
        {!home && !global && (
          <Tool label="Edit" onClick={() => open(i)}>
            <MoreHorizontal />
          </Tool>
        )}
      </div>
    );
  }
  function size(k: Kind) {
    return (
      p.sizes?.[k] || [
        ["tasks", "projects", "research"].includes(k) ? 7 : 5,
        k === "tasks" || k === "bets" ? 326 : 224,
      ]
    );
  }
  function resize(e: React.PointerEvent, k: Kind) {
    const el = e.currentTarget.parentElement!,
      width =
        (el.parentElement!.clientWidth +
          parseFloat(getComputedStyle(el.parentElement!).columnGap)) /
        12;
    const [w, h] = size(k);
    let next = [w, h];
    function update(ev: PointerEvent) {
      next = [
        Math.min(
          12,
          Math.max(4, w + Math.round((ev.clientX - e.clientX) / width)),
        ),
        Math.max(180, h + ev.clientY - e.clientY),
      ];
      el.style.gridColumn = "span " + next[0];
      el.style.height = next[1] + "px";
    }
    window.addEventListener("pointermove", update);
    window.addEventListener(
      "pointerup",
      () => {
        window.removeEventListener("pointermove", update);
        prefs({ sizes: { ...p.sizes, [k]: next } });
      },
      { once: true },
    );
  }
  function widget(k: Kind) {
    const [w, h] = size(k),
      all = list.filter(
        (i) =>
          i.kind === k ||
          (k === "tasks" &&
            i.kind === "school" &&
            !!i.date &&
            i.date <= clock.date),
      ),
      data = all.filter(
        (i) =>
          status === "Completed" ||
          !i.done ||
          (k === "tasks" &&
            i.date === (i.kind === "school" ? clock.date : day())),
      );
    if (!data.length) return null;
    return (
      <article
        key={k}
        style={{ gridColumn: "span " + w, height: h }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => {
          if (drag.current) prefs({ widgets: move(widgets, drag.current, k) });
          drag.current = null;
        }}
      >
        <div className="cardhead">
          <span
            className="handle"
            title="Drag to reorder"
            draggable
            onDragStart={(e) => {
              drag.current = k;
              e.dataTransfer.setData("text/plain", k);
            }}
          >
            <GripVertical />
          </span>

          <button className="heading" onClick={() => go(k)}>
            {tabNames[k]}
          </button>
          <span className="count">{data.filter((i) => !i.done).length}</span>
          <div className="grow" />
          <Tool label={"Add to " + tabNames[k]} onClick={() => open(blank(k))}>
            <Plus />
          </Tool>
          <Tool label="View all" onClick={() => go(k)}>
            <ArrowUpRight />
          </Tool>
        </div>
        {k === "tasks" && status === "All" && todays.length > 0 && (
          <div className="progress">
            <span>Today’s progress</span>
            <b>
              {done} of {todays.length}
            </b>
            <div>
              <i style={{ width: (100 * done) / (todays.length || 1) + "%" }} />
            </div>
          </div>
        )}
        <div className="rows">
          {k === "bets" && status === "All"
            ? data.map((b) => (
                <div className="bet" key={b.id}>
                  <button onClick={() => open(b)}>
                    <b>{b.title}</b>
                    <small>
                      {b.repeat} {b.tag && " · " + b.tag}
                    </small>
                  </button>
                  {b.pickList && <PickLink pick={dailyPicks.get(b.id)?.pick} />}
                  <div className="week">
                    {datesForWeek().map((d, index) => {
                      const t = items.find(
                        (i) => i.source === b.id && i.date === d,
                      );
                      return (
                        <button
                          key={d}
                          title={d}
                          disabled={!t}
                          className={
                            (d === day() ? "current " : "") +
                            (t?.done ? "checked" : "")
                          }
                          onClick={() =>
                            t && api("save", { id: t.id, done: !t.done })
                          }
                        >
                          {"MTWTFSS"[index]}
                          <span>
                            {t?.done ? <Check /> : Number(d.slice(-2))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="weekly">
                    <ChartNoAxesCombined />
                    {
                      items.filter(
                        (t) =>
                          t.source === b.id &&
                          t.done &&
                          datesForWeek().includes(t.date),
                      ).length
                    }{" "}
                    completed this week
                  </div>
                </div>
              ))
            : data.map((i) => row(i))}
        </div>
        <span
          className="resize"
          title="Drag to resize"
          onPointerDown={(e) => resize(e, k)}
        />
      </article>
    );
  }
  const activeFilters = filter.priority !== "All" || !!filter.q;
  const filtered = (status !== "All" && !weekly) || activeFilters;
  const cards =
    loaded && home
      ? widgets
          .filter((k) => !off.includes(k))
          .map(widget)
          .filter(Boolean)
      : [];
  const showCoursePrompt =
    kind === "school" &&
    !state.connected &&
    !items.some((i) => i.kind === "school");
  const emptySection = filtered ? (
    <div className="empty">
      No matching items
      <Button variant="outline" onClick={() => go(kind)}>
        Clear filters
      </Button>
    </div>
  ) : (
    <FirstItem
      kind={home || preview ? "tasks" : kind}
      onCreate={() => open()}
    />
  );
  const assignment = items.find((i) => i.id === draft.id);
  const details = state.details?.[draft.id];
  const titles: Record<string, string> = {
    job: "Add application",
    item:
      draft.kind === "bets"
        ? draft.id
          ? "Edit bet"
          : "New bet"
        : draft.id
          ? "Edit item"
          : "New item",
    assignment: assignment?.title || "Assignment",
    courses: state.connected ? "Manage connection" : "Connect CourseLink",
    settings: "Local settings",
    custom: "Customize workspace",
    search: "Search workspace",
    save: "Save view",
    notifications: "Notifications",
    keys: "Keyboard shortcuts",
    remove: "Delete this item?",
    samples: "Remove example items?",
  };
  return (
    <div
      className={"shell " + (small ? "small" : "")}
      data-ready={loaded || error ? "" : undefined}
      inert={!loaded && !error}
    >
      {mobile && drawer && (
        <button
          className="scrim"
          aria-label="Close sidebar"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside
        className={drawer ? "open" : ""}
        inert={mobile && (!drawer || chat)}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button:not(.group-toggle)"))
            setDrawer(false);
        }}
      >
        <div className="brand">
          {!small && (
            <>
              <i className="mark" aria-hidden />
              Continuum
            </>
          )}
          <Tool
            label={small ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggleSidebar}
          >
            {small ? <ChevronsRight /> : <ChevronsLeft />}
          </Tool>
        </div>
        <nav>
          <button
            title="Home"
            className={home && !view && !overview ? "active" : ""}
            onClick={() => go("home")}
          >
            <Home />
            <span>Home</span>
          </button>
          <AssistantButton onClick={() => setChat(!chat)} />
          <StackButton
            active={stack && !view}
            small={!!small}
            onClick={() => go("tasks", "Stack")}
          />
          <h4>
            Workspace
            <Tool label="Customize tabs" onClick={() => show("custom")}>
              <Settings2 />
            </Tool>
          </h4>
          {groups.map(({ label, icon: Glyph, members }) => {
            const children = tabs.filter(
              (k) => members.includes(k) && !hidden.includes(k),
            );
            if (!children.length) return null;
            const expanded = !small && !collapsed.includes(label);
            return (
              <div className="nav-group" key={label}>
                <button
                  className={
                    "group-toggle" +
                    (overview?.label === label ||
                    (!expanded && !home && !stack && members.includes(kind))
                      ? " active"
                      : "")
                  }
                  title={label}
                  aria-label={label}
                  aria-expanded={expanded}
                  aria-controls={"group-" + label}
                  onClick={() => {
                    if (small) toggleSidebar();
                    setCollapsed(
                      small
                        ? collapsed.filter((l) => l !== label)
                        : toggle(collapsed, label),
                    );
                  }}
                >
                  <Glyph />
                  <span>{label}</span>
                  {!small && <ChevronDown />}
                </button>
                <motion.div
                  id={"group-" + label}
                  className="subtabs"
                  inert={!expanded}
                  initial={false}
                  animate={{
                    height: expanded ? "auto" : 0,
                    opacity: expanded ? 1 : 0,
                  }}
                  transition={{ duration: reduced ? 0 : 0.18, ease: "easeOut" }}
                >
                  {children.map((k) => (
                    <button
                      key={k}
                      title={tabNames[k]}
                      aria-current={
                        kind === k && !view && !stack ? "page" : undefined
                      }
                      className={kind === k && !view && !stack ? "active" : ""}
                      onClick={() => go(k)}
                    >
                      <span>{tabNames[k]}</span>
                      {k === "integrations" && <em>Preview</em>}
                      {k === "tasks" && openTasks > 0 && <em>{openTasks}</em>}
                    </button>
                  ))}
                </motion.div>
              </div>
            );
          })}
          <h4>
            Saved views
            <Tool
              disabled={preview}
              label="Save current view"
              onClick={() => {
                rename("");
                show("save");
              }}
            >
              <Plus />
            </Tool>
          </h4>
          {views.map((v) => (
            <button
              key={v.name}
              title={v.name}
              className={view === v.name ? "active" : ""}
              onClick={() => {
                clearPath();

                filterBy(v);
                select(v.name);
              }}
            >
              <Bookmark />
              <span>{v.name}</span>
            </button>
          ))}
          {!views.length && !preview && (
            <button
              title="Save view"
              onClick={() => {
                rename("");
                show("save");
              }}
            >
              <Bookmark />
              <span>Save current view</span>
            </button>
          )}
        </nav>
        <div className="bottom">
          <button title="Shortcuts" onClick={() => show("keys")}>
            <Keyboard />
            <span>Keyboard shortcuts</span>
          </button>
          <button title="Settings" onClick={() => show("settings")}>
            <Settings />
            <span>Settings</span>
          </button>
        </div>
      </aside>
      <main inert={mobile && (drawer || chat)}>
        <header>
          {mobile && (
            <Tool label="Open sidebar" onClick={toggleSidebar}>
              <ChevronsRight />
            </Tool>
          )}
          <Breadcrumbs
            labels={path.map((place) => place.label)}
            forward={forward[0]?.label}
            navigate={navigate}
            disabled={!!modal || drawer}
          />
          <div className="grow" />
          <button
            className="search"
            aria-label="Search workspace"
            onClick={find}
          >
            <Search />
            <span>Search workspace</span>
            <kbd>⌘ K</kbd>
          </button>
          <div className="grow" />
          <div className="header-tools">
            <Button
              className="header-assistant"
              aria-label="AI assistant"
              aria-keyshortcuts="M"
              title="AI assistant (M)"
              onClick={() => setChat(!chat)}
            >
              <i className="mark" aria-hidden />
              <span>AI assistant</span>
            </Button>
            <Tool label="Notifications" onClick={() => show("notifications")}>
              <Bell />
            </Tool>
          </div>
          <button className="avatar" onClick={() => show("settings")}>
            RI
          </button>
        </header>
        {kind === "integrations" ? (
          <Integrations />
        ) : kind === "jobmq" ? (
          <JobMQ
            key={jobs.length}
            jobs={jobs}
            update={setJobs}
            add={() => show("job")}
            integrations={() => go("integrations")}
          />
        ) : stack ? (
          <TodoStack
            items={items}
            today={weekToday}
            week={week}
            clock={clock}
            changeWeek={changeWeek}
            create={(date) => open({ ...blank("tasks"), date })}
            addBet={() =>
              open({
                ...blank("bets"),
                date: week.includes(weekToday) ? weekToday : week[0],
              })
            }
            open={open}
            hideBets={!!p.hideBetsInStack}
            toggleBets={() => prefs({ hideBetsInStack: !p.hideBetsInStack })}
            toggle={(item, date) =>
              item.kind === "bets"
                ? api("completeBet", { id: item.id, date })
                : api("save", { id: item.id, done: !item.done })
            }
            busy={busy}
          />
        ) : overview ? (
          <section key={overview.label}>
            <h1>{overview.label}</h1>
            <div className="group-overview">
              {tabs
                .filter(
                  (k) => overview.members.includes(k) && !hidden.includes(k),
                )
                .map((k) => {
                  const Glyph = icons[k];
                  const count = items.filter((i) =>
                    matches(i, { ...start, kind: k, status: "Open" }),
                  ).length;
                  return (
                    <button key={k} onClick={() => go(k)}>
                      <Glyph />
                      <span>{tabNames[k]}</span>
                      <small>
                        {isPreview(k) ? "Preview" : count + " open"}
                      </small>
                      <ChevronRight />
                    </button>
                  );
                })}
              {overview.members.every((k) => hidden.includes(k)) && (
                <Button variant="outline" onClick={() => show("custom")}>
                  Customize tabs
                </Button>
              )}
            </div>
          </section>
        ) : (
          <section
            key={kind}
            className={kind === "school" ? "academic-page" : undefined}
          >
            <div
              className={kind === "school" ? "title academic-title" : "title"}
            >
              <h1>{view || (home ? "Home" : tabNames[kind])}</h1>
              <div className="grow" />
              {view && (
                <Tool
                  label="Remove saved view"
                  onClick={() => {
                    prefs({ views: views.filter((v) => v.name !== view) });
                    go("home");
                  }}
                >
                  <Trash2 />
                </Tool>
              )}
              {kind === "school" && !showCoursePrompt && (
                <Button variant="outline" onClick={manageCourses}>
                  {state.syncing
                    ? "Syncing…"
                    : state.sync?.warning
                      ? "Review sync"
                      : state.sync?.error
                        ? "Fix CourseLink sync"
                        : state.connected
                          ? "CourseLink"
                          : "Connect CourseLink"}
                </Button>
              )}
              <Button
                className="customize"
                aria-label="Customize"
                variant="outline"
                onClick={() => show("custom")}
              >
                <SlidersHorizontal />
                <span>Customize</span>
              </Button>
              <Button onClick={() => open()}>
                <Plus />
                {kind === "school"
                  ? "New assignment"
                  : kind === "bets"
                    ? "New bet"
                    : !home && hasNotebook(kind)
                      ? firstItems[kind].action
                      : "New item"}
              </Button>
            </div>
            <div
              className={
                kind === "tasks" || kind === "school"
                  ? "tabs dated-tabs"
                  : "tabs"
              }
            >
              <Tabs
                active={status}
                tabs={(home
                  ? ["All", "Today", "Upcoming", "Overdue"]
                  : kind === "school"
                    ? ["Week", ...statuses]
                    : statuses
                ).map((value) => ({
                  value,
                  title: home && value === "All" ? "Overview" : value,
                }))}
                onChange={(s) => {
                  setForward([]);
                  if (s === "Week") setWeekDate("");
                  filterBy({ ...filter, status: s });
                  select("");
                }}
              />
              <div className="grow" />
              <span>
                <CalendarDays />
                {loaded &&
                  (kind === "school"
                    ? new Date(clock.date + "T12:00")
                    : new Date()
                  ).toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "short",
                    day: "numeric",
                  })}
              </span>
            </div>
            {!loaded ? null : home ? (
              cards.length ? (
                <div className="gridwrap">{cards}</div>
              ) : off.length === widgets.length ||
                (!filtered &&
                  items.some((i) => !i.done && off.includes(i.kind))) ? (
                <div className="empty">
                  <Button variant="outline" onClick={() => show("custom")}>
                    Show widgets
                  </Button>
                </div>
              ) : items.length && !filtered ? (
                <div className="empty">
                  No open items
                  <Button variant="outline" onClick={() => open()}>
                    Create task
                  </Button>
                </div>
              ) : (
                emptySection
              )
            ) : (
              <>
                {showCoursePrompt && (
                  <CoursePrompt onConnect={() => manageCourses()} />
                )}
                {kind === "school" && !showCoursePrompt && (
                  <div className="assignment-toolbar">
                    {weekly && (
                      <WeekPicker
                        week={week}
                        current={week.includes(clock.date)}
                        change={changeWeek}
                      />
                    )}
                    <div className="grow" />
                    <Button
                      variant="ghost"
                      aria-pressed={showFilters || activeFilters}
                      onClick={() => {
                        if (activeFilters)
                          filterBy({ ...filter, q: "", priority: "All" });
                        setShowFilters(activeFilters ? false : !showFilters);
                      }}
                    >
                      <ListFilter />
                      {activeFilters ? "Clear filters" : "Filter"}
                    </Button>
                  </div>
                )}
                {(kind !== "school" ||
                  (!showCoursePrompt && (showFilters || activeFilters))) && (
                  <div className="filters">
                    <input
                      placeholder="Filter items…"
                      value={filter.q}
                      onChange={(e) =>
                        filterBy({ ...filter, q: e.target.value })
                      }
                    />
                    <Dropdown
                      label="Filter priority"
                      value={filter.priority}
                      onChange={(priority) => filterBy({ ...filter, priority })}
                      options={[
                        { value: "All", label: "All priorities" },
                        "High",
                        "Normal",
                        "Low",
                      ]}
                    />
                    <div className="grow" />
                    <Button
                      variant="outline"
                      onClick={() => {
                        rename("");
                        show("save");
                      }}
                    >
                      <Bookmark />
                      Save view
                    </Button>
                  </div>
                )}
                {list.length ? (
                  kind === "school" ? (
                    <AssignmentSchedule
                      items={list}
                      details={state.details}
                      clock={clock}
                      edit={(item) => {
                        edit(item);
                        subtask("");
                        show("item");
                      }}
                      save={(data) => api("save", data)}
                    />
                  ) : hasNotebook(kind) ? (
                    <NoteCards
                      items={list}
                      allNotes={items.filter((i) => hasNotebook(i.kind))}
                      query={filter.q}
                      busy={busy}
                      open={(item) => open(item)}
                      details={editDetails}
                      reorder={reorderNotes}
                      toggle={(item) =>
                        api("save", { id: item.id, done: !item.done })
                      }
                    />
                  ) : (
                    <article className="list">
                      {list.map((i) => row(i))}
                    </article>
                  )
                ) : showCoursePrompt ? null : weekly && !activeFilters ? (
                  <div className="empty">
                    No assignments this week
                    <Button
                      variant="outline"
                      onClick={() => go("school", "All")}
                    >
                      View all assignments
                    </Button>
                  </div>
                ) : (
                  emptySection
                )}
              </>
            )}
          </section>
        )}
      </main>
      <Assistant
        visible={chat}
        close={() => setChat(false)}
        settings={() => show("settings")}
        agent={state.agent}
        items={items}
        open={(id) => {
          const item = items.find((item) => item.id === id);
          if (item) open(item);
        }}
        refresh={() => api()}
      />
      {error && !modal && (
        <button className="error toast" onClick={() => api()}>
          {error} · Retry
        </button>
      )}
      {modal === "note" &&
        (() => {
          const activeNote = items.find((i) => i.id === draft.id) || draft;
          const notebookItems = items.filter((i) => hasNotebook(i.kind));
          return (
            <NoteEditor
              key={activeNote.id}
              item={activeNote}
              items={notebookItems}
              error={error}
              initialHeading={noteNav.heading}
              save={(notes, previousNotes) =>
                saveNote(activeNote.id, notes, previousNotes)
              }
              createLinkedNote={createLinkedNote}
              history={{
                canBack: noteNav.index > 0,
                canForward: noteNav.index < noteNav.stack.length - 1,
                back: () => {
                  const targetId = noteNav.stack[noteNav.index - 1];
                  const target = items.find((i) => i.id === targetId);
                  if (target) {
                    setNoteNav((prev) => ({ ...prev, index: prev.index - 1 }));
                    open(target, undefined, true);
                  }
                },
                forward: () => {
                  const targetId = noteNav.stack[noteNav.index + 1];
                  const target = items.find((i) => i.id === targetId);
                  if (target) {
                    setNoteNav((prev) => ({ ...prev, index: prev.index + 1 }));
                    open(target, undefined, true);
                  }
                },
              }}
              close={() => {
                warn("");
                setNoteNav({ stack: [], index: -1 });
                show("");
              }}
              open={(next, heading) => open(next, heading)}
              details={editDetails}
            />
          );
        })()}
      <Dialog.Root
        open={!!modal && modal !== "note"}
        onOpenChange={(v) => {
          if (!v) show("");
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content
            aria-describedby={undefined}
            className="modal"
            onPointerDownOutside={(e) => {
              if (
                (e.target as HTMLElement | null)?.closest?.(
                  "[data-date-range-popover]",
                )
              ) {
                e.preventDefault();
              }
            }}
            onInteractOutside={(e) => {
              if (
                (e.target as HTMLElement | null)?.closest?.(
                  "[data-date-range-popover]",
                )
              ) {
                e.preventDefault();
              }
            }}
          >
            <div className="title">
              <Dialog.Title>{titles[modal]}</Dialog.Title>
              <div className="grow" />
              <Tool label="Close" onClick={() => show("")}>
                <X />
              </Tool>
            </div>
            {error && <p className="error">{error}</p>}
            {modal === "job" && (
              <ApplicationForm
                cancel={() => show("")}
                add={(job) => {
                  setJobs((current) => [job, ...current]);
                  show("");
                }}
              />
            )}
            {modal === "notifications" && (
              <>
                {state.connected &&
                  (state.sync?.error || state.sync?.warning) && (
                    <Button variant="outline" onClick={manageCourses}>
                      {state.sync?.needsLogin
                        ? "Sign in to CourseLink"
                        : state.sync?.error
                          ? "CourseLink sync failed · Check connection"
                          : "Review CourseLink import"}
                    </Button>
                  )}
                {due.length > 0 ? (
                  <>
                    <h3>Overdue and due today</h3>
                    {due.map((i) => row(i, true))}
                  </>
                ) : (
                  !(
                    state.connected &&
                    (state.sync?.error || state.sync?.warning)
                  ) && <p>No notifications</p>
                )}
              </>
            )}
            {modal === "search" &&
              (() => {
                const results = items
                  .filter((i) => matches(i, { ...start, q: query }))
                  .sort(
                    (a, b) =>
                      searchScore(b, query) - searchScore(a, query) ||
                      a.title.localeCompare(b.title),
                  );
                const clampedIdx = Math.min(
                  searchIndex,
                  Math.max(0, results.length - 1),
                );
                return (
                  <>
                    <input
                      autoFocus
                      value={query}
                      onChange={(e) => {
                        search(e.target.value);
                        setSearchIndex(0);
                      }}
                      onKeyDown={(e) => {
                        if (!results.length) return;
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          setSearchIndex((i) => (i + 1) % results.length);
                        } else if (e.key === "ArrowUp") {
                          e.preventDefault();
                          setSearchIndex(
                            (i) => (i - 1 + results.length) % results.length,
                          );
                        } else if (e.key === "Enter") {
                          e.preventDefault();
                          open(results[clampedIdx]);
                        }
                      }}
                      placeholder="Search titles, note contents, and tags…"
                    />
                    <div className="search-results">
                      {results.map((i, idx) => {
                        const snippet = query.trim()
                          ? findMatchSnippet(i.notes, query)
                          : "";
                        return (
                          <button
                            key={i.id}
                            className={
                              "row search-hit" +
                              (idx === clampedIdx ? " search-active" : "")
                            }
                            onMouseEnter={() => setSearchIndex(idx)}
                            onClick={() => open(i)}
                          >
                            <Icon kind={i.kind} />
                            <span className="rowmain">
                              <strong>{i.title}</strong>
                              <small>
                                {[
                                  modules[i.kind],
                                  i.tag,
                                  snippet || i.notes.split("\n")[0],
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </small>
                            </span>
                            {hasNotebook(i.kind) && (
                              <span className="pill neutral">Note</span>
                            )}
                          </button>
                        );
                      })}
                      {!results.length && <p>No matches</p>}
                    </div>
                  </>
                );
              })()}
            {modal === "assignment" &&
              (assignment && details ? (
                <AssignmentDetail
                  item={assignment}
                  details={details}
                  edit={() => {
                    edit(assignment);
                    show("item");
                  }}
                  toggle={async () => {
                    if (
                      await api("save", {
                        id: assignment.id,
                        done: !assignment.done,
                      })
                    )
                      show("");
                  }}
                  check={(index) =>
                    api("save", {
                      id: assignment.id,
                      checks: assignment.checks.map((c, i) =>
                        i === index ? { ...c, done: !c.done } : c,
                      ),
                    })
                  }
                />
              ) : (
                <p>This assignment is no longer on the calendar.</p>
              ))}
            {modal === "item" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (draft.kind === "bets" && draft.pickList != null) {
                    try {
                      parsePicks(draft.pickList);
                    } catch {
                      warn(
                        "Enter 2–300 different choices with valid optional HTTPS links.",
                      );
                      return;
                    }
                  }
                  const beforeIds = new Set(items.map((i) => i.id));
                  const shouldOpen =
                    openAfterCreate.current &&
                    !draft.id &&
                    hasNotebook(draft.kind);
                  openAfterCreate.current = false;
                  const id = ++seq.current;
                  pending.current++;
                  spin(true);
                  let savedValue: State | null = null;
                  try {
                    const res = await fetch("/api", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        action: "save",
                        data: {
                          ...draft,
                          notes:
                            draft.id && hasNotebook(draft.kind)
                              ? undefined
                              : draft.notes,
                          checks: sub.trim()
                            ? [...draft.checks, { text: sub, done: false }]
                            : draft.checks,
                        },
                      }),
                    });
                    const value = await res.json();
                    if (!res.ok) throw Error(value.error);
                    if (id === seq.current) {
                      set(value);
                      ready(true);
                      warn("");
                    }
                    savedValue = value;
                  } catch (err) {
                    warn(
                      err instanceof Error
                        ? err.message
                        : "Local server unavailable",
                    );
                  } finally {
                    pending.current--;
                    spin(!!pending.current);
                  }
                  if (savedValue) {
                    if (
                      stack &&
                      draft.kind !== "bets" &&
                      !week.includes(draft.date)
                    )
                      changeWeek(draft.date);
                    if (weekly && draft.kind === "school") {
                      if (!draft.date) go("school", "All");
                      else if (!week.includes(draft.date))
                        changeWeek(draft.date);
                    }
                    if (shouldOpen) {
                      const created = savedValue.items.find(
                        (i) => !beforeIds.has(i.id),
                      );
                      if (created) {
                        open(created);
                        return;
                      }
                    }
                    show("");
                  }
                }}
              >
                <input
                  autoFocus
                  required
                  maxLength={draft.pickList ? 295 : 500}
                  placeholder="Title"
                  value={draft.title}
                  onChange={(e) => edit({ ...draft, title: e.target.value })}
                />
                <div className="pair">
                  <label>
                    Workspace
                    <Dropdown
                      label="Workspace"
                      disabled={!!draft.id}
                      value={draft.kind}
                      onChange={(value) => {
                        const k = value as Kind;
                        edit({
                          ...draft,
                          kind: k,
                          stage: stages[k][0],
                          repeat: blank(k).repeat,
                          pickList: undefined,
                        });
                      }}
                      options={tabs
                        .filter((k) => !isPreview(k))
                        .map((k) => ({
                          value: k,
                          label: tabNames[k],
                        }))}
                    />
                  </label>
                  {draft.kind === "bets" ? (
                    <label>
                      Start date
                      <input
                        type="date"
                        value={draft.date}
                        onChange={(e) =>
                          edit({ ...draft, date: e.target.value })
                        }
                      />
                    </label>
                  ) : (
                    <label>
                      Expected date range
                      <DateRangePicker
                        start={draft.date}
                        end={draft.endDate}
                        onChange={({ date, endDate }) =>
                          edit({ ...draft, date, endDate })
                        }
                      />
                    </label>
                  )}
                  {draft.kind === "school" && (
                    <label>
                      Due or start time
                      <input
                        type="time"
                        value={draft.dueTime || ""}
                        onChange={(e) =>
                          edit({ ...draft, dueTime: e.target.value })
                        }
                      />
                    </label>
                  )}
                  <label>
                    Priority
                    <Dropdown
                      label="Priority"
                      value={draft.priority}
                      onChange={(priority) => edit({ ...draft, priority })}
                      options={["High", "Normal", "Low"]}
                    />
                  </label>
                  <label>
                    {draft.kind === "school" ? "Course" : "Tag"}
                    <input
                      placeholder={
                        draft.kind === "school"
                          ? draft.calendarCourse || "e.g. CIS*1500"
                          : "Project or topic"
                      }
                      value={
                        draft.feed && draft.tag === "CourseLink"
                          ? ""
                          : draft.tag
                      }
                      onChange={(e) => edit({ ...draft, tag: e.target.value })}
                    />
                  </label>
                </div>
                {draft.kind === "school" && (
                  <details className="academic-fields">
                    <summary>Grade, rubric and submission details</summary>
                    <small>
                      These fields override imported details. Leave blank to use
                      matched information.
                    </small>
                    <label>
                      Grade weight
                      <input
                        placeholder="e.g. 15%"
                        value={draft.weight || ""}
                        onChange={(e) =>
                          edit({ ...draft, weight: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Submission location
                      <input
                        placeholder="CourseLink → Dropbox"
                        value={draft.location || ""}
                        onChange={(e) =>
                          edit({ ...draft, location: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Assignment link
                      <input
                        type="url"
                        pattern="https://.*"
                        placeholder="https://…"
                        value={draft.assignmentURL || ""}
                        onChange={(e) =>
                          edit({ ...draft, assignmentURL: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Rubric or link
                      <textarea
                        rows={2}
                        value={draft.rubric || ""}
                        onChange={(e) =>
                          edit({ ...draft, rubric: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Success criteria
                      <textarea
                        rows={2}
                        value={draft.tips || ""}
                        onChange={(e) =>
                          edit({ ...draft, tips: e.target.value })
                        }
                      />
                    </label>
                  </details>
                )}
                {draft.pick && <PickLink pick={draft.pick} />}
                {["tasks", "bets"].includes(draft.kind) && !draft.source && (
                  <div className={draft.kind === "bets" ? "pair" : undefined}>
                    <label>
                      Repeat
                      <Dropdown
                        label="Repeat"
                        value={draft.repeat}
                        onChange={(repeat) => edit({ ...draft, repeat })}
                        options={
                          draft.kind === "bets"
                            ? ["Daily", "Weekly"]
                            : ["Never", "Daily", "Weekly"]
                        }
                      />
                    </label>
                    {draft.kind === "bets" && (
                      <PickField
                        list={draft.pickList}
                        title={draft.title}
                        change={(pickList, title) =>
                          edit({ ...draft, pickList, title })
                        }
                      />
                    )}
                  </div>
                )}
                {draft.kind === "bets" && draft.pickList != null && (
                  <PickChoices
                    list={draft.pickList}
                    change={(pickList) => edit({ ...draft, pickList })}
                  />
                )}
                {!!stages[draft.kind].length && (
                  <label>
                    Stage
                    <Dropdown
                      label="Stage"
                      value={draft.stage || stages[draft.kind][0]}
                      onChange={(stage) => edit({ ...draft, stage })}
                      options={stages[draft.kind]}
                    />
                  </label>
                )}
                {!(draft.id && hasNotebook(draft.kind)) && (
                  <label>
                    {hasNotebook(draft.kind) ? "Markdown notes" : "Notes"}
                    <textarea
                      rows={4}
                      placeholder="Details, links, or next steps…"
                      value={draft.notes}
                      onChange={(e) =>
                        edit({ ...draft, notes: e.target.value })
                      }
                    />
                  </label>
                )}
                {draft.checks.map((c, i) => (
                  <div className="flex items-center gap-2" key={i}>
                    <input
                      type="checkbox"
                      checked={c.done}
                      onChange={() =>
                        edit({
                          ...draft,
                          checks: draft.checks.map((x) =>
                            x === c ? { ...x, done: !x.done } : x,
                          ),
                        })
                      }
                    />
                    {c.text}
                    <Tool
                      label="Remove step"
                      onClick={() =>
                        edit({
                          ...draft,
                          checks: draft.checks.filter((x) => x !== c),
                        })
                      }
                    >
                      <X />
                    </Tool>
                  </div>
                ))}
                <input
                  value={sub}
                  placeholder="+ Add checklist step and press Return"
                  onChange={(e) => subtask(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (sub.trim())
                        edit({
                          ...draft,
                          checks: [...draft.checks, { text: sub, done: false }],
                        });
                      subtask("");
                    }
                  }}
                />
                {draft.feed && (
                  <p>
                    {draft.brightSource
                      ? "Your edits override imported values on the next sync."
                      : "The calendar refreshes the title, notes and due date."}
                  </p>
                )}
                {draft.history.length > 0 && (
                  <p>Completed {draft.history.length} times</p>
                )}
                <div className="actions">
                  {draft.id && (
                    <>
                      <Tool label="Delete item" onClick={() => show("remove")}>
                        <Trash2 />
                      </Tool>
                      <input
                        type="checkbox"
                        checked={draft.done}
                        onChange={() => edit({ ...draft, done: !draft.done })}
                      />
                      {draft.kind === "bets" ? "Paused" : "Completed"}
                    </>
                  )}
                  <div className="grow" />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => show("")}
                  >
                    Cancel
                  </Button>
                  {draft.id && hasNotebook(draft.kind) && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const current =
                          items.find((i) => i.id === draft.id) || draft;
                        open(current);
                      }}
                    >
                      Open note
                    </Button>
                  )}
                  {!draft.id && hasNotebook(draft.kind) && (
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        openAfterCreate.current = false;
                      }}
                    >
                      Save only
                    </Button>
                  )}
                  <Button
                    disabled={busy}
                    onClick={() => {
                      openAfterCreate.current =
                        !draft.id && hasNotebook(draft.kind);
                    }}
                  >
                    {draft.id
                      ? "Save changes"
                      : draft.kind === "bets"
                        ? "Create bet"
                        : hasNotebook(draft.kind)
                          ? "Create & write"
                          : "Create item"}
                  </Button>
                </div>
              </form>
            )}
            {modal === "custom" && (
              <>
                <p>
                  Reorder subtabs within each group and choose which widgets
                  appear on Home. Drag a widget by its grip or resize it from
                  the bottom right.
                </p>
                <div className="options">
                  <b>Workspace</b>
                  <b>Tab</b>
                  <b>Widget</b>
                  <b>Order</b>
                  {tabs.map((k, i) => (
                    <div key={k} className="contents">
                      <span>{tabNames[k]}</span>
                      <input
                        aria-label={"Show tab " + k}
                        type="checkbox"
                        checked={!hidden.includes(k)}
                        onChange={() => prefs({ hidden: toggle(hidden, k) })}
                      />
                      {isPreview(k) ? (
                        <span aria-label="No widget">—</span>
                      ) : (
                        <input
                          aria-label={"Show widget " + k}
                          type="checkbox"
                          checked={!off.includes(k)}
                          onChange={() => prefs({ off: toggle(off, k) })}
                        />
                      )}
                      <div>
                        <Tool
                          label="Move up"
                          disabled={groupOf(k) !== groupOf(tabs[i - 1])}
                          onClick={() =>
                            i && prefs({ tabs: move(tabs, k, tabs[i - 1]) })
                          }
                        >
                          <ArrowUp />
                        </Tool>
                        <Tool
                          label="Move down"
                          disabled={groupOf(k) !== groupOf(tabs[i + 1])}
                          onClick={() =>
                            i < tabs.length - 1 &&
                            prefs({ tabs: move(tabs, k, tabs[i + 1]) })
                          }
                        >
                          <ArrowDown />
                        </Tool>
                      </div>
                    </div>
                  ))}
                </div>
                <Button
                  variant="outline"
                  onClick={() =>
                    prefs({
                      tabs: kinds,
                      widgets: layout,
                      sizes: {},
                      hidden: [],
                      off: [],
                    })
                  }
                >
                  Reset layout
                </Button>
              </>
            )}
            {modal === "save" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!name.trim()) return;
                  prefs({
                    views: [
                      ...views.filter((v) => v.name !== name.trim()),
                      { ...filter, name: name.trim() },
                    ],
                  });
                  clearPath();
                  select(name.trim());
                  show("");
                }}
              >
                <p>
                  {home ? "Home" : tabNames[kind]} · {status} ·{" "}
                  {filter.priority} priorities · {filter.q}
                </p>
                <input
                  placeholder="View name"
                  required
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
                <Button>
                  {views.some((v) => v.name === name.trim())
                    ? "Replace view"
                    : "Save view"}
                </Button>
              </form>
            )}
            {modal === "keys" &&
              [
                ["⌘ K", "Search"],
                ["N", "New item"],
                ["M", "Open AI assistant"],
                ["\\", "To-do stack"],
                ["[", "Toggle sidebar"],
                ["Swipe right / left", "Parent page / forward"],
                ["1", "Home"],
                ["2 – 9, 0", "Open workspace tabs"],
                ["?", "Shortcuts"],
                ["Esc", "Close dialog"],
              ].map(([key, label]) => (
                <div key={key} className="actions">
                  {label}
                  <div className="grow" />
                  <kbd>{key}</kbd>
                </div>
              ))}
            {modal === "courses" && (
              <CourseSettings
                api={api}
                busy={busy}
                state={state}
                assignments={() => go("school")}
              />
            )}
            {modal === "settings" && (
              <>
                <h3>Appearance</h3>
                <label className="theme-field">
                  Theme
                  <Dropdown
                    label="Theme"
                    themes
                    value={theme}
                    options={themes}
                    onChange={applyTheme}
                  />
                </label>
                <h3>Academics</h3>
                <Button variant="outline" onClick={manageCourses}>
                  <CourseLogo /> Manage CourseLink
                </Button>
                <CourseAgent
                  key={state.agent?.provider || "none"}
                  state={state}
                  api={api}
                  busy={busy}
                />
                <h3>Local storage</h3>
                <p>
                  Saved on this Mac in .data/continuum.sqlite. Disconnecting
                  keeps imported records.
                </p>
                {items.some((i) => i.sample) && (
                  <Button variant="outline" onClick={() => show("samples")}>
                    Remove example items
                  </Button>
                )}
                <h3>Scheduled updates</h3>
                <p>
                  While the local server runs, it checks daily bets every minute
                  and polls CourseLink every five minutes. The daily review runs
                  at 6 AM or when you reopen Continuum.
                </p>
                <p>
                  {state.lastRun
                    ? "Last calendar check · " +
                      new Date(state.lastRun).toLocaleString()
                    : "No calendar check yet"}
                </p>
                <Button
                  disabled={busy || state.syncing}
                  onClick={() => api(state.bright ? "poll" : "run")}
                >
                  <RefreshCw />
                  {busy || state.syncing ? "Refreshing…" : "Run updates now"}
                </Button>
                <h3>
                  <Brand name="MCP" />
                  Connect an MCP assistant
                </h3>
                <p>
                  Add this stdio server to your assistant’s MCP configuration.
                  It can list, create and update items and run scheduled
                  updates. Only connect a client you trust with your data.
                </p>
                <pre>
                  {JSON.stringify(
                    {
                      mcpServers: {
                        continuum: {
                          command: "/opt/homebrew/bin/node",
                          args: [
                            "/Users/roshaniruku/code/continuum/scripts/mcp.mjs",
                          ],
                        },
                      },
                    },
                    null,
                    2,
                  )}
                </pre>
              </>
            )}
            {["remove", "samples"].includes(modal) && (
              <>
                <p>
                  {modal === "samples"
                    ? "This removes untouched examples and keeps your own records."
                    : draft.kind === "bets"
                      ? "This also deletes linked practice tasks."
                      : draft.source || draft.feed
                        ? "This item may return at the next sync."
                        : "This cannot be undone."}
                </p>
                <Button
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await api(
                        modal === "samples" ? "samples" : "delete",
                        draft,
                      )
                    )
                      show("");
                  }}
                >
                  Confirm removal
                </Button>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
