# Testing Patterns — Tolaria

**Analysis Date:** 2026-08-10

---

## 1. Testing Stack

| Layer | Tool | Config | Version |
|---|---|---|---|
| Unit / Component | **Vitest** 4.x + jsdom | `vite.config.ts` → `test` block | `^4.1.10` |
| Component rendering | **React Testing Library** | `@testing-library/react` `^16.3.2` | RTL 16 |
| DOM assertions | **jest-dom/vitest** | `src/test/setup.ts` | `^6.9.1` |
| Coverage | **V8** via `@vitest/coverage-v8` | `vite.config.ts` → `test.coverage` | `^4.1.10` |
| E2E / Smoke | **Playwright** | `playwright.config.ts` + variants | `^1.58.2` |
| Node script tests | **Node built-in `--test`** | `scripts/*.test.mjs` | — |

---

## 2. Test Configuration

### 2.1 Vitest (`vite.config.ts` L1002–L1044)

```typescript
test: {
  globals: true,              // describe/it/expect available without imports
  environment: 'jsdom',       // Browser-like DOM
  setupFiles: ['./src/test/setup.ts'],
  include: ['src/**/*.{test,spec}.{ts,tsx}'],
  maxWorkers: process.env.VITEST_MAX_WORKERS ?? 4,
  testTimeout: Number(process.env.VITEST_TEST_TIMEOUT_MS ?? 10_000),
  coverage: {
    provider: 'v8',
    reporter: ['text', 'json', 'html', 'lcov'],
    reportsDirectory: vitestCoverageDirectory,  // off-workspace to avoid races
    include: ['src/**/*.{ts,tsx}'],
    exclude: [
      'src/**/*.{test,spec}.{ts,tsx}',
      'src/test/**', 'src/mock-tauri.ts', 'src/main.tsx', 'src/types.ts',
      'src/hooks/useMcpBridge.ts', 'src/hooks/useAiAgent.ts',
      'src/utils/ai-chat.ts', 'src/utils/ai-agent.ts',
      'src/components/ui/*.tsx',   // ShadCN UI primitives excluded
    ],
    thresholds: {
      lines: 70,
      functions: 70,
      branches: 70,
      statements: 70,
    },
  },
}
```

**Key design decisions:**
- Workers capped at 4 to avoid starving local dev machines
- Coverage temp files stored off-workspace (under `os.tmpdir()`) to prevent flaky races
- ShadCN `ui/` components excluded from coverage (generated code)
- AI integration modules excluded (hard-to-test runtime dependencies)

### 2.2 Playwright Configs

Three separate configs exist for different test tiers:

| Config | Dir | Timeout | Retries | Use Case |
|---|---|---|---|---|
| `playwright.config.ts` | `tests/smoke/` | 20s | 2 | Default smoke tests |
| `playwright.smoke.config.ts` | `tests/` | 30s | 1 | Tagged `@smoke` tests, CI pipeline |
| `playwright.integration.config.ts` | `tests/integration/` | 30s | 1 | Full workflow tests |

All use `workers: 1` (serial execution), headless Chromium only, and auto-start the dev server.

---

## 3. Test File Organization

### 3.1 Co-location Pattern

Tests live **next to** their source files, never in a separate `__tests__/` tree:

```
src/hooks/
├── useAutoSync.ts              # Implementation
├── useAutoSync.test.ts         # Primary tests
├── useAutoSync.extra.test.ts   # Additional coverage
```

```
src/components/
├── NoteList.tsx                     # Component
├── NoteList.behavior.test.tsx       # Behavioral tests
├── NoteList.rendering.test.tsx      # Rendering tests
├── NoteList.sorting.test.tsx        # Sort logic tests
├── NoteList.contextMenu.test.tsx    # Context menu tests
├── NoteList.keyboard.test.tsx       # Keyboard nav tests
├── NoteList.changes.test.tsx        # Git changes overlay tests
```

### 3.2 Test File Naming Taxonomy

