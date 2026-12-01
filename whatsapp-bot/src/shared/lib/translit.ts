// Copied from the Bol Bharat web app: src/lib/translit.ts
// FORKED for the bot: adds Tamil script (blocks marked "BOT FIX").
// The web app is unchanged. `npm run sync-shared` skips this file.

/**
 * Rough Devanagari and Kannada to Latin transliteration.
 *
 * Speech engines return native script ("पानी नहीं", "ನೀರು ಇಲ್ಲ") while people
 * typing or dictating through Flow use Roman script ("paani nahi"). Turning
 * both into Latin letters lets one keyword list and one fuzzy matcher serve
 * all of them. It does not need to be a perfect romanisation, only consistent.
 *
 * Both Unicode blocks share the same internal layout, so one offset table
 * covers both scripts.
 */

const DEVA = 0x0900
const KAN = 0x0c80
// BOT FIX: Tamil uses the same internal layout (க 0x15, ட 0x1f, ழ 0x34, pulli 0x4d...).
const TAM = 0x0b80

const CONSONANTS: Record<number, string> = {
  0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'n',
  0x1a: 'ch', 0x1b: 'chh', 0x1c: 'j', 0x1d: 'jh', 0x1e: 'ny',
  0x1f: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n',
  0x24: 't', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x29: 'n',
  0x2a: 'p', 0x2b: 'ph', 0x2c: 'b', 0x2d: 'bh', 0x2e: 'm',
  0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'l', 0x35: 'v',
  0x36: 'sh', 0x37: 'sh', 0x38: 's', 0x39: 'h',
}

const INDEPENDENT_VOWELS: Record<number, string> = {
  0x05: 'a', 0x06: 'aa', 0x07: 'i', 0x08: 'ee', 0x09: 'u', 0x0a: 'oo', 0x0b: 'ri', 0x0c: 'li',
  0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au',
}

const VOWEL_SIGNS: Record<number, string> = {
  0x3e: 'aa', 0x3f: 'i', 0x40: 'ee', 0x41: 'u', 0x42: 'oo', 0x43: 'ri', 0x44: 'ri',
  0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au',
}

/** Devanagari precomposed nukta letters (क़ ख़ ग़ ज़ ड़ ढ़ फ़ य़). */
const DEVA_NUKTA: Record<number, string> = {
  0x58: 'k', 0x59: 'kh', 0x5a: 'g', 0x5b: 'z', 0x5c: 'd', 0x5d: 'dh', 0x5e: 'f', 0x5f: 'y',
}

const VIRAMA = 0x4d
const ANUSVARA = 0x02
const CANDRABINDU = 0x01
const VISARGA = 0x03
const NUKTA = 0x3c

type Script = 'deva' | 'kan' | 'tam' // BOT FIX: tam

interface Syllable {
  c: string
  v: string
  inherent: boolean
  coda: string
}

const INDIC = /[ऀ-ॿಀ-೿஀-௿]/ // BOT FIX: + Tamil

export function hasIndicScript(text: string): boolean {
  return INDIC.test(text)
}

export function transliterate(input: string): string {
  if (!INDIC.test(input)) return input
  let out = ''
  let word: Syllable[] = []
  let script: Script = 'deva'

  const flush = () => {
    if (word.length) out += renderWord(word, script)
    word = []
  }

  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0
    if (cp === 0x200c || cp === 0x200d) continue // zero-width (non-)joiner
    let base = -1
    if (cp >= 0x0900 && cp <= 0x097f) base = DEVA
    else if (cp >= 0x0c80 && cp <= 0x0cff) base = KAN
    else if (cp >= 0x0b80 && cp <= 0x0bff) base = TAM // BOT FIX
    if (base < 0) {
      flush()
      out += ch
      continue
    }
    const sc: Script = base === DEVA ? 'deva' : base === TAM ? 'tam' : 'kan' // BOT FIX
    if (word.length && sc !== script) flush()
    script = sc
    const off = cp - base
    const last = word[word.length - 1]

    let consonant = CONSONANTS[off]
    if (sc === 'deva' && DEVA_NUKTA[off]) consonant = DEVA_NUKTA[off]
    if (sc === 'kan' && off === 0x5e) consonant = 'l' // ೞ
    if (consonant) {
      word.push({ c: consonant, v: 'a', inherent: true, coda: '' })
    } else if (INDEPENDENT_VOWELS[off]) {
      word.push({ c: '', v: INDEPENDENT_VOWELS[off], inherent: false, coda: '' })
    } else if (VOWEL_SIGNS[off]) {
      if (last) {
        last.v = VOWEL_SIGNS[off]
        last.inherent = false
      }
    } else if (off === VIRAMA) {
      if (last) {
        last.v = ''
        last.inherent = false
      }
    } else if (off === ANUSVARA || off === CANDRABINDU) {
      if (last) last.coda += 'N'
    } else if (off === VISARGA) {
      if (last) last.coda += 'h'
    } else if (off === NUKTA) {
      if (last?.c === 'j') last.c = 'z'
      else if (last?.c === 'ph') last.c = 'f'
    } else if (off >= 0x66 && off <= 0x6f) {
      flush()
      out += String(off - 0x66)
    } else if (off === 0x64 || off === 0x65) {
      flush()
      out += '.'
    }
  }
  flush()
  return out
}

function renderWord(syl: Syllable[], script: Script): string {
  if (script === 'deva') deleteSchwa(syl)
  let r = ''
  syl.forEach((s, i) => {
    let coda = s.coda
    if (coda.includes('N')) {
      const next = syl[i + 1]
      const nasal = !next ? (script === 'kan' ? 'm' : 'n') : /^[pbm]/.test(next.c) ? 'm' : 'n'
      coda = coda.replace(/N/g, nasal)
    }
    r += s.c + s.v + coda
  })
  return r
}

/**
 * Hindi drops the inherent "a" at the end of a word (दिन is "din", not "dina")
 * and in the middle of VC_CV patterns (बिजली is "bijli", कचरा is "kachra").
 */
function deleteSchwa(syl: Syllable[]) {
  const n = syl.length
  const last = syl[n - 1]
  if (n >= 2 && last.inherent && last.c && !last.coda) {
    last.v = ''
    last.inherent = false
  }
  for (let i = n - 2; i >= 1; i--) {
    const cur = syl[i]
    const prev = syl[i - 1]
    const next = syl[i + 1]
    if (!cur.inherent || !cur.c || cur.coda) continue
    if (!prev.v) continue
    if (!next.c || !next.v) continue
    cur.v = ''
    cur.inherent = false
    i-- // never delete two in a row
  }
}
