#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { convertReactToHtml, convertFromSrc } from '../src/converter.mjs'

const HELP = `
react-to-html — Convert a React src folder into static HTML pages

Usage:
  react-to-html <src-folder> [-o out]
  react-to-html --src <src-folder> [-o out]
  react-to-html <entry.tsx> [options]
  react-to-html --config <config-file>

Examples:
  react-to-html ../my-app/src -o out
  react-to-html --src ./src --out dist/static
  react-to-html examples/App.tsx -o dist/index.html --css examples/styles.css --inline-css
`

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    src: { type: 'string' },
    out: { type: 'string', short: 'o' },
    config: { type: 'string', short: 'c' },
    css: { type: 'string' },
    'inline-css': { type: 'boolean' },
    title: { type: 'string' },
    'title-suffix': { type: 'string' },
    description: { type: 'string' },
    lang: { type: 'string' },
    export: { type: 'string' },
    props: { type: 'string' },
    template: { type: 'string' },
    fragment: { type: 'boolean', default: false },
    hydrate: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
})

if (values.help || (!values.config && !values.src && positionals.length === 0)) {
  console.log(HELP.trim())
  process.exit(values.help ? 0 : 1)
}

function looksLikeSrcDir(input) {
  const abs = path.resolve(process.cwd(), input)
  return fs.existsSync(abs) && fs.statSync(abs).isDirectory()
}

async function main() {
  let options = {}

  if (values.config) {
    const configPath = path.resolve(process.cwd(), values.config)
    const configMod = await import(pathToFileURL(configPath).href)
    options = { ...(configMod.default ?? configMod) }
    if (!options.root) options.root = path.dirname(configPath)
  } else if (values.src || (positionals[0] && looksLikeSrcDir(positionals[0]))) {
    options = {
      src: values.src ?? positionals[0],
      outDir: values.out ?? 'out',
      css: values.css,
      inlineCss: values['inline-css'] !== false,
      titleSuffix: values['title-suffix'],
      lang: values.lang,
      template: values.template,
      fragment: values.fragment,
      hydrate: values.hydrate,
    }
    const results = await convertFromSrc(options)
    for (const { file, html } of results) {
      const rel = path.relative(process.cwd(), file)
      const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)
      console.log(`Generated ${rel} (${kb} KB)`)
    }
    return
  } else {
    options = {
      entry: positionals[0],
      out: values.out ?? 'dist/index.html',
      css: values.css,
      inlineCss: values['inline-css'] === true,
      title: values.title,
      description: values.description,
      lang: values.lang,
      exportName: values.export,
      props: values.props ? JSON.parse(values.props) : {},
      template: values.template,
      fragment: values.fragment,
      hydrate: values.hydrate,
    }
  }

  const results = await convertReactToHtml(options)
  for (const { file, html } of results) {
    const rel = path.relative(process.cwd(), file)
    const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)
    console.log(`Generated ${rel} (${kb} KB)`)
  }
}

main().catch((err) => {
  console.error(`Error: ${err.message}`)
  process.exit(1)
})
