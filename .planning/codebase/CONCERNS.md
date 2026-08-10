# Concerns — Tolaria Codebase

**Analysis Date:** 2026-08-10

---

## 1. Large / God-Object Files (Structural Debt)

Several files have grown well beyond maintainable size and carry disproportionate change risk.

### Frontend — Files Over 1000 Lines

| File | Lines | Concern |
|---|---|---|
| `src/App.tsx` | 1926 | Monolithic root component; 67+ hook imports, orchestrates entire app state |
| `src/components/SingleEditorView.tsx` | 1435 | Combines editor orchestration, tab swapping, mode switching, autosave |
| `src/components/BreadcrumbBar.tsx` | 1250 | Navigation + rendering + overflow logic in one file |
| `src/components/SettingsPanel.tsx` | 1205 | Every settings section lives in one component |
| `src/components/Sidebar.tsx` (+ test: 1619L) | ~1000 | Sidebar rendering, type system, and workspace UI |
| `src/hooks/useVaultLoader.ts` | 1266 | Vault loading state machine with multiple reconciliation paths |
| `src/hooks/useVaultSwitcher.ts` | 1269 | Vault switching, persistence, Getting Started flow |
| `src/hooks/useEditorTabSwap.ts` | 1205 | Tab-swap state machine with fallback/recovery paths |
| `src/hooks/useNoteCreation.ts` | 1193 | Note creation with collision handling, folder routing |
| `src/utils/sheetWorkbook.ts` | 1344 | Spreadsheet workbook bridge (IronCalc) |
| `vite.config.ts` | 1046 | Dev-mode vault API middleware baked into build config |

### Rust Backend — Files Over 700 Lines

| File | Lines | Concern |
|---|---|---|
| `src-tauri/src/vault/cache.rs` | 1738 | Vault cache serialization, write locking, git date resolution |
| `src-tauri/src/claude_cli.rs` | 1714 | Claude Code CLI integration; streaming, error mapping |
| `src-tauri/src/vault/rename.rs` | 1540 | Note rename with wikilink rewriting, transactional moves |
| `src-tauri/src/codex_cli.rs` | 1323 | OpenAI Codex CLI integration |
| `src-tauri/src/mcp.rs` | 1174 | MCP server management, registration, Node.js discovery |
| `src-tauri/src/git/mod.rs` | 1157 | Git operations facade; clone, commit, push, pull, conflict |
| `src-tauri/src/settings.rs` | 972 | App settings with 8+ AI agent identifiers, locales |
| `src-tauri/src/ai_models.rs` | 789 | AI provider model catalog, streaming, secrets |

> **Risk:** Files this large become change hotspots. A bug fix in `App.tsx` requires understanding 1900+ lines. The `vite.config.ts` doubles as both a build configuration _and_ a vault API server for dev mode.

---

## 2. Security Concerns

### 2.1 HTML Block Rendering (Sandboxed but Sensitive)

The app allows users to embed arbitrary HTML in notes via HTML blocks.

- **Sanitization:** `src/utils/htmlBlockSandbox.ts` uses DOMPurify with a strict `SANITIZE_CONFIG` that forbids `<script>`, `<iframe>`, `<embed>`, `<object>`, `<meta>`, `<base>`, `<link>` tags and strips remote-loading attributes (`src`, `srcset`, `action`, etc.)
- **CSP:** Sandboxed iframes use strict `default-src 'none'` CSP in `src/utils/htmlBlockSandbox.ts`
- **Remaining risk:** `style-src 'unsafe-inline'` is allowed, which permits CSS-based data exfiltration. The `ALLOWED_URI_REGEXP` at line 29 permits `tolaria:` scheme URIs. Any bypass in DOMPurify would be amplified by Tauri's desktop privileges.

### 2.2 AI API Key Storage

- API keys are stored in a local JSON file on disk (`src-tauri/src/ai_models.rs` — `read_secrets_at`/`write_secrets_at` functions)
- On Unix, file permissions are set to `0o600` (user-only), which is appropriate
- Keys are also passed as environment variables to CLI agent subprocesses (`src-tauri/src/claude_cli.rs` lines 8–32) — any child process inherits them

### 2.3 Git Remote URL Validation

- `src-tauri/src/git/remote_url.rs` validates user-supplied remote URLs against injection attacks (rejects `-` prefixes, control characters, `ext::` protocol, `file://` scheme)
- This is well-tested with known attack vectors at lines 116–131

