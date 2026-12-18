"use client";
import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  CircleCheckBig,
  Code,
  Folder,
  Globe,
  GraduationCap,
  Heart,
  Kanban,
  Layers3,
  LibraryBig,
  Lightbulb,
  Music,
  PenLine,
  Pencil,
  Plus,
  Presentation,
  Repeat2,
  Star,
  Target,
  Trash2,
} from "lucide-react";
import {
  accents,
  builtin,
  builtinGroups,
  initialRegistry,
  newTab,
  tabTypes,
} from "../lib/tab-registry.mjs";
import { Button } from "./ui/button";
import { Dropdown } from "./ui/select";
import styles from "./tab-manager.module.css";

const icons: Record<string, typeof Check> = {
  Check: CircleCheckBig,
  Board: Kanban,
  Book: BookOpen,
  Repeat: Repeat2,
  Calendar: CalendarDays,
  Graduation: GraduationCap,
  Chart: ChartNoAxesCombined,
  Library: LibraryBig,
  Layers: Layers3,
  Idea: Lightbulb,
  Talk: Presentation,
  Pen: PenLine,
  Folder,
  Star,
  Heart,
  Briefcase: BriefcaseBusiness,
  Code,
  Music,
  Globe,
  Target,
};
export type Registry = ReturnType<typeof initialRegistry>;
type Group = Registry["groups"][number];
export type TabDefinition = Registry["tabs"][number];
type Fields = TabDefinition | Group;
type Type = keyof typeof tabTypes;
export function TabIcon({ tab }: { tab: Group }) {
  const Glyph = icons[tab.icon] || Folder;
  return (
    <i
      aria-hidden
      className={styles.icon}
      style={{ color: accents[tab.shade as keyof typeof accents] }}
    >
      <Glyph />
    </i>
  );
}

function reorder<T>(list: T[], index: number, offset: number) {
  const result = [...list];
  result.splice(index + offset, 0, ...result.splice(index, 1));
  return result;
}
function Order({
  name,
  index,
  count,
  move,
}: {
  name: string;
  index: number;
  count: number;
  move: (offset: number) => void;
}) {
  return (
    <div className={styles.order}>
      {[-1, 1].map((n) => {
        const Icon = n === -1 ? ArrowUp : ArrowDown;
        const title = "Move " + name + (n === -1 ? " up" : " down");
        return (
          <Button
            key={n}
            size="icon"
            variant="ghost"
            disabled={index + n < 0 || index + n >= count}
            title={title}
            aria-label={title}
            onClick={() => move(n)}
          >
            <Icon />
          </Button>
        );
      })}
    </div>
  );
}

