# Phase 2: Write Tools & Safety — Research

**Gathered:** 2026-08-11
**Status:** Complete

## Executive Summary
Phase 02 ships three core MCP tools: `wiki_read` (TOOL-01), `wiki_write` (TOOL-02), and `wiki_update` (TOOL-03), providing optimistic locking (INFRA-03) and real-time UI sync (INFRA-02).

All underlying file system primitives (`getNote`, `createNote`, `updateNote`, `assertNoteMatchesExpectedMtime`) already exist in `mcp-server/vault.js`, and event broadcasting (`emitUiAction('vault_changed', ...)`) exists in `mcp-server/tool-service.js`. Phase 02 requires establishing `readWikiFile`, `writeWikiFile`, and `updateWikiFile` in `mcp-server/wiki.js`, adding outgoing wikilink extraction, handling frontmatter round-trips via `gray-matter`, exposing the tools in `tool-service.js` and `index.js`, and adding unit & service tests.

## Detailed Research Areas

### 1. Phase 1 Artifacts & MCP Integration Points
- **`mcp-server/wiki.js`**: Logic module. Currently exports `listWikiFiles` and `searchWikiFiles`. Will be extended with `readWikiFile`, `writeWikiFile`, and `updateWikiFile`.
- **`mcp-server/tool-service.js`**: Factory `createMcpToolService({ resolveVaultPaths, emitUiAction })`. Will add `wikiRead`, `wikiWrite`, `wikiUpdate` methods that handle multi-vault path resolution, decorate results with `withVaultMetadata`, and call `emitUiAction('vault_changed', ...)`.
- **`mcp-server/index.js`**: MCP stdio entry point. Will register `wiki_read`, `wiki_write`, and `wiki_update` schemas in `TOOLS` array and handler mappings in `TOOL_HANDLERS`.

### 2. Real-Time UI Sync (`vault_changed`)
- **Event Flow**: `emitUiAction('vault_changed', { path: targetPath })` → `index.js:broadcastUiAction` → WebSocket message to `ws-bridge.js` → React frontend `useAiActivity.ts` receives `message.action === 'vault_changed'` → calls `onVaultChanged(path)`.
- **Requirement**: `wiki_write` and `wiki_update` MUST call `emitUiAction('vault_changed', { path: targetPath })` on success.

### 3. File Write Patterns & Overwrite Guard
- **`createNote` in `vault.js`**: Uses `resolveNewVaultNotePath` for path traversal check + parent dir creation. Uses `writeNewUtf8File` with `'wx'` flag (throws `EEXIST` if file exists).
- **`wiki_write`** will use this pattern to refuse overwriting existing files.

### 4. Atomic Writes & Optimistic Locking (`expectedMtime`)
- **`updateNote` in `vault.js`**: Uses `writeExistingUtf8File` (writes to temp file with `'wx'` flag, then renames atomically). Uses `assertNoteMatchesExpectedMtime(noteRealPath, expectedMtime)` which compares `stat.mtimeMs === expectedMtime`. Mismatch throws conflict error. Safety: conflict check occurs BEFORE write.

### 5. Outgoing Wikilink Parsing
- **Format**: `[[target]]` and `[[target|display text]]`
- **Regex**: `/\[\[([^\|\]\n]+)(?:\|[^\]\n]+)?\]\]/g`
- **Output**: Unique target strings trimmed of whitespace.

### 6. Frontmatter Handling & Round-Trip
- **Parsing**: `parseMarkdownNote(raw)` uses `gray-matter`.
- **Serialization**: `matter.stringify(content, frontmatterObj)` for round-trip.
- **Rule**: If `frontmatter` param provided, use `matter.stringify`. If omitted, write `content` as-is.

### 7. Path Traversal & Security
- **Guards**: `resolveVaultNotePath` and `resolveNewVaultNotePath` in `vault.js`.
- **File extension**: New notes must end in `.md`.

## Tool API Specifications

### `wiki_read` (TOOL-01)
- **Input**: `{ path: string }`
- **Annotations**: `LOCAL_READ_ONLY_TOOL_ANNOTATIONS`
- **Output**: `{ path, content, frontmatter, wikilinks, size, mtime }`

### `wiki_write` (TOOL-02)
- **Input**: `{ path: string, content: string, frontmatter?: object }`
- **Annotations**: Write tool annotations
- **Behavior**: Refuses overwrite (EEXIST). Emits `vault_changed`.
- **Output**: `{ path, mtime, size }`

### `wiki_update` (TOOL-03)
- **Input**: `{ path: string, content: string, expectedMtime?: number, frontmatter?: object }`
- **Annotations**: Write tool annotations
- **Behavior**: Fails ENOENT if missing. Conflict error on stale mtime. Atomic swap. Emits `vault_changed`.
- **Output**: `{ path, mtime }`

## Risks & Gotchas
1. **Stale Write Window**: User editing in Tolaria UI updates `stat.mtimeMs`. `expectedMtime` prevents silent overwrites.
2. **File Overwrite via `wiki_write`**: Must test that `wiki_write` fails on existing path.
3. **Temp File Cleanup**: `writeExistingUtf8File` already handles temp cleanup on failure.

## RESEARCH COMPLETE
