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
  const names = [area.name, ...area.aliases, area.kn, area.hi]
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
}

export function matchArea(input: string | Tokens): AreaMatch {
  const t = typeof input === 'string' ? tokenize(input) : input
  const best = new Map<string, { distance: number; span: [number, number] }>()
  const n = t.ph.length

  for (const key of ALIAS_KEYS) {
    const limit = acceptLimit(key.ph.length)
    const minW = Math.max(1, key.words - 1)
    const maxW = key.words + 1
    for (let i = 0; i < n; i++) {
      for (let w = minW; w <= maxW && i + w <= n; w++) {
        const slice = t.ph.slice(i, i + w)
        const rawSlice = t.raw.slice(i, i + w)
        if (rawSlice.some((r) => /^\d+$/.test(r))) continue
        if (slice.every((p) => STOP.has(p))) continue
        if (w > 1 && (STOP.has(slice[0]) || STOP.has(slice[w - 1]))) continue
        const variants = [slice.join('')]
        if (w === 1) {
          for (const suf of SUFFIXES) {
            const p = phonetic(rawSlice[0])
            const ps = phonetic(suf)
            if (p.endsWith(ps) && p.length - ps.length >= 4) variants.push(p.slice(0, p.length - ps.length))
          }
        }
        for (const v of variants) {
          const raw = phDistance(v, key.ph)
          if (raw > limit) continue
          const d = raw + key.penalty
          const prev = best.get(key.area.name)
          if (!prev || d < prev.distance) best.set(key.area.name, { distance: d, span: [i, i + w] })
        }
      }
    }
  }

  const ranked = [...best.entries()]
    .map(([area, v]) => ({ area, distance: Math.round(v.distance * 1000) / 1000, span: v.span }))
    .sort((a, b) => a.distance - b.distance)

  if (!ranked.length) return { area: null, distance: 1, candidates: [], span: null, ranked: [] }

  const [first, second] = ranked
  const ambiguous = second !== undefined && first.distance > 0 && second.distance - first.distance < AMBIGUITY_GAP
  return {
    area: ambiguous ? null : first.area,
    distance: first.distance,
    candidates: ambiguous ? [first.area, second.area] : [],
    span: first.span,
    ranked: ranked.map(({ area, distance }) => ({ area, distance })),
  }
}

/** Best area for a single short answer, used for button-less disambiguation. */
export function closestArea(text: string, among: string[]): string | null {
  const m = matchArea(text)
  const hit = m.ranked.find((r) => among.includes(r.area))
  return hit ? hit.area : null
}
