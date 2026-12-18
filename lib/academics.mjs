// Match course codes with or without the Guelph asterisk or section number.
export function courseCode(text) {
  return (
    text
      .match(/\b[A-Z]{2,5}\s*\*?\s*\d{4}(?!\d)/i)?.[0]
      .toUpperCase()
      .replace(/[ *]/g, "") || ""
  );
}
const weightPattern = /\b(100|\d{1,2}(?:\.\d+)?)\s*%/g;
function link(text = "") {
  for (const raw of text.match(/https:\/\/[^\s<>"']+/gi) || []) {
    try {
      const url = new URL(raw.replace(/[.,;)]+$/, ""));
      if (
        !url.username &&
        !url.password &&
        !/calendar\/feed|\.ics\b/i.test(url.href)
      )
        return url.href;
    } catch {}
  }
  return "";
}
export function academicDetails(item) {
  const course =
    item.tag && item.tag !== "CourseLink"
      ? item.tag
      : item.calendarCourse || "";
  const weights = new Set();
  for (const m of item.title.matchAll(weightPattern)) weights.add(m[1] + "%");
  const source = item.notes;
  const field = (pattern) =>
    source
      .split("\n")
      .find((l) => pattern.test(l.trim()))
      ?.trim() || "";
  const weightLine = field(/^(?:weight|worth|grade value)\b/i);
  if (weightLine)
    for (const m of weightLine.matchAll(weightPattern)) weights.add(m[1] + "%");
  const rubric = field(
    /^(?:rubric|grading criteria|evaluation criteria|marking scheme)\b/i,
  );
  const location = field(/^(?:submit|submission|where|dropbox|location)\b/i);
  return {
    course,
    weight: item.weight || (weights.size === 1 ? [...weights][0] : ""),
    rubric: item.rubric || rubric,
    rubricURL: link(item.rubric || rubric),
    location: item.location || location || item.calendarLocation || "",
    assignmentURL:
      link(item.assignmentURL) ||
      link(item.calendarURL) ||
      link(item.location || location) ||
      link(
        item.notes
          .split("\n")
          .filter((l) => !/rubric/i.test(l))
          .join("\n"),
      ),
    tips:
      item.tips ||
      field(
        /^(?:tips|requirements|instructions|success criteria|checklist)\b/i,
      ),
  };
}

export function courseTerm(name) {
  const match = name.match(/\b(Fall|Summer|Winter)\s+20(\d\d)\b/i);
  return match
    ? match[1][0].toUpperCase() + match[2]
    : name.match(/\b[FWS]\d\d\b/i)?.[0].toUpperCase();
}
