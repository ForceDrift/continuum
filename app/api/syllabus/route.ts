import { execFile } from "node:child_process";
import { existsSync } from "node:fs";

export async function POST(request: Request) {
  const host = "127.0.0.1:3147";
  if (
    request.headers.get("host") !== host ||
    request.headers.get("origin") !== "http://" + host ||
    request.headers.get("content-type") !== "application/pdf"
  )
    return new Response(null, { status: 403 });
  const limit = 10 * 1024 * 1024;
  if (Number(request.headers.get("content-length")) > limit)
    return new Response(null, { status: 413 });
  const pdf = Buffer.from(await request.arrayBuffer());
  if (pdf.length > limit || !pdf.subarray(0, 5).equals(Buffer.from("%PDF-")))
    return new Response(null, { status: 400 });
  const binary = [
    "/opt/homebrew/bin/pdftotext",
    "/usr/local/bin/pdftotext",
    "/usr/bin/pdftotext",
  ].find((path) => existsSync(path));
  if (!binary) return new Response(null, { status: 503 });
  return new Promise<Response>((resolve) => {
    const proc = execFile(
      binary,
      ["-layout", "-", "-"],
      { encoding: "utf8", timeout: 10000, maxBuffer: 2000000 },
      (err, text) => {
        resolve(
          err || !text.trim()
            ? new Response(null, { status: 422 })
            : Response.json({ text: text.trim() }),
        );
      },
    );
    proc.stdin?.on("error", () => {}).end(pdf);
  });
}