| Suffix | Purpose | Example |
|---|---|---|
| `.test.ts(x)` | Primary unit/component tests | `useEditorSave.test.ts` |
| `.extra.test.ts` | Additional coverage for complex modules | `useAutoSync.extra.test.ts` |
| `.performance.test.ts` | Performance-focused tests | `editorBlockResolution.performance.test.ts` |
| `.regression.test.ts` | Regression tests for specific bugs | `blockNoteChecklist.regression.test.ts` |
| `.{aspect}.test.ts(x)` | Aspect-specific tests | `Editor.raw-mode-sync.test.ts`, `ConflictResolverModal.keyboard.test.tsx` |
| `.spec.ts` | E2E tests (Playwright) | `autosave-low-end-typing.spec.ts` |

### 3.3 Scale

Approximate test file counts across the codebase:

| Location | Count | Type |
|---|---|---|
| `src/**/*.test.{ts,tsx}` | ~280 | Unit / component tests |
| `tests/smoke/*.spec.ts` | ~148 | Playwright smoke tests |
| `tests/integration/*.spec.ts` | 1 | Playwright integration tests |
| `scripts/*.test.mjs` | 3+ | Node built-in test runner |

---

## 4. Test Setup & Global Mocks

### 4.1 Setup File (`src/test/setup.ts`)

The global setup provides essential mocks for the jsdom environment:

```typescript
// src/test/setup.ts
import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'

// 1. Stub fetch (prevent jsdom+undici incompatibility)
const defaultFetchMock = () => Promise.resolve(new Response(null, { status: 418 }))
globalThis.fetch = vi.fn(defaultFetchMock) as typeof globalThis.fetch

// 2. Stub WebSocket (prevent undici crashes)
globalThis.WebSocket = class MockWebSocket { ... } as unknown as typeof WebSocket

// 3. Missing DOM APIs
Element.prototype.scrollIntoView = vi.fn()
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
globalThis.IntersectionObserver = class { ... } as unknown as typeof IntersectionObserver

// 4. Tauri plugin stubs
vi.mock('@tauri-apps/plugin-opener', () => ({
  openPath: vi.fn(), openUrl: vi.fn(), revealItemInDir: vi.fn(),
}))

// 5. Third-party component stubs
vi.mock('react-day-picker', () => ({ DayPicker: () => null, ... }))
vi.mock('react-virtuoso', () => ({ Virtuoso: ({ data, itemContent, ... }) => ... }))

// 6. Reset after each test
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  // Reset fetch mock to default 418 response
})
```

### 4.2 Setup Self-Test (`src/test/setup.test.ts`)

The setup file has its own test to verify mock isolation:

```typescript
// src/test/setup.test.ts
describe('test setup fetch mock isolation', () => {
  it('allows a test to override the shared fetch mock', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 200 }))
    await expect(fetch('/override').then((r) => r.status)).resolves.toBe(200)
  })

  it('restores the default fetch mock after each test', async () => {
    await expect(fetch('/default').then((r) => r.status)).resolves.toBe(418)
  })
})
```

### 4.3 Virtuoso Mock Strategy

The `react-virtuoso` mock renders a **representative window** rather than all items:
- Lists ≤200 items: render all
- Lists >200 items: render first 50 + last 50
- Both `Virtuoso` and `GroupedVirtuoso` are mocked

---

## 5. Mocking Patterns

### 5.1 Tauri `invoke` Mock Pattern

The most common mock pattern — intercept Tauri backend commands:

```typescript
// src/hooks/useAutoSync.test.ts
const mockInvokeFn = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => mockInvokeFn(...args),
}))
vi.mock('../mock-tauri', () => ({
  isTauri: () => false,
  mockInvoke: (...args: unknown[]) => mockInvokeFn(...args),
}))

// Usage:
mockInvokeFn.mockImplementation((cmd: string) => {
  if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
  if (cmd === 'git_remote_status') return Promise.resolve({ ... })
  return Promise.resolve(upToDate())
})
```

### 5.2 Command Handler Map Pattern

For complex hook tests with many commands:

```typescript
// src/hooks/useVaultLoader.test.ts
const defaultMockHandlers: Record<string, MockCommandHandler> = {
  list_vault: () => mockEntries,
  reload_vault: () => mockEntries,
  get_all_content: () => mockContent,
  get_modified_files: () => mockModifiedFiles,
  get_file_history: () => mockGitHistory,
  git_commit: () => 'committed',
  git_push: () => ({ status: 'ok', message: 'Pushed to remote' }),
}

function defaultMockInvoke(cmd: string, args?: Record<string, unknown>) {
  const handler = Reflect.get(defaultMockHandlers, cmd)
  return Promise.resolve(handler ? handler(args) : null)
}
```

