import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  rmSync,
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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
      const path = join(dir, "notes", item.noteFile);
      const note = "## Research\n\n- [ ] Review results\n";
      assert.equal(
        (await call("save", { id: item.id, notes: note, previousNotes: "" }))
          .status,
        200,
      );
      assert.equal(readFileSync(path, "utf8"), note);
      writeFileSync(path, "External edit");
      assert.equal(
        (
          await call("save", {
            id: item.id,
            notes: "Stale",
            previousNotes: note,
          })
        ).status,
        409,
      );
      assert.equal(readFileSync(path, "utf8"), "External edit");
      assert.equal(
        (await (await call("read")).json()).items.find((i) => i.id === item.id)
          .notes,
        "External edit",
      );
      const courseState = await (
        await call("save", {
          kind: "school",
          title: "Essay proposal",
          tag: "HIST*2000",
          weight: "10%",
          rubric: "Thesis and citations",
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
      const configured = await (
        await call("agent", {
          provider: "OpenAI",
          model: "test",
          key: "private-example",
        })
      ).json();
      assert.equal(configured.agent.provider, "OpenAI");
      assert(!JSON.stringify(configured).includes("private-example"));
      await call("removeAgent");
      const bin = join(dir, "brightside/venv/bin");
      mkdirSync(bin, { recursive: true });
      writeFileSync(
        join(bin, "brightside"),
        '#!/bin/sh\nexec "' +
          process.execPath +
          '" "' +
          resolve("tests/fixtures-bright.cjs") +
          '" "$@"\n',
        { mode: 0o700 },
      );
      let result = await (await call("connect")).json();
      for (let n = 0; n < 100 && result.syncing; n++) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        result = await (await call("read")).json();
      }
      assert.equal(result.sync.count, 1, JSON.stringify(result.sync));
      assert.equal(result.items.find((i) => i.brightSource).dueTime, "13:00");
      assert.equal(result.courseSchedule.enabled, true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
