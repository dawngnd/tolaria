import {
  findMarkdownFiles,
  resolveVaultNotePath,
  parseMarkdownNote,
  createNote as createVaultNote,
  updateNote as updateVaultNote,
} from './vault.js'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import matter from 'gray-matter'

export async function listWikiFiles(vaultPath, { pathPrefix, limit = 50, offset = 0, filterField, filterValue } = {}) {
  if (pathPrefix) {
    const normalizedPrefix = path.normalize(pathPrefix)
    if (normalizedPrefix.startsWith('..') || path.isAbsolute(normalizedPrefix)) {
      throw new Error('Path traversal detected')
    }
  }

  const allFiles = await findMarkdownFiles(vaultPath)
  const results = []

  for (const filePath of allFiles) {
    const relativePath = path.relative(vaultPath, filePath)
    
    if (pathPrefix && !relativePath.startsWith(pathPrefix)) {
      continue
    }

    try {
      const raw = await readFile(filePath, 'utf-8')
      const parsed = parseMarkdownNote(raw)
      
      if (filterField) {
        if (parsed.data[filterField] !== filterValue) {
          continue
        }
      }

      const stats = await stat(filePath)
      results.push({
        path: relativePath,
        frontmatter: parsed.data,
        size: stats.size,
        mtime: stats.mtimeMs
      })
    } catch (e) {
      console.error(e)
    }
  }

  return results.slice(offset, offset + limit)
}

export async function searchWikiFiles(vaultPath, { query, pathPrefix, limit = 10 } = {}) {
  if (pathPrefix) {
    const normalizedPrefix = path.normalize(pathPrefix)
    if (normalizedPrefix.startsWith('..') || path.isAbsolute(normalizedPrefix)) {
      throw new Error('Path traversal detected')
    }
  }

  const allFiles = await findMarkdownFiles(vaultPath)
  const q = query.toLowerCase()
  const results = []

  for (const filePath of allFiles) {
    if (results.length >= limit) break
    
    const relativePath = path.relative(vaultPath, filePath)
    if (pathPrefix && !relativePath.startsWith(pathPrefix)) {
      continue
    }

    try {
      const raw = await readFile(filePath, 'utf-8')
      const parsed = parseMarkdownNote(raw)
      
      const filename = path.basename(filePath, '.md')
      const titleMatch = parsed.data.title || filename
      const frontmatterString = JSON.stringify(parsed.data).toLowerCase()
      
      if (
        titleMatch.toLowerCase().includes(q) || 
        parsed.content.toLowerCase().includes(q) || 
        frontmatterString.includes(q)
      ) {
        const fullContent = raw
        const lines = fullContent.split('\n')
        let matchIndex = -1
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].toLowerCase().includes(q)) {
            matchIndex = i
            break
          }
        }
        
        let snippet = ''
        if (matchIndex !== -1) {
          const start = Math.max(0, matchIndex - 1)
          const end = Math.min(lines.length, matchIndex + 2)
          snippet = lines.slice(start, end).join('\n')
        } else {
           snippet = lines.slice(0, 3).join('\n')
        }

        results.push({
          path: relativePath,
          title: titleMatch,
          snippet,
          frontmatter: parsed.data
        })
      }
    } catch (e) {
      console.error(e)
    }
  }
  return results
}

const WIKILINK_RE = /\[\[([^\|\]\n]+)(?:\|[^\]\n]+)?\]\]/g

export function extractWikilinks(content) {
  const links = new Set()
  for (const match of content.matchAll(WIKILINK_RE)) {
    links.add(match[1].trim())
  }
  return [...links]
}

export async function readWikiFile(vaultPath, notePath) {
  const { noteRealPath, relativePath } = await resolveVaultNotePath(vaultPath, notePath)
  const raw = await readFile(noteRealPath, 'utf-8')
  const parsed = parseMarkdownNote(raw)
  const stats = await stat(noteRealPath)
  return {
    path: relativePath,
    content: parsed.content.trim(),
    frontmatter: parsed.data,
    wikilinks: extractWikilinks(raw),
    size: stats.size,
    mtime: stats.mtimeMs,
  }
}

export async function writeWikiFile(vaultPath, notePath, content, frontmatter) {
  const body = frontmatter && Object.keys(frontmatter).length > 0
    ? matter.stringify(content, frontmatter)
    : content
  const note = await createVaultNote(vaultPath, notePath, body)
  const stats = await stat(note.absolutePath)
  return {
    path: note.path,
    size: stats.size,
    mtime: stats.mtimeMs,
  }
}

export async function updateWikiFile(vaultPath, notePath, content, { expectedMtime, frontmatter } = {}) {
  const body = frontmatter && Object.keys(frontmatter).length > 0
    ? matter.stringify(content, frontmatter)
    : content
  const note = await updateVaultNote(vaultPath, notePath, body, { expectedMtime })
  return {
    path: note.path,
    mtime: note.mtimeMs,
  }
}

/**
 * Resolve a wikilink target to a relative vault path.
 *
 * Resolution order:
 *   1. Strip heading anchor (#...) and display alias (|...)
 *   2. Append .md if missing
 *   3. Exact path match against knownFiles Set
 *   4. Relative to source file's directory
 *   5. Basename lookup against fileByBasename Map
 *   6. null (broken link)
 *
 * @param {string} target — raw wikilink target (e.g. "concepts/topic#Section 1")
 * @param {string} sourceFile — relative vault path of the file containing the link
 * @param {Set<string>} knownFiles — Set of all relative .md paths in vault
 * @param {Map<string, string>} fileByBasename — Map of basename (no ext) → relative path
 * @returns {string|null}
 */
export function resolveWikilinkTarget(target, sourceFile, knownFiles, fileByBasename) {
  // Strip heading anchor
  const stripped = target.split('#')[0].trim()
  if (!stripped) return null

  // Ensure .md extension
  const withExt = stripped.endsWith('.md') ? stripped : `${stripped}.md`

  // Normalize separators
  const normalized = withExt.split('/').join(path.sep)

  // Check 1: exact relative path from vault root
  if (knownFiles.has(normalized)) return normalized

  // Check 2: relative to source file's folder
  const fromSource = path.join(path.dirname(sourceFile), normalized)
  if (knownFiles.has(fromSource)) return fromSource

  // Check 3: basename lookup
  const basename = path.basename(normalized, '.md')
  const byBasename = fileByBasename.get(basename)
  if (byBasename) return byBasename

  // No match — broken link
  return null
}
