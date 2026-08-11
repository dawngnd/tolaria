---
name: wiki-ingest
description: >
  Guides agents through end-to-end wiki ingestion: read a source document,
  discuss key takeaways with the user, extract entities and concepts,
  detect duplicates, create or update wiki pages following conventions,
  verify wikilink integrity, and record the ingestion in a log.
---

# Wiki Ingestion Skill

## 1. Purpose

This skill drives the full ingestion pipeline: source document → wiki pages. It orchestrates all 9 `wiki_*` MCP tools and integrates with the `wiki-conventions` skill for naming, directory, frontmatter, and wikilink rules.

The skill is agent-agnostic — it works identically across any LLM agent platform. No platform-specific commands or instructions are included.

**Never proceed past a checkpoint without explicit user confirmation.**

## 2. Prerequisites

The `wiki-conventions` skill must be available at `.agents/skills/wiki-conventions/SKILL.md`. The wiki must have MCP tools accessible (all 9 `wiki_*` tools listed below).

### Available MCP Tools

1. `wiki_list` — discover pages and directory structure
2. `wiki_search` — full-text search for duplicate detection
3. `wiki_read` — read page content, frontmatter, mtime
4. `wiki_write` — create new pages (refuses overwrite)
5. `wiki_update` — update existing pages with optimistic locking
6. `wiki_link` — query wikilink graph (backlinks, broken, orphans)
7. `wiki_frontmatter_get` — read frontmatter fields as JSON
8. `wiki_frontmatter_set` — surgically update a frontmatter field
9. `wiki_frontmatter_append` — append to list-valued frontmatter fields

## 3. Ingestion Log

### Location

The ingestion log lives at `wiki/log.md` inside the wiki root. If the file doesn't exist, create it with the initial template (see Section 3.1).

### Format

Each ingestion is a level-2 heading with structured bullet points:

```markdown
## [YYYY-MM-DD] source-filename.md
- **source**: source-filename.md
- **date**: YYYY-MM-DD
- **status**: completed
- **created**:
  - path/to/new-page-1.md
  - path/to/new-page-2.md
- **updated**:
  - path/to/existing-page.md
```

### Re-ingestion Detection

Search the log content for the source filename. If found, trigger Checkpoint A (Section 5.1).

### 3.1 Initial Log Template

When creating `wiki/log.md` for the first time, use this template:

```markdown
---
type: log
created: YYYY-MM-DD
updated: YYYY-MM-DD
---

# Ingestion Log

<!-- Entries are prepended below this line, newest first -->
```

## 4. The 9-Step Pipeline

### 4.1 Source Discovery & Re-Ingestion Check

1. Receive the source document path from the user.
2. Read the ingestion log (`wiki/log.md`) using `wiki_read`. If the file doesn't exist, note that this is the first ingestion and skip the re-ingestion check.
3. Search the log content for the source filename (exact match on the `**source**:` field).
4. If found → go to **Checkpoint A** (Section 5.1).
5. If not found → proceed to Step 4.2.

### 4.2 Read & Analyze Source Content

1. Read the source document (use filesystem read or `wiki_read` if the source is inside the wiki).
2. Identify:
   - Key takeaways and main ideas (3–7 bullet points)
   - Entities (people, organizations, systems, products)
   - Concepts (topics, procedures, responsibilities, areas)
   - Relationships between entities and concepts
3. Prepare a structured summary for user review.

### 4.3 🛑 CHECKPOINT B — Ingestion Plan Discussion

**⚠️ MANDATORY: Do NOT proceed without explicit user confirmation.**

Present to the user:

1. Source document summary (key takeaways)
2. Proposed entities to create or update (with proposed page names)
3. Proposed concepts to create or update (with proposed page names)
4. Proposed relationships and wikilinks

Ask the user:

- "Do you agree with these takeaways?"
- "Should I create/update these pages?"
- "Any entities or concepts to add or remove?"

Wait for explicit confirmation before proceeding.

**The user MUST explicitly confirm before any wiki modifications are made. Do not interpret silence or ambiguity as confirmation.**

### 4.4 Load Wiki Conventions

1. Execute the config discovery algorithm from the `wiki-conventions` skill (Section 2 of that skill).
2. Read `.wiki-conventions.yaml` from the wiki root. If not found, use zero-config defaults.
3. Cache the conventions for use in subsequent steps: naming rules, directory mapping, frontmatter schema, wikilink format.

### 4.5 Duplicate Detection

For each proposed page (from Step 4.3):

1. Generate the candidate filename using naming conventions (case strategy + directory mapping).
2. Call `wiki_search(query: "<page-title-or-slug>")` to check for existing pages about the same topic.
3. Call `wiki_list(pathPrefix: "<target-directory>")` to verify no exact filename collision.
4. Classify each proposed page as:
   - **CREATE** — no existing page found; will use `wiki_write`
   - **UPDATE** — existing page found; will use `wiki_read` + `wiki_update`

