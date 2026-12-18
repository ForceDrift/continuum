# AI and notes issue drafts

Target repository is ForceDrift/continuum. Published as issues #8 (dashboard assistant, including provider configuration) and #9 (Markdown notes). Issue #7 was merged into #8 and closed.

## AI assistant that understands the dashboard, summarizes work, and creates entries

Give the AI Assistant access to relevant workspace data and let it create entries from natural language, using the user's own provider and API key configured in Settings.

“Summarize what I have due this week” should use actual assignments, dates, and completion states. “Add a research idea about reinforcement learning and a task to read this paper on Friday” should create the corresponding entries.

### Dashboard assistant

- [ ] Use current dashboard data and relevant notes, including academics, tasks, Asymmetric Bets, projects, research, ideas, and talks.
- [ ] Provide daily and weekly summaries, upcoming deadlines, and progress summaries grounded in saved data.
- [ ] Link answers to the entries they reference.
- [ ] Create entries in the appropriate section from user input, preserving supplied titles, dates, notes, and other fields.
- [ ] Ask a focused follow-up when a required detail is ambiguous. Avoid inventing dates or course details.
- [ ] Show what was created with a link to open or edit it and refresh the dashboard immediately.
- [ ] Prevent duplicate entries when an action is retried and clearly report failed actions.

### Provider and API key settings

- [ ] Let users choose a supported provider and model, save their API key, and test the connection.
- [ ] Reuse the existing provider configuration where appropriate and indicate which features use it.
- [ ] Allow replacing and removing the key and display a masked connection status.
- [ ] Keep credentials on the backend and exclude them from browser responses, logs, exports, and version control.
- [ ] Route dashboard summaries, assistant conversations, and entry creation through the configured provider.
- [ ] Provide clear feedback for missing or invalid credentials, unavailable models, rate limits, and exhausted credits.
- [ ] Send only relevant workspace context and keep deterministic dashboard operations independent of AI calls.

## Obsidian-style Markdown notes across research and other notebook tabs

Build on the existing Markdown files and notebook cards so projects, research, ideas, and talks can hold substantial, connected notes.

- [ ] Open notebook entries in a focused Markdown editor with editing and reading views.
- [ ] Make opening a note a smooth transition from the notebook card into the focused editor, including the overlay and editor content.
- [ ] Use Vim bindings inside the note editor: Normal/Insert/Visual modes, common motions and operators, search, and ex commands.
- [ ] Support headings, nested lists, task lists, tables, quotes, fenced code with syntax highlighting, images, and mathematical notation.
- [ ] Add wiki-style links between notes, link suggestions, and backlinks.
- [ ] Support pasted or attached images and local attachments with working relative links.
- [ ] Provide search across note titles and contents.
- [ ] Autosave and visibly show save status. Preserve content during navigation, external file edits, and save conflicts.
- [ ] Keep notes as portable Markdown files compatible with external editors, including Obsidian.
- [ ] Match the selected theme and retain the minimal workspace design.

## Generalizable user-defined tabs and tab types

Allow any user to create, customize, and organize custom tabs and subtabs across `X` tab types (such as tasks/checklists, notebooks, staged workflows, recurring habits, or schedules) without editing source code.

- [ ] Replace hardcoded module/tab maps (`modules`, `groups`, `stages`, `icons`, `shades`, `firstItems`, `layout`) with a schema-driven tab registry persisted in workspace preferences/storage.
- [ ] Let users add new top-level groups or subtabs under existing groups from the sidebar or Customize Tabs dialog, choosing a name, parent group, icon, accent shade, and tab type.
- [ ] Support configurable tab types (e.g., task list, staged pipeline/kanban, notebook, recurring tracker) with customizable stages and default fields per type.
- [ ] Ensure custom tabs work seamlessly with Home dashboard widgets, To-do stack, search, saved views, and Markdown note storage.
- [ ] Keep built-in default tabs and existing saved items backward-compatible when migrating or extending tab definitions.
