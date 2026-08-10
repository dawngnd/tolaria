# Features Research — Wiki Ingestion Pipeline

**Dimension:** Features  
**Analysis Date:** 2026-08-10  
**Confidence:** High (grounded in existing codebase, competitor analysis, and MCP ecosystem patterns)

---

## Executive Summary

This document maps the feature landscape for Tolaria's wiki ingestion pipeline by examining three layers: (1) what existing MCP-based wiki systems and the `llm-wiki` plugin already implement, (2) what the emerging "LLM Wiki" / "compiled knowledge" pattern demands as table stakes, and (3) where Tolaria can differentiate by leveraging its unique position as a Tauri desktop app with native Rust file access, existing wikilink parsing, and frontmatter infrastructure.

---

## 1. Table Stakes (Must Have or Users Leave)

These are non-negotiable features. Every viable wiki ingestion pipeline — from Obsidian AI plugins to custom MCP-based knowledge bases — implements these. Missing any one of them will make the pipeline feel broken.

### 1.1 MCP Tool: `wiki_read` — Read File Content with Metadata

| Attribute | Detail |
|-----------|--------|
| **What** | Read a wiki file's full content including parsed YAML frontmatter as structured data |
| **Why table stakes** | Every wiki MCP server (Wikantik, myKG, wiki-mcp) exposes a read tool. Without it, agents are blind. |
| **Tolaria leverage** | Existing `readNote` in `tool-service.js` already returns content + metadata; `gray_matter` crate in Rust parses frontmatter natively. Extend, don't rebuild. |
| **Confidence** | ★★★★★ — Zero controversy |

**Expected behavior:**
- Accept file path (relative or absolute) and optional `vaultPath`
- Return: raw content, parsed frontmatter as JSON, list of outgoing `[[wikilinks]]`, file metadata (mtime, size)
- Handle missing files gracefully with actionable error messages

### 1.2 MCP Tool: `wiki_write` — Create New Wiki File

| Attribute | Detail |
|-----------|--------|
| **What** | Create a new markdown file with proper frontmatter and content |
| **Why table stakes** | The ingest flow requires creating source summaries, entity pages, and concept pages. Existing `createNote` in tool-service.js provides the base. |
| **Tolaria leverage** | `createVaultNote` in `vault.js` already handles file creation; frontmatter generation is in `fallbackCreateNoteContent`. |
| **Confidence** | ★★★★★ |

**Expected behavior:**
- Accept path, content, and optional structured frontmatter
- Validate that destination directory exists (or create it)
- Fail-safe: refuse to overwrite existing files (separate update tool handles that)
- Emit `vault_changed` for live UI sync (existing pattern)

### 1.3 MCP Tool: `wiki_update` — Update Existing Wiki File

| Attribute | Detail |
|-----------|--------|
| **What** | Replace or merge content into an existing wiki file |
| **Why table stakes** | The `second-brain-ingest` skill requires updating entity/concept pages with new information from each source. Without this, every ingestion creates duplicates instead of compounding knowledge. |
| **Tolaria leverage** | `updateVaultNote` already exists with optimistic concurrency via `expectedMtime`. This is more robust than most competitors. |
| **Confidence** | ★★★★★ |

**Expected behavior:**
- Accept path + full new content (agent is responsible for merging)
- Support optimistic concurrency check via `expectedMtime` to prevent lost writes
- Return updated mtime for subsequent operations
- Emit `vault_changed` for live UI sync

### 1.4 MCP Tool: `wiki_search` — Search Files and Content

| Attribute | Detail |
|-----------|--------|
| **What** | Full-text search across wiki files with optional scope/filter |
| **Why table stakes** | Agents cannot navigate a wiki of 100+ pages without search. The existing `second-brain-query` skill uses `grep` and `qmd` as workarounds because no native search MCP tool exists. |
| **Tolaria leverage** | `searchVaultNotes` in `vault.js` already implements search with result limiting. Rust backend has `search.rs` with frontmatter-aware search. |
| **Confidence** | ★★★★★ |

**Expected behavior:**
- Accept query string, optional limit, optional path prefix filter (e.g., search only `wiki/concepts/`)
- Return: matching file paths, match context (surrounding lines), relevance score
- Keyword/BM25 search is sufficient for table stakes; semantic search is a differentiator

### 1.5 MCP Tool: `wiki_list` — List Wiki Structure and Metadata

