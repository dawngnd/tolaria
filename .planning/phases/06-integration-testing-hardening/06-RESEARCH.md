# Phase 06: Integration Testing & Hardening — Research

**Researched:** 2026-08-11
**Phase:** Cross-cutting validation (no new requirements)

## Executive Summary
Phase 06 validates the Wiki Ingestion Pipeline end-to-end: stdio JSON-RPC integration tests for all 9 MCP tools, partial failure recovery, file watcher storm prevention verification, and cross-platform skill portability.

## 1. Existing Test Coverage
- **wiki.test.js**: 61 tests (unit + service integration)
- **tool-service.test.js**: 15 service tests
- **test.js**: ~38 integration & process tests
- **Total**: ~114 tests, all pass

## 2. MCP Tool Coverage Gaps

| Tool | Unit | Service | Stdio JSON-RPC | Gap |
|------|------|---------|----------------|-----|
| wiki_read | ✅ | ✅ | ❌ | Needs stdio test |
| wiki_write | ✅ | ✅ | ❌ | Needs stdio test |
| wiki_update | ✅ | ✅ | ❌ | Needs stdio test |
| wiki_list | ✅ | ❌ | ❌ | Needs service + stdio |
| wiki_search | ✅ | ❌ | ❌ | Needs service + stdio |
| wiki_link | ✅ | ✅ | ❌ | Needs stdio test |
| wiki_frontmatter_get | ✅ | ✅ | ❌ | Needs stdio test |
| wiki_frontmatter_set | ✅ | ✅ | ❌ | Needs stdio test |
| wiki_frontmatter_append | ✅ | ✅ | ❌ | Needs stdio test |

**Key gap**: Zero wiki_* tools tested via stdio JSON-RPC protocol.

## 3. Error Handling
- Path traversal: `isInsideVaultRoot` guard
- Duplicate: `wx` flag → EEXIST
- Optimistic lock: `expectedMtime` check
- Atomic writes: per-file, no corruption on failure
- Partial failure: pages 1-N remain valid if page N+1 fails

## 4. File Watcher Storm Prevention
- Frontend debounce: `VAULT_WATCHER_DEBOUNCE_MS = 350`
- Internal write suppression: `INTERNAL_WRITE_SUPPRESSION_MS = 4000`
- Batch refresh via `Set<string>` queue

## 5. Cross-Platform Strategy
- Skills are platform-agnostic SKILL.md
- Test with fixture document + MCP tools
- Compare vault outputs between platforms

## 6. E2E Test Approach
- Spawn MCP server via stdio
- Seed temp vault with conventions config + source doc
- Execute full 9-step pipeline via tool calls
- Validate disk state after

## RESEARCH COMPLETE