Report the classification to the user as part of the ingestion plan (already approved at Checkpoint B, but duplicates may change the plan). If duplicates materially change the plan (e.g., most pages become updates instead of creates), briefly confirm with the user.

### 4.6 Create Source Summary Page

1. Create a summary page for the source document itself.
2. Filename: apply naming conventions with type `source` (e.g., `sources/source-document-title.md`).
3. Frontmatter: include all `global_required` fields. Set `type: Source`. Add `source_file: <original-filename>`.
4. Content: key takeaways from Step 4.2, wikilinks to all entity/concept pages that will be created/updated.
5. Use `wiki_write` to create the page.
6. Record the path for the log entry.

### 4.7 Create/Update Entity & Concept Pages

Process each page from the duplicate detection results (Step 4.5):

**For CREATE pages:**

1. Generate filename and resolve directory per conventions.
2. Build frontmatter with all required fields (`global_required` + `per_type`).
3. Write markdown body with wikilinks to related pages (using configured format).
4. Call `wiki_write(path, content, frontmatter)`.
5. Record the path as "created" for the log entry.

**For UPDATE pages:**

1. Call `wiki_read(path)` to get current content, frontmatter, and `mtime`.
2. Merge new information into existing content (append, don't overwrite existing prose).
3. Call `wiki_update(path, content, expectedMtime)` with the mtime from step 1.
4. Use `wiki_frontmatter_append` to add the source to the page's `sources` list: `wiki_frontmatter_append(path, "sources", "[[source-page-slug]]")`.
5. Record the path as "updated" for the log entry.

### 4.8 Wikilink Graph Verification

1. Call `wiki_link(mode: "broken")` to find any broken wikilinks introduced during ingestion.
2. For each broken link:
   - If it points to a page that should exist but wasn't created, create it (mini create flow: conventions → `wiki_write`).
   - If it's a typo or incorrect slug, fix the reference in the referring page using `wiki_read` + `wiki_update`.
3. Call `wiki_link(mode: "orphans")` to check if any newly created pages are orphaned (not linked from anywhere). If so, add wikilinks from the source summary page or related pages.

### 4.9 Update Log & Report Results

1. Read the current log file with `wiki_read("wiki/log.md")` to get its content and `mtime`.
2. Prepend a new log entry (after the `<!-- Entries are prepended below this line, newest first -->` comment) with:

   ```markdown
   ## [YYYY-MM-DD] source-filename.md
   - **source**: source-filename.md
   - **date**: YYYY-MM-DD
   - **status**: completed
   - **created**:
     - path/to/created-page-1.md
     - path/to/created-page-2.md
   - **updated**:
     - path/to/updated-page.md
   ```

3. Call `wiki_update("wiki/log.md", updatedContent, expectedMtime)`.
4. Update the log's frontmatter `updated` field to today's date using `wiki_frontmatter_set`.
5. Report to the user:
   - Number of pages created and their paths
   - Number of pages updated and their paths
   - Any broken links that were fixed
   - Any issues encountered

## 5. User Checkpoints

### 5.1 🛑 CHECKPOINT A — Re-Ingestion Alert

Triggered when the source filename is found in the ingestion log.

Present to the user:

- "This source has been ingested before."
- Show the previous log entry (date, pages created, pages updated).
- Ask: "Would you like to **skip** this source, or **re-process** it?"

If **skip**: stop the pipeline, report "Skipped — source already ingested on [date]."

If **re-process**: proceed to Step 4.2. The log will receive a new entry (append, not replace). Updated pages will be merged, not overwritten.

### 5.2 🛑 CHECKPOINT B — Ingestion Plan Discussion

(Defined inline in Step 4.3 above.)

This checkpoint is the primary safeguard against the agent making unwanted changes to the wiki.

**The user MUST explicitly confirm before any wiki modifications are made. Do not interpret silence or ambiguity as confirmation.**

## 6. Error Handling

- **Optimistic lock conflict**: If `wiki_update` fails due to stale `expectedMtime`, re-read the page with `wiki_read`, re-merge changes, and retry once. If it fails again, report to the user.
- **`wiki_write` refusal** (file exists): The page was likely created by another process. Switch to the UPDATE flow (read → merge → update).
- **Missing conventions config**: Fall back to zero-config defaults (Section 7 of `wiki-conventions` skill). Log a note but continue.
- **Partial failure**: If the pipeline fails mid-execution, ensure the log entry records `status: partial` with the pages completed so far. Report the failure to the user with the list of completed and pending pages.

## 7. Reversibility

- All page creations can be reversed by deleting the created files.
- All page updates preserve the original content via optimistic locking — no silent overwrites.
- Log entries are append-only — previous entries are never modified.
- If a full rollback is needed, the log entry lists all created and updated paths for manual review.
