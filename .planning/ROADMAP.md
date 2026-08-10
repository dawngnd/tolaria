# Roadmap — Wiki Ingestion Pipeline

## Milestone 1: Wiki Ingestion Pipeline v1

### Phase 1: MCP Foundation & Read-Only Tools
**Goal:** Establish the `wiki.js` module in the JS MCP server and ship the two read-only tools (`wiki_list`, `wiki_search`) plus infrastructure constraints (MCP runtime, path validation, stdout hygiene).

**Success Criteria:**
1. Agent can call `wiki_list` via MCP and receive a JSON array of file paths with frontmatter metadata for a given wiki folder; filtering by path prefix and frontmatter field (e.g., `type: concept`) returns correct subsets
2. Agent can call `wiki_search` with a query string and receive matching file paths with context snippets; results are limited by the `limit` parameter and filterable by path prefix
3. All new MCP tools are registered in the JS MCP server (`mcp-server/`) — not in Rust — and appear in Tolaria's tool list after restart
4. Path traversal attacks (e.g., `../../etc/passwd`) are rejected by all tool endpoints with a clear error message

**Requirements:** TOOL-04, TOOL-05, INFRA-01

---

### Phase 2: Write Tools & Safety
**Goal:** Ship `wiki_read`, `wiki_write`, and `wiki_update` with optimistic locking and real-time UI sync, making the core CRUD surface complete.

**Success Criteria:**
1. Agent can call `wiki_read` on an existing wiki file and receive parsed content, YAML frontmatter as JSON, outgoing wikilinks list, and file metadata (mtime, size)
2. Agent can call `wiki_write` to create a new markdown file with frontmatter; the tool refuses to overwrite an existing file (returns error); the new file appears in Tolaria's UI within 2 seconds via `vault_changed` event
3. Agent can call `wiki_update` with correct `expectedMtime` and the file content is updated; calling with a stale `expectedMtime` returns a conflict error and does NOT overwrite the file
4. All write operations (`wiki_write`, `wiki_update`) emit `vault_changed` events that Tolaria's frontend picks up — file changes are visible in the editor without manual refresh
5. An agent editing a file while a user has it open in Tolaria does not cause data loss — optimistic locking detects the conflict

**Requirements:** TOOL-01, TOOL-02, TOOL-03, INFRA-02, INFRA-03

---

### Phase 3: Advanced MCP Tools
**Goal:** Ship the wikilink graph tool and frontmatter CRUD tools, completing the full MCP tool surface.

**Success Criteria:**
1. Agent can call `wiki_link` to get backlinks for a page and receives a list of files that link to it; can query outlinks, orphan pages (zero inbound links), and broken links (pointing to nonexistent files)
2. Agent can call `wiki_frontmatter_get` on a wiki file and receive structured JSON of all frontmatter fields
3. Agent can call `wiki_frontmatter_set` to update a single frontmatter field (e.g., change `status: draft` to `status: published`) without altering the markdown body content
4. Agent can call `wiki_frontmatter_append` to add a value to a list field (e.g., append a tag) without rewriting the entire frontmatter block

**Requirements:** TOOL-06, TOOL-07, TOOL-08, TOOL-09

---

### Phase 4: Wiki Conventions Skill
**Goal:** Ship the wiki conventions skill that teaches agents per-wiki naming rules, directory structure, frontmatter schemas, and wikilink formatting — loaded from a conventions config in each wiki folder.

**Success Criteria:**
1. Agent reads the `wiki-conventions` SKILL.md and can correctly name a new wiki file following the wiki's kebab-case naming convention, place it in the correct directory, and include the required frontmatter fields for the page type
2. The conventions skill loads per-wiki configuration (not hardcoded values) — switching to a different wiki folder changes the naming rules, directory structure, and frontmatter schema the agent follows
3. The skill works identically when used by different LLM agent platforms (Antigravity, Claude Code, Gemini CLI) — no platform-specific instructions or dependencies
4. A wiki with no conventions config file still works — sensible defaults (kebab-case, flat structure, minimal frontmatter) are applied automatically

**Requirements:** SKILL-02, INFRA-04, INFRA-05

---

### Phase 5: Ingestion Skill & Pipeline
**Goal:** Ship the end-to-end ingestion skill and ingestion log, enabling the full pipeline: source document → agent analysis → wiki page creation/updates → linking → verification.

**Success Criteria:**
1. Agent reads the `wiki-ingest` SKILL.md and can execute the full pipeline: read a source document → discuss key takeaways with user → extract entities/concepts → decide create vs update for each page → execute via MCP tools → verify results
2. After ingestion, the ingestion log contains a machine-readable entry recording: date, source filename, pages created (with paths), pages updated (with paths)
3. Re-ingesting the same source document — the agent detects it was already processed (via ingestion log) and asks the user whether to skip or re-process
4. The ingestion skill correctly uses `wiki_search` to check for existing pages before creating new ones, avoiding duplicate page creation for the same concept

**Requirements:** SKILL-01, SKILL-03

---

### Phase 6: Integration Testing & Hardening
**Goal:** Validate the complete pipeline end-to-end across multiple agent platforms and wiki structures; address integration risks (auto-save conflicts, file watcher storms, error recovery).

**Success Criteria:**
1. A full ingestion cycle (source → wiki pages) completes successfully on at least 2 different LLM agent platforms (e.g., Antigravity + Claude Code), producing equivalent wiki output
2. Bulk ingestion of a 10+ page source document does not trigger file watcher storms — `vault_changed` events are debounced or batched, and Tolaria UI remains responsive
3. A partial failure mid-ingestion (e.g., disk full, permission error) does not leave the wiki in an inconsistent state — created files are valid markdown, and the ingestion log records what was completed
4. All 9 MCP tools pass automated integration tests that exercise the happy path and at least one error case each

**Requirements:** *(Cross-cutting validation — no new requirements; validates all prior phases)*

---

## Coverage Matrix

| Phase | Requirements | Count |
|-------|-------------|-------|
| 1 — MCP Foundation & Read-Only Tools | TOOL-04, TOOL-05, INFRA-01 | 3 |
| 2 — Write Tools & Safety | TOOL-01, TOOL-02, TOOL-03, INFRA-02, INFRA-03 | 5 |
| 3 — Advanced MCP Tools | TOOL-06, TOOL-07, TOOL-08, TOOL-09 | 4 |
| 4 — Wiki Conventions Skill | SKILL-02, INFRA-04, INFRA-05 | 3 |
| 5 — Ingestion Skill & Pipeline | SKILL-01, SKILL-03 | 2 |
| 6 — Integration Testing & Hardening | *(cross-cutting)* | 0 |
| **Total** | | **17** |

All 17 v1 requirements (TOOL-01 through TOOL-09, SKILL-01 through SKILL-03, INFRA-01 through INFRA-05) are mapped.

---
*Roadmap created: 2026-08-10*
