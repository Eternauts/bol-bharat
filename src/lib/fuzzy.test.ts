import { describe, expect, it } from 'vitest'
import { AREAS } from '../data/areas'
import { levenshtein, matchArea, phonetic, phoneticDistance, skeleton, weightedLevenshtein } from './fuzzy'
import { transliterate } from './translit'

describe('levenshtein', () => {
  it('classic distances', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3)
    expect(levenshtein('', 'abc')).toBe(3)
    expect(levenshtein('same', 'same')).toBe(0)
  })

  it('weighted version makes similar sounds cheap', () => {
    expect(weightedLevenshtein('basavanagudi', 'basabanagudi')).toBeLessThan(1)
    expect(weightedLevenshtein('pani', 'peni')).toBe(0.5)
  })
})

describe('phonetic normalisation', () => {
  it('collapses common spelling variants', () => {
    expect(phonetic('paani')).toBe(phonetic('pani'))
    expect(phonetic('Malleshwaram')).toBe(phonetic('Malleswaram'))
    expect(phonetic('kachra')).toBe(phonetic('कचरा'))
    expect(phonetic('bijli')).toBe(phonetic('बिजली'))
    expect(phonetic('neeru')).toBe(phonetic('ನೀರು'))
    expect(phonetic('light')).toBe(phonetic('लाइट'))
  })

  it('consonant skeletons line up for Whitefield spellings', () => {
    expect(skeleton(phonetic('Vaitfeeld'))).toBe(skeleton(phonetic('Whitefield')))
    expect(phoneticDistance('Whitfield', 'Whitefield')).toBeLessThan(0.2)
  })
})

describe('transliteration', () => {
  it('drops the Hindi final schwa and keeps Kannada vowels', () => {
    expect(transliterate('दिन')).toBe('din')
    expect(transliterate('बिजली')).toBe('bijlee')
    expect(transliterate('ಕಸ')).toBe('kasa')
    expect(transliterate('ಮಲ್ಲೇಶ್ವರಂ')).toBe('malleshvaram')
  })
})

describe('matchArea', () => {
  it.each([
    ['Vaitfeeld', 'Whitefield'],
    ['Whitfield', 'Whitefield'],
    ['white field', 'Whitefield'],
    ['Kormangala', 'Koramangala'],
    ['Malleswaram', 'Malleshwaram'],
    ['jaynagar', 'Jayanagar'],
    ['Marathalli', 'Marathahalli'],
    ['Indra nagar', 'Indiranagar'],
    ['HSR', 'HSR Layout'],
    ['e city', 'Electronic City'],
    ['Basavangudi', 'Basavanagudi'],
    ['Basabanagudi', 'Basavanagudi'],
    ['Yelhanka', 'Yelahanka'],
    ['व्हाइटफील्ड', 'Whitefield'],
    ['ಮಲ್ಲೇಶ್ವರಂ', 'Malleshwaram'],
    ['ಮಲ್ಲೇಶ್ವರಂನಲ್ಲಿ', 'Malleshwaram'],
    ['Jayanagar 4th block me', 'Jayanagar'],
    ['Rajaji', 'Rajajinagar'],
    ['Seshadri', 'Seshadripuram'],
    ['Shivaji', 'Shivajinagar'],
  ])('%s -> %s', (input, expected) => {
    expect(matchArea(input).area).toBe(expected)
  })

  it('finds the area inside a sentence', () => {
    expect(matchArea('Mere area me 4 din se paani nahi aa raha, Whitefield 5th Cross').area).toBe('Whitefield')
  })

  it('does not invent an area from filler words', () => {
    expect(matchArea('mere ghar me paani nahi aa raha hai').area).toBeNull()
    expect(matchArea('haan').area).toBeNull()
    expect(matchArea('kachra pada hai').area).toBeNull()
  })

  it('reports two close candidates instead of guessing', () => {
    const m = matchArea('Benur')
    expect(m.area).toBeNull()
    expect(m.candidates).toEqual(expect.arrayContaining(['Hennur', 'Begur']))
  })

  it('a clear winner is not treated as ambiguous', () => {
    expect(matchArea('Kamanhalli').area).toBe('Kammanahalli')
    expect(matchArea('JP Nagar').area).toBe('JP Nagar')
  })

  it('has at least 40 areas, each matching its own name exactly', () => {
    expect(AREAS.length).toBeGreaterThanOrEqual(40)
    for (const a of AREAS) {
      const m = matchArea(a.name)
      expect(m.area, a.name).toBe(a.name)
      expect(m.distance).toBe(0)
    }
  })
})
