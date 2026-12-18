<p align="center">
  <img src="public/icon192.png" width="84" alt="">
</p>

<h1 align="center">Continuum</h1>

<p align="center">
  A local-first Mac app for planning your week and keeping notes on your work.
</p>

![Three angled Continuum dashboards in Default, Gruvbox Light, and Everforest Dark](docs/dashboard.png)

Continuum brings tasks, assignments, and recurring habits into one weekly checklist. Choose which widgets appear on your dashboard, or press <kbd>&#92;</kbd> to open the to-do stack and see your week by day.

Open a project, research topic, or talk to write notes in Markdown. Your notes are saved as files on your Mac, so you can also edit them in your favorite text editor.

University of Guelph students can [connect CourseLink](docs/courselink.md) to import deadlines and match in-person labs to their WebAdvisor timetable.

## Customize tabs

Use **+** beside **Workspace** to add a tab. Open **Customize tabs** with the sliders beside it to create groups, move or rename tabs, and choose which tabs and Home widgets to show. Select a name to edit its icon, accent and defaults.

Choose a **Task list** for checklists, a **Pipeline** for cards you can drag between stages, a **Notebook** for linked Markdown files, a **Recurring tracker** for daily or weekly habits, or a **Schedule** for timed events. Dated entries appear in the to-do stack. Default fields apply to new entries.

Renaming or moving a tab keeps its files and saved views. A tab with items or saved views can be hidden. Only empty custom tabs can be removed or change type.

## AI assistant

In **Settings → Course agent & AI assistant**, choose a provider, enter a model ID that supports JSON responses and paste your API key. **Test connection** sends a short test without saving the key. **Save agent** shares the configuration with course outline analysis. The key stays in a private, unencrypted file under `.data/private` on your Mac.

Open **AI assistant** to ask “What’s due this week?” or “Add a task to read the paper on Friday.” Select **Context** to limit lookups to one section. **Ask & create** can save entries directly. Choose **Ask only** for read-only chat. Select a linked entry to review or edit it.

Your provider receives the message, up to six recent exchanges and relevant workspace details, including note excerpts when needed. A lookup can make two provider requests. API charges may apply. Chat history lasts until you reload the page. Saved entries remain in your workspace.

## Install on macOS

Requires Apple silicon, Xcode Command Line Tools, and Node.js 24 at `/opt/homebrew/bin/node`.

```sh
git clone https://github.com/ForceDrift/continuum.git
cd continuum
npm ci --legacy-peer-deps
npm run build
bash scripts/desktop.sh
open Continuum.app
```

Keep `Continuum.app` in the project folder. Drag it to the Dock for quick access.
