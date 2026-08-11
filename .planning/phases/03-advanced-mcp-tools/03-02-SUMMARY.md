---
plan: 03-02
status: complete
---

## What was done

### Task 1: Add tool-service methods for new wiki tools ✅
- Updated `tool-service.js` imports to include `buildWikiLinkGraph`, `getWikiFrontmatter`, `setWikiFrontmatter`, `appendWikiFrontmatter` from `./wiki.js`
- Added `wikiLink()` method — multi-vault wikilink graph query with mode/target support
- Added `wikiFrontmatterGet()` method — multi-vault frontmatter read with optional key filtering
- Added `wikiFrontmatterSet()` method — frontmatter field update with `vault_changed` emission and key validation
- Added `wikiFrontmatterAppend()` method — frontmatter list append with `vault_changed` emission and key/value validation
- All four methods added to the `createMcpToolService` return object

### Task 2: Register MCP tool definitions in index.js ✅
- Added `wiki_link` tool definition with `LOCAL_READ_ONLY_TOOL_ANNOTATIONS` (mode/target params, no required fields)
- Added `wiki_frontmatter_get` tool definition with `LOCAL_READ_ONLY_TOOL_ANNOTATIONS` (requires `path`)
- Added `wiki_frontmatter_set` tool definition with `LOCAL_UPDATE_TOOL_ANNOTATIONS` (requires `path`, `key`)
- Added `wiki_frontmatter_append` tool definition with `LOCAL_UPDATE_TOOL_ANNOTATIONS` (requires `path`, `key`, `value`)
- Added handler functions: `handleWikiLink`, `handleWikiFrontmatterGet`, `handleWikiFrontmatterSet`, `handleWikiFrontmatterAppend`
- Added all four to the `TOOL_HANDLERS` Map
- Server version bumped to `0.5.0`

### Task 3: Integration tests via tool-service ✅
- Added `createMcpToolService` import to `wiki.test.js`
- Added `tool-service integration: wikiLink` describe block (4 tests):
  - Returns backlinks for a target page
  - Finds broken links pointing to nonexistent pages
  - Returns orphan pages with zero inbound links
  - Includes vaultPath and vaultLabel metadata from `withVaultMetadata`
- Added `tool-service integration: wikiFrontmatter` describe block (8 tests):
  - `wikiFrontmatterGet` returns full frontmatter with vault metadata
  - `wikiFrontmatterGet` returns single key value
  - `wikiFrontmatterSet` updates field, returns mtime/vaultPath, emits `vault_changed`
  - `wikiFrontmatterSet` rejects missing key
  - `wikiFrontmatterSet` rejects empty/whitespace key
  - `wikiFrontmatterAppend` adds to list and emits `vault_changed`
  - `wikiFrontmatterAppend` rejects missing value (undefined)
  - `wikiFrontmatterAppend` rejects null value
- Used dedicated `integration-note.md` fixture to avoid filesystem races with concurrent unit test suites

## Files changed

- `mcp-server/tool-service.js` — 4 new methods + updated imports + return object (Task 1)
- `mcp-server/index.js` — 4 tool definitions + 4 handlers + 4 Map entries + version bump (Task 2)
- `mcp-server/wiki.test.js` — 12 new integration tests across 2 describe blocks (Task 3)

## Verification

- All 123 tests pass (`npm test` in mcp-server/): 60 wiki tests + 63 existing tests
- 12 new integration tests cover all 4 tool-service methods end-to-end
- `vault_changed` events verified via captured `emittedActions` for set and append
- Validation rejects missing/empty `key` for set, missing/null `value` for append
- `wikiFrontmatterGet` returns `vaultPath` and `vaultLabel` via `withVaultMetadata`
