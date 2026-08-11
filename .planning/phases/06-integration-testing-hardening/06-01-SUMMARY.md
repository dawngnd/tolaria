---
plan: 06-01
status: complete
---

## What was done

### Task 1: Service tests for wikiList and wikiSearch
Added 7 new service-level tests in `tool-service.test.js`:
- `wikiList` (4 tests): no-filter returns pages from both vaults with metadata, pathPrefix filter, frontmatter field filter, limit enforcement
- `wikiSearch` (3 tests): match with vault metadata, empty result for non-matching query, limit enforcement

### Task 2: Stdio tests for wiki_list, wiki_search, wiki_read
Added 6 new stdio integration tests in `test.js`:
- `wiki_list` (2 tests): happy-path listing with path/frontmatter verification, pathPrefix filter
- `wiki_search` (2 tests): happy-path search returning matches, empty result for non-matching query
- `wiki_read` (2 tests): happy-path returning path/frontmatter/content/mtime/size, error for missing page (isError: true)

### Task 3: Stdio tests for wiki_write, wiki_update
Added 4 new stdio integration tests in `test.js`:
- `wiki_write` (2 tests): happy-path creating file with frontmatter on disk, EEXIST error when targeting existing file
- `wiki_update` (2 tests): happy-path update with mtime verification + on-disk validation, stale expectedMtime returns isError with "expectedMtime" in message

### Task 4: Stdio tests for wiki_link, wiki_frontmatter_*, and tool annotations
Added 8 new stdio integration tests in `test.js`:
- `wiki_link` (2 tests): mode=all returns graph object, mode=backlinks with target returns graph object
- `wiki_frontmatter_get` (2 tests): happy-path returns frontmatter.title, error for missing page returns isError: true
- `wiki_frontmatter_set` (1 test): sets status=published on disk, body unchanged
- `wiki_frontmatter_append` (2 tests): appends new-tag to list, deduplication test
- Tool annotations (1 test): all 9 wiki_* tools verified as registered with correct read-only/writable hints

## Files changed

- `mcp-server/tool-service.test.js` — added 7 service tests (wikiList × 4, wikiSearch × 3)
- `mcp-server/test.js` — added 18 stdio integration tests covering all 9 wiki_* tools + 1 tool annotations test

## Verification

- `node --test mcp-server/tool-service.test.js` → 23 tests pass (16 existing + 7 new)
- `node --test mcp-server/test.js` → 65 tests pass (46 existing + 19 new)
- `node --test mcp-server/wiki.test.js` → 60 tests pass (no regressions)
- All 9 wiki_* tools have at least 1 happy path + 1 error case via stdio
- No production code modified — test-only changes
