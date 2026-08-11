<!-- GSD:project-start source:PROJECT.md -->

## Project

**Wiki Ingestion Pipeline**

A document ingestion pipeline for Tolaria that enables any LLM agent to act as a "librarian" — reading source documents and intelligently creating/updating wiki files in any wiki folder managed by Tolaria. The pipeline consists of MCP tools (exposed by Tolaria's Tauri backend) for wiki CRUD operations and agent skills that teach the agent how to perform ingestion effectively.

**Core Value:** Any LLM agent can ingest a source document and produce well-structured, properly interlinked wiki pages — without needing wiki-specific training or manual intervention.

### Constraints

- **Runtime**: MCP tools must run within Tolaria's Tauri backend (Rust)
- **Agent-agnostic**: Skills must work with any LLM agent platform (Antigravity, Claude Code, Gemini CLI, etc.)
- **Wiki-agnostic**: Pipeline must work with any wiki folder structure, not just one specific layout
- **Existing MCP patterns**: Must follow Tolaria's existing MCP infrastructure patterns in `src-tauri/src/mcp/`
- **Code health**: Tolaria enforces CodeScene and Codacy gates — all new code must pass

<!-- GSD:project-end -->

<!-- GSD:stack-start source:codebase/STACK.md -->

## Technology Stack

## Languages & Runtime

## Package Manager

## Frameworks & Libraries

### Core

| Package | Version | Purpose |
|---------|---------|--------|
| react | 19.2.0 | UI Framework |
| @tauri-apps/api | 2.11.1 | Desktop integration and system APIs |
| tailwindcss | 4.1.18 | Utility-first CSS styling |
| vite | 7.3.5 | Build tool and dev server |

### Key Dependencies

| Package | Version | Purpose |
|---------|---------|--------|
| @blocknote/core | 0.46.2 | Rich text block editor |
| @codemirror/view | 6.39.16 | Code editor and syntax highlighting |
| tldraw | 4.5.10 | Whiteboard and drawing canvas |
| @mantine/core | 8.3.14 | UI component library |
| @anthropic-ai/sdk | 0.78.0 | Integration with Anthropic AI |
| ironcalc_base | 0.7.1 | Spreadsheet calculation engine (Rust) |
| gray_matter | 0.2 | Frontmatter parsing for markdown (Rust) |

### Dev Dependencies

| Package | Version | Purpose |
|---------|---------|--------|
| vitest | 4.1.10 | Unit testing framework |
| @playwright/test | 1.58.2 | End-to-end browser testing |
| vitepress | 1.6.4 | Documentation generation |

## Build & Bundle

## Configuration Files

| File | Purpose |
|------|--------|
| `package.json` | Node dependencies and scripts |
| `vite.config.ts` | Frontend bundler configuration |
| `src-tauri/tauri.conf.json` | Tauri application and permissions configuration |
| `src-tauri/Cargo.toml` | Rust dependencies and workspace config |
| `playwright.config.ts` | End-to-end testing configuration |
| `tsconfig.json` | TypeScript compiler options |

## Environment

- `VITE_SENTRY_DSN`: Sentry DSN for error tracking
- `VITE_SENTRY_RELEASE`: Version release tag for Sentry
- `VITE_POSTHOG_KEY`: Telemetry project API key
- `VITE_POSTHOG_HOST`: Telemetry ingestion host

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

## 1. Language & Runtime

| Aspect | Value |
|---|---|
| Language | TypeScript ~5.9.3 (`strict: true`) |
| Target | ES2022 (app), ES2023 (node/scripts) |
| Module system | ESNext (`"type": "module"`) |
| UI framework | React 19 with JSX (`react-jsx`) |
| Desktop runtime | Tauri v2 (Rust backend) |
| Bundler | Vite 7 |
| Package manager | pnpm (workspace-aware, `pnpm-workspace.yaml`) |

## 2. Project Structure

## 3. Naming Conventions

### 3.1 Files

| Category | Convention | Examples |
|---|---|---|
| React components | `PascalCase.tsx` | `NoteList.tsx`, `AiPanel.tsx`, `CommandPalette.tsx` |
| Hooks | `camelCase.ts` with `use` prefix | `useAutoSync.ts`, `useVaultLoader.ts` |
| Utilities | `camelCase.ts` | `frontmatter.ts`, `wikilink.ts`, `noteListHelpers.ts` |
| Unit tests | `{module}.test.{ts,tsx}` co-located | `useAutoSync.test.ts`, `NoteList.behavior.test.tsx` |
| Aspect tests | `{module}.{aspect}.test.{ts,tsx}` | `NoteList.sorting.test.tsx`, `Editor.raw-mode-sync.test.ts` |
| Performance tests | `{module}.performance.test.ts` | `editorBlockResolution.performance.test.ts` |
| Extra coverage tests | `{module}.extra.test.ts` | `useAutoSync.extra.test.ts`, `noteListHelpers.extra.test.ts` |
| Regression tests | `{module}.regression.test.ts` | `blockNoteChecklist.regression.test.ts` |
| Smoke tests (E2E) | `kebab-case.spec.ts` | `autosave-low-end-typing.spec.ts` |
| CSS files | `PascalCase.css` (component-scoped) | `Editor.css`, `SheetEditor.css` |
| Constants | `camelCase.ts` | `appStorage.ts`, `feedback.ts` |

### 3.2 Code Identifiers

| Category | Convention | Examples |
|---|---|---|
| Components | PascalCase functions | `function NoteList()`, `function TooltipContent()` |
| Hooks | camelCase with `use` prefix | `useAutoSync`, `useVaultLoader`, `useEditorSave` |
| Utility functions | camelCase | `filterEntries()`, `extractWikiLinks()`, `parseYamlBool()` |
| Interfaces | PascalCase (no `I` prefix) | `VaultEntry`, `VaultBridgeDeps`, `SearchRequestInput` |
| Type aliases | PascalCase | `NoteStatus`, `FrontmatterState`, `VaultCommandHandler` |
| Constants | UPPER_SNAKE_CASE for module-level sets/maps | `DEDICATED_KEYS`, `VAULT_COMMAND_HANDLERS`, `AUTO_SAVE_DEBOUNCE_MS` |
| Const objects | camelCase for data structures | `mockEntries`, `devServerWatchIgnored` |
| Type parameters | Single uppercase letter | `<T>` in `readJsonBody<T>()` |

### 3.3 Interfaces with Suffixes

## 4. Import Conventions

### 4.1 Path Alias

### 4.2 Import Style

- **Type-only imports** use `import type` (enforced by `verbatimModuleSyntax`):
- **Inline type imports** for mixed imports:

### 4.3 Import Order

## 5. Code Style & Formatting

### 5.1 Formatters

| Tool | Config File | Scope |
|---|---|---|
| **Biome** 2.4.15 | `biome.json` | Primary formatter/linter for all TS/TSX |
| **Stylelint** | `.stylelintrc.json` | CSS (complex `:not()` notation rule) |

### 5.2 Style Rules (observed patterns)

- **No semicolons** — entire codebase uses semicolon-free style
- **Single quotes** for strings
- **2-space indentation**
- **No trailing commas** in most function signatures
- **Arrow functions** preferred for inline callbacks and simple helpers
- **Named function declarations** for top-level module functions:
- **Arrow exports** for React components in ShadCN UI layer:
- **Named function components** (not arrow):

## 6. Linting

### 6.1 ESLint (Primary)

- **Zero warnings policy**: `pnpm lint` runs with `--max-warnings=0`
- **React hooks rules enforced** as errors (including newer `refs` and `set-state-in-effect`)

### 6.2 Security Linting (Codacy)

- `eslint-plugin-security` (recommended rules)
- `eslint-plugin-security-node` (recommended rules)
- `eslint-plugin-xss` (recommended rules)

### 6.3 Biome

- Tailwind CSS directive parsing enabled
- Vue files in `site/` exempt from unused imports/variables/hooks rules

## 7. Styling

| Technology | Purpose |
|---|---|
| **Tailwind CSS v4** | Primary styling via `@tailwindcss/vite` plugin |
| **ShadCN (new-york style)** | Component primitives (`components.json`) |
| **Radix UI** | Headless primitives (Dialog, Dropdown, Select, Tabs, Tooltip) |
| **Mantine** | Used by BlockNote editor |
| **CVA** (`class-variance-authority`) | Variant styling for complex components |
| **`cn()` utility** | `clsx` + `tailwind-merge` in `src/lib/utils.ts` |
| **Phosphor Icons** | Icon library (`iconLibrary: "phosphor"`) |

## 8. Error Handling Patterns

### 8.1 Try-Catch with Null Returns

### 8.2 Discriminated Union Validation Results

### 8.3 HTTP Error Responses

### 8.4 Empty Catch Blocks (intentional)

## 9. Component Patterns

### 9.1 Props via Interfaces

### 9.2 ShadCN UI Components

### 9.3 Hook Composition

## 10. State Management

- **No external state library** — state managed via React hooks (`useState`, `useCallback`, `useRef`)
- **Cross-window persistence** via `src/lib/crossWindowPersistedStore.ts`
- **localStorage** for client preferences with `tolaria:` prefix keys
- **Tauri `invoke`** for backend state via command bridge pattern

## 11. Git Hooks & Quality Gates

### 11.1 Husky Git Hooks

- Runs ESLint only on staged `.ts/.tsx/.js/.jsx/.mjs` files
- Skips app checks for docs/workflow-only commits
- Full typecheck + test suite

### 11.2 CI Pipeline

- **CircleCI** (`.circleci/config.yml`)
- **Codacy** integration for security analysis (`.codacy.yaml`)
- **CodeScene** for code health (`.codesceneignore`, `.codescenerc`)

## 12. Build & Dev Environment

### 12.1 Vite Configuration (`vite.config.ts`)

- Plugins: React, Tailwind CSS, vault-api (dev mock), MCP bridge info
- Path alias: `@` → `./src`
- Fixed dev port: 5202
- Tauri-specific build targets: `chrome105` (Windows), `safari13` (macOS/Linux)
- Env prefix: `VITE_`, `TAURI_`
- `__DEMO_VAULT_PATH__` injected only in local dev (not CI/production)

### 12.2 Monorepo Structure

- Main app (root)
- `mcp-server/` sub-package
- `src-tauri/` (Rust backend)
- Patched dependencies via `pnpm.patchedDependencies`
- Extensive dependency overrides for security in `pnpm.overrides`

## 13. Key Patterns & Idioms

### 13.1 Command Handler Map

### 13.2 Factory Functions for Test Data

### 13.3 Guard Clause Pattern

### 13.4 Named Object Parameters

<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

## System Overview

## Core Patterns & Data Flow

### Front-End (React + TypeScript)

- **Component Architecture**: Standard React functional components with hooks. The main shell is orchestrated in ``src/App.tsx``.
- **State Management**: React state hooks (`useState`, `useMemo`) combined with specialized custom hooks (e.g., `useVaultLoader`, `useSettings`).
- **File System Reactivity**: The front-end maintains a cache of the vault structure. Changes in the file system are detected by the Tauri back-end and dispatched to the front-end via Tauri events, handled by ``src/hooks/useVaultWatcher.ts`` which then updates the UI.
- **Commands & Shortcuts**: A centralized command dispatcher (``src/hooks/appCommandDispatcher.ts``) handles global commands, routing keyboard shortcuts to the appropriate actions.

### Back-End (Rust)

- **Tauri IPC**: The Rust back-end exposes functions (commands) to the front-end to perform operations requiring native access (e.g., reading/writing files, executing Git commands, managing background processes).
- **File Watching**: Uses a watcher (in ``src-tauri/src/vault_watcher.rs``) to monitor the active vault directory and emit events to the webview.
- **Background Processes**: Handles long-running or native tasks such as AI agent invocations (``src-tauri/src/ai_agent_processes.rs``) and MCP servers (``src-tauri/src/mcp/``) outside the browser's main thread.

### Data Flow

## Key Abstractions

- **Vault Loader**: ``src/hooks/useVaultLoader.ts`` abstracts the complexity of parsing the directory tree, reading frontmatter, and providing a queryable state of the user's knowledge base.
- **AI Agents**: The system abstracts different AI models and processes (Codex, Copilot, Hermes, Kiro, Pi) using a unified interface in Rust (``src-tauri/src/ai_agents.rs``), allowing the front-end to interact with them via streams and structured messages (``src/lib/aiAgents.ts``).
- **Editor Recovery**: ``src/components/blockNoteRenderRecovery.ts`` provides an abstraction to catch and recover from fatal editor rendering crashes, ensuring data safety.

## Entry Points

- **Front-End Initialization**: ``src/main.tsx`` mounts the React tree and sets up telemetry and error boundaries.
- **UI Shell**: ``src/App.tsx`` is the root of the main application window, composing the sidebar, editor, dialogs, and initializing core hooks.
- **Back-End Binary**: ``src-tauri/src/main.rs`` is the native executable entry point.
- **Back-End Setup**: ``src-tauri/src/lib.rs`` configures the Tauri builder, registers plugins, sets up file watchers, and exposes IPC commands before running the application.

<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.agents/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:

- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
