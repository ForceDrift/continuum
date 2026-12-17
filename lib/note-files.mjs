import {
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  lstatSync,
  rmSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { hasNotebook } from "./model.mjs";

const folder = join(process.env.CONTINUUM_DATA || ".data", "notes");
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
  if (!item.noteFile) return;
  const { name, path } = location(item);
  const trash = join(folder, ".trash");
  mkdirSync(trash, { recursive: true, mode: 0o700 });
  renameSync(path, join(trash, name));
}
