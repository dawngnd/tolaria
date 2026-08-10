# Stack Research: Wiki Ingestion Pipeline

**Analysis Date:** 2026-08-10
**Dimension:** Stack — MCP tools, skill format, search infrastructure
**Feeds into:** Roadmap creation

---

## Executive Summary

Tolaria's existing MCP server is a **Node.js stdio process** (`mcp-server/index.js`) using `@modelcontextprotocol/sdk ^1.0.0`. The Rust side (`src-tauri/src/mcp/` + `src-tauri/src/mcp.rs`) handles only **config registration** (writing to `~/.claude.json`, `~/.gemini/config/mcp_config.json`, etc.) and **runtime discovery** (finding Node/Bun binaries). It does not implement MCP tool logic — all tool handlers live in JavaScript (`vault.js`, `tool-service.js`).

The wiki ingestion pipeline needs 6 new MCP tools and 2+ agent skills. This document prescribes the stack choices for both layers.

---

## Layer 1 — MCP Tools (Runtime Environment)

### Key Decision: Keep JavaScript MCP Server, Don't Rewrite to Rust

**Recommendation:** Extend the existing `mcp-server/` JavaScript codebase.
**Confidence:** 95% — HIGH

#### Rationale

| Factor | Stay in JS | Rewrite to Rust (`rmcp`) |
|--------|-----------|------------------------|
| Existing infra | ✅ Full MCP server with stdio, WebSocket bridge, tool-service pattern, tests | 🔴 Zero — would need to build from scratch |
| MCP SDK maturity | ✅ `@modelcontextprotocol/sdk` at 1.30.0, battle-tested | ⚠️ `rmcp` at 3.x, newer, fewer production examples in Tauri context |
| Tauri integration | ✅ Works now — Rust spawns JS subprocess, communicates over WS bridge | 🔴 Would need new IPC pattern to embed MCP server in Tauri process |
| Dev velocity | ✅ Add tools as handler functions in existing patterns | 🔴 ~2 weeks just to replicate current infra |
| File I/O needs | ✅ Node.js `fs` is native and efficient for markdown CRUD | ✅ Rust `std::fs` is faster but wiki files are small |
| Risk | ✅ Incremental, backward-compatible | 🔴 Breaking change to MCP architecture |

#### What NOT to use

- **`rmcp` crate (Rust MCP SDK)** — Not yet. The existing MCP server is JS-based with a well-tested stdio transport and WS bridge. Porting to Rust would mean rewriting `index.js`, `tool-service.js`, `vault.js`, `ws-bridge.js`, and the entire Node.js test suite. The ROI is negative for this milestone. Revisit when/if Tolaria needs a pure-Rust MCP server (e.g., for mobile or wasm targets).
- **`tauri-plugin-mcp-bridge`** — Community Tauri plugins for MCP are immature. Tolaria already has a purpose-built bridge (`ws-bridge.js` on port 9710/9711) that handles vault path routing and UI signaling. Don't replace it.
- **Streamable HTTP transport** — Overkill for a local desktop app. stdio is the right transport for local agent-to-app communication.

### Specific Dependencies

#### Keep (no changes needed)

| Package | Version | Purpose |
|---------|---------|---------|
| `@modelcontextprotocol/sdk` | `^1.0.0` (resolves to 1.30.0) | MCP server runtime. Stay on v1.x line — it receives maintenance for 6+ months post v2.0 release. Upgrade to `@modelcontextprotocol/server` v2 in a future milestone. |
| `gray-matter` | `^4.0.3` | Frontmatter parsing in JS (matches Rust-side `gray_matter 0.2`). Essential for wiki_read/wiki_write. |
| `ws` | `^8.20.1` | WebSocket client for UI bridge communication. Stable. |

#### Add for wiki tools

| Package | Version | Purpose | Confidence |
|---------|---------|---------|------------|
| (none) | — | No new npm dependencies needed for wiki CRUD tools | 95% |

> **Note:** The 6 wiki tools (`wiki_search`, `wiki_read`, `wiki_write`, `wiki_update`, `wiki_list`, `wiki_link`) map directly onto existing patterns in `vault.js` and `tool-service.js`. The `searchNotes`, `getNote`, `createNote`, `updateNote` functions already exist. New tools will extend these with wiki-specific logic (wikilink parsing, frontmatter conventions, folder structure awareness).

### Rust-Side Changes (Minimal)

The Rust backend (`src-tauri/src/mcp.rs` and `src-tauri/src/mcp/`) requires **no changes** for new MCP tools. The Rust code only handles:
- Config registration in external AI tool JSON files
- Node.js/Bun runtime discovery
- WebSocket bridge process spawning
- MCP server directory resolution

All MCP tool logic lives in the JS subprocess. New wiki tools are added in JS only.

---

## Layer 2 — Agent Skills (Markdown Format)

