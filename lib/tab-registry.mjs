// IDs are storage keys. Labels, grouping and presentation can change independently.
export const tabTypes = {
  tasks: {
    label: "Task list",
    icon: "Check",
    action: "New task",
    description: "Track tasks, due dates and checklists.",
    stages: [],
  },
  pipeline: {
    label: "Pipeline",
    icon: "Board",
    action: "New item",
    description: "Move cards through your own stages.",
    stages: ["Backlog", "In progress", "Done"],
  },
  notebook: {
    label: "Notebook",
    icon: "Book",
    action: "New note",
    description: "Write and link local Markdown notes.",
    stages: ["Draft", "In progress", "Finished"],
  },
  tracker: {
    label: "Recurring tracker",
    icon: "Repeat",
    action: "New habit",
    description: "Track daily or weekly habits in your stack.",
    stages: [],
  },
  schedule: {
    label: "Schedule",
    icon: "Calendar",
    action: "New event",
    description: "Plan events by date and time.",
    stages: [],
  },
};
export const accents = {
  slate: "var(--sea)",
  blue: "var(--cerulean)",
  rose: "var(--pink)",
  sand: "var(--apricot)",
  violet: "#9b80db",
  green: "#54a174",
};
export const iconNames = [
  "Check",
  "Board",
  "Book",
  "Repeat",
  "Calendar",
  "Graduation",
  "Chart",
  "Library",
  "Layers",
  "Idea",
  "Talk",
  "Pen",
  "Folder",
  "Star",
  "Heart",
  "Briefcase",
  "Code",
  "Music",
  "Globe",
  "Target",
];
export const builtinGroups = [
  { id: "academics", label: "Academics", icon: "Graduation", shade: "blue" },
  { id: "planning", label: "Planning", icon: "Check", shade: "slate" },
  { id: "learning", label: "Learning", icon: "Library", shade: "blue" },
  { id: "creative", label: "Creative", icon: "Idea", shade: "sand" },
];