| Attribute | Detail |
|-----------|--------|
| **What** | List files in the wiki with their frontmatter metadata |
| **Why table stakes** | Agents need a map of what exists before deciding to create vs. update. The existing ingest skill reads `wiki/index.md` as a workaround — a dedicated tool is more reliable and agent-agnostic. |
| **Tolaria leverage** | Vault scanning infrastructure exists in `scan_cmds.rs`. |
| **Confidence** | ★★★★★ |

**Expected behavior:**
- Accept optional path prefix, optional frontmatter field filters (e.g., `type: concepts`)
- Return: file paths, frontmatter metadata (type, tags, created, updated), file stats
- Support pagination or result limiting for large wikis (500+ files)

### 1.6 Ingest Skill — End-to-End Ingestion Workflow

| Attribute | Detail |
|-----------|--------|
| **What** | Agent skill that guides the LLM through: read source → extract entities/concepts → create/update pages → interlink → log |
| **Why table stakes** | Without procedural guidance, even capable LLMs produce inconsistent wiki structures. The existing `second-brain-ingest` SKILL.md proves this is the critical orchestration layer. |
| **Tolaria leverage** | The existing skill is battle-tested but tightly coupled to one wiki structure. Generalization is the primary work. |
| **Confidence** | ★★★★★ |

**Expected behavior:**
- Step-by-step workflow the agent follows (not a single prompt dump)
- Human-in-the-loop confirmation before writing (key takeaways discussion)
- Decides create vs. update for each entity/concept
- Handles contradictions between sources
- Updates index and log files

### 1.7 Wiki Conventions Skill — Structure and Naming Rules

