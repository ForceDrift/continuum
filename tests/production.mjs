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
  async (t) => {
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
      const conflictRes = await call("save", {
        id: item.id,
        notes: "Stale",
        previousNotes: note,
      });
      assert.equal(conflictRes.status, 409);
      assert.equal((await conflictRes.json()).currentNotes, "External edit");

      const { GET: assetGet, POST: assetPost } = createRequire(import.meta.url)(
        "../.next/server/app/api/note-assets/route.js",
      ).routeModule.userland;
      const form = new FormData();
      form.append("noteId", item.id);
      form.append("file", new File([new Uint8Array([137, 80, 78, 71])], "plot.png", { type: "image/png" }));
      assert.equal(
        (
          await assetPost(
            new Request("http://" + host + "/api/note-assets", {
              method: "POST",
              headers: { host, origin: "https://example.com" },
              body: form,
            }),
          )
        ).status,
        403,
      );
      const uploadRes = await assetPost(
        new Request("http://" + host + "/api/note-assets", {
          method: "POST",
          headers: { host, origin: "http://" + host },
          body: form,
        }),
      );
      assert.equal(uploadRes.status, 200);
      const uploaded = await uploadRes.json();
      assert.match(uploaded.markdown, /^!\[plot\.png\]\(attachments\//);
      const fetchAsset = await assetGet(
        new Request(
          "http://" +
            host +
            "/api/note-assets?path=" +
            encodeURIComponent(uploaded.path) +
            "&noteId=" +
            encodeURIComponent(item.id),
          { headers: { host } },
        ),
      );
      assert.equal(fetchAsset.status, 200);
      assert.equal(fetchAsset.headers.get("content-type"), "image/png");
      assert.equal(
        (
          await assetGet(
            new Request(
              "http://" + host + "/api/note-assets?path=../continuum.sqlite",
              { headers: { host } },
            ),
          )
        ).status,
        404,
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
      const provider = t.mock.method(globalThis, "fetch", async (_, options) => {
        assert.equal(options.headers.Authorization, "Bearer private-example");
        return Response.json(
          { error: { message: "Invalid API key private-example" } },
          { status: 401 },
        );
      });
      const failedTest = await call("testAgent", {
        provider: "OpenAI",
        model: "test",
        key: "",
      });
      assert.equal(failedTest.status, 401);
      assert.deepEqual(await failedTest.json(), {
        error: "Invalid API key. Replace it in Settings.",
      });
      provider.mock.restore();
      await call("removeAgent");
      const missing = await call("assistant", {
        requestId: crypto.randomUUID(),
        message: "What's due today?",
      });
      assert.equal(missing.status, 400);
      assert.match((await missing.json()).error, /Settings/);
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
      t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(options.headers.Authorization, "Bearer mock-local-token");
        const path = new URL(url);
        assert.equal(path.origin, "http://127.0.0.1:8765");
        return Response.json(
          {
            "/api/status": { authenticated: true },
            "/api/courses": { courses: [{ course_id: 27, name: "CIS*1300" }] },
            "/api/deadline_digest": {
              deadlines: [{ item_id: "one", due_at: "2031-03-02T18:00:00Z" }],
            },
            "/api/items": {
              items: [
                {
                  course_id: 27,
                  item_id: "one",
                  title: "Programming assignment",
                },
              ],
            },
          }[path.pathname],
        );
      });
      let result = await (await call("connect")).json();
      for (let n = 0; n < 100 && result.syncing; n++) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        result = await (await call("read")).json();
      }
      assert.equal(result.sync.count, 1, JSON.stringify(result.sync));
      assert.equal(result.items.find((i) => i.brightSource).dueTime, "13:00");
      assert.equal(result.courseSchedule.enabled, true);
      const { POST: coursePost } = createRequire(import.meta.url)(
        "../.next/server/app/api/courselink/route.js",
      ).routeModule.userland;

      const request = (action, origin = "http://" + host) =>
        coursePost(
          new Request("http://" + host + "/api/courselink", {
            method: "POST",
            headers: { host, origin, "content-type": "application/json" },
            body: JSON.stringify({ action }),
          }),
        );
      assert.equal((await request("read", "https://example.org")).status, 403);
      assert.equal((await request("agent")).status, 400);
      const local = await (await request("poll")).json();
      assert.equal(local.connected, true);
      assert.equal(local.events.length, 1);
      assert.equal(local.events[0].title, "Programming assignment");
      assert(!JSON.stringify(local).includes("mock-local-token"));
      assert(!("items" in local || "agent" in local || "prefs" in local));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
