---
plan: 02-02
status: complete
---

## What was done

### Task 1: Add `wikiRead`, `wikiWrite`, `wikiUpdate` methods to tool-service.js
- Updated wiki.js import to include `readWikiFile`, `writeWikiFile`, `updateWikiFile`
- Added `wikiRead` method — multi-vault wiki read with vault metadata decoration (no UI events)
- Added `wikiWrite` method — creates wiki file, emits `vault_changed` event for real-time UI sync
- Added `wikiUpdate` method — updates wiki file with optimistic locking support, emits `vault_changed`
- Added all three methods to the return object of `createMcpToolService` in alphabetical order

### Task 2: Register `wiki_read`, `wiki_write`, `wiki_update` tool schemas in index.js
- Added `wiki_read` tool definition with `LOCAL_READ_ONLY_TOOL_ANNOTATIONS`, `required: ['path']`
- Added `wiki_write` tool definition with `LOCAL_CREATE_TOOL_ANNOTATIONS`, `required: ['path', 'content']`, frontmatter as `type: 'object'`
- Added `wiki_update` tool definition with `LOCAL_UPDATE_TOOL_ANNOTATIONS`, `required: ['path', 'content']`, expectedMtime as `type: 'number'`
- Added `handleWikiRead`, `handleWikiWrite`, `handleWikiUpdate` handler functions
- Added all three to `TOOL_HANDLERS` map
- Bumped server version from `0.3.0` to `0.4.0`

### Task 3: Add integration tests for wikiRead, wikiWrite, wikiUpdate
- Added 7 new integration tests inside `createMcpToolService` describe block:
  1. `wikiRead` returns content, frontmatter, wikilinks, and metadata
  2. `wikiRead` requires vaultPath for ambiguous paths
  3. `wikiWrite` creates file with frontmatter and emits vault_changed
  4. `wikiWrite` refuses to overwrite existing file
  5. `wikiUpdate` updates file and emits vault_changed
  6. `wikiUpdate` rejects stale expectedMtime without writing
  7. `wikiUpdate` with frontmatter writes YAML block

## Files changed
- `mcp-server/tool-service.js` — added wikiRead, wikiWrite, wikiUpdate methods + updated wiki.js import
- `mcp-server/index.js` — registered 3 tool schemas, 3 handlers, 3 TOOL_HANDLERS entries, version bump
- `mcp-server/tool-service.test.js` — added 7 new integration tests

## Verification
- `npm test` in `mcp-server/` passes: 87 tests, 0 failures
- `wikiWrite` and `wikiUpdate` both call `emitUiAction('vault_changed', { path: targetPath })` — verified in code and tests
- `wikiRead` does NOT emit any UI action (read-only) — verified
- All 7 new tests verify expected behavior including vault_changed emission
- Server version is `0.4.0`
- Zero new npm dependencies added
