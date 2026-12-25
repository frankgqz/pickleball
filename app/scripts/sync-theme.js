const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const BASE = 'https://raw.githubusercontent.com/frankgqz/theme/main'

// Frank 2026-12-25: never write an unverified fetch. A CDN error page (XHTML)
// once landed in theme.ts/ThemeToggle.tsx and the build parsed XML as TS.
// curl -f fails on HTTP errors; sane() rejects error-page bodies; a bad fetch
// keeps the existing file; no fetch AND no file = fail the install loudly
// (a fresh clone has no fallback, and silence costs the NEXT confusing error).
const FILES = [
  ['theme.css', 'theme.css', '--theme-'],
  ['theme.ts', 'theme.ts', 'Theme'],
  ['useTheme.ts', 'useTheme.tsx', 'useTheme'],
  ['themeProvider.tsx', 'ThemeProvider.tsx', 'setProperty'],
  ['themeToggle.tsx', 'ThemeToggle.tsx', 'themeIcons'],
  ['storage.ts', 'storage.ts', 'VALID_THEMES'],
]

function sane(body, marker) {
  if (!body || !body.trim()) return false
  const head = body.trimStart().slice(0, 120).toLowerCase()
  if (head.startsWith('<?xml') || head.startsWith('<!doctype') || head.startsWith('<html')) return false
  return body.includes(marker)
}

function fetchOne(src, marker) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    let body = null
    try {
      body = execSync(`curl -sfL --retry 2 --retry-delay 2 "${BASE}/${src}"`, { encoding: 'utf8' })
    } catch {}
    if (sane(body, marker)) return body
    console.warn(`  ${src}: bad fetch (attempt ${attempt}/3)`)
    if (attempt < 3) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000)
  }
  return null
}

const missing = []
for (const [src, dest, marker] of FILES) {
  const body = fetchOne(src, marker)
  const target = path.join(__dirname, '..', dest)
  if (body) {
    fs.writeFileSync(target, body)
  } else if (fs.existsSync(target)) {
    console.warn(`  ${src}: bad fetch, kept existing ${dest}`)
  } else {
    missing.push(dest)
  }
}

if (missing.length) {
  console.error('Theme sync failed and no existing file for: ' + missing.join(', '))
  process.exit(1)
}
console.log('Theme synced from gqz/theme')