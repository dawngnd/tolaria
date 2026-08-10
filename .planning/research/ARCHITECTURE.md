# Architecture Research: Wiki Ingestion Pipeline

**Analysis Date:** 2026-08-10
**Dimension:** Architecture — MCP tool layers + agent skill layers in Tauri app
**Status:** Complete

---

## Executive Summary

Tolaria's wiki ingestion pipeline spans three layers: **MCP tools** (JS, run as a Node/Bun subprocess), **agent skills** (markdown), and **pipeline orchestration** (skill composition). The existing MCP infrastructure is mature and well-tested — new wiki tools should extend the existing JS-based MCP server pattern, not introduce a parallel Rust-native tool system. Skills are pure markdown instructions that any LLM agent can consume.

> [!IMPORTANT]
> The MCP server is **JavaScript** running as a child process, not Rust compiled into Tauri. The Rust side only handles runtime discovery, subprocess lifecycle, and config registration. All tool logic lives in `mcp-server/*.js`.

---

## 1. Current Architecture Analysis

### 1.1 Component Map

```mermaid
graph TB
    subgraph "External AI Agent"
        Agent["LLM Agent<br/>(Claude, Gemini, etc.)"]
        Skills["Agent Skills<br/>(Markdown instructions)"]
    end

    subgraph "MCP Server (Node.js subprocess)"
        StdioTransport["StdioServerTransport"]
        McpIndex["index.js<br/>MCP SDK Server"]
        ToolService["tool-service.js<br/>Tool orchestration"]
        VaultOps["vault.js<br/>File operations"]
        VaultPath["vault-path.js<br/>Path resolution"]
    end

    subgraph "WebSocket Bridge (Node.js subprocess)"
        WsBridge["ws-bridge.js<br/>Port 9710: tool calls<br/>Port 9711: UI actions"]
    end

    subgraph "Tauri Backend (Rust)"
        McpMod["mcp.rs<br/>Config registration"]
        McpRuntime["mcp/runtime.rs<br/>Runtime discovery"]
        McpSubprocess["mcp/subprocess.rs<br/>Env sanitization"]
        VaultWatcher["vault_watcher.rs<br/>File change events"]
        Search["search.rs<br/>Full-text search"]
        Frontmatter["frontmatter/<br/>YAML parsing"]
        Commands["commands/<br/>Tauri IPC"]
    end

    subgraph "Frontend (React + TypeScript)"
        WebView["React SPA"]
        VaultLoader["useVaultLoader"]
        WsClient["WebSocket client<br/>Port 9711"]
    end

    Agent -->|"stdio (MCP protocol)"| McpIndex
    Agent -.->|"reads"| Skills
    McpIndex --> ToolService
    ToolService --> VaultOps
    ToolService --> VaultPath
    McpIndex -->|"WebSocket client"| WsBridge
    WsBridge -->|"broadcast UI actions"| WsClient
    WsClient --> WebView
    Commands -->|"spawns"| WsBridge
    Commands -->|"registers config"| McpMod
    McpMod --> McpRuntime
    McpMod --> McpSubprocess
    VaultWatcher -->|"Tauri events"| WebView
```

### 1.2 How MCP Tools Currently Work

**Discovery & Registration (Rust):**
- `mcp/runtime.rs` — Finds Node.js or Bun binary on the system (prefers Node, falls back to Bun). Validates version ≥18 for Node, ≥1 for Bun.
- `mcp/subprocess.rs` — Wraps `Command::new()` with AppImage env sanitization on Linux.
- `mcp.rs` — Registers Tolaria as an MCP server in external AI tool configs (`~/.claude.json`, `~/.gemini/config/mcp_config.json`, etc.). Writes a `stdio`-type entry pointing to `mcp-server/index.js`.
- `commands/system.rs` — Exposes `register_mcp_tools` and `remove_mcp_tools` as Tauri IPC commands.

