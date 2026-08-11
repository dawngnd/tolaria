import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile, readFile, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { listWikiFiles, searchWikiFiles, readWikiFile, writeWikiFile, updateWikiFile, extractWikilinks } from './wiki.js'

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

