<p align="center">
  <img src="public/icon192.png" width="84" alt="">
</p>

<h1 align="center">Continuum</h1>

<p align="center">
  A local-first desktop app for planning your week and keeping notes on your work.
</p>

## Download

**[Download Continuum for Windows (x64) ↓](https://github.com/ForceDrift/continuum/releases/latest/download/Continuum-Setup.exe)** · [Release notes](https://github.com/ForceDrift/continuum/releases/latest)

Run `Continuum-Setup.exe`, then open **Continuum** from the Start menu. The installer includes Node.js. Windows may show an unknown publisher warning because the installer is unsigned.

Continuum keeps your Windows workspace in `%APPDATA%\Continuum\.data`. To back it up, quit Continuum and copy that folder, including `notes` and `continuum.sqlite`.

**macOS** — Follow the [Mac build instructions](#build-on-macos).

![Three angled Continuum dashboards in Default, Gruvbox Light, and Everforest Dark](docs/dashboard.png)

Continuum brings tasks, assignments, and recurring habits into one weekly checklist. Choose which widgets appear on your dashboard, or press <kbd>&#92;</kbd> to open the to-do stack and see your week by day.

Open a project, research topic, or talk to write notes in Markdown. Your notes are saved as files on your computer, so you can also edit them in your favorite text editor.

University of Guelph students can [connect CourseLink](docs/courselink.md) to import deadlines. Windows supports private calendar subscriptions. Brightside sign-in, WebAdvisor lab matching and sync while the app is closed are available on macOS.

## Customize tabs

Use **+** beside **Workspace** to add a tab. Open **Customize tabs** with the sliders beside it to create groups, move or rename tabs, and choose which tabs and Home widgets to show. Select a name to edit its icon, accent and defaults.

Choose a **Task list** for checklists, a **Pipeline** for cards you can drag between stages, a **Notebook** for linked Markdown files, a **Recurring tracker** for daily or weekly habits, or a **Schedule** for timed events. Dated entries appear in the to-do stack. Default fields apply to new entries.

Renaming or moving a tab keeps its files and saved views. A tab with items or saved views can be hidden. Only empty custom tabs can be removed or change type.

## AI assistant

In **Settings → Course agent & AI assistant**, choose a provider, enter a model ID that supports JSON responses and paste your API key. **Test connection** sends a short test without saving the key. **Save agent** shares the configuration with course outline analysis. The key stays in a private, unencrypted file under `.data/private` on your computer.

Open **AI assistant** to ask “What’s due this week?” or “Add a task to read the paper on Friday.” Select **Context** to limit lookups to one section. **Ask & create** can save entries directly. Choose **Ask only** for read-only chat. Select a linked entry to review or edit it.

Your provider receives the message, up to six recent exchanges and relevant workspace details, including note excerpts when needed. A lookup can make two provider requests. API charges may apply. Chat history lasts until you reload the page. Saved entries remain in your workspace.

## Build from source

[Download the source ZIP](https://github.com/ForceDrift/continuum/archive/refs/heads/main.zip), extract it and open a terminal in the folder containing `package.json`.

### Package for Windows

With Node.js 24 installed, run

```sh
npm ci --legacy-peer-deps
npm run package:win
```

The shareable installer is `dist/Continuum-Setup.exe`. Local builds are unsigned by default. The **Windows installer** workflow also builds and tests the app on Windows. Run it manually for a build artifact, or publish a GitHub release to attach the installer to that release.

### Build on macOS

Requires Apple silicon, Xcode Command Line Tools, and Node.js 24 at `/opt/homebrew/bin/node`.

```sh
npm ci --legacy-peer-deps
npm run build
bash scripts/desktop.sh
open Continuum.app
```

Keep `Continuum.app` in the project folder. Drag it to the Dock for quick access.
