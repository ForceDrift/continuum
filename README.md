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
