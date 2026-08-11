import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile, readFile, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { listWikiFiles, searchWikiFiles, readWikiFile, writeWikiFile, updateWikiFile, extractWikilinks, resolveWikilinkTarget, buildWikiLinkGraph, getWikiFrontmatter, setWikiFrontmatter, appendWikiFrontmatter } from './wiki.js'
import { createMcpToolService } from './tool-service.js'

let tmpDir
let vaultPath

beforeEach(async () => {
  tmpDir = await mkdtemp(path.join(os.tmpdir(), 'tolaria-wiki-test-'))
  vaultPath = path.join(tmpDir, 'Vault')

  await seedVault(vaultPath, {
    'note1.md': '---\ntype: Note\nstatus: draft\n---\n# First\nContent one',
    'projects/alpha.md': '---\ntype: Project\nstatus: active\n---\n# Alpha\nProject alpha',
    'projects/beta.md': '---\ntype: Project\nstatus: done\n---\n# Beta\nProject beta',
    'archive/old.md': '---\ntype: Note\nstatus: done\n---\n# Old\nOld content',
  })
})

afterEach(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

async function seedVault(vaultPath, files) {
  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = path.join(vaultPath, relativePath)
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, content, 'utf-8')
  }
}

describe('listWikiFiles', () => {
  it('returns all files when no filters provided', async () => {
    const results = await listWikiFiles(vaultPath)
    assert.equal(results.length, 4)
    assert.ok(results.find(r => r.path === 'note1.md'))
  })

  it('filters by pathPrefix', async () => {
    const results = await listWikiFiles(vaultPath, { pathPrefix: 'projects/' })
    assert.equal(results.length, 2)
    assert.ok(results.every(r => r.path.startsWith(`projects${path.sep}`)))
  })

  it('filters by frontmatter', async () => {
    const results = await listWikiFiles(vaultPath, { filterField: 'status', filterValue: 'done' })
    assert.equal(results.length, 2)
    assert.ok(results.find(r => r.path === `projects${path.sep}beta.md`))
    assert.ok(results.find(r => r.path === `archive${path.sep}old.md`))
  })

  it('applies pagination (limit/offset)', async () => {
    const results = await listWikiFiles(vaultPath, { limit: 1, offset: 1 })
    assert.equal(results.length, 1)
  })

  it('prevents path traversal', async () => {
    await assert.rejects(
      listWikiFiles(vaultPath, { pathPrefix: '../outside' }),
      /Path traversal detected/
    )
    await assert.rejects(
      listWikiFiles(vaultPath, { pathPrefix: '/absolute/path' }),
      /Path traversal detected/
    )
  })
})

