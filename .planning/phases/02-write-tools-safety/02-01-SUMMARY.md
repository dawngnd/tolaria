---
plan: 02-01
status: complete
---

## What was done

### Task 1: Add `extractWikilinks` helper and `readWikiFile` function
- Added `extractWikilinks(content)` — pure function using `/\[\[([^\|\]\n]+)(?:\|[^\]\n]+)?\]\]/g` regex, returns unique trimmed wikilink targets
- Added `readWikiFile(vaultPath, notePath)` — reads wiki file via `resolveVaultNotePath` for path security, returns `{ path, content, frontmatter, wikilinks, size, mtime }`

### Task 2: Add `writeWikiFile` function with overwrite guard + frontmatter serialization
- Added `import matter from 'gray-matter'` and `createNote as createVaultNote` to vault.js import
- Added `writeWikiFile(vaultPath, notePath, content, frontmatter)` — delegates to `createVaultNote` which uses `'wx'` flag for overwrite prevention (EEXIST)
- Frontmatter serialization via `matter.stringify()` when frontmatter is provided and non-empty

### Task 3: Add `updateWikiFile` function with optimistic locking
- Added `updateNote as updateVaultNote` to vault.js import
- Added `updateWikiFile(vaultPath, notePath, content, { expectedMtime, frontmatter })` — delegates to `updateVaultNote` for atomic write (temp+rename) and optimistic lock (`assertNoteMatchesExpectedMtime`)
- Returns `{ path, mtime }` for chaining

### Task 4: Add unit tests
- 15 new tests across 4 describe blocks:
  - `extractWikilinks`: 3 tests (unique targets, empty, whitespace trimming)
  - `readWikiFile`: 3 tests (happy path, path traversal rejection, ENOENT)
  - `writeWikiFile`: 4 tests (with frontmatter, without frontmatter, overwrite rejection, invalid extension)
  - `updateWikiFile`: 5 tests (happy path, correct mtime, stale mtime rejection, ENOENT, frontmatter round-trip)
- All 24 tests pass (9 existing + 15 new)

## Files changed

- `mcp-server/wiki.js` — Extended with `extractWikilinks`, `readWikiFile`, `writeWikiFile`, `updateWikiFile`
- `mcp-server/wiki.test.js` — Extended with 15 new tests covering all new functions

## Verification

- `node --test wiki.test.js` — 24 tests pass, 0 fail
- `wiki.js` exports exactly: `listWikiFiles`, `searchWikiFiles`, `readWikiFile`, `writeWikiFile`, `updateWikiFile`, `extractWikilinks`
- `readWikiFile` returns `wikilinks` array ✓
- `writeWikiFile` fails on existing file (EEXIST) ✓
- `updateWikiFile` with stale mtime fails without writing ✓
- Pre-commit hooks (lint + tests + typecheck) pass on all commits ✓
- Zero new npm dependencies added ✓