**Tool Execution (JavaScript):**
- `mcp-server/index.js` — MCP SDK server, stdio transport. Defines 10 tools with schemas. Connects to ws-bridge (port 9711) as a WebSocket client to relay UI actions.
- `mcp-server/tool-service.js` — Stateless service layer. Each tool method resolves vault paths, delegates to vault.js, and emits UI actions.
- `mcp-server/vault.js` — Low-level file operations: read, create (atomic `wx` flag), update (atomic temp+rename), append, search (in-memory scan), vault context.
- `mcp-server/vault-path.js` — Resolves active vault paths from env vars or config files.

**UI Bridge (JavaScript):**
- `mcp-server/ws-bridge.js` — Two WebSocket servers: port 9710 (tool bridge for internal callers) and port 9711 (UI bridge for frontend). Spawned by Tauri as a child process alongside the MCP server.

### 1.3 Existing MCP Tools Inventory

| Tool | Type | Vault Op | Description |
|------|------|----------|-------------|
| `search_notes` | Read | `searchNotes()` | Full-text search by title/content |
| `get_vault_context` | Read | `vaultContext()` | Types, folders, recent notes, AGENTS.md |
| `list_vaults` | Read | — | Active vault paths + metadata |
| `get_note` | Read | `getNote()` | Parsed frontmatter + content + mtimeMs |
| `create_note` | Write | `createNote()` | New file (no overwrite, `wx` flag) |
| `update_note` | Write | `updateNote()` | Full replace with mtime conflict guard |
| `append_to_note` | Write | `appendToNote()` | Append to existing note body |
| `open_note` | UI | — | Signal frontend to open tab |
| `highlight_editor` | UI | — | Flash UI element |
| `refresh_vault` | UI | — | Trigger vault rescan |

### 1.4 Key Observations

1. **MCP tools are stateless.** Every call resolves vault paths fresh. No session, no transaction, no server-side state.
2. **Atomic writes exist.** `updateNote` uses temp+rename. `createNote` uses `wx` flag. Both prevent data loss.
3. **Conflict detection exists.** `update_note` accepts `expectedMtime` for optimistic concurrency.
4. **Multi-vault is native.** All tools already accept optional `vaultPath` to target specific vaults.
5. **The JS MCP server is the tool runtime.** Rust never executes tool logic directly.

---

## 2. Wiki Tool Architecture

### 2.1 Recommended Approach: Extend the JS MCP Server

**Confidence: 95%**

New wiki tools should be added to the existing `mcp-server/` JavaScript codebase. The reasons:

1. **Pattern consistency.** All 10 existing tools follow the same JS pattern. Deviating to Rust-native tools would create a split architecture.
2. **MCP SDK lives in JS.** The `@modelcontextprotocol/sdk` package provides transport, schema validation, and protocol handling.
3. **File I/O is already in JS.** `vault.js` has battle-tested read/write/search with atomic writes and conflict guards.
4. **Rust's role is infrastructure.** Runtime discovery, config registration, subprocess management — not tool logic.

### 2.2 New Wiki Tools — Detailed Design

Based on PROJECT.md requirements, here are the 6 new tools mapped to the existing architecture:

#### `wiki_search` — Search files/content in wiki folder

```
Extends: search_notes (existing)
Location: vault.js → new function wikiSearch()
```

Difference from `search_notes`: wiki-aware search that understands frontmatter structure, wikilinks, and can filter by type/tags. The existing `searchNotes` does naive substring matching. Wiki search should:
- Parse frontmatter of matches to return structured metadata
- Support filter parameters: `type`, `tags`, `folder`
- Return wikilink targets found in matching notes
- Leverage Rust `search.rs` for performance if the JS scan becomes a bottleneck (via ws-bridge tool call)

```js
// Proposed input schema
{
  query: string,          // Full-text search query
  type: string,           // Optional: filter by frontmatter type
  tags: string[],         // Optional: filter by frontmatter tags
  folder: string,         // Optional: limit to subfolder
  limit: number,          // Default 20
  includeContent: boolean // Default false, return full content
}
```

#### `wiki_read` — Read wiki file with frontmatter

```
Extends: get_note (existing)
Location: vault.js → enhance getNote() or alias
```

