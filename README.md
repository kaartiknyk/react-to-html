# react-to-html

Point at a React `src` folder → get named static HTML pages.

## Setup

```bash
pnpm install
```

## Convert a src folder

```bash
pnpm convert ../path/to/src -o out
```

Finds `App.tsx` + CSS, reads the `pages` list, writes one HTML file per route, and rewrites `#/...` links to `.html`.

Then open `out/` or serve it to test.

## Other modes

```bash
# Single component
pnpm convert examples/App.tsx -o dist/index.html --css examples/styles.css --inline-css

# Config / multi-page
pnpm convert --config examples/react-to-html.config.mjs
```

## Flags

- `-o, --out` — output folder (src mode) or file (single mode)
- `--src` — src folder (optional if you pass the folder as the first arg)
- `--title-suffix` — e.g. `" | My Site"`
- `--css` / `--inline-css` — CSS entry (auto-found in src mode)

## Tests

```bash
pnpm test
```
