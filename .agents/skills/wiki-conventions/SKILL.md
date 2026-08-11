---
name: wiki-conventions
description: >
  Teaches agents per-wiki naming rules, directory structure,
  frontmatter schemas, and wikilink formatting. Reads configuration
  from .wiki-conventions.yaml in each wiki root, falling back to
  sensible zero-config defaults.
---

# Wiki Conventions Skill

## 1. Purpose

This skill ensures every wiki page you create or update follows the wiki's naming conventions, directory layout, frontmatter schema, and wikilink format. Consistent conventions make the wiki navigable by both humans and automated tools.

Conventions are **per-wiki** — they are loaded from a configuration file in each wiki root, not hardcoded into this skill. Different wikis may use different naming styles, directory structures, and frontmatter schemas.

This skill is **agent-agnostic**: it uses only standard Markdown, YAML, and MCP tool calls. It works identically across any LLM agent platform — no platform-specific instructions are included.

## 2. Config Discovery Algorithm

Before creating or updating any wiki page, follow this algorithm:

1. Look for `.wiki-conventions.yaml` in the wiki root directory (the vault root passed to MCP tools).
2. If found, parse the YAML file. On parse error, log a warning and fall back to zero-config defaults (Section 7).
3. If not found, use zero-config defaults (Section 7).
4. Never hardcode conventions — always re-read the config when starting a new session. The config may change between sessions.

## 3. Naming Rules

The `naming` section of the config controls how filenames are generated from page titles.

### Config Fields

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `case` | string | `kebab-case` | Filename casing strategy |
| `collision_suffix` | string | `numeric` | How to handle filename collisions |

### Case Strategies

| Case | Pattern | Example |
|------|---------|---------|
| `kebab-case` | `my-topic-name.md` | `quarterly-planning.md` |
| `flat-prefix` | `{type-lowercase}-{slug}.md` | `person-luca-rossi.md` |
| `snake_case` | `my_topic_name.md` | `quarterly_planning.md` |
| `TitleCase` | `MyTopicName.md` | `QuarterlyPlanning.md` |

Always use the `.md` extension.

### Collision Avoidance

When creating a new page, you **must** check for filename collisions before writing:

1. Generate the candidate filename from the page title using the configured `case` strategy.
2. Call `wiki_search` with the candidate filename (without `.md` extension) as the `query` to check for existing pages with similar names.
3. Call `wiki_list` with the target directory as `pathPrefix` and verify no file with the exact candidate path exists in the results.
4. If a collision is found, append the collision suffix. For `numeric` (the default), append `-2` to the filename stem (e.g., `my-topic-2.md`).
5. Increment the suffix until no collision is detected: `-2`, `-3`, `-4`, etc.
6. Only proceed with `wiki_write` once you have confirmed the path is free.

## 4. Directory Mapping

The `directories` section maps page types to directory paths relative to the wiki root.

### Config Fields

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `sources` | string | `""` | Directory for source pages |
| `entities` | string | `""` | Directory for entity pages |
| `concepts` | string | `""` | Directory for concept pages |
| `synthesis` | string | `""` | Directory for synthesis pages |
| `default` | string | `""` | Fallback directory for unlisted types |

You may also define custom type-to-directory mappings beyond these standard keys.

### Example Config

```yaml
directories:
  sources: sources/
  entities: entities/
  concepts: concepts/
  synthesis: synthesis/
  default: ""  # wiki root
```

### Behavior

- **Zero-config**: if no `directories` section exists, place all pages in the wiki root (flat structure).
- If the configured directory for a type doesn't exist yet, create the page there anyway — `wiki_write` creates parent directories automatically.
- When a page's type is not listed in the `directories` map, use the `default` directory.

## 5. Frontmatter Schemas

The `frontmatter` section defines which YAML frontmatter fields are required on wiki pages.

### Config Fields

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `global_required` | list | `[type, created, updated, tags, sources]` | Fields required on every page |
| `per_type` | map | `{}` | Additional required fields per page type |

### Example Config

```yaml
frontmatter:
  global_required:
    - type
    - created
    - updated
  per_type:
    Person:
      - aliases
      - tier
    Procedure:
      - aliases
      - belongs_to
      - owner
      - cadence
    Responsibility:
      - aliases
      - belongs_to
      - status
```

