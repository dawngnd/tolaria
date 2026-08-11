# Phase 01: MCP Foundation & Read-Only Tools — Research

**Researched:** 2026-08-11
**Phase requirement IDs:** TOOL-04, TOOL-05, INFRA-01

---

## 1. MCP Tool Registration Pattern

### What Exists

**Tool definitions** live in `mcp-server/index.js` as an array `TOOLS`. Each tool is an object with:
- `name` (string, snake_case)
- `description` (string, LLM-facing)
- `annotations` (read-only/writable hints for MCP clients)
- `inputSchema` (JSON Schema with `type: 'object'`, `properties`, `required`)

**Tool handlers** are in a `Map` called `TOOL_HANDLERS`. Each maps a tool name to an async handler function.

**Handler pattern**: Each handler calls a method on `toolService` (from `tool-service.js`), formats the result into MCP response format `{ content: [{ type: 'text', text: ... }] }`.

**Tool annotations**: Two presets exist:
- `LOCAL_READ_ONLY_TOOL_ANNOTATIONS`: `readOnlyHint: true, destructiveHint: false, idempotentHint: true`
- `LOCAL_CREATE_TOOL_ANNOTATIONS`: `readOnlyHint: false, destructiveHint: false, idempotentHint: false`

### How to Extend

1. Add tool definition objects to `TOOLS` array with `LOCAL_READ_ONLY_TOOL_ANNOTATIONS`
2. Write handler functions (`handleWikiList`, `handleWikiSearch`)
3. Add entries to `TOOL_HANDLERS` map
4. Add corresponding methods (`wikiList`, `wikiSearch`) to `tool-service.js` factory return object
5. Implement logic in new `wiki.js` module (per D-01 decision)

---

## 2. Tool Service Factory Pattern

### What Exists (`tool-service.js`)

`createMcpToolService({ resolveVaultPaths, emitUiAction })` is a factory that returns an object of methods. Key injection points:
- `resolveVaultPaths()` — returns array of active vault paths
- `emitUiAction(action, payload)` — broadcasts UI events

**Key internal helpers** available to new methods:
- `activeVaultPaths()` — returns vault paths array
- `requestedVaultPath(args)` — validates `args.vaultPath` is active, returns it or null
- `resolveUiPath(args)` — resolves relative note paths against vault root
- `withVaultMetadata(note, vaultPath)` — adds `vaultPath` and `vaultLabel` to results

**Existing `searchNotes` method pattern**:
```javascript
async function searchNotes(args = {}) {
  const requestedLimit = Number.isFinite(args.limit) && args.limit > 0 ? args.limit : 10
  const results = []
  for (const vaultPath of activeVaultPaths()) {
    const vaultResults = await searchVaultNotes(vaultPath, args.query, requestedLimit)
    results.push(...vaultResults.map(result => withVaultMetadata(result, vaultPath)))
    if (results.length >= requestedLimit) break
  }
  return results.slice(0, requestedLimit)
}
```

**Pattern for new wiki methods**: Follow same structure — iterate vaults, delegate to `wiki.js` functions, add vault metadata.

---

## 3. Vault Operations (`vault.js`) — Reusable Functions

### `findMarkdownFiles(dir)`
- Recursively finds all `.md` files under a directory
- Returns `Promise<string[]>` of absolute paths
- Skips directories starting with `.` (hidden dirs)
- **Foundation for `wiki_list`** — returns all files, wiki.js needs to add frontmatter parsing and filtering

### `searchNotes(vaultPath, query, limit)`
- Iterates ALL files from `findMarkdownFiles(vaultPath)`
- Case-insensitive substring match on title AND content
- Early termination when `results.length >= limit`
- Returns `[{path, title, snippet}]`

### `extractSnippet(content, query)`
- Strips frontmatter from content
- Finds query position (case-insensitive)
- Returns ~120 chars: 40 before match + query + 80 after match
- Adds `...` prefix/suffix when truncated

### `parseMarkdownNote(raw)` — NOT EXPORTED
- Parses frontmatter using `gray-matter` (npm)
- Has fallback parser for malformed YAML (hashtag-style tags)
- Returns `{ data: {}, content: string }`
- **Needs to be exported** for wiki.js to reuse

### `getNote(vaultPath, notePath)`
- Resolves and validates path via `resolveVaultNotePath`
- Returns `{ path, frontmatter, content, mtimeMs }`

### `resolveVaultNotePath(vaultPath, notePath)`
- Uses `realpath()` to resolve symlinks
- Checks `path.relative(vaultRoot, noteRealPath)` doesn't start with `..`
- Returns `{ vaultRoot, noteRealPath, relativePath }`
- Throws `'Note path must stay inside the active vault'`

