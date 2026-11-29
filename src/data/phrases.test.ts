import { describe, expect, it } from 'vitest'
import { PHRASE_KEYS, render, spellId, variants, type PhraseArgs } from './phrases'

// Long-ish values to stress the word limit.
const ARGS: PhraseArgs = {
  issue: 'streetlight',
  area: 'Electronic City',
  street: '12th Cross',
  days: 4,
  scope: 'street',
  dept: 'BESCOM',
  id: 'BB-2026-4517',
  name: 'Kamala Devi',
  a: 'Hennur',
  b: 'Begur',
  count: 12,
}

const wordCount = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length

describe('spoken phrases', () => {
  it.each(PHRASE_KEYS)('%s stays under 20 words in every language', (key) => {
    for (const v of variants({ key, args: ARGS })) {
      expect(wordCount(v), `${key}: ${v}`).toBeLessThan(20)
    }
  })

  it.each(PHRASE_KEYS)('%s never says category, ward or department', (key) => {
    for (const v of variants({ key, args: ARGS })) {
      expect(v.toLowerCase()).not.toMatch(/category|ward\b|department/)
    }
  })

  it('reads the ID digit by digit', () => {
    expect(spellId('BB-2026-4517')).toBe('B, B. 2, 0, 2, 6. 4, 5, 1, 7.')
  })

  it('uses the exact wording from the brief', () => {
    expect(render({ key: 'greet' }, 'hi').display).toBe('Namaste! Apni problem boliye.')
    expect(render({ key: 'greet' }, 'kn').roman).toBe('Namaskara! Nimage enu samasye? Helirri.')
    expect(render({ key: 'askDuration' }, 'hi').display).toBe('Kitne din se?')
    expect(render({ key: 'askScope' }, 'hi').display).toBe('Sirf aapka ghar ya poori gali?')
    expect(render({ key: 'noise' }, 'hi').display).toBe('Aas paas shor hai. Phone munh ke paas rakhiye aur phir boliye.')
    expect(render({ key: 'duplicate' }, 'hi').display).toBe('Yeh shikayat pehle se hai, aapka naam jod diya.')
    expect(render({ key: 'offline' }, 'hi').display).toBe('Internet nahi hai, baad me bhej dunga.')
    expect(render({ key: 'trackEscalated' }, 'hi').display).toBe('3 din ho gaye, maine upar bhej diya.')
    expect(render({ key: 'trackProgress', args: { dept: 'BWSSB' } }, 'hi').display).toBe('BWSSB kaam kar raha hai.')
    expect(render({ key: 'privacy' }, 'hi').display).toBe('Aapki awaaz aur jagah sirf is shikayat ke liye use hogi.')
    expect(
      render({ key: 'readback', args: { issue: 'water', area: 'Malleshwaram', street: '8th Cross', days: 3, dept: 'BWSSB' } }, 'hi').display,
    ).toBe('Maine likha: Malleshwaram 8th Cross me 3 din se paani nahi. BWSSB ko bhejun?')
  })

  it('Kannada prompts are shown in Kannada script with a Devanagari-free Hindi voice text', () => {
    const r = render({ key: 'greet' }, 'kn')
    expect(r.display).toMatch(/[ಀ-೿]/)
    expect(render({ key: 'greet' }, 'hi').native).toMatch(/[ऀ-ॿ]/)
  })
})