### Rules

- **Date format**: use ISO 8601 (`YYYY-MM-DD`) for all date fields (`created`, `updated`, `date`).
- **Type values**: use PascalCase matching the wiki's type system (e.g., `Person`, `Procedure`, `Topic`, `Responsibility`).
- When creating a page, include all `global_required` fields plus any `per_type` fields for the page's type.
- When updating a page, check for missing required fields and add them.

## 6. Wikilink Rules

The `wikilinks` section controls how wikilinks are formatted in page content and frontmatter.

### Config Fields

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `format` | string | `slug` | Wikilink display format |
| `omit_extension` | boolean | `true` | Whether to omit `.md` from wikilinks |
| `alias_format` | string | `wikilink` | How aliases appear in frontmatter |

### Format Options

| Format | Pattern | Example |
|--------|---------|---------|
| `slug` | `[[kebab-case-slug]]` | `[[person-luca-rossi]]` |
| `title` | `[[Display Title]]` | `[[Luca Rossi]]` |

### Alias Format Options

| Format | Pattern | Example |
|--------|---------|---------|
| `wikilink` | `"[[Display Name]]"` | `"[[Luca Rossi]]"` |
| `plain` | `"Display Name"` | `"Luca Rossi"` |

### Rules

- In the markdown body, use `[[slug]]` or `[[Title]]` depending on the configured `format`.
- When `omit_extension` is `true` (the default), write `[[person-luca-rossi]]` not `[[person-luca-rossi.md]]`.
- Relationship-valued frontmatter fields (like `belongs_to`, `has_measures`, `owner`) use wikilink format: `"[[target-slug]]"`.
- List-valued relationship fields use YAML list syntax with each item as a wikilink:
  ```yaml
  has_measures:
    - "[[measure-sponsorship-mrr]]"
    - "[[measure-close-rate]]"
  ```

## 7. Zero-Config Defaults

When no `.wiki-conventions.yaml` file is found in the wiki root, use these defaults:

| Setting | Default Value |
|---------|---------------|
| `naming.case` | `kebab-case` |
| `naming.collision_suffix` | `numeric` |
| `directories.*` | `""` (wiki root — flat structure) |
| `frontmatter.global_required` | `[type, created, updated, tags, sources]` |
| `frontmatter.per_type` | `{}` (no type-specific fields enforced) |
| `wikilinks.format` | `slug` |
| `wikilinks.omit_extension` | `true` |
| `wikilinks.alias_format` | `wikilink` |
| `language` | `en` |

These defaults produce a flat wiki with kebab-case filenames, slug-based wikilinks, and a minimal frontmatter schema. They work well for any wiki that hasn't opted into a custom configuration.

## 8. MCP Tool Usage Guide

All wiki operations use the `wiki_*` MCP tools. Below is guidance for each tool in typical workflow order.

### 8.1. `wiki_list`

**When to use:** Discover existing pages, check directory structure, verify naming patterns, and browse paginated results.

**Key parameters:**
- `pathPrefix` (string) — filter results to pages under this directory prefix (e.g., `"projects/"`)
- `filterField` (string) — frontmatter field name to filter by (e.g., `"type"`)
- `filterValue` (string) — required value of the `filterField` to include a page
- `limit` (number) — maximum number of results (default: 50)
- `offset` (number) — number of results to skip for pagination (default: 0)

**Example call:**
```json
{
  "tool": "wiki_list",
  "arguments": {
    "pathPrefix": "",
    "filterField": "type",
    "filterValue": "Person",
    "limit": 50
  }
}
```

### 8.2. `wiki_search`

**When to use:** Check for existing content before creating a new page. Essential for collision detection — search by candidate filename to verify no page with that name exists.

**Key parameters:**
- `query` (string, required) — case-insensitive search query string
- `pathPrefix` (string) — restrict search to pages under this directory prefix
- `limit` (number) — maximum number of results (default: 10)

**Example call:**
```json
{
  "tool": "wiki_search",
  "arguments": {
    "query": "person-luca-rossi",
    "limit": 5
  }
}
```

