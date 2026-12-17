// Synthetic stdio peer used by the built API test. Never contacts a school.
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const {
  StdioServerTransport,
} = require("@modelcontextprotocol/sdk/server/stdio.js");
const { z } = require("zod");
if (process.argv[2] === "setup")
  process.exit(process.argv.includes("--all-current-courses") ? 0 : 1);
if (process.argv[2] !== "stdio") process.exit(1);
const server = new McpServer({ name: "fixture", version: "1" });
for (const [name, value] of Object.entries({
  brightside_status: { authenticated: true },
  list_courses: { courses: [{ course_id: 27, name: "CIS*1300" }] },
  deadline_digest: {
    deadlines: [{ item_id: "one", due_at: "2031-03-02T18:00:00Z" }],
  },
  list_items: {
    items: [{ course_id: 27, item_id: "one", title: "Programming assignment" }],
  },
})) {
  server.registerTool(
    name,
    { inputSchema: name === "list_items" ? { compact: z.boolean() } : {} },
    () => ({ content: [{ type: "text", text: JSON.stringify(value) }] }),
  );
}
server.connect(new StdioServerTransport());
