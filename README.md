# Continuum

Open **Continuum.app** in this folder and drag it to the Dock to keep it there. Leave the bundle beside the project. It launches a native WebKit window and a Next.js server on 127.0.0.1 port 3147 using the Mac’s Node installation at `/opt/homebrew/bin/node`. The desktop app needs the production build and dependencies already in this directory. Closing the window leaves the scheduler running. Quit with ⌘Q to stop it. Startup errors appear in `.server.log`.

## First use

- New workspaces start empty. Select **New item** to get started. Home shows widgets as you add items to each section.
- **Settings → CourseLink calendar** accepts the private HTTPS or webcal subscription URL from CourseLink. Keep that URL private. Imported events appear in School deadlines and To-dos. The calendar importer uses DUE, then DTEND, then DTSTART, in that order. It handles individual VEVENT records, folded text, UTC times and local dates. It does not expand RRULE series or convert arbitrary TZID time zones. Check deadlines against CourseLink, especially recurring events. Disconnecting stops refreshes and keeps imported data.
- **Settings → Appearance → Theme** changes the palette for this browser or desktop app. Choose System to follow the device appearance, or Default for the original black, white and Tea Green palette.
- **Customize** controls subtab order within each group, visibility and widgets. Drag a widget from its dotted handle and resize from the lower right. Save a filtered list to make a sidebar shortcut. Press **?** for shortcuts.
- **AI assistant** shows a configuration for an MCP client with stdio support. The local server exposes list_items, create_item, update_item and refresh_daily_plan. No model is bundled. Use a local model client to keep data on this Mac. A remote client may send tool results to its provider. The subscription URL is excluded from tool responses.
- The scheduler checks for due bets each minute and refreshes the feed at minute 0 and 30. Launch checks for stale data. It generates the current day’s practice only. Regular repeating to-dos advance when completed. Local jobs do not require an AI client.

## Local development

Use Node 24 on Apple Silicon. Run `npm ci --legacy-peer-deps` if dependencies are absent. Run `npm run build`, then `npm test` to include the production route test. Rebuild the native wrapper with `bash scripts/desktop.sh`. The production server can also run with `npm start`. Quit the desktop app before development with `npm run dev` and rebuild before opening it again.

SQLite lives in `.data/continuum.sqlite`. Quit the app and MCP clients before copying the entire .data folder for backup. The database contains the subscription URL in plaintext. Keep this folder private.

Module names and stages live in lib/model.mjs. Register their icons, colors and default order in app/page.tsx. Shared mutations are in lib/store.mjs. New integrations can follow lib/calendar.mjs and register scheduled work in scripts/start.mjs. The in-process scheduler supports numeric fields, wildcards, comma lists and wildcard steps.
