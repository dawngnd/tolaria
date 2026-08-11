---
wave: 2
depends_on: [01-PLAN-A.md]
files_modified: [mcp-server/tool-service.js, mcp-server/index.js, mcp-server/package.json]
autonomous: true
requirements: [TOOL-04, TOOL-05]
---
<objective>
Wire the `wiki.js` module into the MCP server by registering the `wiki_list` and `wiki_search` tools and exposing them via the tool service factory.
</objective>

<task id="1">
<title>Add tool service methods</title>
<read_first>
- mcp-server/tool-service.js
- mcp-server/wiki.js
</read_first>
<action>
Modify `mcp-server/tool-service.js`. Import `listWikiFiles` and `searchWikiFiles` from `./wiki.js`.
Add `wikiList(args)` and `wikiSearch(args)` to the object returned by `createMcpToolService`. In both functions, iterate over `activeVaultPaths()`, call the respective `wiki.js` function, and map the results with `withVaultMetadata(result, vaultPath)`. Apply total `limit` boundaries across the combined results.
</action>
<acceptance_criteria>
- `createMcpToolService` returns an object containing `wikiList` and `wikiSearch` functions.
</acceptance_criteria>
</task>

<task id="2">
<title>Register tools in MCP index</title>
<read_first>
- mcp-server/index.js
</read_first>
<action>
Modify `mcp-server/index.js`.
Add two objects to the `TOOLS` array: `name: 'wiki_list'` and `name: 'wiki_search'`. Set their schemas to match the expected arguments (`pathPrefix`, `limit`, etc.). Use `LOCAL_READ_ONLY_TOOL_ANNOTATIONS` for both.
Add handlers to `TOOL_HANDLERS`: map `'wiki_list'` to a function calling `toolService.wikiList(args)`, map `'wiki_search'` to a function calling `toolService.wikiSearch(args)`. Format both responses as `{ content: [{ type: 'text', text: JSON.stringify(results) }] }`.
</action>
<acceptance_criteria>
- `wiki_list` and `wiki_search` exist in `TOOLS` array.
- Handlers exist in `TOOL_HANDLERS` map.
</acceptance_criteria>
</task>

<task id="3">
<title>Enable test integration</title>
<read_first>
- mcp-server/package.json
</read_first>
<action>
Modify `mcp-server/package.json`. Update the `test` script in the `scripts` block to include `wiki.test.js`. For example, change `"test": "node --test test.js tool-service.test.js"` to `"test": "node --test test.js tool-service.test.js wiki.test.js"`.
</action>
<acceptance_criteria>
- `npm test` inside `mcp-server/` runs `wiki.test.js` in addition to existing tests.
</acceptance_criteria>
</task>

<verify>
Verify by starting the MCP server or running the test suite (`npm test` in `mcp-server/`) and ensuring no errors occur and that all MCP tools correctly register.
</verify>

<must_haves>
<truths>
- `wiki_list` and `wiki_search` tools are successfully advertised to any MCP client.
- Tool responses maintain stdout hygiene and do not emit UI actions for read-only events.
</truths>
</must_haves>

## Artifacts this phase produces
- `wikiList` and `wikiSearch` methods in `tool-service.js` — aggregates vault results
- `wiki_list` tool definition in `index.js` — MCP schema for listing pages
- `wiki_search` tool definition in `index.js` — MCP schema for searching pages
- Updated `test` script in `package.json` — ensures CI runs wiki tests
