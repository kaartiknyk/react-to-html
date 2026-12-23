import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { createServer, build as viteBuild } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolveSrc, discoverPages, fileForPagePath, rewriteHashLinks } from './discover.mjs'

function loadReactPair(entryPath) {
  for (const base of [entryPath, import.meta.url]) {
    try {
      const req = createRequire(base)
      const { createElement } = req('react')
      const { renderToStaticMarkup, renderToString } = req('react-dom/server')
      return { createElement, renderToStaticMarkup, renderToString }
    } catch {
      // Fall back to converter's own react/react-dom
    }
  }
  throw new Error('Could not resolve react and react-dom/server.')
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

async function compileCss(cssPath, rootDir) {
  const absCss = path.resolve(rootDir, cssPath)
  if (!fs.existsSync(absCss)) {
    throw new Error(`CSS file not found: ${absCss}`)
  }

  const result = await viteBuild({
    root: rootDir,
    configFile: false,
    logLevel: 'silent',
    plugins: [tailwindcss()],
    build: {
      write: false,
      minify: true,
      rollupOptions: {
        input: absCss,
      },
    },
  })

  const outputs = Array.isArray(result) ? result : [result]
  const cssChunks = []
  for (const out of outputs) {
    for (const item of out.output ?? []) {
      if (item.type === 'asset' && item.fileName.endsWith('.css')) {
        cssChunks.push(typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf8'))
      }
    }
  }
  return cssChunks.join('\n').trim()
}

function buildDocument({
  bodyHtml,
  title = 'Document',
  description = '',
  lang = 'en',
  head = '',
  inlineCss = '',
  cssHref = '',
  template = '',
}) {
  const headParts = []
  if (description) {
    headParts.push(`<meta name="description" content="${escapeAttr(description)}">`)
  }
  if (cssHref) {
    headParts.push(`<link rel="stylesheet" href="${escapeAttr(cssHref)}">`)
  }
  if (inlineCss) {
    headParts.push(`<style>${inlineCss}</style>`)
  }
  if (head) {
    headParts.push(head)
  }

  const extraHead = headParts.join('\n  ')

  if (template) {
    return template
      .replace('<!--app-head-->', extraHead)
      .replace('<!--app-title-->', escapeAttr(title))
      .replace('<!--app-html-->', bodyHtml)
  }

  return `<!doctype html>
<html lang="${escapeAttr(lang)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeAttr(title)}</title>
  ${extraHead}
</head>
<body>
${bodyHtml}
</body>
</html>
`
}

/**
 * Point at a src folder → discover App + pages → write named HTML files.
 *
 * @param {object} options
 * @param {string} options.src - Path to the React src directory
 * @param {string} [options.outDir='out'] - Output directory for HTML files
 * @param {boolean} [options.inlineCss=true] - Inline CSS into each page
 * @param {string} [options.titleSuffix] - Appended to each page title (e.g. " | My Site")
 */
export async function convertFromSrc(options = {}) {
  if (!options.src) {
    throw new Error('Missing required option: src (path to a React src folder).')
  }

  const cwd = options.cwd ?? process.cwd()
  const { root, entry, css } = resolveSrc(options.src, cwd)
  const source = fs.readFileSync(entry, 'utf8')
  const pages = discoverPages(source)

  const routes = pages.map((page) => {
    const file = fileForPagePath(page.path)
    const hash = page.path ? `#/${page.path}` : '#/'
    const title = options.titleSuffix ? `${page.name}${options.titleSuffix}` : page.name
    return {
      entry: path.relative(root, entry),
      file,
      hash,
      title,
      description: page.description,
    }
  })

  return convertReactToHtml({
    ...options,
    root,
    entry: path.relative(root, entry),
    css: css ? path.relative(root, css) : options.css,
    inlineCss: options.inlineCss !== false,
    outDir: options.outDir ?? 'out',
    routes,
    rewriteLinks: true,
    pages,
  })
}

/**
 * Converts one or more React components into static HTML files.
 */
export async function convertReactToHtml(options = {}) {
  const root = path.resolve(options.root ?? process.cwd())

  if (options.src && !options.routes?.length && !options.entry) {
    return convertFromSrc(options)
  }

  const pages = options.pages ?? []
  const routes = options.routes?.length
    ? options.routes
    : [
        {
          entry: options.entry,
          file: options.out ?? 'dist/index.html',
          exportName: options.exportName ?? 'default',
          title: options.title ?? 'Document',
          description: options.description ?? '',
          props: options.props ?? {},
          hash: options.hash ?? '',
          head: options.head ?? '',
        },
      ]

  if (!(routes[0]?.entry ?? options.entry)) {
    throw new Error('Missing required option: entry (path to a React component file) or src.')
  }

  let templateHtml = ''
  if (options.template) {
    const templatePath = path.resolve(root, options.template)
    templateHtml = fs.readFileSync(templatePath, 'utf8')
  }

  let compiledCss = ''
  if (options.css) {
    compiledCss = await compileCss(options.css, root)
  }

  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    plugins: [react(), tailwindcss()],
  })

  const results = []

  try {
    for (const route of routes) {
      const entryPath = path.resolve(root, route.entry ?? options.entry)
      if (!fs.existsSync(entryPath)) {
        throw new Error(`React entry file not found: ${entryPath}`)
      }

      const { createElement, renderToStaticMarkup, renderToString } = loadReactPair(entryPath)
      const renderFn = options.hydrate ? renderToString : renderToStaticMarkup

      const mod = await server.ssrLoadModule(entryPath)
      const exportName = route.exportName ?? options.exportName ?? 'default'
      const Component = mod[exportName]

      if (typeof Component !== 'function') {
        throw new Error(`Export "${exportName}" in ${entryPath} is not a React component function.`)
      }

      const prevWindow = globalThis.window
      const prevDocument = globalThis.document
      if (route.hash !== undefined && route.hash !== '') {
        globalThis.window = {
          location: { hash: route.hash, pathname: route.pathname ?? '/' },
          addEventListener() {},
          removeEventListener() {},
        }
        globalThis.document = {
          head: { querySelector: () => null, appendChild() {} },
          createElement: () => ({ setAttribute() {}, content: '' }),
          title: '',
        }
      }

      let bodyHtml
      try {
        bodyHtml = renderFn(createElement(Component, route.props ?? {}))
        if (!options.hydrate) {
          bodyHtml = bodyHtml.replaceAll('<!-- -->', '')
        }
      } finally {
        if (prevWindow === undefined) delete globalThis.window
        else globalThis.window = prevWindow
        if (prevDocument === undefined) delete globalThis.document
        else globalThis.document = prevDocument
      }

      if (options.rewriteLinks && pages.length) {
        const currentFile = path.basename(route.file)
        bodyHtml = rewriteHashLinks(bodyHtml, currentFile, pages)
      }

      const resolvedOut = options.outDir
        ? path.resolve(options.cwd ?? process.cwd(), options.outDir, route.file)
        : path.resolve(root, route.file)

      fs.mkdirSync(path.dirname(resolvedOut), { recursive: true })

      let cssHref = ''
      if (compiledCss && !options.inlineCss) {
        const cssOutFile = path.join(path.dirname(resolvedOut), 'styles.css')
        fs.writeFileSync(cssOutFile, compiledCss, 'utf8')
        cssHref = 'styles.css'
      }

      const html = options.fragment
        ? bodyHtml
        : buildDocument({
            bodyHtml,
            title: route.title ?? options.title ?? 'Document',
            description: route.description ?? options.description ?? '',
            lang: route.lang ?? options.lang ?? 'en',
            head: [options.head, route.head].filter(Boolean).join('\n  '),
            inlineCss: options.inlineCss ? compiledCss : '',
            cssHref,
            template: templateHtml,
          })

      fs.writeFileSync(resolvedOut, html, 'utf8')
      results.push({ file: resolvedOut, html })
    }
  } finally {
    await server.close()
  }

  return results
}

export { resolveSrc, discoverPages, fileForPagePath, rewriteHashLinks }
