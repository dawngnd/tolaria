# Directory Structure: tolaria

**Analysis Date:** 2026-08-10

## High-Level Layout

The `refactoringhq/tolaria` project is a desktop application built with Tauri, React, and TypeScript.

- `src/`: The front-end React application source code.
- `src-tauri/`: The Tauri Rust back-end application and plugins.
- `tests/`: End-to-end (E2E) smoke and integration tests, configured with Playwright.
- `docs/`: Project documentation.
- `site/`: VitePress documentation site source.
- `scripts/`: Various utility scripts for build, QA, and release management.
- `.planning/`: Directory for architectural and planning documentation.
- `components.json`: `shadcn/ui` configuration file.
- `package.json`: NPM package configuration and scripts.

## Key Locations

### Front-End (`src/`)

- ``src/App.tsx``: The main React application component. It sets up the core UI layout (Sidebar, NoteList, Editor, Dialogs) and initializes key hooks like `useVaultLoader` and `useVaultWatcher`.
- ``src/main.tsx``: The front-end entry point that renders `App` to the DOM and initializes Sentry error tracking, theming, and app-level crash fallbacks.
- ``src/components/``: React components organized by feature or UI concern.
  - ``src/components/ui/``: Reusable UI primitives (mostly derived from shadcn/ui or Radix UI).
  - ``src/components/blockNoteRenderRecovery.ts``: Recovery logic for editor rendering errors.
- ``src/hooks/``: Custom React hooks that encapsulate business logic, state management, and Tauri interop.
  - ``src/hooks/useVaultLoader.ts``: Core hook for loading and caching the vault (workspace) file structure and metadata.
  - ``src/hooks/useVaultWatcher.ts``: Reacts to file system events from the back-end to update the UI.
  - ``src/hooks/appCommandDispatcher.ts``: Handles application-level commands and keyboard shortcuts.
- ``src/lib/``: Core business logic, pure functions, and API wrappers (e.g., `telemetry.ts`, `i18n.ts`, `aiAgents.ts`).
- ``src/utils/``: Helper functions and utilities (e.g., `platform.ts` for OS detection, `frontendReady.ts`).

### Back-End (`src-tauri/`)

- ``src-tauri/Cargo.toml``: Defines Rust dependencies, including Tauri, Serde, and various Tauri plugins.
- ``src-tauri/src/main.rs``: The minimal executable entry point, which simply calls `tolaria_lib::run()`.
- ``src-tauri/src/lib.rs``: The main library module where Tauri is initialized and plugins/commands are registered.
- ``src-tauri/src/commands/``: Tauri IPC commands exposed to the front-end (e.g., file operations, git actions).
- ``src-tauri/src/ai_agents.rs`` and ``src-tauri/src/ai_models.rs``: Implementations for AI agent processes and model integrations.
- ``src-tauri/src/mcp/``: Model Context Protocol (MCP) server integration.
- ``src-tauri/src/vault_watcher.rs``: File system watcher that communicates changes to the front-end.
- ``src-tauri/src/git/``: Git operations wrapper for automatic commits and sync.

## Naming Conventions

- **React Components**: PascalCase for component files (e.g., `Sidebar.tsx`, `NoteList.tsx`).
- **Hooks**: camelCase starting with `use` (e.g., `useVaultLoader.ts`).
- **Tests**: 
  - Unit/Component tests are co-located with their subject and named `*.test.ts` or `*.test.tsx` (e.g., `App.test.tsx`, `useVaultLoader.test.ts`).
  - E2E tests are located in `tests/smoke/` and named `*.spec.ts`.
- **Rust Modules**: snake_case for Rust files and directories (e.g., `ai_agent_processes.rs`, `vault_watcher.rs`).

<!-- refreshed: 2026-08-10 -->
