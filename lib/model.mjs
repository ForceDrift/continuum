export const modules = {
  tasks: "To-dos",
  research: "Research",
  talks: "Talks & presentations",
  projects: "Projects",
  ideas: "Ideas",
  posts: "Posts",
  school: "Assignments",
  bets: "Asymmetric Bets",
};
/** @param {Date|string} now */
export function day(offset = 0, now = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const stages = {
  tasks: [],
  school: [],
  bets: [],
  projects: ["Planning", "In progress", "On hold", "Shipped"],
  talks: ["Proposed", "Preparing", "Rehearsing", "Presented"],
  ideas: ["Captured", "Exploring", "Validated", "Shelved"],
  posts: ["Draft", "Revising", "Ready", "Published"],
  research: ["To read", "Reading", "Analyzing", "Writing", "Published"],
};
export function datesForWeek(now = new Date()) {
  return Array.from({ length: 7 }, (_, i) =>
    day(i - ((now.getDay() + 6) % 7), now),
  );
}

export function hasNotebook(kind) {
  return ["research", "projects", "ideas", "talks"].includes(kind);
}
