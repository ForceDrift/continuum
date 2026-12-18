import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { hash } from "./course-agent.mjs";

const root = process.cwd();
const data = resolve(process.env.CONTINUUM_DATA || ".data");
const label = "local.continuum.courselink." + hash(data).slice(0, 12);
const folder = join(homedir(), "Library", "LaunchAgents");
const file = join(folder, label + ".plist");
const xml = (value) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function backgroundEnabled() {
  return process.platform === "darwin" && existsSync(file);
}
export function backgroundJob() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>WorkingDirectory</key><string>${xml(root)}</string>
<key>ProgramArguments</key><array>
<string>${xml(process.execPath)}</string>
<string>${xml(join(root, "scripts/course-sync.mjs"))}</string>
</array>
<key>EnvironmentVariables</key><dict>
<key>CONTINUUM_DATA</key><string>${xml(data)}</string>
</dict>
<key>RunAtLoad</key><true/>
<key>StartInterval</key><integer>300</integer>
<key>StartCalendarInterval</key><dict>
<key>Hour</key><integer>6</integer><key>Minute</key><integer>0</integer>
</dict></dict></plist>`;
}
export function setBackground(enabled) {
  if (process.platform !== "darwin" || typeof enabled !== "boolean")
    throw Error("macOS required");
  if (enabled === backgroundEnabled()) return;
  const domain = "gui/" + process.getuid();
  const launch = (...args) =>
    execFileSync("/bin/launchctl", args, { stdio: "ignore", timeout: 10000 });
  if (enabled) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(file, backgroundJob(), { flag: "wx", mode: 0o600 });
    try {
      launch("bootstrap", domain, file);
    } catch (error) {
      unlinkSync(file);
      throw error;
    }
  } else {
    if (!readFileSync(file, "utf8").includes("<string>" + label + "</string>"))
      throw Error("Unexpected job file");
    try {
      launch("bootout", domain + "/" + label);
    } catch (error) {
      let loaded = true;
      try {
        launch("print", domain + "/" + label);
      } catch {
        loaded = false;
      }
      if (loaded) throw error;
    }
    unlinkSync(file);
  }
}