export type TabSettings = {
  registry: Registry;
  tabs: string[];
  hidden: string[];
  off: string[];
  version: number;
  reset?: boolean;
};
export function TabManager({
  settings,
  save,
  busy,
  start,
  used,
}: {
  settings: TabSettings;
  save: (next: TabSettings, created?: string) => Promise<boolean>;
  busy: boolean;
  start?: string;
  used: Set<string>;
}) {
  const { registry, tabs: order, hidden, off } = settings;
  const { groups, tabs } = registry;
  const makeTab = (group: string) =>
    newTab("tab-" + crypto.randomUUID(), group, "tasks");
  const [draft, edit] = useState<Fields | null>(() =>
    start === undefined ? null : makeTab(start || groups[0].id),
  );
  const [confirm, remove] = useState(false);
  const [warning, warn] = useState("");
  const [version, setVersion] = useState(settings.version);
  function begin(value: Fields | null) {
    warn("");
    remove(false);
    edit(value);
    setVersion(settings.version);
  }
  function toggle(list: string[], id: string) {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }
  async function submit(deleting = false) {
    if (!draft) return;
    const isTab = "type" in draft;
    const list = isTab ? tabs : groups;
    const exists = list.some((t) => t.id === draft.id);
    const label = draft.label.trim();
    if (
      !deleting &&
      (!label ||
        list.some(
          (t) =>
            t.id !== draft.id && t.label.toLowerCase() === label.toLowerCase(),
        ))
    )
      return warn("Choose a unique name.");
    let next: Registry;
    if (isTab) {
      const stages = draft.stages.map((s) => s.trim()).filter(Boolean);
      if (
        !deleting &&
        (new Set(stages.map((s) => s.toLowerCase())).size !== stages.length ||
          stages.length > 20 ||
          (draft.type === "pipeline" && stages.length < 2) ||
          (["notebook", "list"].includes(draft.type) && !stages.length))
      )
        return warn(
          "Use distinct stages, one per line. Pipelines need at least two and notebooks need at least one.",
        );
      const value = { ...draft, label, stages };
      next = {
        groups,
        tabs: deleting
          ? tabs.filter((t) => t.id !== draft.id)
          : exists
            ? tabs.map((t) => (t.id === draft.id ? value : t))
            : [...tabs, value],
      };
    } else {
      const value = { ...draft, label };
      next = {
        tabs,
        groups: deleting
          ? groups.filter((t) => t.id !== draft.id)
          : exists
            ? groups.map((t) => (t.id === draft.id ? value : t))
            : [...groups, value],
      };
    }
    if (
      await save(
        { ...settings, registry: next, version },
        isTab && !exists ? draft.id : undefined,
      )
    )
      begin(null);
  }
  if (draft) {
    const tab = "type" in draft ? draft : null;
    const exists = (tab ? tabs : groups).some((t) => t.id === draft.id);
    const locked = tab
      ? !!builtin[tab.id]
      : builtinGroups.some((g) => g.id === draft.id);
    const hasContent = tab
      ? used.has(tab.id)
      : tabs.some((t) => t.group === draft.id);
    const noun = tab ? "tab" : "group";
    const fields = tab?.defaults;
    const defaults = (patch: Partial<TabDefinition["defaults"]>) =>
      tab && edit({ ...tab, defaults: { ...tab.defaults, ...patch } });
    return (
      <form
        className={styles.editor}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className={styles.preview}>
          <TabIcon tab={draft} />
          <strong>{draft.label || (exists ? "Edit " : "New ") + noun}</strong>
        </div>
        <label>
          {tab ? "Tab name" : "Group name"}
          <input
            required
            autoFocus
            maxLength={60}
            value={draft.label}
            onChange={(e) => edit({ ...draft, label: e.target.value })}
            placeholder={tab ? "e.g. Book club" : "e.g. Personal"}
          />
        </label>
        {tab && (
          <div className="pair">
            <label>
              Parent group
              <Dropdown
                label="Parent group"
                options={groups.map((g) => ({ value: g.id, label: g.label }))}
                value={tab.group}
                onChange={(group) => edit({ ...tab, group })}
              />
            </label>
            <label>
              Tab type
              <Dropdown
                label="Tab type"
                options={[
                  ...Object.entries(tabTypes).map(([value, t]) => ({
                    value,
                    label: t.label,
                  })),
                  ...(tab.type === "list"
                    ? [{ value: "list", label: "Staged list" }]
                    : []),
                ]}
                value={tab.type}
                disabled={locked || hasContent}
                onChange={(type) =>
                  edit({
                    ...newTab(tab.id, tab.group, type),
                    label: tab.label,
                    shade: tab.shade,
                  })
                }
              />
            </label>
          </div>
        )}
        {tab && <small>{tabTypes[tab.type as Type]?.description}</small>}
        <div className={styles.picker}>
          <span>Icon</span>
          <div>
            {Object.entries(icons).map(([name, Icon]) => (
              <button
                key={name}
                type="button"
                title={name}
                aria-label={"Icon " + name}
                aria-pressed={draft.icon === name}
                onClick={() => edit({ ...draft, icon: name })}
              >
                <Icon />
              </button>
            ))}
          </div>
        </div>
        <div className={styles.picker}>
          <span>Accent</span>
          <div>
            {Object.entries(accents).map(([shade, color]) => (
              <button
                key={shade}
                type="button"
                title={shade}
                aria-label={"Accent " + shade}
                aria-pressed={draft.shade === shade}
                onClick={() => edit({ ...draft, shade })}
              >
                <i style={{ background: color }} />
              </button>
            ))}
          </div>
        </div>
        {tab && ["pipeline", "notebook", "list"].includes(tab.type) && (
          <label>
            Stages · one per line
            <textarea
              rows={3}
              value={tab.stages.join("\n")}
              onChange={(e) =>
                edit({ ...tab, stages: e.target.value.split("\n") })
              }
            />
            <small>
              New items start in the first stage. Rename a stage on the same
              line to keep its items.
            </small>
          </label>
        )}
        {tab && fields && tab.id !== "school" && (
          <details className={styles.defaults}>
            <summary>Default fields</summary>
            <div className="pair">
              <label>
                Priority
                <Dropdown
                  label="Default priority"
                  value={fields.priority}
                  options={["High", "Normal", "Low"]}
                  onChange={(priority) => defaults({ priority })}
                />
              </label>
              <label>
                Tag
                <input
                  maxLength={200}
                  value={fields.tag}
                  onChange={(e) => defaults({ tag: e.target.value })}
                />
              </label>
              <label>
                Date
                <Dropdown
                  label="Default date"
                  value={fields.date}
                  options={["None", "Today", "Tomorrow"]}
                  onChange={(date) => defaults({ date })}
                />
              </label>
              {["tracker", "tasks"].includes(tab.type) && (
                <label>
                  Repeat
                  <Dropdown
                    label="Default repeat"
                    options={
                      tab.type === "tracker"
                        ? ["Daily", "Weekly"]
                        : ["Never", "Daily", "Weekly"]
                    }
                    value={fields.repeat}
                    onChange={(repeat) => defaults({ repeat })}
                  />
                </label>
              )}
              {tab.type === "schedule" && (
                <label>
                  Start time
                  <input
                    type="time"
                    value={fields.dueTime}
                    onChange={(e) => defaults({ dueTime: e.target.value })}
                  />
                </label>
              )}
            </div>
            <label>
              {tab.type === "notebook" ? "Markdown template" : "Notes"}
              <textarea
                maxLength={10000}
                rows={3}
                value={fields.notes}
                onChange={(e) => defaults({ notes: e.target.value })}
              />
            </label>
          </details>
        )}
        {warning && <div role="alert">{warning}</div>}
        {exists && !locked && hasContent && (
          <small>
            {tab
              ? "Hide this tab to keep its items and saved views. Only empty tabs can be removed or change type."
              : "Move this group’s tabs before removing it."}
          </small>
        )}
        <div className="actions">
          {exists && !locked && !hasContent && (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => (confirm ? submit(true) : remove(true))}
            >
              <Trash2 />
              {confirm ? "Confirm removal" : "Remove"}
            </Button>
          )}
          <div className="grow" />
          <Button type="button" variant="outline" onClick={() => begin(null)}>
            Cancel
          </Button>
          <Button disabled={busy}>
            {exists ? "Save changes" : "Create " + noun}
          </Button>
        </div>
      </form>
    );
  }
  return (
    <fieldset disabled={busy} className={styles.manager}>
      <div className={styles.tools}>
        <Button onClick={() => begin(makeTab(groups[0].id))}>
          <Plus />
          New tab
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            begin({
              id: "group-" + crypto.randomUUID(),
              label: "",
              icon: "Folder",
              shade: "slate",
            })
          }
        >
          <Plus />
          New group
        </Button>
      </div>
      <p>
        Choose a name to edit it. Show tabs in the sidebar and widgets on Home
        independently.
      </p>
      <div className={styles.line}>
        <small>Workspace</small>
        <small>Tab</small>
        <small>Home</small>
        <small>Order</small>
      </div>
      {groups.map((group, index) => {
        const members = order.filter(
          (id) => tabs.find((t) => t.id === id)?.group === group.id,
        );
        return (
          <div key={group.id}>
            <div className={styles.line + " " + styles.group}>
              <button
                className={styles.name}
                onClick={() => begin(group)}
                title={"Edit " + group.label}
              >
                <TabIcon tab={group} />
                <span>{group.label}</span>
                <Pencil />
              </button>
              <Button
                variant="ghost"
                size="icon"
                title={"Add tab to " + group.label}
                aria-label={"Add tab to " + group.label}
                onClick={() => begin(makeTab(group.id))}
              >
                <Plus />
              </Button>
              <Order
                name={group.label}
                index={index}
                count={groups.length}
                move={(n) =>
                  save({
                    ...settings,
                    registry: { tabs, groups: reorder(groups, index, n) },
                  })
                }
              />
            </div>
            {members.map((id, i) => {
              const tab = tabs.find((t) => t.id === id)!;
              return (
                <div key={id} className={styles.line}>
                  <button
                    className={styles.name}
                    title={"Edit " + tab.label}
                    onClick={() => begin(tab)}
                  >
                    <TabIcon tab={tab} />
                    <span>{tab.label}</span>
                    <Pencil />
                  </button>
                  <input
                    type="checkbox"
                    aria-label={"Show tab " + tab.label}
                    checked={!hidden.includes(id)}
                    onChange={() =>
                      save({ ...settings, hidden: toggle(hidden, id) })
                    }
                  />
                  <input
                    type="checkbox"
                    aria-label={"Show widget " + tab.label}
                    checked={!off.includes(id)}
                    onChange={() => save({ ...settings, off: toggle(off, id) })}
                  />
                  <Order
                    name={tab.label}
                    index={i}
                    count={members.length}
                    move={(n) => {
                      const updated = reorder(members, i, n);
                      let j = 0;
                      save({
                        ...settings,
                        tabs: order.map((k) =>
                          members.includes(k) ? updated[j++] : k,
                        ),
                      });
                    }}
                  />
                </div>
              );
            })}
          </div>
        );
      })}
      <Button
        variant="outline"
        className={styles.reset}
        onClick={() =>
          save({ ...settings, tabs: [], hidden: [], off: [], reset: true })
        }
      >
        Reset layout
      </Button>
    </fieldset>
  );
}
