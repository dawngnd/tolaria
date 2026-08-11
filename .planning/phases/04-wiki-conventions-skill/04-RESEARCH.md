# Phase 04: Wiki Conventions Skill — Research

**Researched:** 2026-08-11
**Phase requirement IDs:** SKILL-02, INFRA-04, INFRA-05

## Executive Summary

Phase 4 delivers the `wiki-conventions` skill at `.agents/skills/wiki-conventions/SKILL.md`. This skill teaches LLM agents how to adhere to per-wiki naming conventions, folder structures, YAML frontmatter schemas, and wikilink formats.

## Detailed Findings

### 1. Skill Format & Location
- **Path**: `.agents/skills/wiki-conventions/SKILL.md`
- **Frontmatter**: Standard YAML with `name` and `description` fields
- **Structure**: Purpose, config discovery, naming rules, directory mapping, frontmatter schemas, wikilink rules, defaults, MCP tool guidance

### 2. Agent-Agnostic Design (INFRA-04)
- Standard Markdown + YAML frontmatter — no platform-specific commands
- Works across Antigravity, Claude Code, Gemini CLI, Codex, Cursor
- Agents discover via `.agents/skills/wiki-conventions/SKILL.md`

### 3. Conventions Config Schema (INFRA-05)
- **Config file**: `.wiki-conventions.yaml` in wiki root
- **Format**: YAML
- **Schema sections**:
  - `naming`: case (kebab-case/flat-prefix/snake_case/TitleCase), collision suffix
  - `directories`: per-type directory mapping (sources, entities, concepts, synthesis, default)
  - `frontmatter`: global required fields + per-type required fields
  - `wikilinks`: format (kebab-case-slug/title), omit_extension boolean
  - `language`: primary language code

### 4. Zero-Config Defaults
- Naming: kebab-case filenames with `.md`
- Directories: `wiki/` subdirectories if present, otherwise vault root
- Frontmatter: type, created, updated, tags, sources
- Wikilinks: `[[kebab-case-slug]]` omitting `.md`

### 5. Existing Wiki Structure (demo-vault-v2)
- Flat directory with prefix-based naming: `person-luca-rossi.md`, `procedure-sponsor-onboarding.md`
- PascalCase types: `type: Person`, `type: Procedure`
- Demonstrates why per-wiki config is essential

### 6. MCP Tools Reference
Skill guides agents to use all 9 `wiki_*` tools:
- `wiki_list`/`wiki_search`: Check existing notes, avoid collisions
- `wiki_read`: Inspect content/frontmatter
- `wiki_write`: Create compliant notes
- `wiki_update`: Update with optimistic locking
- `wiki_frontmatter_get`/`set`/`append`: Surgical frontmatter ops
- `wiki_link`: Verify wikilink graph integrity

### 7. Implementation Strategy
1. Create `.agents/skills/wiki-conventions/SKILL.md` with full instruction set
2. Create `demo-vault-v2/.wiki-conventions.yaml` demonstrating config
3. Validate agent can apply rules in both zero-config and custom config modes

## Risks
- Malformed YAML config: instruct agent to fall back to defaults on parse error
- Cross-platform differences: use only standard Markdown and MCP tool calls

## RESEARCH COMPLETE
