# Codebase Conventions — Tolaria

**Analysis Date:** 2026-08-10

---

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

**Key TypeScript strictness flags** (`tsconfig.app.json`):
```
strict: true
noUnusedLocals: true
noUnusedParameters: true
erasableSyntaxOnly: true
noFallthroughCasesInSwitch: true
noUncheckedSideEffectImports: true
verbatimModuleSyntax: true
```

---

## 2. Project Structure

```
src/
├── App.tsx              # Main application root (~90KB)
├── main.tsx             # Entry point
├── types.ts             # Global type definitions
├── types/               # Additional type modules
├── components/          # React components (420+ files)
│   ├── ui/              # ShadCN/Radix primitives
│   └── [Feature].tsx    # Feature components with co-located tests
├── hooks/               # Custom React hooks (264 files)
├── utils/               # Pure utility functions (287 files)
├── lib/                 # Framework-level modules (66 files)
├── constants/           # App-wide constants
├── collections/         # Collection logic modules
├── extensions/          # Editor extensions
├── shared/              # Cross-cutting shared code
├── mock-tauri/          # Mock Tauri backend for browser/dev
├── test/                # Global test setup
└── test-utils/          # Shared test helpers
tests/
├── smoke/               # Playwright smoke tests (148 specs)
├── integration/         # Playwright integration tests
├── fixtures/            # Test fixture data
└── helpers/             # E2E test helpers
```

---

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

The codebase uses descriptive suffixes to indicate purpose:

```typescript
// Input interfaces — data flowing into functions
interface SearchEntryInput { ... }        // `src/vite.config.ts`
interface CommandStringInput { ... }      // `src/vite.config.ts`
interface TitleWikilinkUpdateInput { ... } // `src/vite.config.ts`

// Deps interfaces — dependency injection for hooks
interface VaultBridgeDeps { ... }          // `src/hooks/useVaultBridge.ts`

// Result/Response interfaces
interface VaultCommandResponse { ... }     // `src/vite.config.ts`

// Source interfaces — inputs to resolution logic
interface TypeTemplateSource { ... }       // `src/vite.config.ts`
```

---

## 4. Import Conventions

### 4.1 Path Alias

Uses `@/*` alias to `./src/*` via both `tsconfig.json` and Vite:

```typescript
// ShadCN UI components use the alias
import { cn } from "@/lib/utils"    // src/components/ui/tooltip.tsx
```

### 4.2 Import Style

- **Type-only imports** use `import type` (enforced by `verbatimModuleSyntax`):
  ```typescript
  import type { VaultEntry, SidebarSelection } from '../types'   // src/test-utils/noteListTestUtils.tsx
  import type { ReactElement, ReactNode } from 'react'           // src/App.test.tsx
  import type { IncomingMessage, ServerResponse } from 'http'    // vite.config.ts
  ```
- **Inline type imports** for mixed imports:
  ```typescript
  import { type Dirent } from 'fs'                               // vite.config.ts
  import { defineConfig, type Plugin } from 'vite'               // vite.config.ts
  ```

### 4.3 Import Order

Implicit convention (no enforced auto-sort):
1. Node built-ins / external packages
2. Framework imports (React, Vite)
3. Internal absolute (`@/...`)
4. Relative imports (`../`, `./`)

---

## 5. Code Style & Formatting

### 5.1 Formatters

Two formatters coexist:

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
  ```typescript
  function parseMarkdownFile(filePath: string): VaultEntry | null { ... }  // vite.config.ts
  function extractWikiLinks(value: string): string[] { ... }              // vite.config.ts
  ```
- **Arrow exports** for React components in ShadCN UI layer:
  ```typescript
  export const makeEntry = (overrides: Partial<VaultEntry> = {}): VaultEntry => ({ ... })
  ```
- **Named function components** (not arrow):
  ```typescript
  function TooltipProvider({ ... }: React.ComponentProps<...>) { ... }  // src/components/ui/tooltip.tsx
  ```

---

## 6. Linting

### 6.1 ESLint (Primary)

Config: `eslint.config.js` — flat config format:

```javascript
// eslint.config.js
export default defineConfig([
  globalIgnores(['dist', 'coverage', 'site/.vitepress/cache/', ...]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    rules: {
      'react-hooks/refs': 'error',
      'react-hooks/set-state-in-effect': 'error',
    },
  },
])
```

- **Zero warnings policy**: `pnpm lint` runs with `--max-warnings=0`
- **React hooks rules enforced** as errors (including newer `refs` and `set-state-in-effect`)

### 6.2 Security Linting (Codacy)

Separate config `eslint.codacy.config.js` adds security-focused plugins:
- `eslint-plugin-security` (recommended rules)
- `eslint-plugin-security-node` (recommended rules)
- `eslint-plugin-xss` (recommended rules)

### 6.3 Biome

Config: `biome.json` — supplements ESLint for formatting and correctness:
- Tailwind CSS directive parsing enabled
- Vue files in `site/` exempt from unused imports/variables/hooks rules

---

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

CSS variables are used for theming (`cssVariables: true` in `components.json`).

---

## 8. Error Handling Patterns

### 8.1 Try-Catch with Null Returns

Common for parsing/file operations — silently return null on failure:

```typescript
// vite.config.ts
function parseMarkdownFile(filePath: string): VaultEntry | null {
  try {
    const raw = readUtf8File(filePath)
    // ... parse logic ...
    return { /* entry */ }
  } catch {
    return null
  }
}
```

### 8.2 Discriminated Union Validation Results

For validation, uses discriminated unions over exceptions:

