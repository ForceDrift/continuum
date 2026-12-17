<p align="center">
  <img src="public/icon192.png" width="84" alt="">
</p>

<h1 align="center">Continuum</h1>

<p align="center">
  A personal dashboard for tasks, projects, habits, and deadlines.<br>
  Stored locally on your Mac. Optional <a href="docs/courselink.md">CourseLink sync</a>.
</p>

![Continuum dashboard showing today’s tasks, a daily writing habit, projects, and upcoming deadlines](docs/dashboard.png)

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