### 2.4 Sensitive Data in Telemetry

- `src/lib/sensitiveTextRedaction.ts` redacts absolute paths and known token prefixes (`ghp_`, `sk-`, etc.) from diagnostic text before sending
- `src-tauri/src/telemetry.rs` scrubs paths from Sentry events via regex at line 12
- **Gap:** The regex `r"(?:/[\w.-]+){2,}|[A-Z]:\\[\w\\.-]+"` may miss paths with spaces or special characters

### 2.5 DOMPurify Usage

DOMPurify is used consistently across the codebase:
- `src/components/SafeMarkup.tsx` — KaTeX math + Mermaid SVG rendering
- `src/components/richEditorBlockSelectionClipboard.ts` — clipboard HTML sanitization
- `src/utils/htmlBlockSandbox.ts` — HTML block preview sandbox
- `src/utils/htmlFilePreview.ts` — HTML file preview
- `src/utils/remoteImagePaste.ts` — pasted remote image markup

No instances of `dangerouslySetInnerHTML` were found — HTML insertion is done via `importNode()` + `replaceChildren()` after sanitization.

---

## 3. Performance Concerns

### 3.1 Search Is Synchronous and Walks the Filesystem

- `src-tauri/src/search.rs` uses `walkdir::WalkDir` to scan the entire vault on each search query
- No index structure; scoring is done inline via case-insensitive substring matching
- Performance depends on vault size; large vaults (thousands of notes) will feel slow

### 3.2 Vault Cache Limitations

- `src-tauri/src/vault/cache.rs` serializes the entire vault entry list to JSON
- Cache versioning (`CACHE_VERSION = 14`) means any VaultEntry field change forces a full rescan for every user
- Cache write locking uses filesystem-based locks with a 30-second stale timeout (`CACHE_WRITE_LOCK_STALE_SECS`)
- Hash collisions in `vault_path_hash()` use `DefaultHasher` (not cryptographic), which is fine for cache naming but not collision-resistant

### 3.3 Dev-Mode Vault API in vite.config.ts

- The entire dev-mode vault API (frontmatter parsing, wikilink resolution, search) is implemented inside `vite.config.ts` (1046 lines)
- This runs synchronously on the Vite dev server thread — heavy vaults may cause dev server lag
- This duplicates logic that exists in the Rust backend, creating a maintenance burden

### 3.4 Editor Block Parsing

- The rich editor uses BlockNote (patched, see §5) with multiple fallback/recovery paths
- `src/hooks/editorContentSwapApply.ts` has nested try-catch fallbacks (lines 105–111): a primary apply, then a fallback, then a second fallback — indicating fragility
- `src/components/richEditorTransformErrorRecoveryExtension.ts` (9971 bytes) exists solely for error recovery during editor content transforms

### 3.5 Spreadsheet (IronCalc) WASM Module

- `@ironcalc/wasm` (0.5.4) and `@ironcalc/workbook` (0.5.7) are pinned to specific versions
- `src/utils/sheetWorkbook.ts` (1344 lines) bridges the WASM workbook — a large surface area for performance issues
- The workbook is loaded per-sheet note, and formula evaluation happens in the browser thread

---

## 4. Fragile Areas

### 4.1 Editor Content Swap & Recovery Stack

The rich editor has an elaborate recovery system because BlockNote can fail during content application:

- `src/hooks/editorContentSwapApply.ts` — primary swap with nested fallback
- `src/components/richEditorTransformErrorRecoveryExtension.ts` — ProseMirror extension for transform errors
- `src/components/richEditorRecoveryClassifier.ts` (9755 bytes) — classifies error types to pick recovery strategy
- `src/components/blockNoteRenderRecovery.ts` — render-level recovery
- `src/components/blockNoteRenderRecoveryDocument.ts` — document-level render recovery

This 5-layer recovery stack indicates the BlockNote integration is inherently fragile.

### 4.2 Patched Dependencies (5 Active Patches)

The project maintains 5 vendored patches in `patches/`:

