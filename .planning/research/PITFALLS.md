# Pitfalls — Wiki Ingestion Pipeline

**Analysis Date:** 2026-08-10
**Confidence levels:** 🟢 High (well-evidenced) · 🟡 Medium (likely based on patterns) · 🔴 Low (speculative)

---

## 1. MCP Tool Design Pitfalls

### P1. Tool Proliferation — Too Many Thin Wrappers 🟢

Creating one MCP tool per filesystem operation (read_file, write_file, list_dir, stat_file, etc.) instead of wiki-intent tools (wiki_read, wiki_write, wiki_search). Agents struggle when tool count exceeds ~15 — they misselect tools, hallucinate parameters, and increase latency.

**Warning signs:**
- Tool list reads like a filesystem API, not a wiki API
- Agent logs show repeated wrong-tool selection before self-correcting
- Skills need long "which tool to use" decision trees

**Prevention strategy:**
- Design outcome-oriented tools: each tool should represent a **wiki operation**, not a file operation
- Cap initial tool count at 6–8 (the 6 defined in PROJECT.md: search, read, write, update, list, link)
- Each tool description must answer "when should an agent use this?" in one sentence

**Phase:** Phase 1 (MCP Tool Implementation) — tool API design is the foundation; changing it later breaks all skills

---

### P2. stdout Corruption in MCP Server Process 🟢

Tolaria's MCP server runs as a Node.js subprocess via `ws-bridge.js` (see [`mcp.rs` L178–208](file:///home/dangnd/code/github/tolaria/src-tauri/src/mcp.rs#L178-L208)). Any `console.log()` in wiki tool handlers will corrupt the JSON-RPC protocol stream over stdio, causing silent disconnects with no error message.

**Warning signs:**
- MCP tools work in tests but disconnect when called by Claude/Gemini
- No error messages — the connection just drops
- Adding debug logging makes things worse

**Prevention strategy:**
- Route ALL diagnostics to `console.error()` / `process.stderr` — never `console.log()`
- Add a lint rule or CI check that bans `console.log` in `mcp-server/*.js`
- Follow existing pattern: `ws-bridge.js` already uses stderr (confirm by auditing the file)
- Test MCP tools via the actual JSON-RPC transport, not just unit tests

**Phase:** Phase 1 (MCP Tool Implementation)

---

### P3. Vague Tool Descriptions Cause Agent Misuse 🟡

MCP tool descriptions are consumed by LLMs, not humans. Vague descriptions like "Read a wiki file" cause the agent to misuse `wiki_read` when it should use `wiki_search`, or call `wiki_write` when `wiki_update` is correct.

**Warning signs:**
- Agent consistently calls `wiki_write` for existing files (should be `wiki_update`)
- Agent calls `wiki_read` in a loop instead of `wiki_search`
- Skills need workaround instructions like "do NOT use wiki_write for existing files"

**Prevention strategy:**
- Write tool descriptions from the LLM's perspective: state **when** to use, **what** it returns, and **what it does NOT do**
- Include negative examples: `wiki_write` description should say "Fails if file already exists. Use wiki_update for existing files."
- Test tool descriptions with multiple LLMs (Gemini, Claude, GPT) — each parses descriptions differently
- Use JSON Schema `enum` constraints for parameters where possible (e.g., allowed folder names)

**Phase:** Phase 1 (MCP Tool Implementation) — descriptions ship with tool registration

---

### P4. Missing `expectedMtime` Optimistic Locking in wiki_update 🟢