This is functionally identical to `get_note`. The recommendation is to **reuse `get_note` directly** rather than creating a duplicate. The skill layer can instruct agents to use `get_note` for wiki reads.

**Decision: Do NOT create `wiki_read` as a separate tool.** The skill layer should alias it.

**Confidence: 90%**

#### `wiki_write` — Create new wiki file

```
Extends: create_note (existing)
Location: tool-service.js → new function createWikiNote()
```

Wraps `create_note` with wiki-specific validation:
- Enforces naming conventions (kebab-case, `.md` extension)
- Validates required frontmatter fields (`type`, `created`, `updated`)
- Auto-generates frontmatter if not provided
- Validates target directory exists within wiki structure

```js
// Proposed input schema
{
  path: string,           // Relative path (e.g., "wiki/concepts/cache-pattern.md")
  content: string,        // Full markdown with frontmatter
  type: string,           // Wiki page type (optional if in frontmatter)
  tags: string[],         // Tags (optional if in frontmatter)
  vaultPath: string       // Optional target vault
}
```

#### `wiki_update` — Merge content into existing wiki file

```
New tool, builds on: update_note + get_note
Location: tool-service.js → new function updateWikiNote()
```

Key distinction from `update_note`: this tool performs **merge** rather than full replace:
- Reads existing content first
- Merges frontmatter (adds sources, updates tags, bumps `updated` date)
- Appends new content sections or replaces specific sections
- Preserves existing wikilinks
- Uses `expectedMtime` for conflict guard automatically

```js
// Proposed input schema
{
  path: string,           // Path to existing wiki file
  content: string,        // New full content (frontmatter + body)
  mergeFrontmatter: {     // Optional: merge into existing frontmatter
    addSources: string[], // Append to sources list
    addTags: string[],    // Append to tags list
    setFields: object     // Set/override specific fields
  },
  expectedMtime: number,  // Optional conflict guard
  vaultPath: string       // Optional target vault
}
```

#### `wiki_list` — List wiki folder structure and metadata

```
Extends: get_vault_context (partial)
Location: vault.js → new function wikiList()
```

More structured than `get_vault_context`. Returns:
- Directory tree of wiki folder
- Per-file metadata: type, tags, title, wikilink count
- Total counts by type
- Orphan detection (pages with no incoming links)

```js
// Proposed input schema
{
  folder: string,         // Optional: limit to subfolder
  includeMetadata: boolean, // Default true
  maxDepth: number,       // Default unlimited
  vaultPath: string       // Optional target vault
}
```

#### `wiki_link` — Manage wikilinks between files

```
New tool, no existing equivalent
Location: vault.js → new functions for link operations
```

Three sub-operations:
- `query`: Find all wikilinks in a file, or find all files linking to a target
- `add`: Insert a wikilink reference into a file
- `validate`: Check for broken wikilinks across the wiki

```js
// Proposed input schema
{
  action: "query" | "add" | "validate",
  path: string,           // Target file path
  target: string,         // For add: the wikilink target
  direction: "outgoing" | "incoming" | "both", // For query
  vaultPath: string       // Optional target vault
}
```

### 2.3 Module Organization

```
mcp-server/
├── index.js              # MCP server entry — add new tool definitions
├── tool-service.js       # Tool orchestration — add new tool methods
├── vault.js              # Core file operations (existing)
├── wiki.js               # NEW: Wiki-specific operations
│   ├── wikiSearch()
│   ├── wikiList()
│   ├── parseWikilinks()
│   ├── queryWikilinks()
│   ├── validateWikilinks()
│   └── mergeWikiFrontmatter()
├── vault-path.js         # Path resolution (existing)
├── agent-instructions.js # AGENTS.md loader (existing)
├── ws-bridge.js          # WebSocket bridge (existing)
└── test.js               # Tests (extend)
```

**Confidence: 90%**

The new `wiki.js` module keeps wiki-specific logic separate from general vault operations. `tool-service.js` composes both for MCP tool handlers.

---

## 3. Skill Layer Architecture

### 3.1 How Skills Integrate