| Patch | Size | Risk |
|---|---|---|
| `patches/@blocknote__core@0.46.2.patch` | 360 KB | **Very large** — effectively a fork of BlockNote core |
| `patches/@blocknote__code-block@0.46.2.patch` | 17.5 KB | Significant customization of code blocks |
| `patches/@blocknote__react@0.46.2.patch` | 4.6 KB | React integration tweaks |
| `patches/@tiptap__extension-link@3.19.0.patch` | 3.9 KB | Link extension behavior changes |
| `patches/prosemirror-tables@1.8.5.patch` | 9.9 KB | Table handling fixes |

The 360 KB BlockNote core patch is effectively a private fork. Upgrading BlockNote will require re-applying and testing every change. This is the single largest tech debt item in the project.

### 4.3 App.tsx as an Orchestration God Object

`src/App.tsx` imports 67+ hooks and 25+ components. It orchestrates:
- Vault loading and switching
- Note selection and tab management
- Editor lifecycle
- Git operations (auto-commit, sync, conflict resolution)
- AI workspace
- Settings panel
- Onboarding flows
- Deep linking
- Keyboard shortcuts

Any change to any of these systems requires touching or understanding `App.tsx`. The test file (`src/App.test.tsx`, 1436 lines) is correspondingly massive.

### 4.4 Vault Switcher State Machine

`src/hooks/useVaultSwitcher.ts` (1269 lines) manages a complex state machine:
- Default vault discovery (Getting Started)
- Extra vault registration
- Vault path persistence
- Workspace path management
- Hidden defaults

The vault switcher and vault loader are tightly coupled but live in separate 1200+ line files with overlapping concerns.

### 4.5 Auto-Save / Auto-Sync Race Conditions

Multiple hooks coordinate saving:
- `src/hooks/useEditorSave.ts` (22876 bytes) — editor auto-save with debouncing
- `src/hooks/useAppSave.ts` (33343 bytes) — app-level save orchestration
- `src/hooks/useAutoSync.ts` (22788 bytes) — git auto-sync (commit + push)
- `src/hooks/useAutoGit.ts` (4911 bytes) — auto-commit scheduling

These four hooks must coordinate to prevent data loss when:
- The user switches notes during an auto-save
- A git sync triggers during editor content flush
- The vault watcher detects external changes during a save

The `catch` handlers in these files log to `console.error` but may silently lose user data.

---

## 5. Dependency Risks

### 5.1 Heavy Override Section

`package.json` lines 136–168 contain 32 pnpm overrides for transitive dependency security patches. This is a maintenance burden — each override must be re-evaluated on every dependency update.

### 5.2 Dual ESLint Versions

The project ships both modern ESLint 9 (`eslint@^9.39.1`) and legacy ESLint 8 as `eslint8` (`npm:eslint@8.57.1` at line 124). This is for Codacy compatibility but increases the dependency surface.

### 5.3 BlockNote Version Lock

BlockNote packages are locked to `0.46.2` with massive patches. Upgrading to any newer version requires:
1. Regenerating the 360 KB core patch
2. Retesting all 5 patch files against the new version
3. Validating the multi-layer recovery system still works

### 5.4 AI CLI Integrations (8 Agents)

The Rust backend integrates with 8 different AI CLI tools:
- `src-tauri/src/claude_cli.rs` (1714 lines) — Claude Code
- `src-tauri/src/codex_cli.rs` (1323 lines) — OpenAI Codex
- `src-tauri/src/copilot_cli.rs` (11396 bytes) — GitHub Copilot
- `src-tauri/src/opencode_cli.rs` (4009 bytes) — Opencode
- `src-tauri/src/pi_cli.rs` (5322 bytes) — Pi
- `src-tauri/src/antigravity_cli.rs` (6345 bytes) — Antigravity
- `src-tauri/src/kiro_cli.rs` (8323 bytes) — Kiro
- `src-tauri/src/hermes_cli.rs` (6600 bytes) — Hermes

Each has a corresponding discovery module. These are all external process invocations — any CLI update could break the integration. The combined CLI code is ~10,000+ lines.

---

## 6. Test Coverage & Quality

### 6.1 Coverage Gates

- Frontend: ≥70% required (enforced by `pnpm test:coverage`)
- Rust: ≥85% line coverage (enforced by `cargo llvm-cov --fail-under-lines 85`)
- CodeScene: Hotspot threshold 10.0, Average threshold 9.99 (`.codescene-thresholds`)

### 6.2 Test File Count

- ~651 test files (`*.test.*` + `*.spec.*`)
- ~729 non-test source files
- Good test-to-source ratio (~0.89:1)

