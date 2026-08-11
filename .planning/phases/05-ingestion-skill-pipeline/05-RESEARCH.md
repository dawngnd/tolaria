# Phase 05: Ingestion Skill & Pipeline — Research

**Researched:** 2026-08-11
**Phase requirement IDs:** SKILL-01, SKILL-03

## Executive Summary

Phase 5 delivers the `wiki-ingest` skill at `.agents/skills/wiki-ingest/SKILL.md` plus the ingestion log format. The skill guides LLM agents through: reading raw sources, checking re-ingestion logs, discussing takeaways with users, detecting duplicates via `wiki_search`, creating/updating wiki pages per conventions, verifying wikilink graph, and writing log entries.

## Detailed Findings

### 1. Skill Integration with Phase 4
- Reuses config discovery from `wiki-conventions` skill
- Agents execute `wiki-conventions` rules before any file creation/update
- Path: `.agents/skills/wiki-ingest/SKILL.md` with YAML frontmatter

### 2. Ingestion Log Format (SKILL-03)
- **Location**: `wiki/log.md` (configurable in `.wiki-conventions.yaml`)
- **Format**: Markdown with structured sections per entry:
  ```markdown
  ## [YYYY-MM-DD] source-filename.md
  - **source**: source-filename.md
  - **date**: YYYY-MM-DD
  - **status**: completed
  - **created**: [list of paths]
  - **updated**: [list of paths]
  ```
- **Re-ingestion**: Read log, scan for source filename, ask user to skip or re-process

### 3. Pipeline Workflow (9 Steps)
1. Source discovery & re-ingestion check
2. Read & analyze source content
3. **User discussion checkpoint** — present takeaways, wait for confirmation
4. Load wiki conventions
5. Duplicate detection via `wiki_search`
6. Create source summary page
7. Create/update entity & concept pages
8. Wikilink graph verification via `wiki_link(mode: "broken")`
9. Update log & report results

### 4. Duplicate Detection
- `wiki_search(query: "X")` before creating any page
- If exists: update via `wiki_read` + `wiki_update` + `wiki_frontmatter_append`
- If not: create via `wiki_write` with convention-compliant filename

### 5. MCP Tool Usage (All 9 Tools)
| Tool | Pipeline Stage |
|------|---------------|
| `wiki_read` | Source reading, config, log, existing pages |
| `wiki_write` | New page creation |
| `wiki_update` | Page updates, log updates |
| `wiki_search` | Duplicate detection |
| `wiki_list` | Directory listing |
| `wiki_link` | Graph verification |
| `wiki_frontmatter_get` | Field inspection |
| `wiki_frontmatter_set` | Surgical field updates |
| `wiki_frontmatter_append` | Add sources/tags to lists |

### 6. User Interaction Checkpoints
- **Checkpoint A**: Re-ingestion alert (source already in log)
- **Checkpoint B**: Ingestion plan discussion (takeaways + proposed changes)

## Risks
- Agent bypassing user discussion: bold warnings in SKILL.md
- Stale writes: always capture mtime before updates
- Log parsing: standardized section headers for deterministic search

## RESEARCH COMPLETE
