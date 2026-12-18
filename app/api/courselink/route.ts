import { courseSnapshot, runJobs } from "../../../lib/store.mjs";

export const dynamic = "force-dynamic";

// Only accept explicit local JSON clients. No CORS or arbitrary monitor requests.
export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (
    host !== "127.0.0.1:3147" ||
    request.headers.get("origin") !== "http://" + host ||
    request.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null);
  if (body?.action === "poll") await runJobs("poll");
  else if (body?.action !== "read") return new Response(null, { status: 400 });
  return Response.json(courseSnapshot(), {
    headers: { "Cache-Control": "no-store" },
  });
}
