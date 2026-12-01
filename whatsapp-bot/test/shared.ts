import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error: plain .mjs script without types
import { SHARED_FILES, header } from '../scripts/sync-shared.mjs'

const webSrc = join(import.meta.dirname, '..', '..', 'src')
const shared = join(import.meta.dirname, '..', 'src', 'shared')
const files = SHARED_FILES as { file: string; fork?: string }[]

describe.skipIf(!existsSync(webSrc))('copies of the web app', () => {
  it.each(files.filter((f) => !f.fork).map((f) => f.file))('%s is the web file plus a "copied from" header', (file) => {
    const copy = readFileSync(join(shared, file), 'utf8')
    expect(copy, `src/shared/${file} differs from the web app. Run "npm run sync-shared".`).toBe(
      header(file, false) + readFileSync(join(webSrc, file), 'utf8'),
    )
  })

  it.each(files.filter((f) => f.fork).map((f) => f.file))('%s is a marked fork; the web app keeps its original', (file) => {
    const fork = readFileSync(join(shared, file), 'utf8')
    const web = readFileSync(join(webSrc, file), 'utf8')
    expect(fork.startsWith(header(file, true))).toBe(true)
    expect(fork).toContain('BOT FIX')
    expect(web).not.toContain('BOT FIX')
  })
})