Skills are **pure markdown files** read by agent platforms at session start. They contain no executable code. Their role is procedural knowledge: teaching the agent *how* to use MCP tools effectively.

```mermaid
graph LR
    subgraph "Agent Platform"
        Agent["LLM Agent"]
        SkillLoader["Skill loader<br/>(reads SKILL.md)"]
    end

    subgraph "Skills (Markdown)"
        Ingest["second-brain-ingest<br/>(reference impl)"]
        WikiIngest["wiki-ingest<br/>(new, generalized)"]
        WikiConventions["wiki-conventions<br/>(new)"]
    end

    subgraph "MCP Tools"
        WikiSearch["wiki_search"]
        WikiWrite["wiki_write"]
        WikiUpdate["wiki_update"]
        WikiList["wiki_list"]
        WikiLink["wiki_link"]
        GetNote["get_note"]
    end

    SkillLoader -->|"loads at session"| WikiIngest
    SkillLoader -->|"loads at session"| WikiConventions
    Agent -->|"follows instructions"| WikiIngest
    WikiIngest -->|"uses"| WikiConventions
    Agent -->|"calls via MCP"| WikiSearch
    Agent -->|"calls via MCP"| WikiWrite
    Agent -->|"calls via MCP"| WikiUpdate
    Agent -->|"calls via MCP"| WikiList
    Agent -->|"calls via MCP"| WikiLink
    Agent -->|"calls via MCP"| GetNote
```

### 3.2 Skill Design

#### `wiki-ingest` (Layer 3 — Pipeline)

Generalizes the existing `second-brain-ingest` skill. Key differences from the reference implementation:

| Aspect | `second-brain-ingest` (current) | `wiki-ingest` (new) |
|--------|--------------------------------|---------------------|
| Directory structure | Hardcoded (`wiki/sources/`, `wiki/entities/`, etc.) | Discovered from vault via `wiki_list` + `get_vault_context` |
| Naming conventions | Hardcoded kebab-case rules | Read from `wiki-conventions` skill |
| Frontmatter schema | Hardcoded (`type`, `tags`, `sources`) | Discovered from existing wiki files |
| Language | Vietnamese-specific | Language-agnostic |
| Source detection | Scans `raw/` and `changelogs/` | Agent-specified or auto-detected |

**Pipeline steps:**
1. **Orient** — Call `wiki_list` and `get_vault_context` to understand structure
2. **Load conventions** — Read wiki-conventions skill for naming/format rules
3. **Analyze source** — Read source document, extract entities and concepts
4. **Plan actions** — Decide which pages to create vs update (use `wiki_search`)
5. **Execute** — Use `wiki_write` (new pages), `wiki_update` (existing pages)
6. **Link** — Use `wiki_link` to add cross-references
7. **Verify** — Use `wiki_link validate` to check for broken links
8. **Report** — Summarize what was done

#### `wiki-conventions` (Layer 2 — Knowledge)

Teaches agents the conventions of a specific wiki. This skill is **wiki-specific** — each wiki vault can have its own conventions file (`AGENTS.md` or similar).

Contents:
- File naming rules (kebab-case, prefixes, suffixes)
- Frontmatter schema (required fields, valid types, tag taxonomy)
- Wikilink format (`[[target]]` vs `[[target|display]]`)
- Directory structure conventions
- Content formatting rules (headers, language, bilingual format, etc.)

### 3.3 Skill–Tool Mapping

| Skill Step | MCP Tool(s) Used | Purpose |
|------------|-----------------|---------|
| Orient | `wiki_list`, `get_vault_context` | Understand wiki structure |
| Find existing | `wiki_search` | Locate pages to update |
| Read existing | `get_note` | Get current content + mtime |
| Create new | `wiki_write` | Create with validation |
| Update existing | `wiki_update` | Merge with conflict guard |
| Cross-link | `wiki_link add` | Insert wikilinks |
| Validate | `wiki_link validate` | Check for broken links |
| Refresh UI | `refresh_vault` | Sync frontend |
| Open result | `open_note` | Show user the result |

