const { app, BrowserWindow, dialog, shell } = require("electron");
const { fork } = require("node:child_process");
const { join } = require("node:path");

const origin = "http://127.0.0.1:3147";
let window, server;
let quitting = false;

function failed() {
  if (quitting) return;
  quitting = true;
  dialog.showErrorBox(
    "Continuum",
    "The local server stopped. Close any other app using port 3147 and reopen Continuum.",
  );
  app.quit();
}

async function start() {
  window = new BrowserWindow({
    width: 1350,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "Continuum",
    autoHideMenuBar: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  const web = window.webContents;
  web.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  web.on("will-navigate", (event, url) => {
    if (new URL(url).origin === origin) return;
    event.preventDefault();
    if (url.startsWith("https://")) void shell.openExternal(url);
  });

  const cwd = app.getAppPath();
  server = fork(join(cwd, "scripts/start.mjs"), [], {
    cwd,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      CONTINUUM_DATA: join(app.getPath("userData"), ".data"),
    },
  });
  server.once("error", failed);
  server.once("exit", failed);
  const timeout = setTimeout(failed, 30000);
  server.on("message", (message) => {
    if (message !== "continuum-ready" || quitting) return;
    clearTimeout(timeout);
    window.loadURL(origin).catch(failed);
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on("before-quit", () => {
    quitting = true;
    server?.kill();
  });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(start).catch(failed);
}