describe('searchWikiFiles', () => {
  it('finds content matches', async () => {
    const results = await searchWikiFiles(vaultPath, { query: 'alpha' })
    assert.equal(results.length, 1)
    assert.equal(results[0].path, `projects${path.sep}alpha.md`)
  })

  it('finds frontmatter matches', async () => {
    const results = await searchWikiFiles(vaultPath, { query: 'active' })
    assert.equal(results.length, 1)
    assert.equal(results[0].path, `projects${path.sep}alpha.md`)
  })

  it('returns 2-3 line snippets', async () => {
    const results = await searchWikiFiles(vaultPath, { query: 'first' })
    assert.equal(results.length, 1)
    assert.match(results[0].snippet, /# First/)
    assert.match(results[0].snippet, /Content one/)
  })

  it('prevents path traversal', async () => {
    await assert.rejects(
      searchWikiFiles(vaultPath, { query: 'test', pathPrefix: '../' }),
      /Path traversal detected/
    )
  })
})

describe('extractWikilinks', () => {
  it('extracts unique wikilink targets', () => {
    const result = extractWikilinks('See [[foo]] and [[bar|display]] and [[foo]]')
    assert.deepEqual(result, ['foo', 'bar'])
  })

  it('returns empty array for no links', () => {
    const result = extractWikilinks('No links here')
    assert.deepEqual(result, [])
  })

  it('trims whitespace in targets', () => {
    const result = extractWikilinks('[[ spaced ]]')
    assert.deepEqual(result, ['spaced'])
  })
})

describe('readWikiFile', () => {
  it('reads content, frontmatter, wikilinks, and metadata', async () => {
    await seedVault(vaultPath, {
      'linked.md': '---\ntype: concept\n---\n# Test\nSee [[other]]',
    })
    const result = await readWikiFile(vaultPath, 'linked.md')
    assert.equal(result.path, 'linked.md')
    assert.equal(result.frontmatter.type, 'concept')
    assert.ok(result.content.includes('# Test'))
    assert.ok(result.wikilinks.includes('other'))
    assert.ok(result.size > 0)
    assert.ok(result.mtime > 0)
  })

  it('rejects path traversal', async () => {
    await assert.rejects(
      readWikiFile(vaultPath, '../escape.md'),
      /vault/i
    )
  })

  it('rejects nonexistent file', async () => {
    await assert.rejects(
      readWikiFile(vaultPath, 'ghost.md'),
      (err) => err.code === 'ENOENT'
    )
  })
})

describe('writeWikiFile', () => {
  it('creates file with frontmatter', async () => {
    const result = await writeWikiFile(vaultPath, 'new.md', '# Hello', { type: 'concept' })
    assert.equal(result.path, 'new.md')
    assert.ok(result.size > 0)
    assert.ok(result.mtime > 0)
    const onDisk = await readFile(path.join(vaultPath, 'new.md'), 'utf-8')
    assert.ok(onDisk.includes('---'))
    assert.ok(onDisk.includes('type: concept'))
    assert.ok(onDisk.includes('# Hello'))
  })

  it('creates file without frontmatter', async () => {
    const result = await writeWikiFile(vaultPath, 'plain.md', '# Plain')
    assert.equal(result.path, 'plain.md')
    const onDisk = await readFile(path.join(vaultPath, 'plain.md'), 'utf-8')
    assert.equal(onDisk, '# Plain')
    assert.ok(!onDisk.includes('---'))
  })

  it('refuses to overwrite existing file', async () => {
    await assert.rejects(
      writeWikiFile(vaultPath, 'note1.md', '# Overwrite'),
      (err) => err.code === 'EEXIST'
    )
  })

  it('rejects invalid extension', async () => {
    await assert.rejects(
      writeWikiFile(vaultPath, 'bad.txt', '# Bad'),
      /\.md/
    )
  })
})

describe('updateWikiFile', () => {
  it('updates existing file and returns new mtime', async () => {
    const result = await updateWikiFile(vaultPath, 'note1.md', '# Updated')
    assert.equal(result.path, 'note1.md')
    assert.ok(result.mtime > 0)
    const onDisk = await readFile(path.join(vaultPath, 'note1.md'), 'utf-8')
    assert.ok(onDisk.includes('# Updated'))
  })

  it('succeeds with correct expectedMtime', async () => {
    const stats = await stat(path.join(vaultPath, 'note1.md'))
    const result = await updateWikiFile(vaultPath, 'note1.md', '# Updated', {
      expectedMtime: stats.mtimeMs,
    })
    assert.equal(result.path, 'note1.md')
    assert.ok(result.mtime > 0)
  })

  it('rejects stale expectedMtime (optimistic lock)', async () => {
    const originalContent = await readFile(path.join(vaultPath, 'note1.md'), 'utf-8')
    await assert.rejects(
      updateWikiFile(vaultPath, 'note1.md', '# Stale', { expectedMtime: 1 }),
      /expectedMtime/
    )
    const afterContent = await readFile(path.join(vaultPath, 'note1.md'), 'utf-8')
    assert.equal(afterContent, originalContent)
  })

  it('rejects update on nonexistent file', async () => {
    await assert.rejects(
      updateWikiFile(vaultPath, 'missing.md', '# Ghost'),
      (err) => err.code === 'ENOENT'
    )
  })

  it('updates with frontmatter round-trip', async () => {
    await updateWikiFile(vaultPath, 'note1.md', '# Updated', {
      frontmatter: { status: 'published' },
    })
    const onDisk = await readFile(path.join(vaultPath, 'note1.md'), 'utf-8')
    assert.ok(onDisk.includes('---'))
    assert.ok(onDisk.includes('status: published'))
    assert.ok(onDisk.includes('# Updated'))
  })
})

describe('resolveWikilinkTarget', () => {
  it('resolves exact path', () => {
    const knownFiles = new Set(['concepts/topic.md'])
    const fileByBasename = new Map([['topic', 'concepts/topic.md']])
    const result = resolveWikilinkTarget('concepts/topic', 'index.md', knownFiles, fileByBasename)
    assert.equal(result, `concepts${path.sep}topic.md`)
  })

  it('resolves relative to source file', () => {
    const knownFiles = new Set([`concepts${path.sep}related.md`])
    const fileByBasename = new Map([['related', `concepts${path.sep}related.md`]])
    const result = resolveWikilinkTarget('related', `concepts${path.sep}source.md`, knownFiles, fileByBasename)
    assert.equal(result, `concepts${path.sep}related.md`)
  })

  it('resolves by basename', () => {
    const knownFiles = new Set([`deep${path.sep}nested${path.sep}page.md`])
    const fileByBasename = new Map([['page', `deep${path.sep}nested${path.sep}page.md`]])
    const result = resolveWikilinkTarget('page', 'other.md', knownFiles, fileByBasename)
    assert.equal(result, `deep${path.sep}nested${path.sep}page.md`)
  })

  it('strips heading anchor', () => {
    const knownFiles = new Set(['topic.md'])
    const fileByBasename = new Map([['topic', 'topic.md']])
    const result = resolveWikilinkTarget('topic#Section 1', 'index.md', knownFiles, fileByBasename)
    assert.equal(result, 'topic.md')
  })

  it('returns null for broken link', () => {
    const knownFiles = new Set()
    const fileByBasename = new Map()
    const result = resolveWikilinkTarget('nonexistent', 'index.md', knownFiles, fileByBasename)
    assert.equal(result, null)
  })

  it('handles .md extension in target', () => {
    const knownFiles = new Set(['topic.md'])
    const fileByBasename = new Map([['topic', 'topic.md']])
    const result = resolveWikilinkTarget('topic.md', 'index.md', knownFiles, fileByBasename)
    assert.equal(result, 'topic.md')
  })
})

describe('buildWikiLinkGraph', () => {
  beforeEach(async () => {
    await seedVault(vaultPath, {
      'index.md': '---\ntype: index\n---\n# Index\nSee [[alpha]] and [[beta]]',
      'alpha.md': '---\ntype: page\n---\n# Alpha\nLinks to [[index]]',
      'beta.md': '---\ntype: page\n---\n# Beta\nLinks to [[ghost]]',
      'orphan.md': '---\ntype: page\n---\n# Orphan\nNo links here',
    })
  })

  it('returns full graph with mode=all', async () => {
    const graph = await buildWikiLinkGraph(vaultPath, { mode: 'all' })
    assert.ok(graph.backlinks)
    assert.ok(graph.outlinks)
    assert.ok(graph.orphans)
    assert.ok(graph.broken)
  })

  it('finds backlinks for a page', async () => {
    const graph = await buildWikiLinkGraph(vaultPath, { mode: 'backlinks', target: 'alpha' })
    assert.ok(graph.backlinks['alpha.md'])
    assert.ok(graph.backlinks['alpha.md'].includes('index.md'))
  })

  it('finds outlinks', async () => {
    const graph = await buildWikiLinkGraph(vaultPath, { mode: 'outlinks' })
    assert.ok(graph.outlinks['index.md'].includes('alpha.md'))
    assert.ok(graph.outlinks['index.md'].includes('beta.md'))
  })

  it('identifies orphan pages', async () => {
    const graph = await buildWikiLinkGraph(vaultPath, { mode: 'orphans' })
    assert.ok(graph.orphans.includes('orphan.md'))
  })

  it('identifies broken links', async () => {
    const graph = await buildWikiLinkGraph(vaultPath, { mode: 'broken' })
    assert.ok(graph.broken.some(b => b.source === 'beta.md' && b.target === 'ghost'))
  })
})

describe('getWikiFrontmatter', () => {
  it('returns all frontmatter', async () => {
    const result = await getWikiFrontmatter(vaultPath, 'note1.md')
    assert.equal(result.frontmatter.type, 'Note')
    assert.equal(result.frontmatter.status, 'draft')
    assert.ok(result.mtime > 0)
  })

  it('returns specific field', async () => {
    const result = await getWikiFrontmatter(vaultPath, 'note1.md', 'type')
    assert.equal(result.frontmatter, 'Note')
  })

  it('returns null for missing field', async () => {
    const result = await getWikiFrontmatter(vaultPath, 'note1.md', 'nonexistent')
    assert.equal(result.frontmatter, null)
  })

  it('rejects path traversal', async () => {
    await assert.rejects(
      getWikiFrontmatter(vaultPath, '../escape.md'),
      /vault/i
    )
  })
})

describe('setWikiFrontmatter', () => {
  it('updates a field without altering body', async () => {
    const before = await readWikiFile(vaultPath, 'note1.md')
    const result = await setWikiFrontmatter(vaultPath, 'note1.md', 'status', 'published')
    const after = await readWikiFile(vaultPath, 'note1.md')
    assert.equal(after.frontmatter.status, 'published')
    assert.equal(after.frontmatter.type, 'Note') // untouched
    assert.ok(result.mtime > 0)
  })

  it('deletes a field when value is null', async () => {
    await setWikiFrontmatter(vaultPath, 'note1.md', 'status', null)
    const after = await getWikiFrontmatter(vaultPath, 'note1.md')
    assert.equal(after.frontmatter.status, undefined)
    assert.equal(after.frontmatter.type, 'Note')
  })

  it('adds a new field', async () => {
    await setWikiFrontmatter(vaultPath, 'note1.md', 'priority', 'high')
    const after = await getWikiFrontmatter(vaultPath, 'note1.md')
    assert.equal(after.frontmatter.priority, 'high')
  })

  it('rejects stale expectedMtime', async () => {
    await assert.rejects(
      setWikiFrontmatter(vaultPath, 'note1.md', 'status', 'published', { expectedMtime: 1 }),
      /expectedMtime/
    )
  })
})

describe('appendWikiFrontmatter', () => {
  it('creates new list from undefined field', async () => {
    await appendWikiFrontmatter(vaultPath, 'note1.md', 'tags', 'ai')
    const after = await getWikiFrontmatter(vaultPath, 'note1.md')
    assert.deepEqual(after.frontmatter.tags, ['ai'])
  })

  it('converts scalar to array on append', async () => {
    await setWikiFrontmatter(vaultPath, 'note1.md', 'tags', 'existing')
    await appendWikiFrontmatter(vaultPath, 'note1.md', 'tags', 'new')
    const after = await getWikiFrontmatter(vaultPath, 'note1.md')
    assert.deepEqual(after.frontmatter.tags, ['existing', 'new'])
  })

  it('appends to existing array', async () => {
    await setWikiFrontmatter(vaultPath, 'note1.md', 'tags', ['existing'])
    await appendWikiFrontmatter(vaultPath, 'note1.md', 'tags', 'new')
    const after = await getWikiFrontmatter(vaultPath, 'note1.md')
    assert.ok(after.frontmatter.tags.includes('existing'))
    assert.ok(after.frontmatter.tags.includes('new'))
  })

  it('deduplicates by default (unique: true)', async () => {
    await appendWikiFrontmatter(vaultPath, 'note1.md', 'tags', 'ai')
    await appendWikiFrontmatter(vaultPath, 'note1.md', 'tags', 'ai')
    const after = await getWikiFrontmatter(vaultPath, 'note1.md')
    assert.equal(after.frontmatter.tags.filter(t => t === 'ai').length, 1)
  })

  it('allows duplicates with unique: false', async () => {
    await appendWikiFrontmatter(vaultPath, 'note1.md', 'tags', 'ai')
    await appendWikiFrontmatter(vaultPath, 'note1.md', 'tags', 'ai', { unique: false })
    const after = await getWikiFrontmatter(vaultPath, 'note1.md')
    assert.equal(after.frontmatter.tags.filter(t => t === 'ai').length, 2)
  })
})

describe('tool-service integration: wikiLink', () => {
  let service
  let emittedActions

  beforeEach(async () => {
    emittedActions = []
    service = createMcpToolService({
      resolveVaultPaths: () => [vaultPath],
      emitUiAction: (action, payload) => emittedActions.push({ action, payload }),
    })
    await seedVault(vaultPath, {
      'index.md': '---\ntype: index\n---\n# Index\nSee [[alpha]]',
      'alpha.md': '---\ntype: page\n---\n# Alpha\nLinks to [[broken-ref]]',
    })
  })

  it('returns backlinks for a target', async () => {
    const result = await service.wikiLink({ mode: 'backlinks', target: 'alpha' })
    assert.ok(result.backlinks)
    assert.ok(result.backlinks['alpha.md'].includes('index.md'))
  })

  it('finds broken links', async () => {
    const result = await service.wikiLink({ mode: 'broken' })
    assert.ok(result.broken.some(b => b.target === 'broken-ref'))
  })

  it('returns orphan pages', async () => {
    await seedVault(vaultPath, {
      'orphan.md': '---\ntype: page\n---\n# Orphan\nNo links here',
    })
    const result = await service.wikiLink({ mode: 'orphans' })
    assert.ok(result.orphans.includes('orphan.md'))
  })

  it('includes vaultPath and vaultLabel metadata', async () => {
    const result = await service.wikiLink({ mode: 'all' })
    assert.equal(result.vaultPath, vaultPath)
    assert.equal(result.vaultLabel, 'Vault')
  })
})

describe('tool-service integration: wikiFrontmatter', () => {
  let service
  let emittedActions

  beforeEach(async () => {
    emittedActions = []
    service = createMcpToolService({
      resolveVaultPaths: () => [vaultPath],
      emitUiAction: (action, payload) => emittedActions.push({ action, payload }),
    })
    // Use a dedicated file to avoid filesystem races with unit tests on note1.md
    await seedVault(vaultPath, {
      'integration-note.md': '---\ntype: Note\nstatus: draft\n---\n# Integration\nContent here',
    })
  })

  it('wikiFrontmatterGet returns frontmatter with vault metadata', async () => {
    const result = await service.wikiFrontmatterGet({ path: 'integration-note.md' })
    assert.equal(result.frontmatter.type, 'Note')
    assert.equal(result.frontmatter.status, 'draft')
    assert.equal(result.vaultPath, vaultPath)
    assert.equal(result.vaultLabel, 'Vault')
  })

  it('wikiFrontmatterGet returns single key', async () => {
    const result = await service.wikiFrontmatterGet({ path: 'integration-note.md', key: 'status' })
    assert.equal(result.frontmatter, 'draft')
  })

  it('wikiFrontmatterSet updates field and emits vault_changed', async () => {
    const result = await service.wikiFrontmatterSet({ path: 'integration-note.md', key: 'status', value: 'published' })
    assert.ok(result.mtime > 0)
    assert.equal(result.vaultPath, vaultPath)
    assert.ok(emittedActions.some(a => a.action === 'vault_changed'))
    const after = await service.wikiFrontmatterGet({ path: 'integration-note.md', key: 'status' })
    assert.equal(after.frontmatter, 'published')
  })

  it('wikiFrontmatterSet rejects missing key', async () => {
    await assert.rejects(
      service.wikiFrontmatterSet({ path: 'integration-note.md', value: 'test' }),
      /key is required/
    )
  })

  it('wikiFrontmatterSet rejects empty key', async () => {
    await assert.rejects(
      service.wikiFrontmatterSet({ path: 'integration-note.md', key: '  ', value: 'test' }),
      /key is required/
    )
  })

  it('wikiFrontmatterAppend adds to list and emits vault_changed', async () => {
    await service.wikiFrontmatterAppend({ path: 'integration-note.md', key: 'tags', value: 'ai' })
    assert.ok(emittedActions.some(a => a.action === 'vault_changed'))
    const after = await service.wikiFrontmatterGet({ path: 'integration-note.md', key: 'tags' })
    assert.deepEqual(after.frontmatter, ['ai'])
  })

  it('wikiFrontmatterAppend rejects missing value', async () => {
    await assert.rejects(
      service.wikiFrontmatterAppend({ path: 'integration-note.md', key: 'tags' }),
      /value is required/
    )
  })

  it('wikiFrontmatterAppend rejects null value', async () => {
    await assert.rejects(
      service.wikiFrontmatterAppend({ path: 'integration-note.md', key: 'tags', value: null }),
      /value is required/
    )
  })
})
