import { TabError } from "../../lib/tab-settings.mjs";
import { assist } from "../../lib/assistant.mjs";
import { AgentError, testAgent } from "../../lib/course-agent.mjs";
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
    if (action === "assistant") return Response.json(await assist(data));
    if (action === "testAgent") {
      await testAgent(data);
      return Response.json({ ok: true });
    }
    if (action === "background") {
      try {
        change(action, data);
      } catch {
        return Response.json(
          {
            error:
              "Could not update the macOS background schedule. Check Login Items in System Settings.",
          },
          { status: 400 },
        );
      }
    }
    // The local Next server stays alive. Poll the SQLite job status through read.
    else if (["connect", "login", "run", "poll", "pages"].includes(action)) {
      void runJobs(action).catch(() => console.error("CourseLink job failed"));
    } else if (action !== "read") {
      change(action, data);
      if (action === "feed" && data.url) await runJobs();
      if (action === "agent" && snapshot().bright)
        void runJobs().catch(() => console.error("CourseLink job failed"));
    }
    const state = snapshot();
    return Response.json({ ...state, ...academicSnapshot(state.items) });
  } catch (error) {
    if (error instanceof TabError)
      return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof AgentError)
      return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof Error && error.message === "Note changed") {
      return Response.json(
        {
          error:
            "This file changed elsewhere. Review the disk version, keep your draft, or download a copy.",
          currentNotes: (error as Error & { currentNotes?: string })
            .currentNotes,
        },
        { status: 409 },
      );
    }
    return Response.json(
      { error: "Check the supplied fields and try again." },
      { status: 400 },
    );
  }
}