export function defaultFields(type) {
  return {
    priority: "Normal",
    tag: "",
    notes: "",
    date: ["tasks", "tracker", "schedule"].includes(type) ? "Today" : "None",
    repeat: type === "tracker" ? "Daily" : "Never",
    dueTime: "",
  };
}
export function newTab(id, group, type) {
  const template = tabTypes[type];
  return {
    id,
    group,
    type,
    label: "",
    icon: String(template.icon),
    shade: "blue",
    stages: /** @type {string[]} */ ([...template.stages]),
    defaults: defaultFields(type),
  };
}
export const builtinTabs = [
  {
    position: 1,
    id: "tasks",
    label: "To-dos",
    group: "planning",
    type: "tasks",
    icon: "Check",
    shade: "slate",
    stages: [],
    defaults: defaultFields("tasks"),
    intro: {
      title: "Create your first task",
      description: "Add something you want to get done today.",
      action: "Create task",
      examples: ["Read a paper", "Plan the week", "Draft an outline"],
    },
  },
  {
    position: 2,
    id: "bets",
    label: "Asymmetric Bets",
    group: "planning",
    type: "tracker",
    icon: "Chart",
    shade: "sand",
    stages: [],
    defaults: defaultFields("tracker"),
    intro: {
      title: "Set up your first bet",
      description:
        "Repeat a habit or get a daily LeetCode problem or virtual contest.",
      action: "Create bet",
      examples: ["LeetCode", "Write one page", "LeetCode VC"],
    },
  },
  {
    position: 4,
    id: "projects",
    label: "Projects",
    group: "learning",
    type: "notebook",
    icon: "Layers",
    shade: "slate",
    stages: ["Planning", "In progress", "On hold", "Shipped"],
    defaults: defaultFields("notebook"),
    intro: {
      title: "Start your first project",
      description: "Track a project from planning to launch.",
      action: "Create project",
      examples: ["Field guide", "Portfolio site", "Campus radio"],
    },
  },
  {
    position: 0,
    id: "school",
    label: "Assignments",
    group: "academics",
    type: "schedule",
    icon: "Graduation",
    shade: "blue",
    stages: [],
    defaults: defaultFields("schedule"),
    intro: {
      title: "Add your first deadline",
      description: "Track assignments and exams alongside your to-dos.",
      action: "Add deadline",
      examples: ["Lab report", "Final exam", "Term paper"],
    },
  },
  {
    position: 3,
    id: "research",
    label: "Research",
    group: "learning",
    type: "notebook",
    icon: "Library",
    shade: "blue",
    stages: ["To read", "Reading", "Analyzing", "Writing", "Published"],
    defaults: defaultFields("notebook"),
    intro: {
      title: "Add your first research item",
      description: "Save a paper or question and keep your notes with it.",
      action: "Add research",
      examples: ["Reading list", "Urban forests", "Field notes"],
    },
  },
  {
    position: 6,
    id: "talks",
    label: "Talks & presentations",
    group: "creative",
    type: "notebook",
    icon: "Talk",
    shade: "rose",
    stages: ["Proposed", "Preparing", "Rehearsing", "Presented"],
    defaults: defaultFields("notebook"),
    intro: {
      title: "Plan your first talk",
      description:
        "Keep your outline, rehearsal notes, and presentation date together.",
      action: "Add talk",
      examples: ["Lab update", "Design review", "Guest lecture"],
    },
  },
  {
    position: 5,
    id: "ideas",
    label: "Ideas",
    group: "creative",
    type: "notebook",
    icon: "Idea",
    shade: "sand",
    stages: ["Captured", "Exploring", "Validated", "Shelved"],
    defaults: defaultFields("notebook"),
    intro: {
      title: "Capture your first idea",
      description: "Write down a thought you want to revisit.",
      action: "Add idea",
      examples: ["Photo essay", "A map of sounds", "Book exchange"],
    },
  },
  {
    position: 7,
    id: "posts",
    label: "Posts",
    group: "creative",
    type: "list",
    icon: "Pen",
    shade: "sand",
    stages: ["Draft", "Revising", "Ready", "Published"],
    defaults: defaultFields("list"),
    intro: {
      title: "Draft your first post",
      description: "Write, revise, and organize posts before publishing.",
      action: "Add post",
      examples: ["Release notes", "Project recap", "Weekly reflection"],
    },
  },
];
export const builtin = Object.fromEntries(builtinTabs.map((t) => [t.id, t]));
export function initialRegistry() {
  // Built-in descriptions are presentation copy and do not need to be saved.
  const tabs = [...builtinTabs]
    .sort((a, b) => a.position - b.position)
    .map(({ intro, position, ...tab }) => tab);
  return structuredClone({ groups: builtinGroups, tabs });
}
/** @param {string[]} ids @param {string[]} [order] */
export function orderedIds(ids, order = []) {
  return [...new Set([...order.filter((id) => ids.includes(id)), ...ids])];
}
export function workspaceRegistry(prefs) {
  const defaults = initialRegistry();
  const saved = prefs.registry || defaults;
  // Older workspaces have just an order array. Add defaults introduced in newer versions.
  const appendMissing = (list, defaults) => [
    ...list,
    ...defaults.filter((d) => !list.some((x) => x.id === d.id)),
  ];
  const groups = appendMissing(saved.groups, defaults.groups);
  const tabs = appendMissing(saved.tabs, defaults.tabs);
  const order = orderedIds(
    tabs.map((t) => t.id),
    prefs.tabs,
  );
  const definitions = Object.fromEntries(tabs.map((t) => [t.id, t]));
  const grouped = groups.map((g) => ({
    ...g,
    members: order.filter((id) => definitions[id].group === g.id),
  }));
  const ids = grouped.flatMap((group) => group.members);
  const layout = orderedIds(
    ids,
    builtinTabs.map((t) => t.id),
  );
  return {
    registry: { groups, tabs },
    groups: grouped,
    definitions,
    ids,
    layout,
    widgets: orderedIds(ids, prefs.widgets || layout),
  };
}
export function introFor(tab) {
  const template = tabTypes[tab.type];
  return (
    builtin[tab.id]?.intro || {
      title: "Get started with " + tab.label,
      description: template.description,
      action: template.action,
      examples:
        tab.stages.length >= 3
          ? tab.stages.slice(0, 3)
          : [template.label, tab.label, template.action],
    }
  );
}