### 8.3. `wiki_read`

**When to use:** Read existing page content and parsed frontmatter. Use the returned `mtime` value for subsequent `wiki_update` calls (optimistic locking).

**Key parameters:**
- `path` (string, required) — relative path to the wiki page (e.g., `"person-luca-rossi.md"`)
- `vaultPath` (string) — optional target vault root when multiple vaults are active

**Example call:**
```json
{
  "tool": "wiki_read",
  "arguments": {
    "path": "person-luca-rossi.md"
  }
}
```

### 8.4. `wiki_write`

**When to use:** Create a new page following conventions (naming, directory, frontmatter). Refuses to overwrite existing files — use `wiki_update` for edits. Always run collision checks (Section 3) before calling this tool.

**Key parameters:**
- `path` (string, required) — relative path for the new wiki page (must end in `.md`)
- `content` (string, required) — markdown body content (without frontmatter)
- `frontmatter` (object) — YAML frontmatter as a JSON object
- `vaultPath` (string) — optional target vault root when multiple vaults are active

**Example call:**
```json
{
  "tool": "wiki_write",
  "arguments": {
    "path": "person-jane-doe.md",
    "content": "# Jane Doe\n\nNew team member joining the product team.",
    "frontmatter": {
      "type": "Person",
      "aliases": ["[[Jane Doe]]"],
      "tier": "2nd"
    }
  }
}
```

### 8.5. `wiki_update`

**When to use:** Update an existing page. Pass `expectedMtime` from a prior `wiki_read` call for optimistic concurrency — the update fails if the file changed since you read it, preventing data loss.

**Key parameters:**
- `path` (string, required) — relative path to the existing wiki page
- `content` (string, required) — new markdown body content (without frontmatter)
- `expectedMtime` (number) — the `mtime` value from `wiki_read`; strongly recommended to prevent lost writes
- `frontmatter` (object) — YAML frontmatter as a JSON object; replaces existing frontmatter when provided
- `vaultPath` (string) — optional target vault root when multiple vaults are active

**Example call:**
```json
{
  "tool": "wiki_update",
  "arguments": {
    "path": "person-luca-rossi.md",
    "content": "# Luca Rossi\n\nOwns the Laputa product work and the sponsorships pipeline.",
    "expectedMtime": 1704067200000,
    "frontmatter": {
      "type": "Person",
      "aliases": ["[[Luca Rossi]]"],
      "tier": "1st"
    }
  }
}
```

### 8.6. `wiki_frontmatter_get`

**When to use:** Read frontmatter to check compliance with the conventions schema, or retrieve a specific field value. Returns parsed YAML as structured JSON.

**Key parameters:**
- `path` (string, required) — relative path to the wiki page
- `key` (string) — optional specific frontmatter field name; omit to get all fields
- `vaultPath` (string) — optional target vault root when multiple vaults are active

**Example call:**
```json
{
  "tool": "wiki_frontmatter_get",
  "arguments": {
    "path": "person-luca-rossi.md",
    "key": "tier"
  }
}
```

### 8.7. `wiki_frontmatter_set`

**When to use:** Fix or update a single frontmatter field without rewriting the entire page. Supports optimistic locking via `expectedMtime`. Set `value` to `null` to delete a field.

**Key parameters:**
- `path` (string, required) — relative path to the wiki page
- `key` (string, required) — frontmatter field name to set (e.g., `"status"`, `"type"`)
- `value` (any) — new value for the field; use `null` to delete; can be string, number, boolean, array, or object
- `expectedMtime` (number) — optional `mtime` from `wiki_read` or `wiki_frontmatter_get` for optimistic concurrency
- `vaultPath` (string) — optional target vault root when multiple vaults are active

**Example call:**
```json
{
  "tool": "wiki_frontmatter_set",
  "arguments": {
    "path": "responsibility-sponsorships.md",
    "key": "status",
    "value": "Active",
    "expectedMtime": 1704067200000
  }
}
```

### 8.8. `wiki_frontmatter_append`

**When to use:** Add a value to list-valued frontmatter fields (e.g., tags, aliases, relationship lists). Automatically converts scalar fields to arrays. Deduplicates by default.

