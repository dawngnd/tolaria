# Phase 1: MCP Foundation & Read-Only Tools - Context

**Gathered:** 2026-08-11
**Status:** Ready for planning

<domain>
## Phase Boundary

Establish the `wiki.js` module in the JS MCP server (`mcp-server/`) and ship two read-only tools (`wiki_list`, `wiki_search`) plus infrastructure constraints (MCP runtime registration, path validation). No write operations in this phase.

</domain>

<decisions>
## Implementation Decisions

### Module Structure
- **D-01:** Create a new `mcp-server/wiki.js` module that imports from `vault.js`. Keeps wiki logic separate from existing vault operations. — **Reversibility:** reversible — file can be merged into vault.js later if separation proves unnecessary.
- **D-02:** `wiki.js` contains logic only (exported functions). Tool definitions and MCP registration stay in `tool-service.js`, following the existing pattern where tool-service is the factory. — **Reversibility:** costly — changing the registration pattern after Phase 2+ tools depend on it would touch all tool definitions.
- **D-03:** Tests go in `mcp-server/wiki.test.js` (separate from `tool-service.test.js`), following the existing pattern.

### Search Behavior
- **D-04:** `wiki_search` performs full-text search across both markdown body AND frontmatter fields. Extends existing `searchVaultNotes` with additional frontmatter filtering capability.
- **D-05:** Search results include context snippets (2-3 lines around each match) so agents can understand relevance without reading the full file.
- **D-06:** Search uses case-insensitive substring matching. Simple, effective for personal wikis (<5000 files). Regex support deferred.

### Tool Naming
- **D-07:** All wiki MCP tools use `wiki_` prefix: `wiki_list`, `wiki_search`, etc. Agent-agnostic naming, not tied to Tolaria brand. — **Reversibility:** one-way — renaming published MCP tools breaks all agent skills and configurations that reference them.
- **D-08:** Tool names use `snake_case` format (MCP convention): `wiki_list`, `wiki_search`, `wiki_read`, `wiki_write`, `wiki_update`. — **Reversibility:** one-way — same reason as D-07.

### wiki_list Output
- **D-09:** `wiki_list` returns a flat JSON array of objects: `[{path, frontmatter, size, mtime}]`. Agent handles grouping if needed.
- **D-10:** Full parsed YAML frontmatter is included (all fields), not a subset. Agent selects the fields it needs.
- **D-11:** Pagination with default limit 50 and offset/cursor support for large wikis. — **Reversibility:** reversible — pagination params are additive.

### Agent's Discretion
- No areas explicitly delegated to agent discretion. All decisions captured above.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### MCP Server Infrastructure
- `mcp-server/vault.js` — Existing vault operations (findMarkdownFiles, searchNotes, getNote, resolveVaultNotePath). New wiki.js imports from here.
- `mcp-server/tool-service.js` — Factory pattern for MCP tool registration. All tool definitions registered here.
- `mcp-server/vault-path.js` — Path resolution and validation (requireVaultPaths). Path traversal protection.
- `mcp-server/index.js` — MCP server entry point and tool wiring.
- `mcp-server/tool-service.test.js` — Existing test patterns to follow.

### Research
- `.planning/research/ARCHITECTURE.md` — MCP tool architecture decisions (JS not Rust, build order, module organization)
- `.planning/research/STACK.md` — Stack decisions (zero new deps, reuse vault.js)
- `.planning/research/PITFALLS.md` — Risk mitigation (path traversal, stdout corruption, file watcher storms)

### Project
- `.planning/PROJECT.md` — Project context and constraints
- `.planning/REQUIREMENTS.md` — TOOL-04, TOOL-05, INFRA-01 are in scope for this phase

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `vault.js:findMarkdownFiles(dir)` — Recursively find all .md files. Foundation for `wiki_list`.
- `vault.js:searchNotes(vaultPath, query, limit)` — Full-text search with limit. Foundation for `wiki_search`.
- `vault.js:getNote(vaultPath, notePath)` — Read note with parsed frontmatter. Used internally.
- `vault.js:resolveVaultNotePath(vaultPath, notePath)` — Path validation with traversal protection. Reuse for all wiki tools.
- `gray-matter` (npm) — Already a dependency for frontmatter parsing.

### Established Patterns
- Tool service factory: `createMcpToolService({resolveVaultPaths, emitUiAction})` — wiki tools follow this injection pattern.
- Path validation: `resolveVaultNotePath` checks paths stay inside vault root. All wiki tools MUST use this.
- Result metadata: Existing tools add vault metadata via `withVaultMetadata(result, vaultPath)`.

### Integration Points
- `tool-service.js` — Register new `wikiList` and `wikiSearch` methods in the factory.
- `index.js` — Wire wiki tool definitions into MCP tool registry.
- `vault-path.js:requireVaultPaths()` — Shared vault path resolution for wiki tools.

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches following established patterns.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 1-MCP Foundation & Read-Only Tools*
*Context gathered: 2026-08-11*
