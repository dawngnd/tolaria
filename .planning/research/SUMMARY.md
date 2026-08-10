# Project Research Summary

**Analysis Date:** 2026-08-10
**Scope:** Wiki Ingestion Pipeline for Tolaria
**Sources:** 4 research documents (Stack, Features, Architecture, Pitfalls)

---

## Key Findings

### Stack

| Decision | Choice | Confidence |
|----------|--------|------------|
| MCP tool runtime | **Extend existing JS MCP server** — don't rewrite to Rust (`rmcp`) | 95% |
| Skill format | **SKILL.md with YAML frontmatter** — agent-agnostic, no runtime deps | 98% |
| Search infrastructure | **Keep brute-force for now** — plan tantivy migration for >5000 files | 85% |
| Wikilink parsing | **Regex in JS** (`/\[\[([^\]|]+?)(?:\|[^\]]*?)?\]\]/g`) — no markdown parser needed | 90% |
| New dependencies | **Zero** — no new npm or Cargo deps required | 95% |
| Per-wiki config | **AGENTS.md at vault root** — already supported | 90% |

**Key insight:** The entire pipeline can be built by extending existing infrastructure. No new dependencies, no Rust-side changes, no architecture rewrites. The JS MCP server (`mcp-server/`) is the sole tool runtime; Rust handles only subprocess lifecycle and config registration.

### Features

**Table Stakes (P0 — must ship):**

| Feature | Effort | Existing Leverage |
|---------|--------|-------------------|
| `wiki_read` | Low | Reuse `get_note` directly (no new tool) |
| `wiki_write` | Low | Wraps `createNote` + naming/frontmatter validation |
| `wiki_update` | Low | Wraps `updateNote` + frontmatter merge + mtime guard |
| `wiki_search` | Low | Extends `searchNotes` + frontmatter filtering |
| `wiki_list` | Low | Extends `get_vault_context` + structured metadata |
| Ingest skill | Medium | Generalize `second-brain-ingest` |
| Conventions skill | Medium | New — parameterizes wiki structure |
| Ingestion log | Low | Validated pattern from existing `log.md` |

**Differentiators (P1–P2):**

| Feature | Value | Status |
|---------|-------|--------|
| `wiki_link` (graph ops) | High | New tool — backlinks, orphans, broken links |
| Frontmatter CRUD via MCP | High | Low effort — wraps existing `frontmatter_cmds.rs` |
| Bidirectional UI ↔ Agent sync | High | **Already implemented** (`vault_changed` events) |
| Optimistic concurrency | Medium | **Already implemented** (`expectedMtime`) |
| Agent instructions per vault | Medium | **Already implemented** (`agent-instructions.js`) |
| Wiki-agnostic convention system | High | Requires design — conventions per-vault |
| Dedup-aware ingestion | Medium | Depends on search quality |

**Anti-features (deliberately NOT built):** PDF/DOCX parsing, vector embeddings, multi-agent concurrent ingestion, custom LLM fine-tuning, UI-driven workflow, graph database, auto-scheduled ingestion.

### Architecture

**Component structure:** Three-layer design with clear boundaries:

1. **MCP Tools (JS)** — `wiki.js` (new module) + extensions to `tool-service.js` and `index.js`
2. **Agent Skills (Markdown)** — `wiki-ingest` (pipeline) + `wiki-conventions` (knowledge)
3. **Pipeline Orchestration** — Skill composition: orient → analyze → plan → execute → link → verify

**Critical architectural decision:** `wiki_read` should NOT be a separate tool — reuse existing `get_note` (90% confidence). This prevents tool proliferation, which degrades agent performance at >15 tools.

**Build order:**
- Week 1: Foundation — `wiki.js` module, `wiki_list`, `wiki_search` (read-only, low-risk)
- Week 2: Write tools — `wiki_write`, `wiki_update`, `wiki_link` (need thorough testing)
- Week 3: Skills — `wiki-conventions`, `wiki-ingest` (depends on all tools)
- Week 4: Integration — multi-platform testing, performance profiling

### Risks

**Top 10 pitfalls ranked by severity:**

| # | Pitfall | Severity | Phase |
|---|---------|----------|-------|
| 1 | Auto-save/auto-sync conflict with MCP writes (P19) | 🔴 Critical | 1 |
| 2 | Missing optimistic locking in `wiki_update` (P4) | 🔴 Critical | 1 |
| 3 | Hallucinated wikilinks become persistent errors (P8) | 🟠 High | 1+2 |
| 4 | Path traversal in MCP tool arguments (P13) | 🟠 High | 1 |
| 5 | Naming collision / deduplication failure (P9) | 🟠 High | 1+2 |
| 6 | Skills coupled to specific wiki structure (P5) | 🟠 High | 2 |
| 7 | File watcher storm during bulk ingestion (P11) | 🟡 Medium | 1 |
| 8 | stdout corruption in MCP server (P2) | 🟡 Medium | 1 |
| 9 | No idempotency on re-ingestion (P15) | 🟡 Medium | 2+3 |
| 10 | No rollback on partial failure (P18) | 🟡 Medium | 3 |

**Most dangerous risk:** P19 (auto-save conflict) — Tolaria has 4 save hooks (`useEditorSave`, `useAppSave`, `useAutoSync`, `useAutoGit`) that can overwrite MCP tool changes. This is the riskiest integration point and must be addressed in Phase 1.

