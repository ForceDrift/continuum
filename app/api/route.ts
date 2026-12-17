import {
  academicSnapshot,
  change,
  snapshot,
  runJobs,
} from "../../lib/store.mjs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (
    host !== "127.0.0.1:3147" ||
    request.headers.get("origin") !== "http://" + host ||
    request.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403 });
  try {
    const { action, data } = await request.json();
    if (!["read", "run"].includes(action)) change(action, data);
    if (["run", "feed"].includes(action)) await runJobs();
    const state = snapshot();
    return Response.json({ ...state, ...academicSnapshot(state.items) });
  } catch {
    return Response.json(
      { error: "Check the item or CourseLink subscription URL and try again." },
      { status: 400 },
    );
  }
}
