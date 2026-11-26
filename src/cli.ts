import { TOOL_NAMES } from "./tools/schema.js";

const [subcommand] = process.argv.slice(2);

if (!subcommand || subcommand === "help" || subcommand === "--help") {
  console.log(`Relink v3.1 concept prototype. Simulated data. Not a Google product.

npm run demo     web console on http://127.0.0.1:43123
npm test         unit tests
npm run eval     synthetic eval cases
npm run mcp      stdio MCP server

Tools: ${TOOL_NAMES.join(", ")}`);
  process.exit(0);
}

if (subcommand === "reset") {
  console.log("The sample is loaded from src/data/mock.json on each server start. Restart npm run demo to restore it.");
  process.exit(0);
}

console.error(`Unknown command "${subcommand}". Run npm run ask -- help is retired. Use npm run demo.`);
process.exit(1);