### 6.3 Smoke Test Suite

148 Playwright smoke tests in `tests/smoke/` cover critical user flows. The suite must stay under 5 minutes sharded.

### 6.4 Coverage Gaps to Watch

- **AI integration hooks** — AI workspace, agent streaming, and model selection hooks have tests but the agent-level streaming paths (Claude, Codex, etc.) are tested mainly at the Rust unit level
- **vite.config.ts dev API** — The 1046-line vault API server embedded in the Vite config has no dedicated test suite; it relies on Playwright smoke tests
- **Sheet/spreadsheet** — `src/utils/sheetWorkbook.ts` (1344 lines) with IronCalc WASM has limited test coverage relative to its complexity
- **CSS/layout** — Exempted from TDD per AGENTS.md, so visual regressions depend on Playwright and manual QA

---

## 7. ESLint Disable Directives

22 `eslint-disable` comments found across the codebase. All include justification comments:

| Pattern | Count | Justification |
|---|---|---|
| `react-hooks/exhaustive-deps` | 3 | Stable setState setters / stable refs |
| `react-hooks/set-state-in-effect` | 4 | Reset state on dialog open / vault switch |
| `react-refresh/only-export-components` | 6 | shadcn/ui pattern / co-located utilities |
| `react-hooks/refs` | 2 | Ref access patterns |
| `@typescript-eslint/no-explicit-any` | 3 | Minimal test mocks |
| `@typescript-eslint/no-this-alias` | 1 | WebSocket test mock |
| `react-hooks/static-components` | 1 | Icon from static map lookup |

No unexplained suppressions. `as any` usage is confined to 4 instances in test files only.

---

## 8. Legacy / Naming Debt

- **Legacy naming:** `LEGACY_MCP_SERVER_NAME` = `"laputa"` in `src-tauri/src/mcp.rs` (line 17); env var `LAPUTA_CACHE_DIR` in `src-tauri/src/vault/cache.rs` (line 119)
- **Product renaming:** The app was renamed from "Laputa" to "Tolaria" — lingering references exist in cache directory names and the `LEGACY_FALLBACK_EMAIL` constant in `src-tauri/src/git/author.rs`
- **QA scripts path:** `AGENTS.md` references `~/.openclaw/skills/tolaria-qa/scripts/` — an external dependency for native QA

---

## 9. Concurrency & State Management

### 9.1 No Shared State Library

The frontend uses no state management library (no Redux, Zustand, Jotai, etc.). All state flows through React hooks lifted to `App.tsx`. This means:
- State flows are implicit — you must trace hook dependencies to understand data flow
- No middleware, devtools, or time-travel debugging
- Cross-component communication relies on callback prop drilling from `App.tsx`

### 9.2 Rust Mutex Usage

- `src-tauri/src/telemetry.rs` line 8: `static SENTRY_GUARD: Mutex<Option<sentry::ClientInitGuard>>` — global Sentry guard
- The vault watcher (`src-tauri/src/vault_watcher.rs`) and cache (`src-tauri/src/vault/cache.rs`) use filesystem locks rather than in-process mutexes, which is appropriate for cross-process safety but can leave stale lock files

---

## 10. Summary: Top 5 Risks

| # | Risk | Severity | Files |
|---|---|---|---|
| 1 | **BlockNote 360KB core patch** — effectively a private fork; upgrade cost is extreme | 🔴 Critical | `patches/@blocknote__core@0.46.2.patch` |
| 2 | **App.tsx god object** (1926 lines, 67+ hooks) — single point of failure for all app orchestration | 🟠 High | `src/App.tsx` |
| 3 | **5-layer editor recovery stack** — indicates fundamental fragility in the rich editor integration | 🟠 High | `src/hooks/editorContentSwapApply.ts`, `src/components/richEditorRecoveryClassifier.ts` |
| 4 | **8 AI CLI integrations** (~10K+ lines combined) — each is an external process dependency that can break on CLI updates | 🟡 Medium | `src-tauri/src/claude_cli.rs`, `src-tauri/src/codex_cli.rs`, etc. |
| 5 | **No search index** — vault search walks the filesystem on every query | 🟡 Medium | `src-tauri/src/search.rs` |

---

<!-- refreshed: 2026-08-10 -->
*Tolaria codebase concerns analysis: 2026-08-10*
