// Copied from the Bol Bharat web app: src/lib/fuzzy.ts
// FORKED for the bot: adds landmark-safe area matching and per-state area lists (blocks marked "BOT FIX").
// The web app is unchanged. `npm run sync-shared` skips this file.

import { AREAS, type Area } from '../data/areas'
import { AREA_STOPWORDS, ISSUE_KEYWORDS } from '../data/keywords'
import { transliterate } from './translit'

/* ------------------------------------------------------------------ */
/* Levenshtein                                                         */
/* ------------------------------------------------------------------ */

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
    }
    prev = cur
  }
  return prev[b.length]
}

const VOWELS = 'aeiou'
/** Sound pairs that Indian accents and speech engines commonly swap. */
const CLOSE_PAIRS = new Set(['bv', 'vb', 'pf', 'fp', 'kg', 'gk', 'td', 'dt', 'sj', 'js', 'jy', 'yj', 'ln', 'nl', 'rl', 'lr', 'sc', 'cs', 'kc', 'ck'])

function substitutionCost(x: string, y: string): number {
  if (x === y) return 0
  if (VOWELS.includes(x) && VOWELS.includes(y)) return 0.5
  if (CLOSE_PAIRS.has(x + y)) return 0.6
  return 1
}

/** Levenshtein where similar-sounding swaps (v/b, vowel/vowel) cost less. */
export function weightedLevenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + substitutionCost(a[i - 1], b[j - 1]))
    }
    prev = cur
  }
  return prev[b.length]
}

/* ------------------------------------------------------------------ */
/* Phonetic normalisation                                              */
/* ------------------------------------------------------------------ */

/**
 * Collapse spelling variation in Indian names and Roman-script Hindi/Kannada:
 * Whitefield/Vaitfeeld, Malleshwaram/Malleswaram, paani/pani, kachra/कचरा.
 */
export function phonetic(word: string): string {
  let s = transliterate(word).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  s = s.replace(/[^a-z0-9]/g, '')
  if (!s) return ''
  s = s
    .replace(/igh/g, 'ai') // light, night -> lait, nait
    .replace(/chh/g, 'ch')
    .replace(/wh/g, 'v')
    .replace(/w/g, 'v')
    .replace(/ph/g, 'f')
    .replace(/ch/g, 'C') // placeholder: input is lower-case
    .replace(/ck/g, 'k')
    .replace(/c/g, 'k')
    .replace(/q/g, 'k')
    .replace(/C/g, 'c')
    .replace(/([kgjtdbpsv])h/g, '$1')
    .replace(/z/g, 'j')
    .replace(/x/g, 'ks')
    .replace(/ee|ii|ie|ea/g, 'i')
    .replace(/oo|uu|ou/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/(.)\1+/g, '$1')
  if (s.length > 2) s = s.replace(/h$/, '')
  return s
}

/** Consonant skeleton: first letter kept, other vowels dropped. */
export function skeleton(ph: string): string {
  if (!ph) return ''
  return (ph[0] + ph.slice(1).replace(/[aeiou]/g, '')).replace(/(.)\1+/g, '$1')
}

/** 0 = same sound, 1 = unrelated. Both inputs are raw words. */
export function phoneticDistance(a: string, b: string): number {
  return phDistance(phonetic(a), phonetic(b))
}

function phDistance(pa: string, pb: string): number {
  if (!pa || !pb) return 1
  if (pa === pb) return 0
  const full = weightedLevenshtein(pa, pb) / Math.max(pa.length, pb.length)
  if (full > 0.5) return full
  const sa = skeleton(pa)
  const sb = skeleton(pb)
  if (sa.length < 3 || sb.length < 3) return full
  const skel = weightedLevenshtein(sa, sb) / Math.max(sa.length, sb.length) + 0.05
  return Math.min(full, skel)
}

/* ------------------------------------------------------------------ */
/* Tokens                                                              */
/* ------------------------------------------------------------------ */

export interface Tokens {
  /** Transliterated, lower-cased text. */
  lower: string
  /** Word tokens of `lower`. */
  raw: string[]
  /** Phonetic form of each token. */
  ph: string[]
}