### 5.3 Tauri Window Mock

```typescript
// src/App.test.tsx
vi.mock('@tauri-apps/api/window', async () => {
  const actual = await vi.importActual<typeof import('@tauri-apps/api/window')>('@tauri-apps/api/window')
  return {
    ...actual,
    getCurrentWindow: () => ({
      innerSize: vi.fn(async () => ({ toLogical: () => ({ width: 1400, height: 900 }) })),
      scaleFactor: vi.fn(async () => 1),
      setMinSize: vi.fn(async () => {}),
      setSize: vi.fn(async () => {}),
    }),
  }
})
```

### 5.4 localStorage Mock

```typescript
// src/App.test.tsx
const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value },
    removeItem: (key: string) => { delete store[key] },
    clear: () => { store = {} },
  }
})()
Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, writable: true })
```

### 5.5 Command Call Filtering Helper

```typescript
// src/hooks/useAutoSync.test.ts
function commandCalls(command: string) {
  return mockInvokeFn.mock.calls.filter((call: unknown[]) => call[0] === command)
}
```

---

## 6. Test Data Factories

### 6.1 `makeEntry` Factory (`src/test-utils/noteListTestUtils.tsx`)

Central factory for `VaultEntry` test data with sensible defaults:

```typescript
export const makeEntry = (overrides: Partial<VaultEntry> = {}): VaultEntry => ({
  path: '/test.md',
  filename: 'test.md',
  title: 'Test',
  isA: null,
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: null,
  archived: false,
  // ... all 25+ fields with defaults ...
  ...overrides,
})
```

### 6.2 Indexed Entry Factory

```typescript
// src/test-utils/noteListTestUtils.tsx
export const makeIndexedEntry = (index: number, overrides?: Partial<VaultEntry>): VaultEntry =>
  makeEntry({
    path: `/vault/note/note-${index}.md`,
    filename: `note-${index}.md`,
    title: `Note ${index}`,
    isA: 'Note',
    modifiedAt: 1700000000 - index * 60,
    ...overrides,
  })
```

### 6.3 Component Render Helper

```typescript
// src/test-utils/noteListTestUtils.tsx
export function renderNoteList(overrides: Partial<NoteListProps> = {}) {
  const built = buildNoteListProps(overrides)
  return {
    ...render(<NoteList {...built.props} />),
    ...built,  // includes all spy functions
  }
}
```

### 6.4 Helper Factory Functions in Tests

Result-building helpers for type-safe mock data:

```typescript
// src/hooks/useAutoSync.test.ts
function upToDate(): GitPullResult {
  return { status: 'up_to_date', message: 'Already up to date', updatedFiles: [], conflictFiles: [] }
}

function updated(files: string[]): GitPullResult {
  return { status: 'updated', message: `${files.length} file(s) updated`, updatedFiles: files, conflictFiles: [] }
}

function conflict(files: string[]): GitPullResult {
  return { status: 'conflict', message: `Merge conflict in ${files.length} file(s)`, updatedFiles: [], conflictFiles: files }
}
```

---

## 7. Test Structure Patterns

### 7.1 describe/it Organization

Tests follow Vitest conventions with explicit imports:

```typescript
// src/utils/noteListHelpers.test.ts
import { describe, expect, it } from 'vitest'

describe('filterEntries', () => {
  it('returns empty for entity selections because entity view uses grouped relationships', () => {
    const result = filterEntries(mockEntries, { kind: 'entity', entry: mockEntries[4] })
    expect(result).toHaveLength(0)
  })
})
```

### 7.2 Hook Testing with `renderHook`

```typescript
// src/hooks/useAutoSync.test.ts
import { renderHook, act, waitFor } from '@testing-library/react'

function renderSync(intervalMinutes: number | null = 5, enabled = true) {
  return renderHook(() =>
    useAutoSync({
      enabled,
      vaultPath: '/Users/luca/Laputa',
      intervalMinutes,
      onVaultUpdated,
      onConflict,
      onToast,
    }),
  )
}

it('pulls on mount (app launch)', async () => {
  renderSync()
  await waitFor(() => {
    expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { vaultPath: '/Users/luca/Laputa' })
  })
})
```

