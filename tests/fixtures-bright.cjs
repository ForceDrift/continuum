// Stand in for Brightside setup and monitor startup. The test mocks HTTP.
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const state = process.env.BRIGHTSIDE_STATE_DIR;
if (
  process.argv[2] === "setup" &&
  process.argv.includes("--all-current-courses")
) {
  mkdirSync(state, { recursive: true });
  writeFileSync(join(state, "config.json"), JSON.stringify({ port: 8765 }));
  writeFileSync(join(state, "server-token"), "mock-local-token");
} else if (process.argv[2] !== "start") process.exit(1);