export function tokenize(text: string): Tokens {
  const lower = transliterate(text)
    .toLowerCase()
    .replace(/['’`]/g, '')
  const raw = lower
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  return { lower, raw, ph: raw.map(phonetic) }
}

/* ------------------------------------------------------------------ */
/* Area matching                                                       */
/* ------------------------------------------------------------------ */

interface AliasKey {
  area: Area
  ph: string
  words: number
  /** Added to the distance: stems like "Rajaji" rank below full names. */
  penalty: number
}

/** People often drop the suffix: "Rajaji" for Rajajinagar, "Seshadri" for Seshadripuram. */
const DROPPABLE_SUFFIXES = ['nagara', 'nagar', 'puram', 'pura', 'pur', 'layout', 'town', 'garden']

const ALIAS_KEYS: AliasKey[] = AREAS.flatMap((area) => {
  const names = [area.name, ...area.aliases, area.kn, area.hi, area.ta].filter((n): n is string => Boolean(n)) // BOT FIX
  const keys: AliasKey[] = names.map((n) => {
    const toks = tokenize(n).raw
    return { area, ph: toks.map(phonetic).join(''), words: Math.max(1, toks.length), penalty: 0 }
  })
  for (const n of [area.name, ...area.aliases]) {
    const toks = tokenize(n).raw
    const joined = toks.join('')
    for (const suf of DROPPABLE_SUFFIXES) {
      if (!joined.endsWith(suf)) continue
      const stem = phonetic(joined.slice(0, -suf.length))
      if (stem.length >= 5) keys.push({ area, ph: stem, words: Math.max(1, toks.length - 1), penalty: 0.05 })
      break
    }
  }
  return keys
})

const STOP = new Set<string>([
  ...AREA_STOPWORDS.map(phonetic),
  ...Object.values(ISSUE_KEYWORDS).flatMap((k) => [...k.strong, ...k.weak].filter((t) => !t.includes(' ')).map(phonetic)),
])

/** Locative endings glued onto names: "Malleshwaramnalli", "Jayanagarge". */
const SUFFIXES = ['nalli', 'alli', 'dalli', 'yalli', 'ralli', 'inda', 'ninda', 'dinda', 'kke', 'ige', 'ge', 'lo', 'mein', 'me']

function acceptLimit(len: number): number {
  if (len <= 3) return 0
  if (len <= 5) return 0.2
  return 0.3
}

/* BOT FIX: area lists per state. Bengaluru (KA) unless a caller scopes it. */
let areaScope: 'KA' | 'TN' = 'KA'
/** Run `fn` with area matching limited to one state's areas. */
export function withAreaScope<T>(state: 'KA' | 'TN', fn: () => T): T {
  const before = areaScope
  areaScope = state
  try {
    return fn()
  } finally {
    areaScope = before
  }
}
/** Tamil locative endings glued onto names: "Adyaril", "Velacherila". */
const TAMIL_SUFFIXES = ['il', 'ile', 'la', 'le', 'ula', 'ule']

/** Two areas closer than this are ambiguous: ask "Pehla ya doosra?". */
export const AMBIGUITY_GAP = 0.08

export interface AreaMatch {
  area: string | null
  distance: number
  /** Top two when ambiguous, otherwise empty. */
  candidates: string[]
  /** Token span [start, end) of the best match. */
  span: [number, number] | null
  /** All accepted areas, best first (for debugging and tests). */
  ranked: { area: string; distance: number }[]
  /** BOT FIX: token ranges [start, end) that describe a landmark. */
  landmarks: [number, number][]
}

/* ------------------------------------------------------------------ */
/* BOT FIX: landmark-safe area matching                                */
/* ------------------------------------------------------------------ */
// The web app reads "Ram Mandir ke paas" as Ramamurthy Nagar. In this copy:
//  1. A match needs a score of at least 0.8 (score = 1 - distance, stem
//     penalties included). The web app accepts down to 0.7.
//  2. Words are compared whole: a fuzzy match must line up word for word with
//     the area name, so "ram" + "mandir" is no longer compared, glued, against
//     "ramamurthy". A different word count still matches if it is exact
//     ("rt nagar" = "R T Nagar").
//  3. Landmark phrases are skipped: the words after "near" / "opposite" and the
//     name before "mandir", "temple", "masjid", "church", "park", "school",
//     "hospital", "(ke) paas" or "(ke) saamne", within the same clause. A word that is
//     exactly an area name ("near Jayanagar") is never skipped.

/** Lowest match score accepted. */
export const MIN_AREA_SCORE = 0.8
const MAX_AREA_DISTANCE = 1 - MIN_AREA_SCORE + 1e-9

/** The landmark's name follows these: "near Forum Mall", "opposite City Hospital". */
const LANDMARK_LEADS = new Set(['near', 'nearby', 'opposite', 'opp'])
/** The landmark's name comes before these: "Ram Mandir", "St Joseph School", "Forum ke paas", "hotel ke saamne". */
const LANDMARK_TAILS = new Set(['mandir', 'temple', 'masjid', 'mosque', 'church', 'park', 'school', 'hospital', 'paas', 'pass', 'saamne', 'samne'])
/** Small words inside a landmark phrase: "Ram Mandir ke paas". */
const LANDMARK_GLUE = new Set(['ke', 'ki', 'ka', 'the', 'of'])
/** Words of a landmark's name to skip on either side of the cue word. */
const LANDMARK_NAME_WORDS = 3

/** Single words that are exactly an area name or alias. */
const EXACT_AREA_WORDS = new Set(ALIAS_KEYS.filter((k) => k.words === 1 && k.penalty === 0).map((k) => k.ph))

/** Clause number of each token. Commas, full stops and the danda end a clause. */
function clauseOf(t: Tokens): number[] {
  const out: number[] = []
  let clause = 0
  const s = t.lower.replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
  for (const m of s.matchAll(/[a-z0-9]+|[,;.!?|\n।]/g)) {
    if (/^[a-z0-9]+$/.test(m[0])) out.push(clause)
    else clause++
  }
  return out.length === t.raw.length ? out : t.raw.map(() => 0)
}

/** Token ranges [start, end) that name a landmark rather than an area. */
export function landmarkSpans(input: string | Tokens): [number, number][] {
  const t = typeof input === 'string' ? tokenize(input) : input
  const n = t.raw.length
  const clause = clauseOf(t)
  const nameAt = (j: number, cue: number) =>
    clause[j] === clause[cue] && !/^\d+$/.test(t.raw[j]) && !EXACT_AREA_WORDS.has(t.ph[j])
  const spans: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const w = t.raw[i]
    if (LANDMARK_LEADS.has(w)) {
      let end = i + 1
      let names = 0
      while (end < n && names < LANDMARK_NAME_WORDS && nameAt(end, i)) {
        if (!LANDMARK_GLUE.has(t.raw[end])) names++
        end++
        if (LANDMARK_TAILS.has(t.raw[end - 1])) break // "near Ram Mandir" ends at "mandir"
      }
      spans.push([i, end])
    } else if (LANDMARK_TAILS.has(w)) {
      let start = i
      let names = 0
      while (start > 0 && names < LANDMARK_NAME_WORDS && nameAt(start - 1, i)) {
        if (!LANDMARK_GLUE.has(t.raw[start - 1])) names++
        start--
        if (LANDMARK_LEADS.has(t.raw[start])) break // "near Ram Mandir" starts at "near"
      }
      spans.push([start, i + 1])
    }
  }
  spans.sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const s of spans) {
    const last = merged[merged.length - 1]
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1])
    else merged.push([s[0], s[1]])
  }
  return merged
}

