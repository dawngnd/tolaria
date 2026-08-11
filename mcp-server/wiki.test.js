import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { listWikiFiles, searchWikiFiles } from './wiki.js'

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
