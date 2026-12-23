import fs from 'node:fs'
import path from 'node:path'

const ENTRY_NAMES = ['App.tsx', 'App.jsx', 'App.ts', 'App.js', 'app.tsx', 'app.jsx']
const CSS_NAMES = ['index.css', 'styles.css', 'app.css', 'main.css']

/**
 * Resolve a src folder into project root, App entry, and optional CSS.
 */
export function resolveSrc(srcPath, cwd = process.cwd()) {
  const srcDir = path.resolve(cwd, srcPath)
  if (!fs.existsSync(srcDir) || !fs.statSync(srcDir).isDirectory()) {
    throw new Error(`src folder not found: ${srcDir}`)
  }

  const root = path.dirname(srcDir)
  const entry = ENTRY_NAMES.map((name) => path.join(srcDir, name)).find((p) => fs.existsSync(p))
  if (!entry) {
    throw new Error(`No App entry found in ${srcDir} (looked for ${ENTRY_NAMES.join(', ')})`)
  }

  const css = CSS_NAMES.map((name) => path.join(srcDir, name)).find((p) => fs.existsSync(p))
  return { root, srcDir, entry, css: css ?? null }
}

/**
 * Pull page routes from an exported module or by parsing a `pages` / `routes` array in source.
 * Each page: { path, name?, description? }
 */
export function discoverPages(source, exported = {}) {
  const fromExport = exported.pages ?? exported.routes
  if (Array.isArray(fromExport) && fromExport.length) {
    return fromExport.map(normalizePage)
  }

  const decl = source.match(/(?:const|let|var)\s+(?:pages|routes)\s*=\s*\[/)
  if (!decl) {
    return [{ path: '', name: 'Home', description: '' }]
  }

  const open = source.indexOf('[', decl.index)
  let depth = 0
  let close = -1
  for (let i = open; i < source.length; i++) {
    const ch = source[i]
    if (ch === '[') depth++
    else if (ch === ']') {
      depth--
      if (depth === 0) {
        close = i
        break
      }
    }
  }
  if (close < 0) {
    return [{ path: '', name: 'Home', description: '' }]
  }

  const body = source.slice(open + 1, close)
  const pages = []
  const itemRe = /\{\s*path\s*:\s*['"`]([^'"`]*)['"`]\s*,\s*name\s*:\s*['"`]([^'"`]*)['"`]/g
  for (let m; (m = itemRe.exec(body)); ) {
    pages.push({
      path: m[1],
      name: m[2],
      description: '',
    })
  }

  return pages.length ? pages : [{ path: '', name: 'Home', description: '' }]
}

function normalizePage(page) {
  if (typeof page === 'string') {
    return { path: page.replace(/^\/+|\/+$/g, ''), name: titleCase(page) || 'Home', description: '' }
  }
  const pagePath = String(page.path ?? page.slug ?? page.file ?? '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.html$/, '')
  return {
    path: pagePath,
    name: page.name || page.title || (pagePath ? titleCase(pagePath) : 'Home'),
    description: page.description || '',
  }
}

function titleCase(slug) {
  return slug
    .split(/[-_/]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export function fileForPagePath(pagePath) {
  return pagePath ? `${pagePath}.html` : 'index.html'
}

/**
 * Rewrite hash-router links (#/path, #/path/section) into multi-page .html links.
 */
export function rewriteHashLinks(html, currentFile, pages) {
  const pathToFile = new Map(pages.map((p) => [p.path, fileForPagePath(p.path)]))

  return html.replace(/href="(#\/[^"]*)"/g, (_, hash) => {
    const [part = '', ...rest] = hash.replace(/^#\/?/, '').split('/')
    const section = rest.join('/')
    const file = pathToFile.has(part) ? pathToFile.get(part) : pathToFile.get('') || 'index.html'
    if (file === currentFile) return `href="${section ? `#${section}` : file}"`
    return `href="${file}${section ? `#${section}` : ''}"`
  })
}
