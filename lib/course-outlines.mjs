import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { courseCode } from "./academics.mjs";

export const outlinePattern =
  /\b(?:course\s*outline[s]?|syllab(?:us|i)|course\s*syllabus)\b/i;
export const isOutline = (item) =>
  outlinePattern.test(
    [item.title, item.module, item.module_path, item.filename]
      .join(" ")
      .replace(/[_-]/g, " "),
  );

export async function readDocument(call, id) {
  let offset = 0,
    content = "",
    refresh = false;
  for (let page = 0; page < 12; page++) {
    const doc = await call("read_document", {
      item_id: id,
      offset,
      length: 20000,
    });
    const part =
      doc.text ??
      doc.content ??
      doc.document?.text ??
      doc.extracted_text ??
      doc.documents?.map((x) => x.text).join(" ") ??
      (typeof doc === "string" ? doc : "");
    if (typeof part !== "string") throw Error("No document text");
    content += part;
    refresh ||= !!doc.refresh_queued;
    if (doc.eof !== false)
      return {
        text: content,
        refresh_queued: refresh,
        truncated: !!doc.truncated || !!doc.pages_without_text?.length,
      };
    if (!Number.isInteger(doc.next_offset) || doc.next_offset <= offset) break;
    offset = doc.next_offset;
  }
  return { text: content, refresh_queued: refresh, truncated: true };
}

export async function findMaterials(call) {
  const ids = new Set();
  for (const query of [
    "IPLab",
    "IP-lab",
    "IP lab",
    "in-person lab",
    "zyBook",
    "course outline",
    "syllabus",
    "lab schedule",
    "weekly deadlines",
  ]) {
    const result = await call("search_documents", { query, limit: 100 });
    for (const hit of result.matches || []) ids.add(String(hit.id));
  }
  return ids;
}

export function sectionFor(name, sections) {
  const term = name.match(/\b[FWS]\d\d\b/i)?.[0].toUpperCase();
  if (!term) return;
  const matches = sections.filter(
    (row) => row.course === courseCode(name) && row.term === term,
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function scanBrowser(
  courses,
  items,
  interactive,
  { venv, env, profileDir, terms },
) {
  const selected = courses
    .filter((c) => c.monitored === true && /^\d+$/.test(String(c.id)))
    .map((c) => {
      const links = new Set();
      for (const item of items) {
        if (String(item.course_id) !== String(c.id) || !isOutline(item))
          continue;
        const sources = [
          item.source_url,
          item.url,
          ...(Array.isArray(item.links)
            ? item.links.map((link) => link?.url || link)
            : []),
          ...([item.description, item.body, item.instructions]
            .join(" ")
            .match(/https:\/\/[^"'<>\s]+/g) || []),
        ];
        for (const source of sources) {
          if (typeof source !== "string" || !source) continue;
          try {
            const url = new URL(source, "https://courselink.uoguelph.ca");
            if (
              url.protocol === "https:" &&
              (url.hostname.endsWith(".uoguelph.ca") ||
                url.hostname.endsWith(".courseleaf.com")) &&
              !url.username &&
              !url.password &&
              !/token|password|session/i.test(url.href)
            )
              links.add(url.href);
          } catch {}
        }
      }
      return { id: String(c.id), links: [...links] };
    });
  if (!selected.length) throw Error("No monitored courses");
  return new Promise((ok, fail) => {
    const child = execFile(
      resolve(venv, "bin/python"),
      [resolve("scripts/course-pages.py")],
      {
        cwd: profileDir,
        env,
        timeout: 900000,
        maxBuffer: 16 * 1024 * 1024,
      },
      (err, stdout) => {
        if (err) return fail(Error("Course browser unavailable"));
        try {
          ok(JSON.parse(stdout));
        } catch {
          fail(Error("Unable to read browser response"));
        }
      },
    );
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify({ interactive, courses: selected, terms }));
  });
}