| Attribute | Detail |
|-----------|--------|
| **What** | Skill that teaches the agent the specific wiki's naming, frontmatter schema, directory structure, and wikilink format |
| **Why table stakes** | Without conventions, agents produce `Cache Standard.md` instead of `cache-standard.md`, or create files outside approved directories (the lint skill's "rogue files" check exists because this happens). |
| **Tolaria leverage** | Each Tolaria vault can have its own conventions — the skill must be parameterized, not hardcoded. |
| **Confidence** | ★★★★★ |

**Expected behavior:**
- Naming conventions (kebab-case, PascalCase splitting, `-source` suffix for collision avoidance)
- Directory structure rules (which types go where)
- Frontmatter schema per page type
- Wikilink formatting rules

### 1.8 Append-Only Ingestion Log

| Attribute | Detail |
|-----------|--------|
| **What** | Persistent log of what was ingested, when, and what it produced |
| **Why table stakes** | Without a log, re-processing the same source is inevitable. The existing skill uses `wiki/log.md` — this pattern is validated. |
| **Confidence** | ★★★★★ |

**Expected behavior:**
- Entry per ingestion: date, source filename, pages created, pages updated
- Machine-readable enough that the skill can detect already-processed sources
- Human-readable for audit trail

---

## 2. Differentiators (Competitive Advantage)

These features separate a *good* wiki ingestion pipeline from the generic. They are not expected by users on day one, but they create compounding value and lock-in.

### 2.1 MCP Tool: `wiki_link` — Wikilink Graph Operations

| Attribute | Detail |
|-----------|--------|
| **What** | Query and manage the wikilink graph: get backlinks, find orphans, check link validity, suggest connections |
| **Why differentiating** | Most wiki MCP servers treat files as flat documents. Tolaria already parses wikilinks natively in Rust (`vault/parsing.rs`). Exposing graph operations lets agents perform sophisticated knowledge maintenance that competitors can't. |
| **Tolaria leverage** | `vault/mod_tests/relationships.rs` and `vault/mod_tests/type_and_links.rs` show that Tolaria already models note relationships. This is infrastructure waiting to be exposed. |
| **Confidence** | ★★★★☆ — High value, moderate implementation effort |

**Proposed sub-operations:**
- `backlinks(path)` → files that link TO this page
- `outlinks(path)` → files this page links TO
- `orphans()` → files with zero inbound links
- `broken_links()` → wikilinks pointing to nonexistent files
- `suggest_links(path)` → pages that mention this topic but don't link to it

### 2.2 Native Frontmatter CRUD via MCP

| Attribute | Detail |
|-----------|--------|
| **What** | Read/update individual frontmatter fields without touching markdown body |
| **Why differentiating** | Agents frequently need to add a tag or update a date without rewriting the entire file. Most MCP wiki servers require full-file writes. Tolaria has `frontmatter/ops.rs` with surgical update operations. |
| **Tolaria leverage** | `frontmatter_cmds.rs` already exposes Tauri commands for frontmatter ops. Wrapping these as MCP tools is low effort, high value. |
| **Confidence** | ★★★★☆ |

**Proposed operations:**
- `get_frontmatter(path)` → parsed frontmatter as JSON
- `set_frontmatter_field(path, key, value)` → update one field without touching body
- `add_to_frontmatter_list(path, key, value)` → append to a list field (e.g., add a tag)

### 2.3 Wiki-Agnostic Convention System

| Attribute | Detail |
|-----------|--------|
| **What** | Conventions are defined per-wiki (via a config file or frontmatter schema), not hardcoded in skills |
| **Why differentiating** | The existing `second-brain-ingest` skill hardcodes Vietnamese language, specific directories (`wiki/sources/`, `wiki/entities/`), and specific frontmatter fields. A wiki-agnostic system lets any user define their own structure. |
| **Tolaria leverage** | Tolaria's `vault/config_seed.rs` shows per-vault configuration is an established pattern. |
| **Confidence** | ★★★★☆ — Clear need, design requires care |

**Proposed implementation:**
- Convention file (e.g., `wiki.conventions.md` or `.tolaria/conventions.yml`) in vault root
- Defines: directory layout, page types, frontmatter schema per type, naming rules, language
- Ingest skill reads conventions via MCP tool before processing
- Default conventions provided for zero-config start

### 2.4 Deduplication-Aware Ingestion

| Attribute | Detail |
|-----------|--------|
| **What** | Before creating new pages, the skill checks for semantically similar existing pages and merges rather than duplicates |
| **Why differentiating** | The #1 failure mode of LLM wiki ingestion is page proliferation — `api-standard.md`, `api-standards.md`, `api-standard-source.md` all covering the same topic. The existing skill mitigates this with naming rules, but doesn't solve it. |
| **Confidence** | ★★★☆☆ — High value, but implementation depends on search quality |

**Proposed approach:**
- Before creating a new page, `wiki_search` for the proposed title and key terms
- If match score is high, present existing page to agent for merge decision
- Skill instruction: "prefer updating existing pages over creating new ones" (already in existing skill)
- Future: semantic similarity via embeddings could improve this

### 2.5 Bidirectional UI ↔ Agent Sync

| Attribute | Detail |
|-----------|--------|
| **What** | When agents modify files via MCP, Tolaria's UI updates in real-time. When users edit in the UI, agents see the latest state. |
| **Why differentiating** | Most MCP wiki servers are disconnected from any UI. Tolaria is a desktop app — the UI IS the product. Seeing pages appear and update as the agent works is magical. |
| **Tolaria leverage** | `emitUiAction('vault_changed', ...)` already exists in tool-service.js. File watching is implemented. This is largely free. |
| **Confidence** | ★★★★★ — Already mostly implemented |

### 2.6 Optimistic Concurrency for Multi-Agent Safety

| Attribute | Detail |
|-----------|--------|
| **What** | `wiki_update` uses `expectedMtime` to detect concurrent modifications |
| **Why differentiating** | Most wiki MCP servers allow last-write-wins. Tolaria's existing `updateNote` already supports this. It's the only safe approach when a user might edit in the UI while an agent is updating via MCP. |
| **Tolaria leverage** | Already implemented in `updateVaultNote`. Just needs to be surfaced clearly in MCP tool schema. |
| **Confidence** | ★★★★★ — Already implemented |

### 2.7 Agent Instructions per Vault

| Attribute | Detail |
|-----------|--------|
| **What** | Each vault can include an `agent-instructions.md` that the MCP server automatically provides as context |
| **Why differentiating** | This lets users customize agent behavior per wiki without modifying skills. Already implemented via `agent-instructions.js` in the MCP server. |
| **Tolaria leverage** | Fully implemented. `readAgentInstructions` + `vaultContextWithInstructions` already in codebase. |
| **Confidence** | ★★★★★ — Already implemented |

### 2.8 Incremental Compilation Model

| Attribute | Detail |
|-----------|--------|
| **What** | The pipeline follows the "compiled knowledge" pattern — heavy processing at ingest time, lightweight retrieval at query time |
| **Why differentiating** | Traditional RAG re-derives answers from raw chunks on every query. The compiled wiki approach (popularized by Karpathy) means the wiki is the answer — agents just need to navigate it. |
| **Confidence** | ★★★★☆ — Architectural decision, not a feature to build |

**What this means in practice:**
- Ingestion is expensive: 10-15 wiki pages touched per source (as the existing skill notes)
- Queries are cheap: navigate the compiled wiki via `wiki_search` + `wiki_read`
- Maintenance is periodic: lint checks catch drift and staleness

---

## 3. Anti-Features (Deliberately NOT Build)

These are features that seem attractive but would hurt the product through complexity, scope creep, or misalignment with Tolaria's architecture.

### 3.1 ❌ Document Format Conversion (PDF/DOCX/HTML Parsing)

| Attribute | Detail |
|-----------|--------|
| **Why not** | Already out of scope in PROJECT.md. Input is text/markdown. Format conversion is an upstream responsibility — tools like Markdownify, Pandoc, or the agent itself handle this before ingestion. |
| **Risk if built** | Unbounded scope. Every format has edge cases. Dependencies on native libraries (poppler, libreoffice) break the clean Tauri/Rust build. |
| **Confidence** | ★★★★★ — Firm decision |

### 3.2 ❌ Vector Embedding / Semantic Search Infrastructure

| Attribute | Detail |
|-----------|--------|
| **Why not** | Semantic search requires either a local embedding model (heavy dependency, GPU concerns) or a cloud API (privacy violation for personal wikis). BM25/keyword search + the compiled wiki structure is sufficient. |
| **Risk if built** | Massive infrastructure complexity. Embedding drift requires re-indexing. Storage overhead. Locks users into a specific embedding model. |
| **Alternative** | If needed later, expose as an optional MCP tool that delegates to an external embedding service. Don't bake it in. |
| **Confidence** | ★★★★☆ — Could revisit if demand is clear |

### 3.3 ❌ Real-Time Collaboration / Multi-Agent Concurrent Ingestion

| Attribute | Detail |
|-----------|--------|
| **Why not** | Already out of scope in PROJECT.md. Single-agent ingestion for now. The optimistic concurrency check (`expectedMtime`) handles the user-editing-while-agent-writes case. Full multi-agent requires distributed locking, conflict resolution protocols (SSVP), and dramatically increased complexity. |
| **Risk if built** | Orders of magnitude more complexity for a use case that barely exists today. |
| **Confidence** | ★★★★★ — Firm decision |

### 3.4 ❌ Custom LLM Fine-Tuning for Ingestion

| Attribute | Detail |
|-----------|--------|
| **Why not** | Already out of scope in PROJECT.md. Skills provide enough context for any general LLM. Fine-tuning creates lock-in to a specific model and requires training infrastructure. |
| **Confidence** | ★★★★★ — Firm decision |

### 3.5 ❌ UI-Driven Ingestion Workflow

| Attribute | Detail |
|-----------|--------|
| **Why not** | Already out of scope in PROJECT.md. The pipeline is agent-driven. Tolaria's UI shows the results, but doesn't orchestrate the process. Adding UI for "ingest this file" creates a parallel workflow that competes with the agent-driven approach. |
| **Risk if built** | Two ways to do the same thing → user confusion. UI workflow can't match agent flexibility. |
| **Confidence** | ★★★★★ — Firm decision |

### 3.6 ❌ Knowledge Graph Database (Neo4j, SQLite-backed Graph)

| Attribute | Detail |
|-----------|--------|
| **Why not** | The wikilink graph IS the knowledge graph — it's just stored as `[[wikilinks]]` in markdown files. Adding a separate graph database creates a synchronization problem and adds infrastructure. Tolaria already parses wikilinks into an in-memory graph. |
| **Risk if built** | Sync drift between files and graph DB. Additional storage. Increased startup time. |
| **Alternative** | Expose graph queries via MCP tools that operate on the in-memory wikilink graph derived from file parsing. |
| **Confidence** | ★★★★☆ |

### 3.7 ❌ Automatic Scheduled Ingestion (File Watcher → Auto-Ingest)

| Attribute | Detail |
|-----------|--------|
| **Why not** | Human-in-the-loop is a design principle. The existing skill deliberately pauses for user confirmation of key takeaways before writing. Automatic ingestion bypasses this and risks polluting the wiki with low-quality content. |
| **Risk if built** | Silent wiki pollution. No quality gate. Users lose trust in wiki accuracy. |
| **Alternative** | Notify user when new files appear in raw/ and suggest ingestion. Don't auto-run. |
| **Confidence** | ★★★★☆ |

---

## 4. Feature Priority Matrix

| Feature | Category | Effort | Value | Priority |
|---------|----------|--------|-------|----------|
| `wiki_read` | Table stakes | Low | Critical | P0 |
| `wiki_write` | Table stakes | Low | Critical | P0 |
| `wiki_update` | Table stakes | Low | Critical | P0 |
| `wiki_search` | Table stakes | Low | Critical | P0 |
| `wiki_list` | Table stakes | Low | Critical | P0 |
| Ingest skill | Table stakes | Medium | Critical | P0 |
| Conventions skill | Table stakes | Medium | Critical | P0 |
| Ingestion log | Table stakes | Low | High | P0 |
| `wiki_link` (graph ops) | Differentiator | Medium | High | P1 |
| Frontmatter CRUD MCP | Differentiator | Low | High | P1 |
| UI ↔ Agent sync | Differentiator | Low (exists) | High | P1 |
| Optimistic concurrency | Differentiator | Low (exists) | Medium | P1 |
| Agent instructions/vault | Differentiator | Low (exists) | Medium | P1 |
| Wiki-agnostic conventions | Differentiator | Medium | High | P2 |
| Dedup-aware ingestion | Differentiator | Medium | Medium | P2 |

---

## 5. Key Insights from Reference Implementation

Analysis of the existing `second-brain-ingest` skill reveals patterns that should be preserved and gaps that should be closed:

### Patterns to Preserve
1. **Human-in-the-loop before writes** — "Discuss key takeaways with the user" before creating pages. This prevents wiki pollution.
2. **Source page separation** — Raw source summaries go in `sources/`; derived knowledge goes in `concepts/` and `entities/`. This maintains provenance.
3. **Contradiction handling** — "Note any contradictions with existing content, citing both sources." This is rare among competitors.
4. **Prefer-update-over-create** — Explicit instruction to merge into existing pages rather than creating duplicates.
5. **10-15 pages per source is normal** — Setting this expectation prevents agents from under-processing.

### Gaps to Close
1. **Hardcoded wiki structure** — Directory names, frontmatter fields, and language are all hardcoded to one specific wiki. Must be parameterized.
2. **No MCP tool separation** — The skill tells the agent to use raw file operations (`Read file`, `Write file`). Should use dedicated `wiki_*` MCP tools.
3. **No dedup check** — Relies on naming conventions alone to prevent duplicates.
4. **Fragile index management** — `wiki/index.md` is manually maintained by the agent. Should be either auto-generated or managed by a dedicated tool.
5. **Shell command dependencies** — `grep`, `find`, `qmd` are used directly. Should be replaced with MCP tools for agent-agnosticism.

---

## 6. Competitive Landscape Reference

| System | Approach | Strengths | Weaknesses |
|--------|----------|-----------|------------|
| **Obsidian + Knowledge AI** | Plugin with embedded RAG | Grounded chat with citations, hybrid BM25+vector | No structured ingestion pipeline, chat-only |
| **Obsidian + Neural Composer** | Graph-based RAG (LightRAG) | Relationship-aware retrieval | Complex local backend, no wiki compilation |
| **llm-wiki-kit** | MCP tools for wiki operations | Clean MCP tool separation | No desktop app integration, no UI sync |
| **Wikantik** | MCP wiki server with graph | Graph traversal tools, backlink queries | SaaS dependency, not local-first |
| **second-brain (existing)** | Agent skill with file ops | Battle-tested workflow, contradiction handling | Hardcoded structure, no MCP tools, not reusable |
| **Tolaria (target)** | MCP tools + skills + desktop app | Native file access, UI sync, wikilink parsing, frontmatter ops, agent-agnostic | Needs to be built |

---

## 7. Open Questions for Requirements Phase

1. **Convention file format:** YAML in vault root vs. frontmatter in a special page vs. agent instructions? Tradeoff: simplicity vs. flexibility.
2. **Index management:** Should `wiki/index.md` be auto-generated by a tool, or remain agent-managed? Auto-generation removes a common failure mode but adds coupling.
3. **Multi-vault ingestion:** Can an agent ingest from Vault A's raw/ into Vault B's wiki/? The existing tool-service supports multi-vault, but the skill doesn't address this.
4. **Ingestion log format:** Structured (YAML/JSON) vs. human-readable markdown? The existing `log.md` is markdown but needs machine-parseable structure for duplicate detection.
5. **Tool granularity:** Should `wiki_link` be one tool with sub-operations or multiple tools (`wiki_backlinks`, `wiki_orphans`, etc.)? Fewer tools = less agent confusion; more tools = clearer intent.

---

*This document feeds into the requirements definition phase. Each table-stakes feature must have a corresponding requirement. Each differentiator should be evaluated for inclusion in the initial milestone vs. later phases.*
