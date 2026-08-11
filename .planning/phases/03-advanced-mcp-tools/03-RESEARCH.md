# Phase 3: Advanced MCP Tools — Research

**Gathered:** 2026-08-11
**Status:** Complete

## Executive Summary
Phase 03 completes the full MCP tool surface by shipping four advanced tools:
1. `wiki_link` (TOOL-06): Query the wikilink graph (backlinks, outlinks, orphan pages, broken links).
2. `wiki_frontmatter_get` (TOOL-07): Read structured JSON frontmatter fields.
3. `wiki_frontmatter_set` (TOOL-08): Surgically update a single frontmatter field without altering markdown body.
4. `wiki_frontmatter_append` (TOOL-09): Append values to list fields (e.g. tags) without rewriting full frontmatter.

All tools build on existing primitives in `mcp-server/wiki.js` and `mcp-server/vault.js`. Write operations enforce optimistic locking (`expectedMtime`) and emit `vault_changed` for UI synchronization.

## Detailed Research Areas

### 1. Phase 1-2 Artifacts & Existing Primitives
- **`mcp-server/wiki.js`**: Exports `listWikiFiles`, `searchWikiFiles`, `extractWikilinks`, `readWikiFile`, `writeWikiFile`, `updateWikiFile`.
- **`mcp-server/vault.js`**: Exports `findMarkdownFiles`, `resolveVaultNotePath`, `getNote`, `updateNote`, `assertNoteMatchesExpectedMtime`, `parseMarkdownNote`.
- **`mcp-server/tool-service.js`**: Multi-vault resolution, `withVaultMetadata`, `emitUiAction`.

### 2. Wikilink Graph Building (TOOL-06)

#### Path Resolution Strategy
Wikilink targets can take multiple forms:
- Exact path with extension: `[[concepts/topic.md]]`
- Relative path without extension: `[[concepts/topic]]`
- Short title/filename: `[[topic]]`
- Heading anchor: `[[topic#Section 1]]` — strip `#...`
- Display pipe: `[[topic|Display Name]]` — already handled by `extractWikilinks`

**Resolution Algorithm (`resolveWikilinkTarget`)**:
1. Strip heading anchor (`#...`): `target.split('#')[0].trim()`
2. Append `.md` if missing
3. Check 1: Exact relative path from vault root → `knownFiles` Set
4. Check 2: Relative to source file folder → `path.join(path.dirname(sourceFile), targetWithExt)`
5. Check 3: Basename lookup → `fileByBasename` Map
6. No match → broken link

#### Graph Construction
1. Enumerate all vault markdown files via `findMarkdownFiles(vaultPath)`
2. Build lookup maps: `knownFiles` (Set) and `fileByBasename` (Map)
3. Read each file, extract links via `extractWikilinks(raw)`
4. Build `outlinksMap` and `backlinksMap`
5. Orphans: files with 0 incoming links
6. Broken links: items with `resolvedPath === null`

Performance: In-memory scanning for 5,000-note vault takes ~20–50ms.

### 3. Frontmatter CRUD Operations (TOOL-07, TOOL-08, TOOL-09)

#### `wiki_frontmatter_get` (TOOL-07)
- Parse with `parseMarkdownNote(raw)`, return `parsed.data` as JSON.
- Optional `key` parameter returns specific field.

#### `wiki_frontmatter_set` (TOOL-08)
1. Read raw content, parse with `parseMarkdownNote`
2. Set `parsed.data[key] = value` (or delete if `value === null`)
3. Re-serialize with `matter.stringify(parsed.content, parsed.data)`
4. Write via `updateNote` with `expectedMtime`
5. Emit `vault_changed`

#### `wiki_frontmatter_append` (TOOL-09)
1. Parse frontmatter as above
2. Coerce field: `undefined` → `[value]`, scalar → `[current, value]`, array → `push(value)`
3. Deduplicate if `unique: true` (default)
4. Re-serialize and update with `expectedMtime`
5. Emit `vault_changed`

## Risks & Gotchas
1. **Target Ambiguity**: Resolution order (exact → relative → basename) prevents false broken links
2. **Anchor Stripping**: Must strip `#...` before file resolution
3. **YAML Formatting**: `matter.stringify` handles re-serialization consistently
4. **List Coercion**: Auto-converting scalar to array on append prevents errors

## RESEARCH COMPLETE
