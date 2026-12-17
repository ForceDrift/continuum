// Match course codes with or without the Guelph asterisk or section number.
export function courseCode(text) {
  return (
    text
      .match(/\b[A-Z]{2,5}\s*\*?\s*\d{4}(?!\d)/i)?.[0]
      .toUpperCase()
      .replace(/[ *]/g, "") || ""
  );
}
const words = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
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
export function academicDetails(item, syllabi) {
  const course =
    item.tag && item.tag !== "CourseLink"
      ? item.tag
      : item.calendarCourse || "";
  const code = courseCode(course);
  const matches = syllabi.filter(
    (s) =>
      course &&
      (words(s.course) === words(course) ||
        (code && courseCode(s.course) === code)),
  );
  const syllabus = matches.length === 1 ? matches[0] : null;
  const stripped = course ? item.title.replace(course, " ") : item.title;
  const title = words(
    stripped
      .replace(/\[[^\]]+\]/g, " ")
      .replace(/\b[A-Z]{2,5}\s*\*?\s*\d{4}(?:\*\d+)?\b/g, " ")
      .replace(/\b(?:due date|due|deadline|ends)\b/gi, " ")
      .replace(weightPattern, " "),
  );
  const lines =
    syllabus?.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean) || [];
  const fragments = [];
  const weights = new Set();
  for (const m of item.title.matchAll(weightPattern)) weights.add(m[1] + "%");
  if (title.length >= 3) {
    for (let i = 0; i < lines.length && fragments.length < 4; i++) {
      if (!(" " + words(lines[i]) + " ").includes(" " + title + " ")) continue;
      const hit = lines[i].slice(0, 700);
      for (const m of hit.matchAll(weightPattern)) weights.add(m[1] + "%");
      const excerpt = [hit];
      for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
        if (
          (/\d\s*%/.test(lines[j]) &&
            !/^(weight|worth|grade value)\b/i.test(lines[j])) ||
          /^(?:assignment|quiz|lab|exam|project)\s*\d/i.test(lines[j])
        )
          break;
        excerpt.push(lines[j]);
      }
      fragments.push(excerpt.join("\n").slice(0, 900));
    }
  }
  const excerpt = fragments.join("\n\n");
  const source = [item.notes, excerpt].filter(Boolean).join("\n");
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
    syllabus: syllabus?.course || "",
    excerpt,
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