---

## 4. Component Boundaries

### 4.1 What Talks to What

```
┌─────────────────────────────────────────────────────────┐
│ Agent Platform (Claude Code, Antigravity, Gemini CLI)   │
│                                                         │
│  ┌──────────────────────┐  ┌────────────────────────┐   │
│  │ Skills (markdown)    │  │ MCP Client             │   │
│  │ - wiki-ingest        │  │ (reads tool schemas,   │   │
│  │ - wiki-conventions   │  │  sends CallTool)       │   │
│  └──────────────────────┘  └──────────┬─────────────┘   │
└───────────────────────────────────────┼─────────────────┘
                                        │ stdio (JSON-RPC)
┌───────────────────────────────────────┼─────────────────┐
│ MCP Server (Node.js subprocess)       │                  │
│                                       ▼                  │
│  ┌────────────────────────────────────────────────────┐  │
│  │ index.js — MCP SDK, tool dispatch                  │  │
│  └──────────────────────┬─────────────────────────────┘  │
│                         │                                │
│  ┌──────────────────────▼─────────────────────────────┐  │
│  │ tool-service.js — stateless tool orchestration     │  │
│  │  - vault path resolution                           │  │
│  │  - input validation                                │  │
│  │  - UI action emission                              │  │
│  └──────────┬──────────────────────────┬──────────────┘  │
│             │                          │                 │
│  ┌──────────▼──────────┐  ┌────────────▼─────────────┐  │
│  │ vault.js            │  │ wiki.js (NEW)            │  │
│  │  - readFile         │  │  - wikiSearch            │  │
│  │  - createNote       │  │  - wikiList              │  │
│  │  - updateNote       │  │  - parseWikilinks        │  │
│  │  - appendToNote     │  │  - queryWikilinks        │  │
│  │  - searchNotes      │  │  - validateWikilinks     │  │
│  │  - vaultContext     │  │  - mergeWikiFrontmatter  │  │
│  └─────────────────────┘  └──────────────────────────┘  │
│             │                          │                 │
│  ┌──────────▼──────────────────────────▼─────────────┐  │
│  │ Node.js fs (direct file system access)            │  │
│  └───────────────────────────────────────────────────┘  │
│                                                         │
│  ┌───────────────────────────────────────────────────┐  │
│  │ WebSocket client → port 9711 (UI bridge)          │  │
│  └───────────────────────┬───────────────────────────┘  │
└──────────────────────────┼──────────────────────────────┘
                           │ WebSocket
┌──────────────────────────┼──────────────────────────────┐
│ ws-bridge.js             │                              │
│  Port 9710: tool bridge  │                              │
│  Port 9711: UI bridge ◄──┘                              │
└──────────────────────────┬──────────────────────────────┘
                           │ WebSocket
┌──────────────────────────┼──────────────────────────────┐
│ Tauri Frontend (React)   │                              │
│  WebSocket client ◄──────┘                              │
│  - Receives ui_action broadcasts                        │
│  - Opens tabs, highlights, refreshes vault              │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│ Tauri Backend (Rust) — Infrastructure only              │
│  - mcp.rs: config registration to AI tool configs       │
│  - mcp/runtime.rs: find Node/Bun binary                 │
│  - mcp/subprocess.rs: env sanitization                  │
│  - vault_watcher.rs: file change → frontend events      │
│  - search.rs: Rust-native full-text search              │
│  - frontmatter/: Rust-native YAML parsing               │
│  - commands/: Tauri IPC command handlers                │
└─────────────────────────────────────────────────────────┘
```

### 4.2 Boundary Rules

| Boundary | Rule | Rationale |
|----------|------|-----------|
| Agent ↔ MCP Server | stdio JSON-RPC only | MCP protocol standard |
| MCP Server ↔ Files | Direct `fs` access | Server runs on same machine as vault |
| MCP Server ↔ Frontend | WebSocket via ws-bridge | Decoupled, async UI notifications |
| Rust backend ↔ MCP Server | Subprocess lifecycle only | Rust spawns/kills, doesn't call tools |
| Skills ↔ MCP Tools | Conceptual only | Skills reference tools by name, no runtime link |
| wiki.js ↔ vault.js | Function imports | wiki.js uses vault.js for base file ops |

