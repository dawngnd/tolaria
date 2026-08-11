---
wave: 1
depends_on: []
files_modified: [mcp-server/vault.js, mcp-server/wiki.js, mcp-server/wiki.test.js]
autonomous: true
requirements: [INFRA-01]
---
<objective>
Establish the foundational `wiki.js` module for wiki operations by exporting necessary utilities from `vault.js` and creating the core logic for listing and searching wiki files.
</objective>

<task id="1">
<title>Export parseMarkdownNote from vault.js</title>
<read_first>
- mcp-server/vault.js
</read_first>
<action>
Locate the `parseMarkdownNote` function in `mcp-server/vault.js`. Add `parseMarkdownNote` to the `module.exports` object at the bottom of the file so it can be imported by `wiki.js`.
</action>
<acceptance_criteria>
- Running `node -e "const { parseMarkdownNote } = require('./mcp-server/vault.js'); if (!parseMarkdownNote) throw new Error('Not exported')"` succeeds.
</acceptance_criteria>
</task>

<task id="2">
<title>Create wiki.js module with read operations</title>
<read_first>
- mcp-server/vault.js (for `findMarkdownFiles` and `parseMarkdownNote` usage)
</read_first>
<action>
Create `mcp-server/wiki.js`. Import `findMarkdownFiles`, `resolveVaultNotePath`, and `parseMarkdownNote` from `./vault.js`. Import `fs/promises` and `path`.
Implement and export `listWikiFiles(vaultPath, { pathPrefix, limit, offset, filterField, filterValue })`: Use `findMarkdownFiles` to get all md files, filter by `pathPrefix`, read file contents, map with `parseMarkdownNote`, apply frontmatter filters, and return pagination sliced array. Include `path`, `frontmatter`, `size`, and `mtime` in output objects. Use `console.error` for any logging.
Implement and export `searchWikiFiles(vaultPath, { query, pathPrefix, limit })`: Read files, check for case-insensitive substring match in content/frontmatter, extract a 2-3 line snippet around the match, and return matched objects.
</action>
<acceptance_criteria>
- `mcp-server/wiki.js` exists and exports `listWikiFiles` and `searchWikiFiles`.
- Uses `console.error` exclusively for internal logging to avoid stdout corruption.
</acceptance_criteria>
</task>

<task id="3">
<title>Create wiki.test.js with test coverage</title>
<read_first>
- mcp-server/tool-service.test.js (for test patterns)
- mcp-server/wiki.js
</read_first>
<action>
Create `mcp-server/wiki.test.js`. Write `node:test` tests testing `listWikiFiles` and `searchWikiFiles`. Use `mkdtemp` for temporary vault directories, seed them with `.md` files containing frontmatter, and assert path filtering and frontmatter filtering works. Assert path traversal using `../` in prefix or queries throws an error.
</action>
<acceptance_criteria>
- Running `node --test mcp-server/wiki.test.js` passes.
- Contains at least one test ensuring path traversal protection.
</acceptance_criteria>
</task>

<verify>
Verify by executing `node --test mcp-server/wiki.test.js` and checking that all tests pass without writing any output to stdout.
</verify>

<must_haves>
<truths>
- `parseMarkdownNote` is available externally.
- `wiki.js` module provides robust methods for finding and parsing markdown notes without writing to stdout.
</truths>
</must_haves>

## Artifacts this phase produces
- `parseMarkdownNote` export in `mcp-server/vault.js` — enables frontmatter parsing reuse
- `mcp-server/wiki.js` file — contains isolated wiki operation logic
- `listWikiFiles` function in `wiki.js` — returns filtered list of markdown files with frontmatter
- `searchWikiFiles` function in `wiki.js` — returns search matches with 2-3 line snippets
- `mcp-server/wiki.test.js` file — validates wiki logic and path traversal security
