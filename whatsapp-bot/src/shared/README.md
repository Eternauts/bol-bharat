# Copied from the web app

These are copies of the web app's pure (browser-free) modules in `../../src/`:
`types.ts`, `lib/extract.ts`, `lib/fuzzy.ts`, `lib/translit.ts`,
`data/areas.ts`, `data/keywords.ts` and `data/routing.ts`. The bot never
imports across folders, and the web app's files are never edited from here.

Each file starts with a header naming its source. `npm run sync-shared`
refreshes them; `npm run check-shared` and the test suite fail if a copy
drifts.

`lib/fuzzy.ts` is a fork. It adds landmark-safe area matching for the bot
(blocks marked `BOT FIX`): a match score of at least 0.8, whole-word
comparison, and landmark phrases ("Ram Mandir ke paas", "near Forum Mall")
skipped. Sync leaves it alone; re-apply the `BOT FIX` blocks by hand if the
web app's version changes.
