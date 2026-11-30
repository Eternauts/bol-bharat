import { defineConfig } from 'vitest/config'

// Test files are test/*.ts rather than *.test.ts on purpose: the web app's
// `npm test` at the repo root runs Vitest with its default glob, which would
// otherwise pick up these server tests too.
export default defineConfig({
  test: {
    include: ['test/*.ts'],
    environment: 'node',
  },
})
