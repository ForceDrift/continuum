"use client";
import { useEffect, useState, useRef } from "react";
import { themes, type Theme } from "../lib/themes";
import { Dropdown } from "../components/ui/select";
import { AssistantButton } from "../components/ui/moving-border";
import { motion, useReducedMotion } from "motion/react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Home,
  Bell,
  ChevronDown,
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
import { day, modules, datesForWeek, stages } from "../lib/model.mjs";
type Kind = keyof typeof modules;
type Item = {
  id: string;
  kind: Kind;
  stage?: string;
  title: string;
  notes: string;
  date: string;
  tag: string;
  done: boolean;
  priority: string;
  repeat: string;
  checks: { text: string; done: boolean }[];
  history: string[];
  sample?: boolean;
  source?: string;
  feed?: boolean;
};
type Filter = {
  kind: Kind | "home";
  status: string;
  priority: string;
  q: string;
};
type View = Filter & { name: string };
type Prefs = {
  small?: boolean;
  tabs?: Kind[];
  hidden?: Kind[];
  widgets?: Kind[];
  off?: Kind[];
  sizes?: Partial<Record<Kind, number[]>>;
  views?: View[];
};
type State = {
  items: Item[];
  prefs: Prefs;
  connected: boolean;
  sync?: { error?: boolean; time: number; count: number };
  lastRun?: number;
};
const icons = {
  tasks: CircleCheckBig,
  research: LibraryBig,
  talks: Presentation,
  projects: Layers3,
  ideas: Lightbulb,
  school: GraduationCap,
  bets: ChartNoAxesCombined,
};
const shades = {
  tasks: "slate",
  research: "blue",
  talks: "rose",
  projects: "slate",
  ideas: "sand",
  school: "blue",
  bets: "sand",
};
const groups: { label: string; icon: typeof Home; members: Kind[] }[] = [
  {
    label: "Planning",
    icon: CircleCheckBig,
    members: ["tasks", "projects", "bets"],
  },
  { label: "Learning", icon: LibraryBig, members: ["research", "school"] },
  { label: "Creative", icon: Lightbulb, members: ["ideas", "talks"] },
];
const kinds = groups.flatMap((g) => g.members);
const groupOf = (kind: Kind) => groups.find((g) => g.members.includes(kind));
const layout: Kind[] = [
  "tasks",
  "bets",
  "projects",
  "school",
  "research",
  "talks",
  "ideas",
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
function dateText(date: string) {
  if (!date) return "";
  return date === day()
    ? "Today"
    : date === day(1)
      ? "Tomorrow"
      : new Date(date + "T12:00").toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          ...(date.slice(0, 4) !== day().slice(0, 4)
            ? { year: "numeric" as const }
            : {}),
        });
}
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
function matches(i: Item, f: Filter) {
  return (
    (f.kind === "home" ||
      i.kind === f.kind ||
      (f.kind === "tasks" && i.kind === "school")) &&
    (f.priority === "All" || i.priority === f.priority) &&
    [i.title, i.tag, i.stage || stages[i.kind][0], i.notes, modules[i.kind]]
      .join(" ")
      .toLowerCase()
      .includes(f.q.toLowerCase()) &&
    (f.status === "All" ||
      (f.status === "Completed"
        ? i.done
        : !i.done &&
          (f.status === "Open" ||
            (f.status === "Today" && i.date === day()) ||
            (f.status === "Upcoming" && i.date > day()) ||
            (f.status === "Overdue" && !!i.date && i.date < day()))))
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
    [draft, edit] = useState(blank("tasks")),
    [query, search] = useState(""),
    [error, warn] = useState(""),
    [busy, spin] = useState(false),
    [view, select] = useState(""),
    [feed, url] = useState(""),
    [name, rename] = useState(""),
    [sub, subtask] = useState(""),
    [loaded, ready] = useState(false);
  const drag = useRef<Kind | null>(null),
    seq = useRef(0),
    pending = useRef(0);
  const { items, prefs: p } = state,
    { kind, status } = filter,
    home = kind === "home";
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [theme, setTheme] = useState<Theme>("Default");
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
    if (kind === "home") return;
    setCollapsed((current) =>
      current.filter((label) => label !== groupOf(kind)?.label),
    );
  }, [kind]);
  const tabs = groups.flatMap((group) =>
      (p.tabs || kinds).filter((tab) => group.members.includes(tab)),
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
    api();
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const timer = setInterval(() => {
      if (!document.hidden && !pending.current) api();
    }, 30000);
    const focus = () => {
      if (!pending.current) api();
    };
    window.addEventListener("focus", focus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", focus);
    };
  }, []);
  function prefs(change: Prefs) {
    const prefs = { ...p, ...change };
    set({ ...state, prefs });
    api("prefs", prefs);
  }
  function go(next: Filter["kind"], status = "All") {
    filterBy({ ...start, kind: next, status });
    select("");
    show("");
  }
  function open(item = blank(home ? "tasks" : kind)) {
    edit(item);
    subtask("");
    show("item");
  }
  function find() {
    search("");
    show("search");
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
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
      if (e.key === "n") open();
      if (e.key === "?") show("keys");
      if (e.key === "[") toggleSidebar();
      if (e.key === "Escape") setDrawer(false);
      if (e.key === "1") go("home");
      if (/^[2-8]$/.test(e.key)) {
        const tab = tabs.filter((k) => !hidden.includes(k))[Number(e.key) - 2];
        if (tab) go(tab);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
  const list = items
    .filter((i) => matches(i, filter))
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        (a.date || "z").localeCompare(b.date || "z") ||
        Number(b.priority === "High") - Number(a.priority === "High"),
    );
  const due =
    modal === "notifications"
      ? items
          .filter(
            (i) => !i.done && i.kind !== "bets" && i.date && i.date <= day(),
          )
          .sort((a, b) => a.date.localeCompare(b.date))
      : [];
  const openTasks = items.filter(
    (i) => ["tasks", "school"].includes(i.kind) && !i.done,
  ).length;
  const todays = items.filter(
    (i) => ["tasks", "school"].includes(i.kind) && i.date === day(),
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
  function row(i: Item, global = false) {
    const bet = i.kind === "bets",
      task = i.kind === "tasks" || i.kind === "school";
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
        <button className="rowmain" onClick={() => open(i)}>
          <strong>{i.title}</strong>
          {(!home || global) && (
            <small>
              {[
                global ? modules[i.kind] : "",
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
        {i.date && !bet && (
          <span className={"date " + (!i.done && i.date < day() ? "late" : "")}>
            <CalendarDays />
            {dateText(i.date)}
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
          (k === "tasks" && i.kind === "school" && !!i.date && i.date <= day()),
      ),
      data = all.filter(
        (i) =>
          status === "Completed" ||
          !i.done ||
          (k === "tasks" && i.date === day()),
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
            {modules[k]}
          </button>
          <span className="count">{data.filter((i) => !i.done).length}</span>
          <div className="grow" />
          <Tool label={"Add to " + modules[k]} onClick={() => open(blank(k))}>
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
  const titles: Record<string, string> = {
    item: draft.id ? "Edit item" : "New item",
    settings: "Local settings",
    custom: "Customize workspace",
    search: "Search workspace",
    save: "Save view",
    assistant: "AI assistant",
    notifications: "Notifications",
    keys: "Keyboard shortcuts",
    remove: "Delete this item?",
    samples: "Remove example items?",
  };
  return (
    <div className={"shell " + (small ? "small" : "")}>
      {mobile && drawer && (
        <button
          className="scrim"
          aria-label="Close sidebar"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside
        className={drawer ? "open" : ""}
        inert={mobile && !drawer}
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
            className={home && !view ? "active" : ""}
            onClick={() => go("home")}
          >
            <Home />
            <span>Home</span>
          </button>
          <AssistantButton onClick={() => show("assistant")} />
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
                    (!expanded && !home && members.includes(kind)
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
                      title={modules[k]}
                      aria-current={kind === k && !view ? "page" : undefined}
                      className={kind === k && !view ? "active" : ""}
                      onClick={() => go(k)}
                    >
                      <span>{modules[k]}</span>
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
                filterBy(v);
                select(v.name);
              }}
            >
              <Bookmark />
              <span>{v.name}</span>
            </button>
          ))}
          {!views.length && (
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
      <main inert={mobile && drawer}>
        <header>
          {mobile && (
            <Tool label="Open sidebar" onClick={toggleSidebar}>
              <ChevronsRight />
            </Tool>
          )}
          <span className="crumb">
            {view ||
              (home ? "Home" : groupOf(kind)?.label + " / " + modules[kind])}
          </span>
          <div className="grow" />
          <button className="search" onClick={find}>
            <Search />
            <span>Search workspace</span>
            <kbd>⌘ K</kbd>
          </button>
          <div className="grow" />
          <div className="header-tools">
            <Button
              className="header-assistant"
              aria-label="AI assistant"
              title="AI assistant"
              onClick={() => show("assistant")}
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
        <section key={kind}>
          <div className="title">
            <h1>{view || (home ? "Home" : modules[kind])}</h1>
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
              New item
            </Button>
          </div>
          <div className="tabs">
            <Tabs
              active={status}
              tabs={(home
                ? ["All", "Today", "Upcoming", "Overdue"]
                : statuses
              ).map((value) => ({
                value,
                title: home && value === "All" ? "Overview" : value,
              }))}
              onChange={(s) => {
                filterBy({ ...filter, status: s });
                select("");
              }}
            />
            <div className="grow" />
            <span>
              <CalendarDays />
              {loaded &&
                new Date().toLocaleDateString("en-US", {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                })}
            </span>
          </div>
          {!loaded ? (
            <p>Opening your workspace…</p>
          ) : home ? (
            <div className="gridwrap">
              {widgets.filter((k) => !off.includes(k)).map(widget)}
              {off.length === widgets.length && (
                <Button onClick={() => show("custom")}>Add widgets</Button>
              )}
            </div>
          ) : (
            <>
              <div className="filters">
                <input
                  placeholder="Filter items…"
                  value={filter.q}
                  onChange={(e) => filterBy({ ...filter, q: e.target.value })}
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
                {kind === "school" && (
                  <Button variant="outline" onClick={() => show("settings")}>
                    CourseLink
                  </Button>
                )}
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
              <article className="list">
                {list.map((i) => row(i))}
                {!list.length && (
                  <div className="empty">
                    No matching items
                    <Button variant="outline" onClick={() => open()}>
                      Add item
                    </Button>
                  </div>
                )}
              </article>
            </>
          )}
        </section>
      </main>
      {error && !modal && (
        <button className="error toast" onClick={() => api()}>
          {error} · Retry
        </button>
      )}
      <Dialog.Root
        open={!!modal}
        onOpenChange={(v) => {
          if (!v) show("");
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content aria-describedby={undefined} className="modal">
            <div className="title">
              <Dialog.Title>{titles[modal]}</Dialog.Title>
              <div className="grow" />
              <Tool label="Close" onClick={() => show("")}>
                <X />
              </Tool>
            </div>
            {error && <p className="error">{error}</p>}
            {modal === "notifications" && (
              <>
                {state.connected && state.sync?.error && (
                  <Button variant="outline" onClick={() => show("settings")}>
                    CourseLink sync failed · Open settings
                  </Button>
                )}
                {due.length > 0 ? (
                  <>
                    <h3>Overdue and due today</h3>
                    {due.map((i) => row(i, true))}
                  </>
                ) : (
                  !(state.connected && state.sync?.error) && (
                    <p>No notifications</p>
                  )
                )}
              </>
            )}
            {modal === "search" && (
              <>
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Search titles, notes and tags…"
                />
                {items
                  .filter((i) => matches(i, { ...start, q: query }))
                  .map((i) => row(i, true))}
                {!items.some((i) => matches(i, { ...start, q: query })) && (
                  <p>No matches</p>
                )}
              </>
            )}
            {modal === "item" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (
                    await api("save", {
                      ...draft,
                      checks: sub.trim()
                        ? [...draft.checks, { text: sub, done: false }]
                        : draft.checks,
                    })
                  )
                    show("");
                }}
              >
                <input
                  autoFocus
                  required
                  maxLength={500}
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
                        });
                      }}
                      options={tabs.map((k) => ({
                        value: k,
                        label: modules[k],
                      }))}
                    />
                  </label>
                  <label>
                    {draft.kind === "bets" ? "Start date" : "Due date"}
                    <input
                      type="date"
                      value={draft.date}
                      onChange={(e) => edit({ ...draft, date: e.target.value })}
                    />
                  </label>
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
                    Tag
                    <input
                      placeholder="Project or topic"
                      value={draft.tag}
                      onChange={(e) => edit({ ...draft, tag: e.target.value })}
                    />
                  </label>
                </div>
                {["tasks", "bets"].includes(draft.kind) && !draft.source && (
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
                <label>
                  Notes
                  <textarea
                    rows={4}
                    placeholder="Details, links, or next steps…"
                    value={draft.notes}
                    onChange={(e) => edit({ ...draft, notes: e.target.value })}
                  />
                </label>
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
                  <p>CourseLink refreshes the title, notes and due date.</p>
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
                  <Button disabled={busy}>
                    {draft.id ? "Save changes" : "Create item"}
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
                      <span>{modules[k]}</span>
                      <input
                        aria-label={"Show tab " + k}
                        type="checkbox"
                        checked={!hidden.includes(k)}
                        onChange={() => prefs({ hidden: toggle(hidden, k) })}
                      />
                      <input
                        aria-label={"Show widget " + k}
                        type="checkbox"
                        checked={!off.includes(k)}
                        onChange={() => prefs({ off: toggle(off, k) })}
                      />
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
                  select(name.trim());
                  show("");
                }}
              >
                <p>
                  {home ? "Home" : modules[kind]} · {status} · {filter.priority}{" "}
                  priorities · {filter.q}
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
                ["[", "Toggle sidebar"],
                ["1", "Home"],
                ["2 – 8", "Open workspace tabs"],
                ["?", "Shortcuts"],
                ["Esc", "Close dialog"],
              ].map(([key, label]) => (
                <div key={key} className="actions">
                  {label}
                  <div className="grow" />
                  <kbd>{key}</kbd>
                </div>
              ))}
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
                <h3>CourseLink calendar</h3>
                <p>
                  Paste your University of Guelph calendar subscription link. It
                  stays in local SQLite. Events appear under School deadlines
                  and in Today when due.
                </p>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="https://courselink.uoguelph.ca/…"
                  value={feed}
                  onChange={(e) => url(e.target.value)}
                />
                <div className="actions">
                  <Button
                    disabled={busy || !feed}
                    onClick={async () => {
                      if (await api("feed", { url: feed })) url("");
                    }}
                  >
                    {state.connected ? "Replace feed" : "Connect"}
                  </Button>
                  {state.connected && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => api("feed", { url: "" })}
                    >
                      Disconnect
                    </Button>
                  )}
                </div>
                {state.connected && (
                  <p>
                    {state.sync?.error
                      ? "Sync failed. Check the subscription URL."
                      : state.sync
                        ? state.sync.count +
                          " events · " +
                          new Date(state.sync.time).toLocaleString()
                        : "Waiting for sync"}
                  </p>
                )}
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
              </>
            )}
            {modal === "assistant" && (
              <>
                <h3>Scheduled updates</h3>
                <p>
                  While the local server runs, it checks daily bets every minute
                  and refreshes CourseLink every 30 minutes. It checks again on
                  launch.
                </p>
                <p>
                  {state.lastRun
                    ? "Last calendar check · " +
                      new Date(state.lastRun).toLocaleString()
                    : "Waiting for the desktop server"}
                </p>
                <Button disabled={busy} onClick={() => api("run")}>
                  <RefreshCw />
                  {busy ? "Refreshing…" : "Run updates now"}
                </Button>
                <h3>Connect an MCP assistant</h3>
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