**Key parameters:**
- `path` (string, required) — relative path to the wiki page
- `key` (string, required) — frontmatter field name to append to (e.g., `"tags"`, `"aliases"`)
- `value` (any, required) — value to append to the list (typically a string)
- `unique` (boolean) — if `true` (default), skips appending if the value already exists in the list
- `expectedMtime` (number) — optional `mtime` for optimistic concurrency
- `vaultPath` (string) — optional target vault root when multiple vaults are active

**Example call:**
```json
{
  "tool": "wiki_frontmatter_append",
  "arguments": {
    "path": "responsibility-sponsorships.md",
    "key": "has_procedures",
    "value": "[[procedure-new-workflow]]",
    "unique": true
  }
}
```

### 8.9. `wiki_link`

**When to use:** Verify wikilink integrity after creating or updating pages. Check for broken links, find orphaned pages, or explore the link graph.

**Key parameters:**
- `mode` (string) — query mode: `"backlinks"`, `"outlinks"`, `"orphans"`, `"broken"`, or `"all"` (default)
- `target` (string) — target page for `backlinks`/`outlinks` mode (e.g., `"person-luca-rossi"`); not needed for `orphans`/`broken`/`all` modes

**Example call:**
```json
{
  "tool": "wiki_link",
  "arguments": {
    "mode": "broken"
  }
}
```

## 9. Step-by-Step: Creating a New Wiki Page

Follow this workflow when creating a new wiki page:

1. **Load conventions**: Read `.wiki-conventions.yaml` from the wiki root using the config discovery algorithm (Section 2). If not found, use zero-config defaults (Section 7).
2. **Determine page type**: Identify the page type from context (e.g., `Person`, `Procedure`, `Topic`, `Responsibility`, `Measure`).
3. **Generate filename**: Apply the naming rules from the config (Section 3). For `flat-prefix`, use `{type-lowercase}-{slug}.md`. For `kebab-case`, use `{slug}.md`.
4. **Resolve directory**: Look up the target directory from the `directories` map by type. If the type is not listed, use the `default` directory.
5. **Collision check**: Call `wiki_search` with the candidate filename (without extension) as the query. Then call `wiki_list` with the target directory as `pathPrefix` to verify no file with the exact candidate path exists. If a collision is found, apply the collision suffix strategy (Section 3).
6. **Build frontmatter**: Include all `global_required` fields plus any `per_type` fields for this page's type. Set `type` to the PascalCase type name. Set date fields to today's date in ISO 8601 format.
7. **Create the page**: Call `wiki_write` with the resolved path, markdown content, and frontmatter object.
8. **Add wikilinks**: In the body content, use the configured wikilink format (Section 6) to reference other pages.
9. **Verify links**: Call `wiki_link` with `mode: "broken"` to confirm no broken links were introduced by the new page.
10. **Update related pages**: If the new page should be referenced from existing pages, use `wiki_read` to get the current content and `mtime`, then `wiki_update` to add wikilinks to the new page.

## 10. Step-by-Step: Updating an Existing Wiki Page

Follow this workflow when updating an existing wiki page:

1. **Load conventions**: Read `.wiki-conventions.yaml` from the wiki root using the config discovery algorithm (Section 2). If not found, use zero-config defaults (Section 7).
2. **Read current state**: Call `wiki_read` to get the page's current content, frontmatter, and `mtime`. Save the `mtime` — you will need it for the update call.
3. **Check frontmatter compliance**: Compare the page's existing frontmatter against the required fields (`global_required` + `per_type` for this page's type). Note any missing fields.
4. **Edit content**: Make the necessary changes to the markdown body while preserving the wikilink format defined in the conventions.
5. **Update the page**: Call `wiki_update` with the new content, updated frontmatter, and the `expectedMtime` from step 2.
6. **Surgical field updates**: For single-field changes, prefer `wiki_frontmatter_set` or `wiki_frontmatter_append` over a full page update. These tools are more targeted and reduce the risk of accidental content changes.
7. **Verify links**: Call `wiki_link` with `mode: "broken"` to confirm no broken links were introduced by the update.
