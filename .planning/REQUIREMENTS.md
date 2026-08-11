# Requirements — Wiki Ingestion Pipeline

## v1 Requirements

### MCP Tools — Core CRUD

- [x] **TOOL-01**: `wiki_read` — Agent can read a wiki file's content, parsed YAML frontmatter (as JSON), outgoing wikilinks, and file metadata (mtime, size) by providing a file path
- [x] **TOOL-02**: `wiki_write` — Agent can create a new markdown file with content and structured frontmatter; tool refuses to overwrite existing files and emits `vault_changed` for UI sync
- [x] **TOOL-03**: `wiki_update` — Agent can update an existing wiki file's content with optimistic concurrency via `expectedMtime`; returns updated mtime for chaining; emits `vault_changed`
- [x] **TOOL-04**: `wiki_search` — Agent can full-text search across wiki files with optional path prefix filter and result limit; returns matching paths, context snippets, and relevance
- [x] **TOOL-05**: `wiki_list` — Agent can list wiki folder structure with frontmatter metadata, optional path prefix filter, and optional frontmatter field filters (e.g., `type: concepts`)

### MCP Tools — Advanced

- [x] **TOOL-06**: `wiki_link` — Agent can query the wikilink graph: get backlinks for a page, get outlinks, find orphan pages (zero inbound links), find broken links (pointing to nonexistent files)
- [x] **TOOL-07**: `wiki_frontmatter_get` — Agent can read parsed frontmatter fields from a wiki file as structured JSON
- [x] **TOOL-08**: `wiki_frontmatter_set` — Agent can update individual frontmatter fields without touching the markdown body (surgical update)
- [x] **TOOL-09**: `wiki_frontmatter_append` — Agent can append to a list field in frontmatter (e.g., add a tag) without rewriting the entire file

### Skills — Ingestion Pipeline

- [x] **SKILL-01**: Wiki ingest skill guides agent through end-to-end ingestion: read source → discuss key takeaways with user → extract entities/concepts → decide create vs update for each page → execute via MCP tools → update index and log
- [x] **SKILL-02**: Wiki conventions skill teaches agent per-wiki naming rules (kebab-case, collision avoidance), directory structure, frontmatter schema per page type, and wikilink formatting — loaded from a conventions config in the wiki folder
- [x] **SKILL-03**: Ingestion log — append-only log recording each ingestion: date, source filename, pages created, pages updated; machine-readable for detecting already-processed sources

### Infrastructure & Safety

- [x] **INFRA-01**: All MCP tools run within Tolaria's existing MCP server infrastructure (JS `mcp-server/` pattern, not Rust)
- [x] **INFRA-02**: All write operations emit `vault_changed` events for real-time UI sync in Tolaria
- [x] **INFRA-03**: `wiki_update` enforces optimistic locking via `expectedMtime` to prevent lost writes when user edits in UI while agent writes via MCP
- [x] **INFRA-04**: Skills are agent-agnostic — work with any LLM agent platform (Antigravity, Claude Code, Gemini CLI, etc.) using standard SKILL.md format with YAML frontmatter
- [x] **INFRA-05**: Wiki conventions are wiki-agnostic — defined per wiki folder (not hardcoded), with sensible defaults for zero-config start

## v2 Requirements (Deferred)

- Semantic search via optional embedding integration
- `suggest_links(path)` — suggest pages that mention a topic but don't link to it
- Deduplication-aware ingestion (semantic similarity check before creating pages)
- Multi-agent concurrent ingestion with distributed locking
- Batch ingestion mode (process multiple sources in sequence)
- Convention validation/lint tool (check wiki files against conventions)

## Out of Scope

- Document format conversion (PDF/DOCX parsing) — input is text/markdown; upstream responsibility
- Custom LLM fine-tuning — skills provide enough context for any general LLM
- UI-driven ingestion workflow — pipeline is agent-driven via MCP tools
- Vector embedding infrastructure — BM25/keyword search is sufficient
- Real-time multi-agent collaboration — single agent with optimistic locking
- Graph database for wiki relationships — in-memory graph from file parsing is sufficient

## Traceability

<!-- Updated by roadmapper -->

| REQ-ID | Phase | Status |
|--------|-------|--------|
| TOOL-01 | 2 — Write Tools & Safety | Complete |
| TOOL-02 | 2 — Write Tools & Safety | Complete |
| TOOL-03 | 2 — Write Tools & Safety | Complete |
| TOOL-04 | 1 — MCP Foundation & Read-Only Tools | Complete |
| TOOL-05 | 1 — MCP Foundation & Read-Only Tools | Complete |
| TOOL-06 | 3 — Advanced MCP Tools | Complete |
| TOOL-07 | 3 — Advanced MCP Tools | Complete |
| TOOL-08 | 3 — Advanced MCP Tools | Complete |
| TOOL-09 | 3 — Advanced MCP Tools | Complete |
| SKILL-01 | 5 — Ingestion Skill & Pipeline | Complete |
| SKILL-02 | 4 — Wiki Conventions Skill | Complete |
| SKILL-03 | 5 — Ingestion Skill & Pipeline | Complete |
| INFRA-01 | 1 — MCP Foundation & Read-Only Tools | Complete |
| INFRA-02 | 2 — Write Tools & Safety | Complete |
| INFRA-03 | 2 — Write Tools & Safety | Complete |
| INFRA-04 | 4 — Wiki Conventions Skill | Complete |
| INFRA-05 | 4 — Wiki Conventions Skill | Complete |

---
*Requirements defined: 2026-08-10*