The existing `updateNote` in [`vault.js` L96–105](file:///home/dangnd/code/github/tolaria/mcp-server/vault.js#L96-L105) already supports `expectedMtime` for compare-and-swap. If `wiki_update` doesn't expose and enforce this, an agent that reads a file, processes it, and writes back can silently overwrite changes made by the user or Tolaria's auto-save in between.

**Warning signs:**
- User edits a note in Tolaria UI, agent overwrites it with stale content seconds later
- No error when concurrent modification happens — data silently lost
- Git history shows "agent overwrote user edit" patterns

**Prevention strategy:**
- `wiki_read` must return `mtimeMs` in its response
- `wiki_update` must require `expectedMtime` parameter — reject if stale
- Skills must instruct agents to always pass `expectedMtime` from the last read
- Return clear error message on mtime mismatch: "File was modified since you last read it. Re-read before updating."

**Phase:** Phase 1 (MCP Tool Implementation) — this is a data safety requirement

---

## 2. Agent Skill Pitfalls

### P5. Skill Coupled to Specific Wiki Structure 🟢

The reference `second-brain-ingest` skill (see [`SKILL.md`](file:///home/dangnd/.gemini/config/plugins/llm-wiki/skills/second-brain-ingest/SKILL.md)) is hardcoded to specific folders (`wiki/sources/`, `wiki/entities/`, `wiki/concepts/`, `wiki/synthesis/`), specific frontmatter fields (`type`, `tags`, `sources`, `created`, `updated`), and specific tags (`open-spec`, `urd`). PROJECT.md explicitly requires **wiki-agnostic** design.

**Warning signs:**
- Skills contain hardcoded paths like `wiki/sources/` or `wiki/entities/`
- Skills reference specific frontmatter schemas that not all wikis use
- Changing wiki folder structure requires editing the skill

**Prevention strategy:**
- Skills should reference **conventions discovered at runtime** via `wiki_list` / vault context, not hardcoded paths
- Create a "wiki conventions" skill (Layer 2) that reads the wiki's own configuration (e.g., a `.wiki-config.md` or frontmatter conventions file) and tells the agent what structure to follow
- The ingest skill (Layer 3) should call the conventions skill first, then adapt
- Test skills against at least 2 different wiki structures

**Phase:** Phase 2 (Skill Development) — skills are the second layer

---

### P6. Skills Too Long for Agent Context Windows 🟡

A single skill that tries to cover the entire ingestion workflow (analyze → decide → search existing → create/update → link → log) will exceed what smaller LLMs can reliably follow. The reference skill is 151 lines — a generalized version could easily hit 300+.

**Warning signs:**
- Agent skips steps late in the skill (e.g., forgets to update index or log)
- Agent confuses step 4 instructions with step 6 instructions
- Skill works with Claude 3.5 but fails with smaller models (GPT-4o-mini, Gemini Flash)

**Prevention strategy:**
- Split into composable skills: `wiki-conventions` (30 lines), `wiki-ingest` (60 lines), `wiki-link-management` (40 lines)
- Each skill should be under 100 lines of instruction
- Use "What's Next" sections to chain skills rather than monolithic procedures
- Test with the smallest target LLM first (if it works there, it works everywhere)

**Phase:** Phase 2 (Skill Development)

---

### P7. Language/Locale Assumptions Baked Into Skills 🟡

The reference skill mandates Vietnamese output with bilingual headers. A generalized pipeline should not assume output language — this is a per-wiki convention.

**Warning signs:**
- Users in non-Vietnamese wikis get Vietnamese section headers
- Language rules mixed into structural logic, making both harder to modify
- No way to override language without forking the skill

**Prevention strategy:**
- Extract language conventions into the per-wiki conventions file (not the skill)
- Skills should say "follow the wiki's language conventions" rather than specifying a language
- Default to English if no convention is specified, with clear override path

**Phase:** Phase 2 (Skill Development)

---

## 3. Wiki Consistency Pitfalls

### P8. Error Amplification — LLM Hallucinated Links Become Persistent 🟢

When an LLM synthesizes wiki content, it may create wikilinks to pages that don't exist, or incorrectly merge concepts that should be separate. Unlike RAG (where errors are transient), wiki errors become **persistent** — they pollute the knowledge base until manually corrected.

**Warning signs:**
- Growing count of broken wikilinks (`[[nonexistent-page]]`)
- Wiki pages with contradictory claims from different ingestion runs
- Users stop trusting the wiki because they find hallucinated content

**Prevention strategy:**
- `wiki_link` tool must validate that link targets exist before creating links
- `wiki_write`/`wiki_update` should return a list of unresolved wikilinks in the response so the agent can self-correct
- Implement a `wiki_lint` or `wiki_validate` tool that checks for broken links, contradictions, orphan pages
- Skills should include a "verify your work" step that calls `wiki_lint` after ingestion
- Log every ingestion run with source → pages created/updated mapping for auditability

**Phase:** Phase 1 (wiki_link tool) + Phase 2 (lint skill) + Phase 3 (pipeline verification step)

---

### P9. Naming Collision and Deduplication Failure 🟢

An agent ingesting a document about "API Standards" might create `api-standards.md` while `api-standard.md` already exists. Without deduplication, the wiki accumulates near-duplicate pages that fragment knowledge.

**Warning signs:**
- Wiki has `cache.md` and `caching.md` covering the same concept
- `wiki_search` returns multiple results for the same entity/concept
- The reference skill's `-source` suffix workaround (line 46–47 of `second-brain-ingest/SKILL.md`) indicates this is a known issue

**Prevention strategy:**
- `wiki_write` should check for similar filenames (fuzzy match) and warn or reject
- `wiki_search` should be called before every `wiki_write` to check if a page already exists
- Skills must enforce: "always search before creating a new page"
- Consider canonical ID approach: frontmatter `id` field that survives renames

**Phase:** Phase 1 (wiki_search + wiki_write validation) + Phase 2 (skill enforcement)

---

### P10. Wikilink Format Inconsistency Across Agents 🟡

Different LLMs produce wikilinks in different formats: `[[API Standard]]`, `[[api-standard]]`, `[[api-standard.md]]`, `[[Api Standard]]`. Without normalization, the wiki accumulates broken links.

**Warning signs:**
- Same page linked as `[[api-standard]]` in one note and `[[API Standard]]` in another
- Wikilink navigation works for some links but not others
- Agent creates links that Tolaria's wikilink parser doesn't recognize

**Prevention strategy:**
- `wiki_link` tool must normalize all wikilinks to the canonical format (kebab-case, no `.md`, matching Tolaria's parser)
- `wiki_update` should normalize any wikilinks in the content before writing
- Document the exact wikilink format in MCP tool response: "Links must be `[[kebab-case-filename]]`"
- Test against Tolaria's actual wikilink parser (the one used by the editor for navigation)

**Phase:** Phase 1 (MCP Tool Implementation)

---

## 4. Tauri / Rust Backend Pitfalls

### P11. File Watcher Storm During Bulk Ingestion 🟢

Tolaria's `vault_watcher.rs` monitors the vault directory and emits events to the webview on every file change. A single ingestion run that creates/updates 10–15 files (the expected count per PROJECT.md reference skill) will trigger 10–15 file watch events, causing the UI to reload the vault cache repeatedly.

**Warning signs:**
- UI flickers or becomes unresponsive during ingestion
- Vault cache rebuilds multiple times in quick succession
- Performance degradation proportional to number of files touched per ingestion

**Prevention strategy:**
- Implement debounced batch notifications: collect file changes over a 500ms window, then emit one event
- Or: MCP tools should signal "batch operation in progress" to temporarily suppress watcher events
- Consider a `wiki_batch` tool that wraps multiple operations and emits a single `vault_changed` event at the end
- The existing `emitUiAction('vault_changed', ...)` in [`tool-service.js` L84](file:///home/dangnd/code/github/tolaria/mcp-server/tool-service.js#L84) fires per operation — this needs batching

**Phase:** Phase 1 (MCP Tool Implementation) — affects user experience during ingestion

---

### P12. Search Performance Degrades With Wiki Size 🟡

Both the Rust search (`search.rs` — walks filesystem with `WalkDir`) and the MCP server search ([`vault.js` L133–154](file:///home/dangnd/code/github/tolaria/mcp-server/vault.js#L133-L154) — iterates all files) are O(n) per query. An agent doing search-before-create for each entity (10–15 per ingestion) means 10–15 full vault scans.

**Warning signs:**
- Ingestion slows down as wiki grows beyond 500 notes
- Agent timeouts during `wiki_search` calls
- Users report "ingestion used to be fast, now it takes minutes"

**Prevention strategy:**
- For Phase 1: accept O(n) search but set reasonable limits (max 10 results, early termination)
- For Phase 2+: add an in-memory title/path index that `wiki_search` queries first
- Consider caching the file listing between calls within a single ingestion session
- Monitor search latency per call in MCP tool responses (`elapsed_ms` like `SearchResponse` in [`search.rs`](file:///home/dangnd/code/github/tolaria/src-tauri/src/search.rs#L15-L21))

**Phase:** Phase 1 (acceptable), Phase 3 (optimization required for large wikis)

---

### P13. Path Traversal in MCP Tool Arguments 🟢

MCP tools receive file paths from LLM agents. An agent (or a prompt injection attack via ingested content) could craft paths like `../../.ssh/id_rsa` or `/etc/passwd` to escape the vault boundary.

**Warning signs:**
- N/A — this is a design-time concern, not a runtime detection issue

**Prevention strategy:**
- The existing `resolveVaultNotePath` in [`vault.js` L28–43](file:///home/dangnd/code/github/tolaria/mcp-server/vault.js#L28-L43) already validates paths stay inside the vault via `realpath` + `isVaultRelativePath` — **reuse this pattern for ALL new wiki tools**
- Never construct file paths by simple concatenation — always resolve and validate
- New wiki tools (wiki_search, wiki_list, wiki_link) must inherit the same vault boundary check
- Add explicit tests for path traversal attempts (`../`, symlinks, absolute paths)

**Phase:** Phase 1 (MCP Tool Implementation) — security is not deferrable

---

### P14. Node.js Runtime Dependency Fragility 🟡

MCP tools run in Node.js (or Bun) discovered at runtime via [`runtime.rs`](file:///home/dangnd/code/github/tolaria/src-tauri/src/mcp/runtime.rs). The runtime discovery logic already handles NVM, mise, asdf, volta, and linuxbrew — but adding complex wiki tools (e.g., with npm dependencies for markdown parsing) increases the surface area for "works on my machine" failures.

**Warning signs:**
- New wiki tools require npm packages not bundled with `mcp-server/`
- MCP server fails on some user machines due to missing native modules
- `gray-matter` (already used in `vault.js`) works, but adding heavier deps doesn't

**Prevention strategy:**
- Keep wiki tool dependencies minimal — reuse `gray-matter` for frontmatter, use built-in Node.js APIs for everything else
- Bundle all dependencies in `mcp-server/` — never rely on global npm packages
- Test with both Node.js and Bun (the runtime module supports both)
- No native/compiled npm modules — pure JS only

**Phase:** Phase 1 (MCP Tool Implementation)

---

## 5. Ingestion Pipeline Pitfalls

### P15. No Idempotency — Re-ingesting Same Source Creates Duplicates 🟢

If an agent ingests the same source document twice (e.g., user runs ingestion, then runs it again), the pipeline must not create duplicate wiki pages or append duplicate content to existing pages.

**Warning signs:**
- Same source ingested twice produces duplicate entity/concept pages
- Existing pages have repeated sections from re-ingestion
- No way to tell if a source has already been ingested

**Prevention strategy:**
- Track ingestion state via frontmatter: `sources: [original-filename.md]` on every wiki page (the reference skill already does this)
- `wiki_search` by source filename before creating new pages
- `wiki_update` should be a full replace (with mtime check), not append, for content sections
- Skills must enforce: "check if source already ingested before proceeding"
- Consider a manifest file (e.g., `_ingest-log.md`) that records what has been processed

**Phase:** Phase 2 (Skill Development) + Phase 3 (Pipeline Orchestration)

---

### P16. Flattening Document Structure During Ingestion 🟡

LLMs tend to "flatten" structured documents (tables, nested lists, code blocks) into prose. When the source has important tabular data or hierarchical structure, flattening loses critical information.

**Warning signs:**
- Wiki pages from table-heavy sources miss the table structure
- Code examples from source documents are paraphrased instead of quoted
- Hierarchical relationships from the source are lost in flat bullet lists

**Prevention strategy:**
- Skills should instruct: "Preserve tables, code blocks, and hierarchical lists from the source. Do not paraphrase structured content."
- `wiki_write`/`wiki_update` should accept markdown content as-is (already the case — they write raw strings)
- Include examples of good vs. bad structure preservation in skills

**Phase:** Phase 2 (Skill Development)

---

### P17. Unbounded Tool Calls During Ingestion 🟡

An ingestion of a dense source document could trigger the agent to create/update 20+ pages, each requiring multiple MCP tool calls (search + read + write/update + link). Without bounds, this becomes a very long, expensive agent run that's hard to monitor or recover from.

**Warning signs:**
- Single ingestion runs for 10+ minutes
- Agent creates dozens of trivial pages for minor mentions
- Token costs per ingestion are unpredictable

**Prevention strategy:**
- Skills should set explicit limits: "Create at most 15 wiki pages per source"
- Skills should prioritize: "Only create pages for entities/concepts with substantial coverage (>2 paragraphs in source)"
- Consider a "plan then execute" pattern: agent first proposes a list of pages to create/update, user confirms, then agent executes
- Track tool call count in pipeline orchestration — alert if exceeding threshold

**Phase:** Phase 3 (Pipeline Orchestration)

---

### P18. No Rollback on Partial Failure 🟡

If ingestion creates 5 pages successfully then fails on the 6th (e.g., disk full, mtime conflict, MCP disconnect), the wiki is left in an inconsistent state: some pages exist and reference pages that were never created.

**Warning signs:**
- Broken wikilinks pointing to pages that should have been created but weren't
- Partially ingested sources with incomplete entity/concept coverage
- No way to "undo" a failed ingestion

**Prevention strategy:**
- Git integration is the natural rollback mechanism — Tolaria already has auto-commit
- Skills should instruct: "Commit (or request commit) after successful ingestion"
- On failure, the ingest log should record partial state so the agent can resume
- Consider making `wiki_write`/`wiki_update` return a "batch ID" that groups related changes for potential rollback via git
- The existing auto-save/auto-sync hooks ([`useAutoGit.ts`](file:///home/dangnd/code/github/tolaria/src/hooks/useAutoGit.ts)) could conflict with batch operations — coordinate with auto-commit timing

**Phase:** Phase 3 (Pipeline Orchestration)

---

## 6. Integration & Compatibility Pitfalls

### P19. Conflicting with Tolaria's Auto-Save / Auto-Sync 🟢

Tolaria has 4 hooks that coordinate saving: `useEditorSave`, `useAppSave`, `useAutoSync`, `useAutoGit` (see [CONCERNS.md §4.5](file:///home/dangnd/code/github/tolaria/.planning/codebase/CONCERNS.md#L173-L187)). MCP tool writes bypass the editor entirely — they write directly to disk. This can cause:
- Auto-save overwriting MCP tool changes with stale editor content
- File watcher detecting MCP changes and reloading the editor mid-edit
- Auto-commit creating commits during an in-progress ingestion

**Warning signs:**
- User has a note open in the editor, agent updates it via MCP, editor overwrites with old content
- Git history shows interleaved "user edit" and "agent ingestion" commits that conflict
- File watcher triggers editor reload during active editing

**Prevention strategy:**
- MCP tool writes should trigger `vault_changed` events that the editor respects (already partially implemented via `emitUiAction`)
- Consider a "lock" mechanism: MCP batch operations suppress editor auto-save for affected files
- At minimum, document the interaction: "Do not have a note open in the editor while the agent is updating it via MCP"
- Test the full cycle: user editing + agent writing + file watcher + auto-save

**Phase:** Phase 1 (MCP Tool Implementation) — this is the riskiest integration point

---

### P20. Agent-Agnostic Claim Not Tested 🟡

PROJECT.md requires "agent-agnostic design — skills and MCP tools work with any LLM." But each LLM interprets tool descriptions and skill instructions differently. Claude follows detailed instructions well but may over-interpret. GPT-4o tends to abbreviate. Gemini may skip steps.

**Warning signs:**
- Pipeline works perfectly with Claude but produces poor results with Gemini
- Skills rely on LLM-specific behaviors (e.g., Claude's system prompt handling)
- No test matrix across LLMs

**Prevention strategy:**
- Test the full pipeline with at least 3 LLMs: Claude (Antigravity/Claude Code), Gemini (Gemini CLI), and GPT (if supported)
- Keep skill instructions simple and explicit — avoid relying on "smart" interpretation
- MCP tool descriptions should be self-contained (don't assume the LLM has read the skill)
- Use structured output constraints where possible (JSON Schema in tool parameters)

**Phase:** Phase 2 (Skill Development) + Phase 3 (Pipeline Orchestration)

---

### P21. MCP Registration Across Multiple Agent Configs 🟡

Tolaria registers MCP tools in multiple config files (see [`mcp.rs` L233–241](file:///home/dangnd/code/github/tolaria/src-tauri/src/mcp.rs#L233-L241)): `.claude.json`, `.claude/mcp.json`, `.gemini/config/mcp_config.json`, `.cursor/mcp.json`, `.config/mcp/mcp.json`. Adding new wiki tools requires updating the registration logic to include them in all configs.

**Warning signs:**
- Wiki tools visible in Claude but not in Gemini
- New tools added but not registered in some config files
- Registration tests only cover one config format

**Prevention strategy:**
- Wiki tools should be part of the same MCP server instance — no separate registration needed
- Verify by testing: after adding wiki tools to `tool-service.js`, confirm they appear in all agent platforms
- Don't create a separate MCP server for wiki tools — extend the existing one

**Phase:** Phase 1 (MCP Tool Implementation)

---

## 7. Code Health Pitfalls

### P22. Adding to the `mcp.rs` God File 🟡

[`mcp.rs`](file:///home/dangnd/code/github/tolaria/src-tauri/src/mcp.rs) is already 1174 lines (flagged in [CONCERNS.md §1](file:///home/dangnd/code/github/tolaria/.planning/codebase/CONCERNS.md#L7-L41)). Adding wiki-specific MCP logic directly to this file will worsen the existing structural debt and likely fail CodeScene gates.

**Warning signs:**
- PR adds 200+ lines to `mcp.rs`
- CodeScene hotspot threshold exceeded
- Wiki tool logic mixed with MCP server management logic

**Prevention strategy:**
- Wiki tools live in `mcp-server/tool-service.js` (Node.js layer), NOT in `mcp.rs` (Rust layer)
- `mcp.rs` should need zero changes — it manages server lifecycle, not tool logic
- If Rust-side changes are needed, create a new module (e.g., `src-tauri/src/mcp/wiki.rs`)
- Follow the existing separation: Rust spawns the process, Node.js implements the tools

**Phase:** Phase 1 (MCP Tool Implementation)

---

### P23. Insufficient Test Coverage for MCP Tools 🟡

The existing `mcp-server/tool-service.test.js` tests tool service behavior, but wiki tools introduce new edge cases: concurrent writes, path traversal, frontmatter parsing, wikilink validation. If test coverage for new tools is low, bugs will surface in production where they're hardest to debug.

**Warning signs:**
- New wiki tools have <80% line coverage
- No tests for error paths (file not found, permission denied, mtime conflict)
- No integration tests that exercise the full MCP JSON-RPC transport

**Prevention strategy:**
- Every wiki tool must have unit tests covering: happy path, file not found, permission denied, path traversal attempt, concurrent write conflict
- Add integration tests that call tools via the actual JSON-RPC bridge (not just function calls)
- Rust backend: ≥85% line coverage enforced by `cargo llvm-cov --fail-under-lines 85`
- Node.js: match the existing test patterns in `tool-service.test.js`

**Phase:** Phase 1 (MCP Tool Implementation) — tests ship with code

---

## Summary: Top 10 Pitfalls by Impact

| # | Pitfall | Severity | Phase to Address |
|---|---------|----------|-----------------|
| 1 | **P19** Auto-save/auto-sync conflict with MCP writes | 🔴 Critical | Phase 1 |
| 2 | **P4** Missing optimistic locking (expectedMtime) | 🔴 Critical | Phase 1 |
| 3 | **P8** Error amplification — hallucinated links persist | 🟠 High | Phase 1 + 2 |
| 4 | **P13** Path traversal in MCP tool arguments | 🟠 High | Phase 1 |
| 5 | **P9** Naming collision and deduplication failure | 🟠 High | Phase 1 + 2 |
| 6 | **P5** Skills coupled to specific wiki structure | 🟠 High | Phase 2 |
| 7 | **P11** File watcher storm during bulk ingestion | 🟡 Medium | Phase 1 |
| 8 | **P2** stdout corruption in MCP server | 🟡 Medium | Phase 1 |
| 9 | **P15** No idempotency on re-ingestion | 🟡 Medium | Phase 2 + 3 |
| 10 | **P18** No rollback on partial failure | 🟡 Medium | Phase 3 |

---

*Wiki ingestion pipeline pitfalls analysis: 2026-08-10*
