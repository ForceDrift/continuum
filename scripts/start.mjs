import next from "next";
import { createServer } from "node:http";
import { schedule } from "../lib/cron.mjs";
import { tick, runJobs } from "../lib/store.mjs";
process.env.NEXT_TELEMETRY_DISABLED = "1";
const hostname = "127.0.0.1",
  port = 3147;
const app = next({ dev: false, hostname, port });
await app.prepare();
const handle = app.getRequestHandler();
createServer((req, res) => {
  if (req.headers.host !== hostname + ":" + port) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (req.url === "/health") {
    res.end("continuum-ready");
    return;
  }
  return handle(req, res);
}).listen(port, hostname, () => {
  schedule([
    { cron: "* * * * *", run: tick },
    // SQLite limits imports to one per 6 AM window and permits transient retries.
    { cron: "*/30 * * * *", run: () => runJobs("daily") },
  ]);
});