### `resolveInside(root, target)`
- Used by `findMarkdownFiles` for path validation
- Returns resolved path or `null` if outside root

---

## 4. Path Security Model

**Primary protection**: `resolveVaultNotePath(vaultPath, notePath)`:
1. Resolves `vaultPath` with `realpath()` to get canonical `vaultRoot`
2. Resolves requested note path via `resolveRequestedNotePath`
3. Resolves note's real path with `realpath()` (follows symlinks)
4. Checks via `isVaultRelativePath(relativePath)`

**`isVaultRelativePath(relativePath)`**:
```javascript
return !relativePath.startsWith('..') && !path.isAbsolute(relativePath)
```

**For wiki tools**: Both `wiki_list` and `wiki_search` receive a path prefix filter. This prefix MUST be validated using `resolveInside(vaultRoot, folderPath)`.

**Existing test coverage**: Extensive tests for path traversal in `test.js` using `assertRejectsOutsideVault` and `assertWriteRejectsOutsideVault` helpers.

---

## 5. Test Infrastructure

### Framework
- **Node.js built-in test runner**: `node:test` (`describe`, `it`, `before`, `after`)
- **Assertions**: `node:assert/strict`
- **Run command**: `node --test test.js tool-service.test.js`

### Patterns

**Test fixtures**: Temp directories with `mkdtemp`, seeded with `writeFile`. Cleaned up in `afterEach`/`after`.

**Service mocking** (tool-service.test.js):
```javascript
function makeService({ emittedActions = [] } = {}) {
  return createMcpToolService({
    resolveVaultPaths: () => [firstVault, secondVault],
    emitUiAction: (action, payload) => {
      emittedActions.push({ action, payload })
    },
  })
}
```

**MCP integration tests**: `test.js` uses `@modelcontextprotocol/sdk` client via `StdioClientTransport`.

### For wiki.test.js
- Must be added to `package.json` test script
- Follow same fixture creation pattern
- Test path traversal for all operations

---

## 6. File Watcher / UI Events

**Read-only operations do NOT emit events** — `readNote`, `searchNotes`, `vaultContext` all skip `emitUiAction`.

**For Phase 1**: `wiki_list` and `wiki_search` are read-only → NO events needed. Eliminates file watcher storm risk.

---

## 7. Key Risks & Gotchas

1. **`parseMarkdownNote` is not exported** from `vault.js`. Need to export it or use `gray-matter` directly in `wiki.js`. Recommendation: Export it — pure function, no side effects.

2. **Performance of `wiki_list`**: Must read and parse every `.md` file for frontmatter. For large wikis (5000 files), pagination mitigates (D-11: default limit 50).

3. **`findMarkdownFiles` returns absolute paths**: Need `path.relative(vaultPath, filePath)` conversion for API response.

4. **stdout hygiene**: All wiki.js code must use `console.error()` only, never `console.log()`. MCP server uses stdio for JSON-RPC — any stdout corrupts the stream.

5. **Frontmatter filtering**: No existing function does field filtering. Must build from scratch in `wiki.js`.

6. **Path prefix filter security**: `pathPrefix` parameter must be validated against vault root to prevent traversal.

7. **`searchNotes` already searches frontmatter implicitly**: Content string includes raw frontmatter text. D-04 is satisfied by existing behavior.

8. **Context snippets enhancement needed** (D-05): Existing `extractSnippet` returns ~120 chars single-line. D-05 asks for 2-3 lines around match.

9. **Zero new dependencies** confirmed. All implementation uses existing `gray-matter`, `node:fs`, `node:path`.

10. **`wiki.test.js` must be added to test script** in `package.json`.

---

## 8. Implementation Blueprint

### Files to Create
- `mcp-server/wiki.js` — wiki logic module (D-01)
- `mcp-server/wiki.test.js` — wiki tests (D-03)

### Files to Modify
- `mcp-server/vault.js` — export `parseMarkdownNote` (currently internal)
- `mcp-server/tool-service.js` — add `wikiList()` and `wikiSearch()` methods
- `mcp-server/index.js` — add 2 tool definitions + 2 handlers
- `mcp-server/package.json` — add `wiki.test.js` to test script

### No Rust Changes Needed
All tools live in JS MCP server. No changes to `mcp.rs`, `runtime.rs`, or `subprocess.rs`.

### Integration Points
- `wiki.js` imports from `vault.js`: `findMarkdownFiles`, `searchNotes`, `parseMarkdownNote` (needs export)
- `tool-service.js` imports from `wiki.js`: wiki functions
- `index.js` wires new tools following existing handler pattern

---

## RESEARCH COMPLETE