### 7.3 Component Testing with RTL

```typescript
// src/components/NoteList.behavior.test.tsx
import { screen } from '@testing-library/react'
import { renderNoteList } from '../test-utils/noteListTestUtils'

it('shows a modified indicator for modified notes', () => {
  const getNoteStatus = (path: string) => path === mockEntries[0].path ? 'modified' as const : 'clean' as const
  renderNoteList({ getNoteStatus })

  const indicators = screen.getAllByTestId('modified-indicator')
  expect(indicators).toHaveLength(1)
})
```

### 7.4 Custom Timeout for Heavy Tests

```typescript
// src/components/NoteList.behavior.test.tsx
it('renders 9000 entries without crashing', { timeout: 30000 }, () => {
  const largeDataset = Array.from({ length: 9000 }, (_, index) => makeIndexedEntry(index))
  const { container } = renderNoteList({ entries: largeDataset })
  expect(container.querySelector('[data-testid="virtuoso-mock"]')).toBeInTheDocument()
})
```

### 7.5 Spy-based Assertions

Tests verify interactions with mock functions:

```typescript
// src/hooks/useEditorSave.test.ts
it('handleSave persists pending content and shows "Saved"', async () => {
  const { result } = renderSaveHook()
  act(() => { result.current.handleContentChange('/test/note.md', 'content') })
  await act(async () => { await result.current.handleSave() })

  expect(mockInvokeFn).toHaveBeenCalledWith('save_note_content', {
    path: '/test/note.md',
    content: '---\ntitle: Test\n---\n\n# Test\n\nEdited',
  })
  expect(setToastMessage).toHaveBeenCalledWith('Saved')
})
```

---

## 8. E2E / Smoke Test Patterns

### 8.1 Smoke Test Structure

```typescript
// tests/smoke/example.spec.ts
import { test, expect } from '@playwright/test'
import { openCommandPalette, sendShortcut, verifyVisible } from './helpers'

test.describe('Command Palette smoke tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('[data-testid="sidebar-top-nav"]')).toBeVisible({ timeout: 10_000 })
  })

  test('Cmd+K opens the command palette @smoke', async ({ page }) => {
    await openCommandPalette(page)
    await verifyVisible(page, 'input[placeholder="Type a command..."]')
  })
})
```

### 8.2 Smoke Test Helpers (`tests/smoke/helpers.ts`)

Reusable helpers for common E2E interactions:

```typescript
// tests/smoke/helpers.ts
export async function openCommandPalette(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.locator('body').click()
    await sendShortcut(page, 'k', ['Control'])
    try {
      await input.waitFor({ state: 'visible', timeout: 2_000 })
      return
    } catch {
      if (attempt === 2) throw new Error('...')
    }
  }
}

export async function sendShortcut(page: Page, key: string, modifiers: KeyboardModifier[] = []): Promise<void> {
  const normalizedModifiers = modifiers.map((m) => m === 'Control' ? COMMAND_MODIFIER : m)
  await page.keyboard.press([...new Set(normalizedModifiers), key].join('+'))
}
```

### 8.3 Test Bridge (`tests/smoke/testBridge.ts`)

A bridge layer exposes app internals to E2E tests via `window.__laputaTest`:

```typescript
// tests/smoke/testBridge.ts
export async function triggerMenuCommand(page: Page, id: string): Promise<void> {
  await waitForDispatchBrowserMenuCommand(page)
  const didTrigger = await page.evaluate(attemptTriggerMenuCommandInPage, id)
  if (didTrigger) return
  await page.evaluate(dispatchMenuCommandFallbackInPage, id)
}

export async function seedBlockNoteTable(page: Page, columnWidths?: Array<number | null>): Promise<void> {
  await page.evaluate((widths) => {
    const bridge = window.__laputaTest?.seedBlockNoteTable
    if (typeof bridge !== 'function') throw new Error('...')
    return bridge(widths ?? undefined)
  }, columnWidths)
}
```

