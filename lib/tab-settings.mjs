import { z } from "zod";
import {
  accents,
  builtin,
  builtinGroups,
  builtinTabs,
  iconNames,
  tabTypes,
  workspaceRegistry,
} from "./tab-registry.mjs";

const label = z.string().trim().min(1).max(60);
const identity = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  label,
  icon: z.enum(iconNames),
  shade: z.enum(Object.keys(accents)),
});
const tab = identity.extend({
  group: z.string(),
  type: z.enum([...Object.keys(tabTypes), "list"]),
  stages: z.array(label).max(20),
  defaults: z.object({
    priority: z.enum(["Normal", "High", "Low"]),
    tag: z.string().trim().max(200),
    notes: z.string().max(10000),
    date: z.enum(["None", "Today", "Tomorrow"]),
    repeat: z.enum(["Never", "Daily", "Weekly"]),
    dueTime: z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/),
  }),
});
const schema = z.object({
  registry: z.object({
    groups: z.array(identity).max(100),
    tabs: z.array(tab).max(200),
  }),
  version: z.number().int().nonnegative(),
  tabs: z.array(z.string()),
  hidden: z.array(z.string()),
  off: z.array(z.string()),
  reset: z.boolean().optional(),
});
export class TabError extends Error {}
const unique = (values) =>
  new Set(values.map((s) => s.toLowerCase())).size === values.length;
export function tabSettings(prefs, data, items) {
  const parsed = schema.safeParse(data);
  if (!parsed.success)
    throw new TabError("Check the tab names, stages and defaults.");
  const { registry, version, reset } = parsed.data;
  if (version !== (prefs.tabVersion || 0))
    throw new TabError(
      "Tabs changed in another window. Reopen Customize tabs and try again.",
    );
  const { groups, tabs } = registry;
  const previous = workspaceRegistry(prefs);
  for (const [list, defaults, prefix] of [
    [groups, builtinGroups, "group-"],
    [tabs, builtinTabs, "tab-"],
  ]) {
    if (!unique(list.map((x) => x.id)) || !unique(list.map((x) => x.label)))
      throw new TabError("Use a unique name for each group and each tab.");
    if (
      defaults.some((d) => !list.some((x) => x.id === d.id)) ||
      list.some(
        (x) => !defaults.some((d) => d.id === x.id) && !x.id.startsWith(prefix),
      )
    )
      throw new TabError("Built-in workspace entries must be kept.");
  }
  for (const t of tabs) {
    if (!groups.some((g) => g.id === t.group))
      throw new TabError("Choose a group for each tab.");
    if (builtin[t.id] ? builtin[t.id].type !== t.type : t.type === "list")
      throw new TabError("Invalid tab type.");
    if (
      !unique(t.stages) ||
      (t.type === "pipeline" && t.stages.length < 2) ||
      (["list", "notebook"].includes(t.type) && !t.stages.length) ||
      (!["list", "notebook", "pipeline"].includes(t.type) && t.stages.length)
    )
      throw new TabError(
        "Use distinct stage names. Pipelines need at least two stages.",
      );
    if (!["tracker", "tasks"].includes(t.type) && t.defaults.repeat !== "Never")
      throw new TabError("Only tasks and trackers can repeat.");
    if (t.type === "tracker" && t.defaults.repeat === "Never")
      throw new TabError("Choose a repeat interval.");
  }
  const ids = tabs.map((t) => t.id);
  for (const old of previous.registry.tabs) {
    const next = tabs.find((t) => t.id === old.id);
    if (
      (!next || next.type !== old.type) &&
      (items.some((i) => i.kind === old.id) ||
        prefs.views?.some((v) => v.kind === old.id))
    )
      throw new TabError(
        "Keep the tab and its type while it has items or saved views. You can hide it instead.",
      );
  }
  if (reset) {
    const rank = (id) => builtinGroups.findIndex((g) => g.id === id);
    groups.sort(
      (a, b) =>
        (rank(a) < 0 ? Infinity : rank(a)) - (rank(b) < 0 ? Infinity : rank(b)),
    );
  }
  const keep = (list) => [...new Set(list.filter((id) => ids.includes(id)))];
  return {
    ...prefs,
    registry,
    tabVersion: version + 1,
    tabs: keep(parsed.data.tabs),
    hidden: keep(parsed.data.hidden),
    off: keep(parsed.data.off),
    widgets: reset ? undefined : keep(previous.widgets),
    sizes: reset ? {} : prefs.sizes,
  };
}
