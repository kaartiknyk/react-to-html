import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { convertReactToHtml } from '../src/converter.mjs'
import { discoverPages, rewriteHashLinks, fileForPagePath } from '../src/discover.mjs'

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'react-to-html-test-'))

after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

describe('convertReactToHtml', () => {
  it('renders a single TSX component to a full HTML document with props', async () => {
    const outFile = path.join(tmpDir, 'single.html')
    const results = await convertReactToHtml({
      entry: 'examples/App.tsx',
      out: outFile,
      title: 'Test Page',
      description: 'A test description',
      props: { heading: 'Custom Heading' },
    })

    assert.equal(results.length, 1)
    const html = fs.readFileSync(outFile, 'utf8')
    assert.match(html, /<!doctype html>/i)
    assert.match(html, /<title>Test Page<\/title>/)
    assert.match(html, /content="A test description"/)
    assert.match(html, /Custom Heading/)
  })

  it('supports fragment mode without html wrapper', async () => {
    const outFile = path.join(tmpDir, 'fragment.html')
    await convertReactToHtml({
      entry: 'examples/App.tsx',
      out: outFile,
      fragment: true,
    })

    const html = fs.readFileSync(outFile, 'utf8')
    assert.doesNotMatch(html, /<!doctype html>/i)
    assert.match(html, /^<main/)
  })

  it('compiles and inlines Tailwind CSS', async () => {
    const outFile = path.join(tmpDir, 'styled.html')
    await convertReactToHtml({
      entry: 'examples/App.tsx',
      out: outFile,
      css: 'examples/styles.css',
      inlineCss: true,
    })

    const html = fs.readFileSync(outFile, 'utf8')
    assert.match(html, /<style>[\s\S]+<\/style>/)
  })

  it('renders multiple routes to an output directory', async () => {
    const outDir = path.join(tmpDir, 'multi')
    const results = await convertReactToHtml({
      entry: 'examples/App.tsx',
      outDir,
      routes: [
        { file: 'index.html', title: 'Home', props: { heading: 'Home Route' } },
        { file: 'about.html', title: 'About', props: { heading: 'About Route' } },
      ],
    })

    assert.equal(results.length, 2)
    assert.match(fs.readFileSync(path.join(outDir, 'index.html'), 'utf8'), /Home Route/)
    assert.match(fs.readFileSync(path.join(outDir, 'about.html'), 'utf8'), /About Route/)
  })
})

describe('discoverPages', () => {
  it('parses pages even when descriptions use template literals with brackets', () => {
    const source = `
const pages = [
  { path: '', name: 'Home', description: \`\${copy[52]} \${copy[54]}\` },
  { path: 'healthy-habits', name: 'Healthy Habits', description: \`\${copy[359]}\` },
]
`
    const pages = discoverPages(source)
    assert.equal(pages.length, 2)
    assert.equal(pages[0].path, '')
    assert.equal(pages[0].name, 'Home')
    assert.equal(pages[1].path, 'healthy-habits')
    assert.equal(pages[1].name, 'Healthy Habits')
  })
})

describe('rewriteHashLinks', () => {
  it('rewrites hash routes to html files', () => {
    const pages = [
      { path: '', name: 'Home' },
      { path: 'about', name: 'About' },
    ]
    const html = '<a href="#/">Home</a><a href="#/about">About</a><a href="#/about/team">Team</a>'
    const out = rewriteHashLinks(html, 'index.html', pages)
    assert.match(out, /href="index.html"/)
    assert.match(out, /href="about.html"/)
    assert.match(out, /href="about.html#team"/)
  })

  it('keeps same-page section links as hashes', () => {
    const pages = [{ path: 'about', name: 'About' }]
    const out = rewriteHashLinks('<a href="#/about/team">Team</a>', 'about.html', pages)
    assert.equal(out, '<a href="#team">Team</a>')
  })
})

describe('convertFromSrc', () => {
  it('converts examples/site into named pages with rewritten links', async () => {
    const { convertFromSrc } = await import('../src/converter.mjs')
    const outDir = path.join(tmpDir, 'site-out')
    const results = await convertFromSrc({
      src: 'examples/site',
      outDir,
      inlineCss: true,
    })

    assert.equal(results.length, 3)
    assert.ok(fs.existsSync(path.join(outDir, 'index.html')))
    assert.ok(fs.existsSync(path.join(outDir, 'about.html')))
    assert.ok(fs.existsSync(path.join(outDir, 'contact.html')))

    const home = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
    assert.match(home, /<title>Home<\/title>/)
    assert.match(home, /href="about.html"/)
    assert.doesNotMatch(home, /href="#\/about"/)

    const about = fs.readFileSync(path.join(outDir, 'about.html'), 'utf8')
    assert.match(about, /About/)
    assert.match(about, /Rendered page index: 1/)
  })
})

describe('fileForPagePath', () => {
  it('maps empty path to index.html', () => {
    assert.equal(fileForPagePath(''), 'index.html')
    assert.equal(fileForPagePath('healthy-habits'), 'healthy-habits.html')
  })
})
