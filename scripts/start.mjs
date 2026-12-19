import next from "next";
import { createServer } from "node:http";
import { schedule } from "../lib/cron.mjs";
import { tick, runJobs } from "../lib/store.mjs";
process.env.NEXT_TELEMETRY_DISABLED = "1";
const hostname = "127.0.0.1",
  port = 3147;
// The desktop launcher owns its server, including when the window crashes.
if (process.send) process.once("disconnect", () => process.exit());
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
  process.send?.("continuum-ready");
  schedule([
    { cron: "* * * * *", run: tick },
    // The first import after 6 AM also reviews outlines and the timetable.
    { cron: "*/5 * * * *", run: () => runJobs("scheduled") },
  ]);
});
