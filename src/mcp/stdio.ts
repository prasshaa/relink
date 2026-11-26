import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createStore } from "../domain/store.js";
import { persistAudit } from "../node/audit-file.js";
import { invokeTool } from "../tools/invoke.js";
import { TOOL_NAMES, toolDescriptions, toolSchemas } from "../tools/schema.js";

const store = createStore({ onAudit: persistAudit });
const server = new McpServer({ name: "relink", version: "3.1.0" });

for (const name of TOOL_NAMES) {
  server.registerTool(
    name,
    { description: toolDescriptions[name], inputSchema: toolSchemas[name].shape },
    async (args: Record<string, unknown>) => {
      const result = await invokeTool(store, name, args);
      return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
}

await server.connect(new StdioServerTransport());
