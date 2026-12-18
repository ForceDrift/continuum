import { readFileSync } from "node:fs";
import { hasNotebook } from "../../../lib/model.mjs";
import {
  listNoteAttachments,
  resolveNoteAsset,
  saveNoteAttachment,
} from "../../../lib/note-files.mjs";
import { snapshot } from "../../../lib/store.mjs";

export const dynamic = "force-dynamic";

const MAX_BYTES = 25 * 1024 * 1024;
const SAFE_INLINE_IMAGES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp",
  "image/x-icon",
]);

function validHost(request: Request) {
  return request.headers.get("host") === "127.0.0.1:3147";
}

export async function GET(request: Request) {
  if (!validHost(request)) return new Response(null, { status: 403 });
  const url = new URL(request.url);
  if (url.searchParams.get("list") === "1") {
    const noteId = url.searchParams.get("noteId") || "";
    return Response.json({ attachments: listNoteAttachments(noteId) });
  }
  const path = url.searchParams.get("path") || "";
  const noteId = url.searchParams.get("noteId") || "";
  const download = url.searchParams.get("download") === "1";

  const asset = resolveNoteAsset(path, noteId);
  if (!asset) return new Response("Not found", { status: 404 });

  const body = readFileSync(asset.fullPath);
  const headers = new Headers({
    "Content-Type": asset.mimeType,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=60",
  });

  if (asset.mimeType === "image/svg+xml") {
    headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  }

  if (download || (!SAFE_INLINE_IMAGES.has(asset.mimeType) && asset.mimeType !== "image/svg+xml")) {
    const safeName = asset.filename.replace(/["\\\r\n]/g, "_");
    headers.set(
      "Content-Disposition",
      `attachment; filename="${safeName}"`,
    );
    headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  }

  return new Response(body, { status: 200, headers });
}

export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (
    host !== "127.0.0.1:3147" ||
    request.headers.get("origin") !== "http://" + host
  ) {
    return new Response(null, { status: 403 });
  }

  try {
    const form = await request.formData();
    const noteId = String(form.get("noteId") || "");
    const file = form.get("file");

    if (!(file instanceof File) || !noteId) {
      return Response.json(
        { error: "Select a file to attach." },
        { status: 400 },
      );
    }

    const item = snapshot().items.find(
      (entry: { id: string; kind: string }) =>
        entry.id === noteId && hasNotebook(entry.kind),
    );
    if (!item) {
      return Response.json({ error: "Note not found." }, { status: 404 });
    }

    if (file.size <= 0 || file.size > MAX_BYTES) {
      return Response.json(
        { error: "Attachments must be between 1 byte and 25 MB." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = saveNoteAttachment(
      noteId,
      file.name || "attachment",
      buffer,
    );
    const label = saved.filename.replace(/[[\]]/g, "");
    const markdown = saved.isImage
      ? `![${label}](${saved.path})`
      : `[${label}](${saved.path})`;

    return Response.json({ ...saved, markdown });
  } catch {
    return Response.json(
      { error: "Could not save attachment." },
      { status: 400 },
    );
  }
}
