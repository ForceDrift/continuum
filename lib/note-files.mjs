import {
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  lstatSync,
  readdirSync,
  realpathSync,
  rmSync,
  existsSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { basename, extname, join, posix, resolve, sep } from "node:path";
import { hasNotebook } from "./model.mjs";
import { isImagePath } from "./note-links.mjs";

const folder = join(process.env.CONTINUUM_DATA || ".data", "notes");

const MIME_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".bmp": "image/bmp",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".zip": "application/zip",
};

function location(item) {
  // Only persisted item metadata can select a file. Never accept a client path.
  if (!hasNotebook(item.kind) || !/^[a-z0-9-]+$/i.test(item.id))
    throw Error("Invalid note");
  const stem =
    Array.from(
      item.title
        .replace(/[\\/:*?"<>|\x00-\x1f]/g, " ")
        .replace(/\s+/g, " ")
        .replace(/^\.+/, "")
        .trim(),
    )
      .slice(0, 48)
      .join("") || "Untitled";
  const name = item.noteFile || stem + " -- " + item.id + ".md";
  if (/[\\/]/.test(name) || !name.endsWith(" -- " + item.id + ".md"))
    throw Error("Invalid note name");
  return { name, path: join(folder, name) };
}

export function readNote(item) {
  if (!item.noteFile) return item;
  const { path } = location(item);
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (!info) return { ...item, noteFile: undefined };
  if (!info.isFile()) throw Error("Invalid note file");
  return { ...item, notes: readFileSync(path, "utf8") };
}

export function writeNote(item) {
  const { name, path } = location(item);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const temp = join(folder, randomUUID() + ".tmp");
  try {
    writeFileSync(temp, item.notes, { flag: "wx", mode: 0o600 });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
  item.noteFile = name;
}

export function removeNote(item) {
  if (item.noteFile) {
    const { name, path } = location(item);
    const trash = join(folder, ".trash");
    mkdirSync(trash, { recursive: true, mode: 0o700 });
    if (existsSync(path)) renameSync(path, join(trash, name));
  }
  if (/^[a-z0-9-]+$/i.test(item.id || "")) {
    const attachmentDir = join(folder, "attachments", item.id);
    const info = lstatSync(attachmentDir, { throwIfNoEntry: false });
    if (info?.isDirectory()) {
      const trash = join(folder, ".trash");
      mkdirSync(trash, { recursive: true, mode: 0o700 });
      renameSync(attachmentDir, join(trash, "attachments-" + item.id));
    }
  }
}

function sanitizeAttachmentName(rawName = "") {
  const base = basename(String(rawName).replace(/\\/g, "/"))
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^\.+/, "")
    .trim();
  const ext = extname(base).slice(0, 16);
  const rawStem = ext ? base.slice(0, base.length - ext.length) : base;
  const stem =
    Array.from(rawStem)
      .slice(0, 64)
      .join("")
      .trim() || "attachment";
  return stem + ext;
}

export function saveNoteAttachment(noteId, rawFilename, buffer) {
  if (!/^[a-z0-9-]+$/i.test(String(noteId || ""))) {
    throw Error("Invalid note id");
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw Error("Empty attachment");
  }
  const dir = join(folder, "attachments", noteId);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const cleanName = sanitizeAttachmentName(rawFilename);
  const ext = extname(cleanName);
  const stem = ext ? cleanName.slice(0, cleanName.length - ext.length) : cleanName;

  let candidate = cleanName;
  let counter = 2;
  while (existsSync(join(dir, candidate))) {
    candidate = `${stem}-${counter}${ext}`;
    counter++;
  }

  const target = join(dir, candidate);
  writeFileSync(target, buffer, { flag: "wx", mode: 0o600 });
  const relativePath = posix.join("attachments", noteId, candidate);
  return {
    path: relativePath,
    filename: candidate,
    size: buffer.length,
    isImage: isImagePath(candidate),
  };
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function checkInsideNotes(candidatePath) {
  const info = lstatSync(candidatePath, { throwIfNoEntry: false });
  if (!info || !info.isFile()) return null;
  const folderReal = realpathSync(folder);
  const fileReal = realpathSync(candidatePath);
  if (!fileReal.startsWith(folderReal + sep)) return null;
  const ext = extname(fileReal).toLowerCase();
  return {
    fullPath: fileReal,
    filename: basename(fileReal),
    mimeType: MIME_TYPES[ext] || "application/octet-stream",
    isImage: isImagePath(fileReal),
    size: info.size,
  };
}

export function resolveNoteAsset(rawPath, noteId = "") {
  if (typeof rawPath !== "string" || !rawPath.trim()) return null;
  const stripped = safeDecode(rawPath.split(/[?#]/)[0].trim()).replace(
    /\\/g,
    "/",
  );
  const clean = stripped.replace(/^(\.\/)+/, "");
  if (!clean || clean.startsWith("/") || clean.includes("\0")) return null;
  const segments = clean.split("/").filter(Boolean);
  if (
    !segments.length ||
    segments.some(
      (s) =>
        s === "." ||
        s === ".." ||
        s.startsWith(".") ||
        s.toLowerCase().endsWith(".tmp"),
    )
  ) {
    return null;
  }

  const notesRoot = resolve(folder);
  if (!existsSync(notesRoot)) return null;

  const direct = resolve(notesRoot, ...segments);
  const directMatch = checkInsideNotes(direct);
  if (directMatch) return directMatch;

  // Support bare Obsidian-style embed names like ![[image.png]]
  if (segments.length === 1) {
    const file = segments[0];
    if (noteId && /^[a-z0-9-]+$/i.test(noteId)) {
      const scoped = resolve(notesRoot, "attachments", noteId, file);
      const scopedMatch = checkInsideNotes(scoped);
      if (scopedMatch) return scopedMatch;
    }
    const attachmentsDir = resolve(notesRoot, "attachments");
    if (existsSync(attachmentsDir)) {
      for (const entry of readdirSync(attachmentsDir, {
        withFileTypes: true,
      })) {
        if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
        const candidate = resolve(attachmentsDir, entry.name, file);
        const found = checkInsideNotes(candidate);
        if (found) return found;
      }
    }
  }
  return null;
}

export function listNoteAttachments(noteId) {
  if (!/^[a-z0-9-]+$/i.test(String(noteId || ""))) return [];
  const dir = join(folder, "attachments", noteId);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
    .map((entry) => {
      const rel = posix.join("attachments", noteId, entry.name);
      const info = lstatSync(join(dir, entry.name));
      return {
        path: rel,
        filename: entry.name,
        size: info.size,
        isImage: isImagePath(entry.name),
      };
    });
}
