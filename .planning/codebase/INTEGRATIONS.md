# External Integrations

**Analysis Date:** 2026-08-10

## Databases

**Local File System (Vault):**
- Type: Local Files (Markdown with Frontmatter)
- Client: `@tauri-apps/plugin-fs` / Rust `std::fs` / `walkdir`
- Config: `vite.config.ts` (dev API) and `src-tauri/Cargo.toml`

## External APIs

**Anthropic API:**
- Purpose: AI Agents integration and Claude Code setup
- Client: `@anthropic-ai/sdk`
- Config: Configured by user in app settings, no environment variables

## Authentication

**Provider:** None (Local-first desktop app)
**Implementation:** N/A

## File Storage

**Local Vault Storage:**
- Purpose: Stores markdown notes, configurations, and user data
- Config: Tauri capabilities configuration (`src-tauri/tauri.conf.json`)

## Email/Notifications

**None:**
- Purpose: App is purely local, no external notifications are currently sent.

## Webhooks

**None:**
- Endpoint: N/A
- Purpose: N/A

## CI/CD

**Platform:** GitHub Actions & CircleCI
**Config:** `.github/workflows/ci.yml`, `.circleci/config.yml`

## Telemetry & Analytics

**Sentry:**
- Purpose: Application crash and error tracking
- Config: `VITE_SENTRY_DSN` and `VITE_SENTRY_RELEASE`

**PostHog:**
- Purpose: Usage telemetry and analytics
- Config: `VITE_POSTHOG_KEY` and `VITE_POSTHOG_HOST`

---

*Integration analysis: 2026-08-10*