```typescript
// vite.config.ts
type FilenameStemValidation =
  | { ok: true; stem: string }
  | { ok: false; error: string }

function validateMarkdownFilenameStem(value: unknown): FilenameStemValidation {
  const stem = String(value ?? '').trim().replace(/\.md$/i, '').trim()
  if (!stem) return { ok: false, error: 'New filename cannot be empty' }
  if (isUnsafeMarkdownFilenameStem(stem)) return { ok: false, error: 'Invalid filename' }
  return { ok: true, stem }
}
```

### 8.3 HTTP Error Responses

Server-side errors consistently use `sendJson` with status codes:

```typescript
// vite.config.ts
function sendCaughtError(res: ServerResponse, err: unknown, fallback: string): void {
  sendJson(res, { error: err instanceof Error ? err.message : fallback }, 500)
}

function invalidPathResponse(): VaultCommandResponse {
  return commandResponse({ payload: { error: 'Invalid or missing path' }, statusCode: 400 })
}
```

### 8.4 Empty Catch Blocks (intentional)

Skip patterns for non-critical operations with descriptive comments:

```typescript
// vite.config.ts
} catch {
  // skip unreadable dirs
}

} catch {
  // Skip unreadable files in the dev vault API.
}
```

---

## 9. Component Patterns

### 9.1 Props via Interfaces

Components receive typed props, often extracted from component types:

```typescript
// src/test-utils/noteListTestUtils.tsx
type NoteListProps = ComponentProps<typeof NoteList>
```

### 9.2 ShadCN UI Components

Follow the ShadCN new-york pattern with `data-slot` attributes:

```typescript
// src/components/ui/tooltip.tsx
function Tooltip({ ...props }: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />
}
```

### 9.3 Hook Composition

Complex features decomposed into focused hooks with dependency injection:

```typescript
// src/hooks/useVaultBridge.ts
interface VaultBridgeDeps {
  entriesByPath: Map<string, VaultEntry>
  resolvedPath: string
  reloadVault: () => Promise<VaultEntry[]>
  // ... more deps
}
```

---

## 10. State Management

- **No external state library** — state managed via React hooks (`useState`, `useCallback`, `useRef`)
- **Cross-window persistence** via `src/lib/crossWindowPersistedStore.ts`
- **localStorage** for client preferences with `tolaria:` prefix keys
- **Tauri `invoke`** for backend state via command bridge pattern

---

## 11. Git Hooks & Quality Gates

### 11.1 Husky Git Hooks

**Pre-commit** (`.husky/pre-commit`):
- Runs ESLint only on staged `.ts/.tsx/.js/.jsx/.mjs` files
- Skips app checks for docs/workflow-only commits

**Pre-push** (`.husky/pre-push`):
- Full typecheck + test suite

### 11.2 CI Pipeline

- **CircleCI** (`.circleci/config.yml`)
- **Codacy** integration for security analysis (`.codacy.yaml`)
- **CodeScene** for code health (`.codesceneignore`, `.codescenerc`)

---

## 12. Build & Dev Environment

### 12.1 Vite Configuration (`vite.config.ts`)

- Plugins: React, Tailwind CSS, vault-api (dev mock), MCP bridge info
- Path alias: `@` → `./src`
- Fixed dev port: 5202
- Tauri-specific build targets: `chrome105` (Windows), `safari13` (macOS/Linux)
- Env prefix: `VITE_`, `TAURI_`
- `__DEMO_VAULT_PATH__` injected only in local dev (not CI/production)

### 12.2 Monorepo Structure

`pnpm-workspace.yaml` references:
- Main app (root)
- `mcp-server/` sub-package
- `src-tauri/` (Rust backend)
- Patched dependencies via `pnpm.patchedDependencies`
- Extensive dependency overrides for security in `pnpm.overrides`

---

## 13. Key Patterns & Idioms

### 13.1 Command Handler Map

Backend commands dispatched via a typed Map:

```typescript
// vite.config.ts
const VAULT_COMMAND_HANDLERS = new Map<string, VaultCommandHandler>([
  ['delete_note', commandVaultDelete],
  ['list_vault', commandVaultList],
  ['save_note_content', commandVaultSave],
  // ...
])

function runVaultCommand(context: VaultCommandContext): VaultCommandResponse {
  const handler = VAULT_COMMAND_HANDLERS.get(context.cmd)
  if (handler) return handler(context)
  return commandResponse({ payload: { error: 'Unsupported vault command' }, statusCode: 404 })
}
```

### 13.2 Factory Functions for Test Data

```typescript
// src/test-utils/noteListTestUtils.tsx
export const makeEntry = (overrides: Partial<VaultEntry> = {}): VaultEntry => ({
  path: '/test.md',
  title: 'Test',
  // ... full defaults ...
  ...overrides,
})
```

### 13.3 Guard Clause Pattern

Functions return early on invalid input rather than nesting:

```typescript
// vite.config.ts
function commandVaultList({ args }: VaultCommandContext): VaultCommandResponse {
  const dirPath = existingCommandPath({ args, key: 'path' })
  if (!dirPath) return invalidPathResponse()
  // ... happy path ...
}
```

### 13.4 Named Object Parameters

Complex functions use object parameters with descriptive keys:

```typescript
// vite.config.ts
function templateLineHasStructure({ line }: { line: string }): boolean { ... }
function commandString({ args, key }: CommandStringInput): string | null { ... }
```

---

*Tolaria codebase conventions analysis: 2026-08-10*
<!-- refreshed: 2026-08-10 -->
