# Technology Stack

**Analysis Date:** 2026-08-10

## Languages & Runtime

**Primary:** TypeScript 5.9.3
**Secondary:** Rust 1.77.2
**Runtime:** Node.js 22 (tooling) / Tauri 2.11.5 (macOS/Windows desktop)

## Package Manager

**Tool:** pnpm
**Lockfile:** `pnpm-lock.yaml`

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

**Build Tool:** Vite (Frontend), Cargo (Backend)
**Config:** `vite.config.ts`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`
**Output:** `dist/` (Frontend), `src-tauri/target/` (Binaries)

**Build Commands:**
```bash
pnpm dev      # Development
pnpm build    # Production
pnpm test     # Test
```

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

**Required env vars:** (names only, NOT values)
- `VITE_SENTRY_DSN`: Sentry DSN for error tracking
- `VITE_SENTRY_RELEASE`: Version release tag for Sentry
- `VITE_POSTHOG_KEY`: Telemetry project API key
- `VITE_POSTHOG_HOST`: Telemetry ingestion host

---

*Stack analysis: 2026-08-10*
