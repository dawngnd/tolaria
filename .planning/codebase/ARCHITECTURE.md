# Architecture Map: tolaria

**Analysis Date:** 2026-08-10

## System Overview

Tolaria is a desktop-based personal knowledge and life management application. It follows a split architecture utilizing **Tauri** for the native desktop capabilities (Rust) and a **React** single-page application (TypeScript) for the front-end user interface.

The application operates on local markdown files stored in a "vault", providing a rich editing experience (via BlockNote/ProseMirror) along with features like Git integration for version control, AI agents for assistance, and MCP (Model Context Protocol) for tool integration.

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
1. **Load**: The front-end calls Tauri commands to load user settings and the initial vault structure.
2. **Edit**: User interactions in the BlockNote editor update local React state. Changes are persisted to markdown files via Tauri commands.
3. **Sync/Watch**: The Rust watcher detects file modifications (either from the app itself or external editors) and sends events to the front-end to keep the UI synchronized.
4. **Auto-Git**: Operations can trigger Git commits automatically (``src-tauri/src/git/``) for version history.

## Key Abstractions

- **Vault Loader**: ``src/hooks/useVaultLoader.ts`` abstracts the complexity of parsing the directory tree, reading frontmatter, and providing a queryable state of the user's knowledge base.
- **AI Agents**: The system abstracts different AI models and processes (Codex, Copilot, Hermes, Kiro, Pi) using a unified interface in Rust (``src-tauri/src/ai_agents.rs``), allowing the front-end to interact with them via streams and structured messages (``src/lib/aiAgents.ts``).
- **Editor Recovery**: ``src/components/blockNoteRenderRecovery.ts`` provides an abstraction to catch and recover from fatal editor rendering crashes, ensuring data safety.

## Entry Points

- **Front-End Initialization**: ``src/main.tsx`` mounts the React tree and sets up telemetry and error boundaries.
- **UI Shell**: ``src/App.tsx`` is the root of the main application window, composing the sidebar, editor, dialogs, and initializing core hooks.
- **Back-End Binary**: ``src-tauri/src/main.rs`` is the native executable entry point.
- **Back-End Setup**: ``src-tauri/src/lib.rs`` configures the Tauri builder, registers plugins, sets up file watchers, and exposes IPC commands before running the application.

*Codebase mapping analysis: 2026-08-10*
