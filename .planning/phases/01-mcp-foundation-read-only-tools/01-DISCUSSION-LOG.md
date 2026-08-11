# Phase 1: MCP Foundation & Read-Only Tools - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-08-11
**Phase:** 1-MCP Foundation & Read-Only Tools
**Areas discussed:** Module structure, Search behavior, Tool naming, wiki_list output

---

## Module Structure

### Q1: Wiki tools sẽ ở đâu trong mcp-server/?

| Option | Description | Selected |
|--------|-------------|----------|
| wiki.js riêng | Module mới import từ vault.js. Sạch, dễ test riêng | ✓ |
| Extend vault.js | Thêm functions mới vào vault.js hiện có | |
| Extend tool-service.js | Thêm methods vào factory hiện có | |

### Q2: wiki.js chứa logic và tool registration, hay chỉ logic?

| Option | Description | Selected |
|--------|-------------|----------|
| wiki.js chỉ chứa logic | tool-service.js register tool definitions (như pattern hiện có) | ✓ |
| wiki.js chứa cả tool definitions + logic | self-contained | |

### Q3: Test file cho wiki tools?

| Option | Description | Selected |
|--------|-------------|----------|
| wiki.test.js riêng | Như tool-service.test.js hiện có | ✓ |
| Thêm vào tool-service.test.js | Tất cả tools chung 1 test file | |

---

## Search Behavior

### Q1: wiki_search tìm ở đâu?

| Option | Description | Selected |
|--------|-------------|----------|
| Full-text + frontmatter | Tìm trong cả body và frontmatter | ✓ |
| Full-text only | Chỉ tìm trong markdown body | |
| Frontmatter only | Chỉ tìm theo fields | |

### Q2: Kết quả search có bao gồm context snippets?

| Option | Description | Selected |
|--------|-------------|----------|
| Có snippets | Trả 2-3 dòng quanh match | ✓ |
| Chỉ paths + frontmatter | Agent tự đọc file nếu cần | |

### Q3: Search matching strategy?

| Option | Description | Selected |
|--------|-------------|----------|
| Case-insensitive substring | Đơn giản, hiệu quả cho wikis < 5000 files | ✓ |
| Regex support | Cho phép regex pattern | |

---

## Tool Naming

### Q1: Tool names dùng prefix gì?

| Option | Description | Selected |
|--------|-------------|----------|
| wiki_ prefix | wiki_list, wiki_search. Rõ ràng, agent-agnostic | ✓ |
| tolaria_ prefix | tolaria_wiki_list. Gắn với brand | |
| Không prefix | list_notes, search_notes. Ngắn nhưng dễ trùng | |

### Q2: Tool name format?

| Option | Description | Selected |
|--------|-------------|----------|
| snake_case | wiki_list, wiki_search. Chuẩn MCP | ✓ |
| camelCase | wikiList, wikiSearch. Theo JS convention | |

---

## wiki_list Output

### Q1: wiki_list trả kết quả dạng gì?

| Option | Description | Selected |
|--------|-------------|----------|
| Flat list + frontmatter | [{path, frontmatter, size, mtime}] | ✓ |
| Tree structure | Phản ánh directory hierarchy | |
| Grouped by type | Group theo frontmatter type | |

### Q2: Frontmatter fields nào được include?

| Option | Description | Selected |
|--------|-------------|----------|
| Tất cả fields | Trả full parsed YAML | ✓ |
| Chỉ fields cơ bản | title, type, tags, created, updated | |
| Configurable | Agent chọn fields qua param | |

### Q3: wiki_list có cần pagination?

| Option | Description | Selected |
|--------|-------------|----------|
| Có pagination | Default limit 50, offset/cursor | ✓ |
| Không pagination, chỉ limit | Agent gọi lại với path filter | |

---

## Agent's Discretion

No areas deferred to agent discretion.

## Deferred Ideas

None — discussion stayed within phase scope.