---

## 5. Data Flow

### 5.1 Ingestion Pipeline Data Flow

```mermaid
sequenceDiagram
    participant U as User
    participant A as Agent
    participant S as Skills
    participant M as MCP Server
    participant FS as File System
    participant UI as Tauri Frontend

    U->>A: "Ingest this document into my wiki"
    A->>S: Load wiki-ingest skill
    A->>S: Load wiki-conventions skill

    Note over A: Phase 1 — Orient
    A->>M: wiki_list({})
    M->>FS: readdir(vault/wiki/)
    FS-->>M: file tree + metadata
    M-->>A: {folders, files, types}

    A->>M: get_vault_context({})
    M->>FS: scan vault, read AGENTS.md
    FS-->>M: context data
    M-->>A: {types, noteCount, recentNotes}

    Note over A: Phase 2 — Analyze Source
    A->>M: get_note({path: "raw/source.md"})
    M->>FS: read + parse frontmatter
    FS-->>M: {frontmatter, content, mtimeMs}
    M-->>A: source document

    Note over A: Phase 3 — Plan
    A->>M: wiki_search({query: "entity-name"})
    M->>FS: scan markdown files
    FS-->>M: matches
    M-->>A: existing pages found

    Note over A: Phase 4 — Execute
    A->>M: wiki_write({path: "wiki/sources/...", content: "..."})
    M->>FS: create file (wx flag, atomic)
    FS-->>M: ok
    M-->>UI: vault_changed + open_tab
    M-->>A: {path, absolutePath}

    A->>M: wiki_update({path: "wiki/entities/...", content: "...", expectedMtime: 123})
    M->>FS: read mtime → check → temp+rename
    FS-->>M: ok
    M-->>UI: vault_changed
    M-->>A: {path, mtimeMs}

    Note over A: Phase 5 — Link & Verify
    A->>M: wiki_link({action: "validate"})
    M->>FS: scan all wikilinks
    M-->>A: {broken: [], orphans: []}

    A->>M: refresh_vault({})
    M-->>UI: vault_changed

    A-->>U: "Created 3 pages, updated 2. Here's what changed..."
```

### 5.2 Data Transformation Points

| Stage | Input | Transform | Output |
|-------|-------|-----------|--------|
| Source read | Raw markdown file | `gray-matter` parse | `{frontmatter, content, mtimeMs}` |
| Wiki search | Query string + filters | Substring match + frontmatter filter | `[{path, title, snippet, type, tags}]` |
| Wiki write | Full markdown string | Validate → atomic write | `{path, absolutePath}` |
| Wiki update | Full content + merge instructions | Read existing → merge frontmatter → atomic write | `{path, mtimeMs}` |
| Wikilink parse | Markdown content | Regex `\[\[([^\]]+)\]\]` | `string[]` |
| Wikilink validate | All wiki files | Parse all links → check targets exist | `{broken, orphans}` |

---

## 6. Suggested Build Order

### Phase 1: Foundation Tools (week 1)
**Dependencies: None (extends existing infrastructure)**

1. **Create `wiki.js` module** with:
   - `parseWikilinks(content)` — Extract `[[target]]` references
   - `mergeWikiFrontmatter(existing, updates)` — Merge frontmatter objects
   - `wikiList(vaultPath, options)` — Structured directory listing

2. **Add `wiki_list` tool** to `index.js` + `tool-service.js`
   - This is read-only and low-risk
   - Builds on `findMarkdownFiles` from vault.js
   - Test with existing vaults immediately

3. **Add `wiki_search` tool** to `index.js` + `tool-service.js`
   - Extends `searchNotes` with frontmatter filtering
   - Still read-only

> [!TIP]
> Build read-only tools first. They can be tested immediately with real vaults and don't risk data corruption.

### Phase 2: Write Tools (week 2)
**Dependencies: Phase 1 (needs `parseWikilinks`, `mergeWikiFrontmatter`)**