### 8.4 Onboarding State Pre-seed

Smoke tests pre-configure localStorage to skip onboarding:

```typescript
// playwright.config.ts
const claudeCodeOnboardingStorageState = {
  cookies: [],
  origins: [{
    origin: baseURL,
    localStorage: [
      { name: 'tolaria:claude-code-onboarding-dismissed', value: '1' },
    ],
  }],
}
```

---

## 9. Coverage

### 9.1 Configuration

- **Provider:** V8
- **Reporters:** text, json, html, lcov
- **Reports directory:** `$VITEST_COVERAGE_DIR` or `os.tmpdir()/tolaria-vitest-coverage/<pid>`

### 9.2 Thresholds

| Metric | Threshold |
|---|---|
| Lines | 70% |
| Functions | 70% |
| Branches | 70% |
| Statements | 70% |

### 9.3 Coverage Exclusions

Excluded from coverage metrics (in `vite.config.ts`):

| Path | Reason |
|---|---|
| `src/**/*.{test,spec}.*` | Test files |
| `src/test/**` | Test infrastructure |
| `src/mock-tauri.ts` | Dev-only mock |
| `src/main.tsx` | Bootstrap entry |
| `src/types.ts` | Type-only file |
| `src/hooks/useMcpBridge.ts` | MCP runtime dependency |
| `src/hooks/useAiAgent.ts` | AI runtime dependency |
| `src/utils/ai-chat.ts` | AI runtime dependency |
| `src/utils/ai-agent.ts` | AI runtime dependency |
| `src/components/ui/*.tsx` | ShadCN generated UI primitives |

### 9.4 Coverage Scripts

```json
"test:coverage": "node scripts/run-vitest-coverage.mjs"
```

CI runs coverage via a dedicated script (`scripts/run-vitest-coverage.mjs`) with optional sharding (`scripts/run-vitest-coverage-shards.mjs`).

---

## 10. Mock Tauri Layer (`src/mock-tauri/`)

A full mock backend for browser-based development and testing:

| File | Purpose |
|---|---|
| `src/mock-tauri/index.ts` | Entry point, `isTauri()` + `mockInvoke()` |
| `src/mock-tauri/mock-handlers.ts` | All Tauri command handlers mocked (~31KB) |
| `src/mock-tauri/mock-entries.ts` | Realistic mock vault entries (~37KB) |
| `src/mock-tauri/mock-content.ts` | Mock markdown file contents (~18KB) |
| `src/mock-tauri/vault-api.ts` | HTTP-based vault API for dev server |

The mock layer has its own tests:
- `src/mock-tauri/index.test.ts`
- `src/mock-tauri/mock-handlers.test.ts`
- `src/mock-tauri/mock-handlers.more.test.ts`
- `src/mock-tauri/mock-handlers.coverage.test.ts`
- `src/mock-tauri/vault-api.test.ts`

---

## 11. npm Scripts for Testing

```json
{
  "test": "vitest run && node --test scripts/release-version.test.mjs",
  "test:watch": "vitest",
  "test:e2e": "playwright test",
  "test:coverage": "node scripts/run-vitest-coverage.mjs",
  "playwright:smoke": "playwright test --config playwright.smoke.config.ts tests/smoke/...",
  "playwright:regression": "playwright test tests/smoke/",
  "playwright:integration": "playwright test --config playwright.integration.config.ts",
  "perf": "pnpm build && node scripts/editor-performance-benchmark.mjs",
  "perf:test": "node --test scripts/editor-performance-harness.test.mjs",
  "codacy:gate:test": "node --test scripts/codacy-gate-lib.test.mjs"
}
```

---

## 12. Key Testing Anti-Patterns Avoided

1. **No separate `__tests__/` directories** — tests co-located with source for discoverability
2. **No snapshot testing** — assertion-based verification used throughout
3. **No real network requests** — global fetch mock returns 418 by default
4. **No real WebSocket connections** — globally stubbed in setup
5. **No test-specific imports of internals** — tests import public APIs
6. **Global afterEach cleanup** — timers and mocks reset automatically

---

*Tolaria testing patterns analysis: 2026-08-10*
<!-- refreshed: 2026-08-10 -->