export function matchArea(input: string | Tokens): AreaMatch {
  const t = typeof input === 'string' ? tokenize(input) : input
  const best = new Map<string, { distance: number; span: [number, number] }>()
  const n = t.ph.length
  // BOT FIX: landmark words never take part in an area match.
  const landmarks = landmarkSpans(t)
  const inLandmark = t.ph.map((_, j) => landmarks.some(([s, e]) => j >= s && j < e))

  for (const key of ALIAS_KEYS) {
    if ((key.area.state ?? 'KA') !== areaScope) continue // BOT FIX: this state's areas only
    const limit = acceptLimit(key.ph.length)
    const minW = Math.max(1, key.words - 1)
    const maxW = key.words + 1
    for (let i = 0; i < n; i++) {
      for (let w = minW; w <= maxW && i + w <= n; w++) {
        if (inLandmark.slice(i, i + w).some(Boolean)) continue // BOT FIX
        const slice = t.ph.slice(i, i + w)
        const rawSlice = t.raw.slice(i, i + w)
        if (rawSlice.some((r) => /^\d+$/.test(r))) continue
        if (slice.every((p) => STOP.has(p))) continue
        if (w > 1 && (STOP.has(slice[0]) || STOP.has(slice[w - 1]))) continue
        const variants = [slice.join('')]
        if (w === 1) {
          for (const suf of areaScope === 'TN' ? [...SUFFIXES, ...TAMIL_SUFFIXES] : SUFFIXES) { // BOT FIX
            const p = phonetic(rawSlice[0])
            const ps = phonetic(suf)
            if (p.endsWith(ps) && p.length - ps.length >= 4) variants.push(p.slice(0, p.length - ps.length))
          }
        }
        for (const v of variants) {
          const raw = phDistance(v, key.ph)
          if (raw > limit) continue
          if (w !== key.words && raw > 0) continue // BOT FIX: whole words
          const d = raw + key.penalty
          if (d > MAX_AREA_DISTANCE) continue // BOT FIX: score >= 0.8
          const prev = best.get(key.area.name)
          if (!prev || d < prev.distance) best.set(key.area.name, { distance: d, span: [i, i + w] })
        }
      }
    }
  }

  const ranked = [...best.entries()]
    .map(([area, v]) => ({ area, distance: Math.round(v.distance * 1000) / 1000, span: v.span }))
    .sort((a, b) => a.distance - b.distance)

  if (!ranked.length) return { area: null, distance: 1, candidates: [], span: null, ranked: [], landmarks }

  const [first, second] = ranked
  const ambiguous = second !== undefined && first.distance > 0 && second.distance - first.distance < AMBIGUITY_GAP
  return {
    area: ambiguous ? null : first.area,
    distance: first.distance,
    candidates: ambiguous ? [first.area, second.area] : [],
    span: first.span,
    ranked: ranked.map(({ area, distance }) => ({ area, distance })),
    landmarks,
  }
}

/** Best area for a single short answer, used for button-less disambiguation. */
export function closestArea(text: string, among: string[]): string | null {
  const m = matchArea(text)
  const hit = m.ranked.find((r) => among.includes(r.area))
  return hit ? hit.area : null
}
