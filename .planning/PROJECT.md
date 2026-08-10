# Wiki Ingestion Pipeline

## What This Is

A document ingestion pipeline for Tolaria that enables any LLM agent to act as a "librarian" — reading source documents and intelligently creating/updating wiki files in any wiki folder managed by Tolaria. The pipeline consists of MCP tools (exposed by Tolaria's Tauri backend) for wiki CRUD operations and agent skills that teach the agent how to perform ingestion effectively.

## Core Value

Any LLM agent can ingest a source document and produce well-structured, properly interlinked wiki pages — without needing wiki-specific training or manual intervention.

## Requirements

### Validated

<!-- Inferred from existing codebase -->

- ✓ Tolaria can view/edit markdown files in vault folders — existing
- ✓ MCP infrastructure exists in Tauri backend (`src-tauri/src/mcp/`) — existing
- ✓ MCP tool registration/removal commands exist (`register_mcp_tools`, `remove_mcp_tools`) — existing
- ✓ Wikilink parsing and navigation works in the editor — existing
- ✓ Frontmatter parsing works (gray_matter crate) — existing
- ✓ File watching and sync between backend/frontend works — existing

### Active

- [ ] MCP tool: `wiki_search` — search files/content in wiki folder
- [ ] MCP tool: `wiki_read` — read wiki file content including frontmatter
- [ ] MCP tool: `wiki_write` — create new wiki file with proper structure
- [ ] MCP tool: `wiki_update` — update/merge content into existing wiki file
- [ ] MCP tool: `wiki_list` — list wiki folder structure and metadata
- [ ] MCP tool: `wiki_link` — manage wikilinks between files (add, query, validate)
- [ ] Ingest skill — guides agent through full ingestion workflow (analyze source → decide actions → execute via MCP tools)
- [ ] Wiki conventions skill — teaches agent naming, frontmatter, wikilink format per wiki
- [ ] Pipeline orchestration — standardized flow from source document to wiki output
- [ ] Agent-agnostic design — skills and MCP tools work with any LLM (Gemini, Claude, GPT, etc.)

### Out of Scope

- Tolaria UI changes for ingestion — pipeline is agent-driven, not UI-driven
- Custom LLM fine-tuning — skills provide enough context for any general LLM
- Real-time collaboration — single-agent ingestion for now
- Document format conversion (PDF/DOCX parsing) — input is text/markdown; format conversion is upstream responsibility

## Context

Tolaria is a Tauri desktop app (React + Rust) for managing personal knowledge wikis. It already has:
- Rich markdown editing (BlockNote/ProseMirror)
- MCP server infrastructure in Rust (`src-tauri/src/mcp/`)
- Git integration for version control
- File watching for live sync
- Wikilink navigation between notes

The existing `llm-wiki` plugin (`second-brain-ingest` skill) provides a reference implementation but is tightly coupled to a specific wiki structure. This project generalizes that into a reusable pipeline with proper MCP tool separation.

**Architecture vision:**
- **Layer 1 — MCP Tools** (Rust/Tauri): Low-level wiki operations exposed as MCP tools. Agent-agnostic, stateless, composable.
- **Layer 2 — Skills** (Markdown): Procedural knowledge for agents. Teaches HOW to use MCP tools for ingestion. Includes conventions, naming rules, linking strategies.
- **Layer 3 — Pipeline** (Skill orchestration): End-to-end flow from source document to wiki output. Coordinates skills and MCP tools.

## Constraints

- **Runtime**: MCP tools must run within Tolaria's Tauri backend (Rust)
- **Agent-agnostic**: Skills must work with any LLM agent platform (Antigravity, Claude Code, Gemini CLI, etc.)
- **Wiki-agnostic**: Pipeline must work with any wiki folder structure, not just one specific layout
- **Existing MCP patterns**: Must follow Tolaria's existing MCP infrastructure patterns in `src-tauri/src/mcp/`
- **Code health**: Tolaria enforces CodeScene and Codacy gates — all new code must pass

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| MCP tools in Tauri backend | Reuse existing MCP infrastructure; native file access; consistent with app architecture | — Pending |
| Agent-agnostic skills (Markdown) | Maximum portability; any LLM can read skill instructions | — Pending |
| Separate MCP tools from skill logic | Clean separation of capabilities (tools) vs knowledge (skills); tools are reusable beyond ingestion | — Pending |
| Wiki-agnostic design | Same pipeline works for any wiki folder structure | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-08-10 after initialization*
