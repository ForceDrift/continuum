import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
test(
  "built Next.js route persists changes and rejects foreign origins",
  { skip: !existsSync(".next/server/app/api/route.js") },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "continuum-api-"));
    process.env.CONTINUUM_DATA = dir;
    try {
      const { POST } = createRequire(import.meta.url)(
        "../.next/server/app/api/route.js",
      ).routeModule.userland;
      const host = "127.0.0.1:3147";
      const call = (action, data = {}, origin = "http://" + host) =>
        POST(
          new Request("http://" + host + "/api", {
            method: "POST",
            headers: { host, origin, "content-type": "application/json" },
            body: JSON.stringify({ action, data }),
          }),
        );
      assert.equal((await call("read", {}, "https://example.com")).status, 403);
      const value = await (
        await call("save", { kind: "research", title: "Example route title" })
      ).json();
      const item = value.items.find((i) => i.title === "Example route title");
      assert.ok(item.id);
      await call("syllabus", {
        course: "HIST*2000",
        text: "Essay proposal 10%\nRubric: Thesis and citations",
      });
      const courseState = await (
        await call("save", {
          kind: "school",
          title: "Essay proposal",
          tag: "HIST*2000",
        })
      ).json();
      const assignment = courseState.items.find((i) => i.kind === "school");
      assert.equal(courseState.details[assignment.id].weight, "10%");
      assert.match(courseState.details[assignment.id].rubric, /Thesis/);
      await call("prefs", { small: true });
      const state = await (await call("read")).json();
      assert.ok(state.prefs.small);
      assert.ok(state.items.find((i) => i.id === item.id));
      assert.ok(existsSync(join(dir, "continuum.sqlite")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
