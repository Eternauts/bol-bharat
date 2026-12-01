// Copies the web app's pure (browser-free) extraction modules into src/shared/
// so the bot understands complaints like the web app does. Nothing is imported
// across folders and the web app's files are never edited.
//
//   npm run sync-shared    refresh the copies from ../src
//   npm run check-shared   exit 1 if a copy no longer matches the web app
//
// Each copy starts with a header saying where it came from. Forked files carry
// bot-only fixes (marked "BOT FIX"), so sync leaves them alone.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SHARED_FILES = [
  { file: 'types.ts' },
  { file: 'lib/extract.ts' },
  { file: 'lib/fuzzy.ts', fork: 'adds landmark-safe area matching and per-state area lists' },
  { file: 'lib/translit.ts', fork: 'adds Tamil script' },
  { file: 'data/areas.ts', fork: 'adds Chennai areas and a state for every area' },
  { file: 'data/keywords.ts' },
  { file: 'data/routing.ts' },
]

export function header(file, fork) {
  const lines = [`// Copied from the Bol Bharat web app: src/${file}`]
  if (fork) {
    const reason = SHARED_FILES.find((f) => f.file === file)?.fork ?? 'bot-only changes'
    lines.push(
      `// FORKED for the bot: ${reason} (blocks marked "BOT FIX").`,
      '// The web app is unchanged. `npm run sync-shared` skips this file.',
    )
  } else {
    lines.push('// Do not edit here: change the web app, then run `npm run sync-shared`.')
  }
  return `${lines.join('\n')}\n\n`
}

const here = dirname(fileURLToPath(import.meta.url))
const webSrc = join(here, '..', '..', 'src')
const sharedDir = join(here, '..', 'src', 'shared')
const check = process.argv.includes('--check')

if (!existsSync(webSrc)) {
  console.error(`Web app sources not found at ${webSrc}`)
  process.exit(check ? 0 : 1)
}

let problems = 0
for (const { file, fork } of SHARED_FILES) {
  const original = readFileSync(join(webSrc, file), 'utf8')
  const target = join(sharedDir, file)
  const expected = header(file, fork) + original
  if (check) {
    if (!existsSync(target)) {
      problems++
      console.error(`missing: src/shared/${file}`)
    } else if (fork) {
      const text = readFileSync(target, 'utf8')
      if (!text.startsWith(header(file, true)) || !text.includes('BOT FIX')) {
        problems++
        console.error(`fork lost its header or BOT FIX blocks: src/shared/${file}`)
      }
    } else if (readFileSync(target, 'utf8') !== expected) {
      problems++
      console.error(`out of date: src/shared/${file}`)
    }
    continue
  }
  if (fork && existsSync(target)) {
    console.log(`kept fork ${file} (re-apply BOT FIX by hand if the web app's version changed)`)
    continue
  }
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, expected)
  console.log(`copied ${file}${fork ? ' (fork: apply the BOT FIX blocks)' : ''}`)
}

if (check) {
  if (problems) {
    console.error('Run "npm run sync-shared" to refresh the copies.')
    process.exit(1)
  }
  console.log(`shared files match the web app (${SHARED_FILES.length}, ${SHARED_FILES.filter((f) => f.fork).length} forked)`)
}
