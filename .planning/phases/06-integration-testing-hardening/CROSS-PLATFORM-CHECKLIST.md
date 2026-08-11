# Cross-Platform Validation Checklist

**Phase:** 06 — Integration Testing & Hardening
**Purpose:** Validate that the wiki ingestion pipeline produces equivalent results across different LLM agent platforms.

## Automated Validation (stdio integration tests)

All 9 MCP tools are validated through automated stdio JSON-RPC integration tests in `mcp-server/test.js`. These tests exercise the MCP server process directly and are platform-independent — any MCP client can use the same JSON-RPC protocol.

| Tool | Happy Path | Error Case | Tested In |
|------|-----------|------------|-----------|
| wiki_list | ✅ | — | test.js |
| wiki_search | ✅ | ✅ (no match) | test.js |
| wiki_read | ✅ | ✅ (ENOENT) | test.js |
| wiki_write | ✅ | ✅ (EEXIST) | test.js |
| wiki_update | ✅ | ✅ (stale mtime) | test.js |
| wiki_link | ✅ | — | test.js |
| wiki_frontmatter_get | ✅ | ✅ (ENOENT) | test.js |
| wiki_frontmatter_set | ✅ | — | test.js |
| wiki_frontmatter_append | ✅ | — | test.js |

## E2E Pipeline Test

The full ingestion pipeline is validated in the "E2E pipeline integration" test suite:
1. Seed vault with conventions config + source document
2. Use wiki_list/wiki_search to check initial state
3. Create concept pages via wiki_write
4. Verify links via wiki_link
5. Read/update frontmatter via wiki_frontmatter_get/set/append
6. Update ingestion log via wiki_read + wiki_update
7. Verify final on-disk state

## Manual Cross-Platform Checklist

> The skills (SKILL.md files) are standard markdown with YAML frontmatter and contain no platform-specific instructions. The following checklist validates behavioral equivalence when an actual LLM agent executes the pipeline.

### Prerequisites

- [ ] Tolaria app running with a test vault mounted
- [ ] MCP server accessible via stdio transport
- [ ] Test vault contains `.wiki-conventions.yaml` and `wiki/log.md`
- [ ] Test source document placed in vault root

### Platform A: Antigravity CLI

- [ ] Agent reads `wiki-conventions` skill successfully
- [ ] Agent reads `wiki-ingest` skill successfully
- [ ] Agent executes full pipeline (source → concepts → links → log)
- [ ] Pages created follow naming conventions from `.wiki-conventions.yaml`
- [ ] Frontmatter matches schema defined in conventions config
- [ ] Ingestion log updated with correct entry format
- [ ] Wikilinks between pages are valid and resolve correctly
- [ ] Re-running with same source: agent detects duplicate via log

### Platform B: Claude Code / Other MCP Client

- [ ] Same checklist as Platform A
- [ ] Compare output: page count matches
- [ ] Compare output: directory structure matches
- [ ] Compare output: frontmatter fields present and correct
- [ ] Compare output: wikilinks resolve to same targets

### Equivalence Criteria

| Dimension | What to Compare |
|-----------|----------------|
| File count | Same number of pages created |
| Naming | Same filenames (kebab-case or as configured) |
| Directory layout | Pages in correct directories per conventions |
| Frontmatter | Same required fields present per page type |
| Wikilinks | Same link targets (slug format, no extension) |
| Ingestion log | Same entry structure and page lists |

### Notes

- Minor differences in markdown body content are expected (different LLMs generate different prose)
- Frontmatter field ordering may differ — compare by field presence and values, not serialization order
- Wikilink targets should be normalized (lowercase, slug format) before comparison
