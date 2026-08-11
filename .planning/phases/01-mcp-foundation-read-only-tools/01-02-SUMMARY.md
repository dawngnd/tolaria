---
plan: 01-02
status: complete
---

## What was done

**Task 1: Add tool service methods**
- Imported `listWikiFiles` and `searchWikiFiles` from `./wiki.js` into `tool-service.js`
- Added `wikiList(args)` method that iterates `activeVaultPaths()`, calls `listWikiFiles` for each vault, maps results with `withVaultMetadata`, and applies a total limit (default 50)
- Added `wikiSearch(args)` method following the same multi-vault aggregation pattern with default limit 10
- Both methods exported in the factory return object

**Task 2: Register tools in MCP index**
- Added `wiki_list` tool definition to TOOLS array with `LOCAL_READ_ONLY_TOOL_ANNOTATIONS` and inputSchema properties: `pathPrefix`, `limit`, `offset`, `filterField`, `filterValue`
- Added `wiki_search` tool definition with `query` (required), `pathPrefix`, `limit`
- Added `handleWikiList` and `handleWikiSearch` handler functions that format results as `{ content: [{ type: 'text', text: JSON.stringify(results, null, 2) }] }`
- Registered both handlers in `TOOL_HANDLERS` map

**Task 3: Enable test integration**
- Updated `package.json` test script from `node --test test.js tool-service.test.js` to `node --test test.js tool-service.test.js wiki.test.js`

**Additional fix:** Added `.agents/` to `eslint.config.js` globalIgnores to resolve pre-existing eslint failures from generated `.cjs` bundles in `.agents/gsd-core/`.

## Files changed

- `mcp-server/tool-service.js` — added wiki.js import and wikiList/wikiSearch methods
- `mcp-server/index.js` — registered wiki_list and wiki_search tool definitions and handlers
- `mcp-server/package.json` — added wiki.test.js to test script
- `eslint.config.js` — added .agents/ to global ignores

## Verification

- All 65 tests pass (13 suites, 0 failures) including wiki.test.js
- `npm test` in `mcp-server/` runs all tests including wiki tests
- `wiki_list` and `wiki_search` exist in TOOLS array with proper schemas
- Handlers exist in TOOL_HANDLERS map
- `createMcpToolService` returns object containing `wikiList` and `wikiSearch`