4. **Add `wiki_write` tool**
   - Wraps `createNote` with naming validation and frontmatter enforcement
   - Test with disposable vault copies

5. **Add `wiki_update` tool**
   - Uses `mergeWikiFrontmatter` + `updateNote` with automatic mtime conflict guard
   - Most complex tool — needs thorough testing

6. **Add `wiki_link` tool**
   - `query` action first (read-only)
   - `validate` action (read-only)
   - `add` action last (write)

### Phase 3: Skills (week 3)
**Dependencies: Phase 2 (all MCP tools must exist)**

7. **Write `wiki-conventions` skill**
   - Standalone markdown, no tool dependencies
   - Can be tested by having an agent read it and describe conventions

8. **Write `wiki-ingest` skill**
   - References all wiki tools by name
   - References `wiki-conventions` skill
   - Test end-to-end with a real source document

### Phase 4: Integration (week 4)
**Dependencies: Phase 3**

9. **Test with multiple agent platforms**
   - Verify skills work with Claude Code, Antigravity, Gemini CLI
   - Verify MCP tools register correctly in all supported configs

10. **Performance optimization**
    - Profile `wiki_search` on large vaults (>1000 files)
    - Consider delegating to Rust `search.rs` via ws-bridge if needed

### Build Dependency Graph

```mermaid
graph TD
    A["wiki.js module<br/>(parseWikilinks, mergeWikiFrontmatter, wikiList)"]
    B["wiki_list tool"]
    C["wiki_search tool"]
    D["wiki_write tool"]
    E["wiki_update tool"]
    F["wiki_link tool"]
    G["wiki-conventions skill"]
    H["wiki-ingest skill"]
    I["Multi-platform testing"]

    A --> B
    A --> C
    A --> D
    A --> E
    A --> F
    B --> H
    C --> H
    D --> H
    E --> H
    F --> H
    G --> H
    H --> I

    style A fill:#e1f5fe
    style B fill:#e1f5fe
    style C fill:#e1f5fe
    style D fill:#fff3e0
    style E fill:#fff3e0
    style F fill:#fff3e0
    style G fill:#e8f5e9
    style H fill:#e8f5e9
    style I fill:#f3e5f5
```

---

## 7. Risk Analysis

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Large vault performance (search) | Medium | Medium | Delegate to Rust `search.rs` via ws-bridge |
| Concurrent agent writes | Low | High | `expectedMtime` conflict guard on all writes |
| Wikilink regex edge cases | Medium | Low | Test with real wiki content; handle `[[target\|display]]` format |
| Skill not triggering correctly | Medium | Medium | Test skill descriptions with multiple agent platforms |
| MCP server crash during writes | Low | Medium | Atomic writes (temp+rename) already prevent truncation |
| `wiki_update` merge conflicts | Medium | Medium | Fail loudly with diff; let agent retry |

---

## 8. Decisions Log

| Decision | Options Considered | Chosen | Rationale | Confidence |
|----------|--------------------|--------|-----------|------------|
| Tool runtime | Rust-native vs JS extension | JS extension | Consistent with existing pattern; MCP SDK is JS; file ops already in JS | 95% |
| `wiki_read` tool | Separate tool vs reuse `get_note` | Reuse `get_note` | Functionally identical; avoid tool proliferation | 90% |
| New module | Inline in vault.js vs separate wiki.js | Separate `wiki.js` | Clear boundary; wiki logic is distinct from generic vault ops | 90% |
| Frontmatter merge | Full replace vs smart merge | Smart merge in `wiki_update` | Key differentiator from `update_note`; enables incremental wiki updates | 85% |
| Wikilink operations | Separate tool vs part of write tools | Separate `wiki_link` tool | Enables standalone validation; composable with other workflows | 85% |
| Skill granularity | Single skill vs split | Split: `wiki-ingest` + `wiki-conventions` | Conventions are reusable beyond ingestion; separation of concerns | 80% |

---

*Research complete. This document informs the phase structure in the project roadmap.*
