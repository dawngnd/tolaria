---
type: log
created: 2026-08-11
updated: 2026-08-11
---

# Ingestion Log

This log records every source document ingested into the wiki. Each entry includes the date, source filename, pages created, and pages updated.

**Format reference:**

```
## [YYYY-MM-DD] source-filename.md
- **source**: source-filename.md
- **date**: YYYY-MM-DD
- **status**: completed | partial
- **created**:
  - path/to/new-page.md
- **updated**:
  - path/to/existing-page.md
```

<!-- Entries are prepended below this line, newest first -->