---

## Implications for Roadmap

### Phase Structure Should Follow the Build Dependency Graph

Research strongly supports a **4-phase approach** aligned with the architecture's dependency chain:

```
Phase 1: MCP Tools (read-only first, then write)
    ↓
Phase 2: Agent Skills (conventions, then ingest)
    ↓
Phase 3: Pipeline Orchestration (end-to-end flow)
    ↓
Phase 4: Multi-Platform Integration Testing
```

### Phase 1 Is Overloaded with Critical Risks

Five of the top 7 pitfalls must be addressed in Phase 1. This means Phase 1 needs **defensive engineering time** beyond just "build tools":

- Auto-save conflict mitigation (P19) → test the full cycle: user editing + agent writing + file watcher
- Optimistic locking enforcement (P4) → `expectedMtime` required on all write tools
- Path traversal defense (P13) → reuse `resolveVaultNotePath` pattern on all new tools
- stdout hygiene (P2) → lint rule banning `console.log` in `mcp-server/`
- File watcher debouncing (P11) → batch `vault_changed` events during ingestion

### Read-Only Tools Should Ship First

Architecture research recommends building `wiki_list` and `wiki_search` before any write tools. These can be tested against real vaults immediately with zero data risk, and they validate the `wiki.js` module structure before write tools depend on it.

### Skills Cannot Be Written Until All Tools Exist

The `wiki-ingest` skill references all 5+ MCP tools by name. Skill development is blocked on tool completion. However, `wiki-conventions` is independent and can be drafted in parallel with Phase 1.

### The "Compiled Knowledge" Pattern Shapes Everything

The incremental compilation model (heavy processing at ingest, lightweight retrieval at query) means:
- Ingestion quality is paramount — errors persist in the wiki
- Search performance at query time is less critical than at ingest time
- The ingestion log is not optional — it's the audit trail for a write-heavy system

### Zero New Dependencies Is a Strategic Advantage

No new npm or Cargo deps means: no supply chain risk, no binary size increase, no "works on my machine" failures. The roadmap should explicitly protect this constraint — any phase that proposes new deps needs strong justification.

---

## Cross-Cutting Themes

### 1. Extend, Don't Rebuild

Every research dimension converges on the same conclusion: the existing infrastructure is sufficient. The JS MCP server, `vault.js` file operations, frontmatter parsing, wikilink support, path validation, and UI bridge are all mature and tested. New work is **extension**, not creation. This dramatically reduces risk and timeline.

### 2. Agent-Tool Boundary Is Critical

Three separate research dimensions flag the agent ↔ tool interface as the highest-leverage design surface:
- **Stack:** Tool descriptions must be LLM-consumable, not human-oriented
- **Features:** Tool proliferation (>15 tools) degrades agent performance
- **Pitfalls:** Vague descriptions (P3), stdout corruption (P2), and missing locking (P4) all occur at this boundary

### 3. Wiki-Agnosticism vs. Battle-Tested Reference

There's a productive tension between:
- The **wiki-agnostic requirement** (conventions must be parameterized per-vault)
- The **battle-tested reference implementation** (`second-brain-ingest` with hardcoded Vietnamese, specific directories, specific frontmatter)

The resolution: extract the reference implementation's *patterns* (source separation, contradiction handling, human-in-the-loop) while parameterizing its *specifics* (language, directory names, frontmatter schema). The conventions skill is the abstraction layer.

### 4. Persistence Makes Errors Expensive

Unlike RAG (where errors are transient query results), wiki ingestion creates **persistent artifacts**. Hallucinated wikilinks, duplicate pages, and incorrect merges compound over time. This theme drives several decisions:
- Optimistic locking is non-negotiable (P4)
- Link validation after every ingestion (P8)
- Search-before-create as a skill-level requirement (P9)
- Ingestion log for auditability (table stakes feature)
- Git as the natural rollback mechanism (P18)

### 5. Desktop App Integration Is Both Advantage and Risk

Tolaria's position as a Tauri desktop app provides unique differentiators (real-time UI sync, native file access, built-in frontmatter/wikilink parsing) but also unique risks (auto-save conflicts, file watcher storms, 4 competing save hooks). The roadmap must allocate explicit time for integration testing of the agent ↔ desktop interaction.

---

## Sources

| File | Dimension | Lines | Key Contribution |
|------|-----------|-------|------------------|
| [STACK.md](file:///home/dangnd/code/github/tolaria/.planning/research/STACK.md) | Stack & Dependencies | 300 | Technology choices, what NOT to use |
| [FEATURES.md](file:///home/dangnd/code/github/tolaria/.planning/research/FEATURES.md) | Feature Landscape | 372 | Table stakes vs differentiators vs anti-features |
| [ARCHITECTURE.md](file:///home/dangnd/code/github/tolaria/.planning/research/ARCHITECTURE.md) | Component Structure | 676 | Module design, data flow, build order |
| [PITFALLS.md](file:///home/dangnd/code/github/tolaria/.planning/research/PITFALLS.md) | Risk Analysis | 477 | 23 pitfalls ranked by severity and phase |

---

*Research synthesis: 2026-08-10*
