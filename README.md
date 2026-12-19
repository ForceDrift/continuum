<p align="center">
  <img src="public/icon192.png" width="84" alt="">
</p>

<h1 align="center">Continuum</h1>

<p align="center">
  A local-first desktop app for planning your week and keeping notes on your work.
</p>

<a name="download"></a>
<p align="center">
  <a href="https://github.com/ForceDrift/continuum/releases/latest/download/Continuum-Mac-arm64.dmg"><img src="docs/download-mac.svg" width="280" alt="Download for macOS (Apple silicon, DMG)"></a>
  &nbsp;
  <a href="https://github.com/ForceDrift/continuum/releases/latest/download/Continuum-Setup.exe"><img src="docs/download-windows.svg" width="280" alt="Download for Windows (x64, EXE)"></a>
</p>

<p align="center">
  <a href="#installation">Installation</a> ·
  <a href="https://github.com/ForceDrift/continuum/releases/latest">Release notes</a> ·
  <a href="#build-from-source">Build from source</a>
</p>

![Three angled Continuum dashboards in Default, Gruvbox Light, and Everforest Dark](docs/dashboard.png)

Continuum brings tasks, assignments, and recurring habits into one weekly checklist. Choose which widgets appear on your dashboard, or press <kbd>&#92;</kbd> to open the to-do stack and see your week by day.

Open a project, research topic, or talk to write notes in Markdown. Your notes are saved as files on your computer, so you can also edit them in your favorite text editor.

University of Guelph students can [connect CourseLink](docs/courselink.md) to import deadlines. Windows supports private calendar subscriptions. Brightside sign-in, WebAdvisor lab matching and sync while the app is closed are available on macOS.

## Installation

Both downloads include Node.js. No separate runtime or Git installation is required.

| Platform | Install | Workspace folder |
| --- | --- | --- |
| macOS 13.5+ on Apple silicon | Open the DMG, drag **Continuum** to **Applications**, then launch it there. | `~/Library/Application Support/Continuum/.data` |
| Windows x64 | Run **Continuum-Setup.exe**, then open **Continuum** from the Start menu. | `%APPDATA%\Continuum\.data` |

The Mac app is ad hoc signed and hasn't been notarized by Apple. The Windows installer is unsigned. Your system may warn you or block the first launch.

To back up your workspace, quit Continuum and copy the entire `.data` folder. If you previously ran Continuum from source, quit it and copy the project's `.data` folder to the location above before opening the installed app for the first time.

## Customize tabs

![The Trail walks tab and its editor, split diagonally across Gruvbox Light, Everforest Dark, and Default.](docs/customize-tabs.png)

Use **+** beside **Workspace** to add a tab. Open **Customize tabs** with the sliders beside it to create groups, move or rename tabs, and choose which tabs and Home widgets to show. Select a name to edit its icon, accent and defaults.

Choose a **Task list** for checklists, a **Pipeline** for cards you can drag between stages, a **Notebook** for linked Markdown files, a **Recurring tracker** for daily or weekly habits, or a **Schedule** for timed events. Dated entries appear in the to-do stack. Default fields apply to new entries.

Renaming or moving a tab keeps its files and saved views. A tab with items or saved views can be hidden. Only empty custom tabs can be removed or change type.

## AI assistant

![Three side-by-side Continuum assistant chats show suggested prompts, an answer linked to research notes, and a task created from a conversation about a lab report.](docs/assistant-banner.png)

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

The installer is `dist/Continuum-Setup.exe`.

### Package for macOS

On an Apple silicon Mac with Xcode Command Line Tools and Node.js 24 installed, run

```sh
npm ci --legacy-peer-deps
npm run package:mac
```

The disk image is `dist/Continuum-Mac-arm64.dmg`.

### GitHub releases

The **Windows installer** and **Mac disk image** workflows build and launch each app on its target platform. Run either workflow manually for a build artifact. Publishing a GitHub release runs both workflows and attaches the downloads after their checks pass.
