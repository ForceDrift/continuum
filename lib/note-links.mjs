import { hasNotebook, modules } from "./model.mjs";

const IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "avif",
  "bmp",
  "ico",
]);

export function isImagePath(path = "") {
  const clean = path.split(/[?#]/)[0].trim().toLowerCase();
  const ext = clean.includes(".") ? clean.split(".").pop() : "";
  return IMAGE_EXTENSIONS.has(ext);
}

export function slugifyHeading(text = "") {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Strip fenced code blocks and inline code spans while preserving character offsets/lines
 * so wiki-links inside code are not treated as real links or backlinks.
 */
function maskCode(markdown = "") {
  const lines = markdown.split("\n");
  let fence = null;
  const maskedLines = lines.map((line) => {
    const fenceMatch = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!fence) {
        fence = marker[0].repeat(marker.length);
        return " ".repeat(line.length);
      }
      if (
        marker[0] === fence[0] &&
        marker.length >= fence.length &&
        /^\s*$/.test(line.slice(fenceMatch[0].length))
      ) {
        fence = null;
        return " ".repeat(line.length);
      }
    }
    if (fence) return " ".repeat(line.length);
    return line.replace(/`+[^`]*`+/g, (m) => " ".repeat(m.length));
  });
  return maskedLines.join("\n");
}

/**
 * Parse a wiki-link target specification like "Note Title#Section|Alias".
 */
export function parseWikiSpec(raw = "") {
  const pipeIndex = raw.indexOf("|");
  const targetPart = (pipeIndex >= 0 ? raw.slice(0, pipeIndex) : raw).trim();
  const alias = pipeIndex >= 0 ? raw.slice(pipeIndex + 1).trim() : "";
  const hashIndex = targetPart.indexOf("#");
  const target = (
    hashIndex >= 0 ? targetPart.slice(0, hashIndex) : targetPart
  ).trim();
  const heading = hashIndex >= 0 ? targetPart.slice(hashIndex + 1).trim() : "";
  const display =
    alias || (heading && !target ? `#${heading}` : target || raw.trim());
  return { target, heading, alias, display };
}

/**
 * Extract [[wiki-links]] and ![[embeds]] from Markdown outside code blocks.
 */
export function parseWikiLinks(markdown = "") {
  if (!markdown) return [];
  const masked = maskCode(markdown);
  const lines = markdown.split("\n");
  const results = [];
  const pattern = /(!?)\[\[([^\]\n]+)\]\]/g;
  let match;
  while ((match = pattern.exec(masked)) !== null) {
    const start = match.index;
    if (start > 0 && markdown[start - 1] === "\\") continue;
    const isEmbed = match[1] === "!";
    const rawInner = markdown.slice(
      start + match[1].length + 2,
      start + match[0].length - 2,
    );
    const parsed = parseWikiSpec(rawInner);
    if (!parsed.target && !parsed.heading) continue;
    const lineIndex = masked.slice(0, start).split("\n").length - 1;
    const lineText = (lines[lineIndex] || "").trim();
    results.push({
      ...parsed,
      isEmbed,
      raw: match[0],
      start,
      end: start + match[0].length,
      line: lineIndex + 1,
      context: lineText,
    });
  }
  return results;
}

/**
 * Extract standard Markdown links [label](url) outside code blocks.
 */
export function parseMarkdownLinks(markdown = "") {
  if (!markdown) return [];
  const masked = maskCode(markdown);
  const lines = markdown.split("\n");
  const results = [];
  const pattern = /(!?)\[([^\]\n]*)\]\((<[^>\n]+>|[^)\s\n]+)(?:\s+"[^"]*")?\)/g;
  let match;
  while ((match = pattern.exec(masked)) !== null) {
    const start = match.index;
    if (start > 0 && markdown[start - 1] === "\\") continue;
    const isEmbed = match[1] === "!";
    const label = markdown.slice(
      start + match[1].length + 1,
      start + match[1].length + 1 + match[2].length,
    );
    let url = match[3].trim();
    if (url.startsWith("<") && url.endsWith(">")) url = url.slice(1, -1);
    const lineIndex = masked.slice(0, start).split("\n").length - 1;
    results.push({
      isEmbed,
      label: label.trim(),
      url,
      line: lineIndex + 1,
      context: (lines[lineIndex] || "").trim(),
    });
  }
  return results;
}

function normalizeFileRef(url = "") {
  const withoutFragment = url.split("#")[0].split("?")[0].trim();
  const stripped = withoutFragment.replace(/^\.\//, "");
  try {
    return decodeURIComponent(stripped);
  } catch {
    return stripped;
  }
}

/**
 * Resolve a wiki-link target or .md relative filename against notebook items.
 */
export function resolveNoteTarget(target = "", items = []) {
  const notebooks = items.filter((item) => hasNotebook(item.kind));
  const clean = target.trim();
  if (!clean) return { status: "unresolved", matches: [] };

  const exactTitle = notebooks.filter((item) => item.title.trim() === clean);
  if (exactTitle.length === 1)
    return { status: "resolved", matches: exactTitle, match: exactTitle[0] };
  if (exactTitle.length > 1)
    return { status: "ambiguous", matches: exactTitle };

  const lower = clean.toLowerCase();
  const ciTitle = notebooks.filter(
    (item) => item.title.trim().toLowerCase() === lower,
  );
  if (ciTitle.length === 1)
    return { status: "resolved", matches: ciTitle, match: ciTitle[0] };
  if (ciTitle.length > 1) return { status: "ambiguous", matches: ciTitle };

  const decoded = normalizeFileRef(clean);
  const withMd = decoded.endsWith(".md") ? decoded : decoded + ".md";
  const fileMatches = notebooks.filter(
    (item) =>
      item.noteFile &&
      (item.noteFile === decoded ||
        item.noteFile === withMd ||
        item.noteFile.toLowerCase() === withMd.toLowerCase()),
  );
  if (fileMatches.length === 1)
    return { status: "resolved", matches: fileMatches, match: fileMatches[0] };
  if (fileMatches.length > 1)
    return { status: "ambiguous", matches: fileMatches };

  return { status: "unresolved", matches: [] };
}

/**
 * Compute backlinks pointing to targetItem from all other notebook notes.
 */
export function extractBacklinks(targetItem, items = []) {
  if (!targetItem || !hasNotebook(targetItem.kind)) return [];
  const results = [];
  for (const source of items) {
    if (source.id === targetItem.id || !hasNotebook(source.kind)) continue;
    if (!source.notes) continue;

    const occurrences = [];
    for (const link of parseWikiLinks(source.notes)) {
      if (!link.target || (link.isEmbed && isImagePath(link.target))) continue;
      const resolved = resolveNoteTarget(link.target, items);
      if (resolved.matches.some((m) => m.id === targetItem.id)) {
        occurrences.push({
          line: link.line,
          context: link.context,
          label: link.display,
        });
      }
    }

    for (const link of parseMarkdownLinks(source.notes)) {
      if (link.isEmbed || /^(https?:|mailto:|#)/i.test(link.url)) continue;
      const ref = normalizeFileRef(link.url);
      if (
        targetItem.noteFile &&
        (ref === targetItem.noteFile ||
          ref.toLowerCase() === targetItem.noteFile.toLowerCase())
      ) {
        occurrences.push({
          line: link.line,
          context: link.context,
          label: link.label || targetItem.title,
        });
      }
    }

    if (occurrences.length) {
      results.push({ item: source, occurrences });
    }
  }
  return results;
}

/**
 * Count outgoing resolved/unresolved wiki-links for an item.
 */
export function countOutgoingLinks(item, items = []) {
  if (!item?.notes) return 0;
  const targets = new Set();
  for (const link of parseWikiLinks(item.notes)) {
    if (!link.target || (link.isEmbed && isImagePath(link.target))) continue;
    const resolved = resolveNoteTarget(link.target, items);
    if (resolved.match && resolved.match.id !== item.id) {
      targets.add(resolved.match.id);
    }
  }
  return targets.size;
}

/**
 * Extract Markdown headings outside code fences for outline navigation.
 */
export function extractMarkdownHeadings(markdown = "") {
  if (!markdown) return [];
  const lines = markdown.split("\n");
  const headings = [];
  let fence = null;
  const seenSlugs = new Map();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!fence) {
        fence = marker[0].repeat(marker.length);
        continue;
      }
      if (
        marker[0] === fence[0] &&
        marker.length >= fence.length &&
        /^\s*$/.test(line.slice(fenceMatch[0].length))
      ) {
        fence = null;
        continue;
      }
    }
    if (fence) continue;

    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!match) continue;
    const level = match[1].length;
    const rawText = match[2]
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[`*_~]/g, "")
      .trim();
    if (!rawText) continue;
    const base = slugifyHeading(rawText) || "section";
    const count = seenSlugs.get(base) || 0;
    seenSlugs.set(base, count + 1);
    const slug = count === 0 ? base : `${base}-${count}`;
    headings.push({ level, text: rawText, slug, line: i + 1 });
  }
  return headings;
}

/**
 * Tokenized matching for workspace search across titles, tags, stages, and note contents.
 */
export function matchesSearchTerms(item, query = "") {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const haystack = [
    item.title,
    item.tag,
    item.calendarCourse,
    item.stage,
    item.notes,
    modules[item.kind] || item.kind,
  ]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

export function searchScore(item, query = "") {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const title = (item.title || "").toLowerCase();
  const tag = (item.tag || "").toLowerCase();
  const notes = (item.notes || "").toLowerCase();
  let score = 0;
  if (title === q) score += 100;
  else if (title.startsWith(q)) score += 60;
  else if (title.includes(q)) score += 40;
  for (const term of q.split(/\s+/).filter(Boolean)) {
    if (title.includes(term)) score += 20;
    if (tag.includes(term)) score += 10;
    if (notes.includes(term)) score += 5;
  }
  if (hasNotebook(item.kind)) score += 2;
  return score;
}

/**
 * Find the most relevant snippet inside note text for a search query.
 */
export function findMatchSnippet(text = "", query = "") {
  const cleanText = text || "";
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return "";
  const lines = cleanText.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    const matchedTerm = terms.find((t) => lower.includes(t));
    if (!matchedTerm) continue;
    const idx = lower.indexOf(matchedTerm);
    const start = Math.max(0, idx - 36);
    const end = Math.min(trimmed.length, idx + 84);
    const prefix = start > 0 ? "…" : "";
    const suffix = end < trimmed.length ? "…" : "";
    return prefix + trimmed.slice(start, end) + suffix;
  }
  return "";
}

/**
 * Toggle a GFM task list item checkbox on a specific 1-based line number.
 */
export function toggleTaskAtLine(markdown = "", lineNumber) {
  const lines = markdown.split("\n");
  const idx = lineNumber - 1;
  if (idx < 0 || idx >= lines.length) return markdown;
  const updated = lines[idx].replace(
    /^(\s*(?:[-+*]|\d+[.)])\s+\[)([ xX])(\])/,
    (_, prefix, state, suffix) =>
      prefix + (state === " " ? "x" : " ") + suffix,
  );
  if (updated === lines[idx]) return markdown;
  lines[idx] = updated;
  return lines.join("\n");
}