### Skill Format: SKILL.md with YAML Frontmatter

**Recommendation:** Use the `SKILL.md` standard (already used by Tolaria's AGENTS.md ecosystem).
**Confidence:** 98% — VERY HIGH

#### Format Specification

```
skills/
├── wiki-ingest/
│   ├── SKILL.md          # Required: metadata + procedural instructions
│   └── references/       # Optional: wiki convention templates
│       ├── naming.md
│       └── frontmatter.md
└── wiki-conventions/
    └── SKILL.md          # Required: wiki-specific formatting rules
```

#### SKILL.md Structure

```markdown
---
name: wiki-ingest
description: >
  Ingest a source document into a wiki folder using Tolaria MCP tools.
  Use when the user says "ingest this", "add to wiki", "process source",
  or wants to incorporate new material into a wiki.
metadata:
  version: "1.0"
  author: tolaria
---

# Wiki Ingest

[Procedural instructions for the agent...]
```

#### Why this format

1. **Agent-agnostic** — Works with Claude Code, Gemini CLI, Antigravity CLI, OpenCode, and any agent that reads markdown. The YAML frontmatter `description` field is the trigger surface.
2. **Battle-tested** — The existing `llm-wiki` plugin (`second-brain-ingest`) proves this format works for document ingestion. This project generalizes it.
3. **Progressive disclosure** — `references/` directory lets skills load extra context only when needed, preventing token bloat.
4. **No runtime dependency** — Skills are pure markdown. No scripts, no build steps, no SDK.

#### What NOT to use

- **JSON skill definitions** — Less readable by LLMs, harder to maintain, no progressive disclosure.
- **Programmatic skill APIs** — Ties skills to a specific agent platform. Kills the "agent-agnostic" requirement.
- **Embedded tool schemas in skills** — MCP tool schemas belong in the MCP server, not in skills. Skills should reference tools by name and describe when/how to use them.

### Skill Design Principles

| Principle | Implementation |
|-----------|---------------|
| Wiki-agnostic | Skills reference MCP tools generically. Wiki-specific conventions (naming, frontmatter schema) live in a separate `wiki-conventions` skill that loads per-wiki rules from an `AGENTS.md` or `.wiki-config.md` in the vault root. |
| Composable | `wiki-ingest` calls `wiki-conventions` as a sub-skill. Each skill is independently useful. |
| Testable | Skills can be validated by feeding them to any LLM and checking output structure. |
| Portable | Same skill works whether installed as a Claude Code plugin, a Gemini CLI skill, or read from disk by any agent. |

---

## Layer 3 — Search Infrastructure

### Current State

Tolaria has **two separate search implementations**:
1. **Rust (`search.rs`)** — Brute-force `walkdir` + string matching. Used by the frontend UI.
2. **JavaScript (`vault.js`)** — Brute-force `opendir` + string matching. Used by MCP tools.

Both are O(n) scans over all markdown files. This works for personal wikis (<5000 files) but becomes the bottleneck for `wiki_search` with large vaults.

### Recommendation: Keep brute-force for now, plan tantivy migration

**Confidence:** 85% — HIGH

#### For this milestone: No search infrastructure changes

The existing search in `vault.js` (used by `searchNotes` MCP tool) is sufficient for wiki ingestion:
- Ingestion typically searches by exact title or wikilink target, not fuzzy full-text
- `wiki_search` can use the existing `searchNotes` pattern with minor enhancements (filter by frontmatter type, search by wikilink target)
- Personal wikis are small enough that O(n) scan completes in <100ms

#### Future milestone: tantivy (when >5000 files or fuzzy search needed)

| Component | Recommendation | Version |
|-----------|---------------|---------|
| Search engine | `tantivy` | `0.24+` |
| Integration | Rust-side index built from vault watcher events, exposed to JS MCP server via IPC | — |
| Transport | New Tauri command (`search_vault_index`) called by MCP tools via WS bridge | — |

**Why tantivy over alternatives:**
- Written in Rust — native integration with Tauri backend
- BM25 scoring, phrase queries, faceted search
- In-memory index option for small vaults, mmap for large ones
- Already used by Quickwit, ParadeDB — production-proven

**Why NOT now:**
- Adds ~5MB to binary size
- Requires index build/update lifecycle management
- Current search is "good enough" for ingestion use case

---

## Wikilink Parsing

### Current State

The existing MCP server (`vault.js`) reads frontmatter via `gray-matter` but has no wikilink extraction. The frontend handles wikilink navigation in ProseMirror/BlockNote.

### Recommendation: Add wikilink parsing in JavaScript MCP server

**Confidence:** 90% — HIGH

| Approach | Implementation |
|----------|---------------|
| Parser | Regex-based extraction of `[[target]]` and `[[target|display]]` patterns |
| Location | New utility function in `vault.js` or dedicated `wikilink.js` module |
| No new dependency | Standard regex is sufficient — wikilink syntax is simple and well-defined |

**What NOT to use:**
- **`markdown-it` or `remark` parser** — Full markdown parsing is overkill for extracting `[[...]]` patterns. The existing codebase doesn't use these libraries.
- **Rust-side wikilink parsing** — Would require IPC overhead. Keep it in JS alongside the other MCP tool logic.

Regex pattern:
```javascript
const WIKILINK_RE = /\[\[([^\]|]+?)(?:\|[^\]]*?)?\]\]/g
```

This extracts the target (before `|`) from all wikilinks in a document, which is what `wiki_link` needs for querying backlinks, validating links, and building the link graph.

---

## Configuration & Convention Files

### Per-Wiki Configuration

**Recommendation:** Use `AGENTS.md` at vault root (already supported by Tolaria MCP tools).
**Confidence:** 90% — HIGH

The existing `get_vault_context` tool reads `AGENTS.md` from vault roots via `agent-instructions.js`. Wiki-specific conventions (naming rules, frontmatter schema, folder structure) should be defined in this file, read by the `wiki-conventions` skill.

No new configuration file format needed. If a vault doesn't have `AGENTS.md`, the skill uses sensible defaults.

---

## New Dependencies Summary

### JavaScript (mcp-server/package.json)

**No new npm dependencies required.** All wiki tools can be built with:
- Existing `@modelcontextprotocol/sdk` (MCP protocol)
- Existing `gray-matter` (frontmatter parsing)
- Existing `ws` (UI bridge)
- Node.js built-in `fs`, `path` (file operations)
- Standard regex (wikilink parsing)

### Rust (src-tauri/Cargo.toml)

**No new Rust dependencies required.** The Rust backend is not involved in MCP tool logic.

### Agent Skills

**No dependencies.** Skills are pure markdown files.

---

## What NOT to Use — Complete List

| Technology | Why Not |
|-----------|---------|
| `rmcp` (Rust MCP SDK) | Existing MCP server is JS. Rewrite has negative ROI for this milestone. |
| `tauri-plugin-mcp-bridge` | Immature. Tolaria's custom WS bridge is purpose-built and tested. |
| `@modelcontextprotocol/server` v2 | Too new (July 2026). Stay on v1.x until it stabilizes. |
| `tantivy` (search engine) | Not needed yet — brute-force search is sufficient for personal wikis. |
| `markdown-it` / `remark` | Full markdown parsing is overkill for wikilink extraction. |
| JSON skill format | Less readable by LLMs, not agent-agnostic in practice. |
| Programmatic skill APIs | Ties skills to a specific agent runtime. |
| Streamable HTTP transport | Overkill for local desktop app. stdio is correct. |
| Custom frontmatter format | `gray-matter` YAML frontmatter is already standardized in the codebase. |

---

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| `@modelcontextprotocol/sdk` v1.x EOL before migration | Low (6+ month maintenance window) | Medium | Pin version, plan v2 migration as separate milestone |
| Brute-force search too slow for large wikis | Low (personal wikis are small) | Medium | tantivy migration path documented above |
| Wikilink regex misses edge cases | Medium | Low | Comprehensive test suite, progressive enhancement |
| Skills not portable across agent platforms | Very Low | High | SKILL.md is the de facto standard — validated with Claude Code, Gemini CLI, Antigravity CLI |
| MCP tool schema drift between agents | Low | Medium | Follow MCP spec strictly; test with multiple agents |

---

## Architecture Alignment

This stack aligns with the existing codebase architecture:

```
┌──────────────────────────────────────────────────────┐
│                   Agent (any LLM)                     │
│          reads SKILL.md for procedural knowledge      │
├──────────────────────────────────────────────────────┤
│                   MCP Protocol (stdio)                │
├──────────────────────────────────────────────────────┤
│              mcp-server/ (Node.js)                    │
│  ┌────────────┬─────────────┬──────────────────────┐ │
│  │ index.js   │ tool-svc.js │ vault.js             │ │
│  │ (existing) │ (existing)  │ (extend for wiki)    │ │
│  └────────────┴─────────────┴──────────────────────┘ │
│                    ↕ WebSocket (9710/9711)            │
├──────────────────────────────────────────────────────┤
│              Tauri Backend (Rust)                     │
│  ┌────────────┬─────────────┬──────────────────────┐ │
│  │ mcp.rs     │ mcp/        │ search.rs            │ │
│  │ (config    │ (runtime    │ (UI search -         │ │
│  │  register) │  discovery) │  no changes)         │ │
│  └────────────┴─────────────┴──────────────────────┘ │
├──────────────────────────────────────────────────────┤
│              React Frontend                           │
│         (no changes for this milestone)               │
└──────────────────────────────────────────────────────┘
```

---

*Stack research: 2026-08-10*
