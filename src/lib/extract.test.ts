import { describe, expect, it } from 'vitest'
import { routeFor } from '../data/routing'
import {
  detectDept,
  detectEmergency,
  detectLanguage,
  extract,
  extractName,
  extractPhone,
  isDontKnow,
  isHelperIntent,
  isTrackIntent,
  parseDuration,
  parseScope,
  parseStreet,
  pickOrdinal,
  whichField,
  yesNo,
} from './extract'

describe('extract: required cases', () => {
  it('Hinglish water complaint with area and street', () => {
    const r = extract('Mere area me 4 din se paani nahi aa raha, Whitefield 5th Cross')
    expect(r.issue_type).toBe('water')
    expect(r.area).toBe('Whitefield')
    expect(r.duration).toBe('4 days')
    expect(r.durationDays).toBe(4)
    expect(routeFor(r.issue_type)).toBe('BWSSB')
    expect(r.street).toBe('5th Cross')
    expect(r.language).toBe('hinglish')
    expect(r.confidence).toBeGreaterThanOrEqual(0.7)
  })

  it('Kannada-English mix picks the first problem mentioned', () => {
    const r = extract('Namma mane water illa, drain full aagide, Malleshwaram')
    expect(r.issue_type).toBe('water')
    expect(r.area).toBe('Malleshwaram')
    expect(r.otherIssues).toContain('drainage')
    expect(r.scope).toBe('house')
    expect(r.language).toBe('kn')
  })

  it('misspelt area resolves and streetlight beats plain light', () => {
    const r = extract('Vaitfeeld me streetlight band hai')
    expect(r.issue_type).toBe('streetlight')
    expect(r.area).toBe('Whitefield')
    expect(routeFor(r.issue_type)).toBe('BESCOM')
    expect(r.confidence).toBeGreaterThanOrEqual(0.7)
  })

  it('garbage for a week goes to BBMP', () => {
    const r = extract('Koramangala me kachra 1 hafta se pada hai')
    expect(r.issue_type).toBe('garbage')
    expect(r.area).toBe('Koramangala')
    expect(r.durationDays).toBe(7)
    expect(r.duration).toBe('1 week')
    expect(routeFor(r.issue_type)).toBe('BBMP')
  })

  it('fallen wire with live current is an emergency', () => {
    const r = extract('wire gira hai current aa raha')
    expect(r.urgency).toBe('emergency')
  })

  it('"haan" alone has low confidence and no issue', () => {
    const r = extract('haan')
    expect(r.issue_type).toBeNull()
    expect(r.confidence).toBeLessThan(0.7)
  })
})

describe('extract: scripts and speech engines', () => {
  it('reads Devanagari from the hi-IN recogniser', () => {
    const r = extract('मेरे एरिया में 3 दिन से पानी नहीं आ रहा')
    expect(r.issue_type).toBe('water')
    expect(r.durationDays).toBe(3)
    expect(r.language).toBe('hi')
  })

  it('reads Kannada script from the kn-IN recogniser', () => {
    const r = extract('ಮಲ್ಲೇಶ್ವರಂ ನಲ್ಲಿ ಮೂರು ದಿನದಿಂದ ನೀರು ಇಲ್ಲ')
    expect(r.issue_type).toBe('water')
    expect(r.area).toBe('Malleshwaram')
    expect(r.durationDays).toBe(3)
    expect(r.language).toBe('kn')
  })

  it('Devanagari garbage and pothole words', () => {
    expect(extract('गली में कचरा पड़ा है').issue_type).toBe('garbage')
    expect(extract('सड़क पर बड़ा गड्ढा है').issue_type).toBe('road')
    expect(extract('दो दिन से बिजली नहीं है').issue_type).toBe('power')
  })

  it('speech engine confidence lowers the score', () => {
    const typed = extract('Jayanagar me naali band hai')
    const shaky = extract('Jayanagar me naali band hai', 0.3)
    expect(shaky.confidence).toBeLessThan(typed.confidence)
  })

  it('Bengali-accented Hindi still routes correctly', () => {
    const r = extract('Hamare Bellandur me teen din se jol nahi aa raha')
    expect(r.issue_type).toBe('water')
    expect(r.area).toBe('Bellandur')
    expect(r.durationDays).toBe(3)
    expect(routeFor(r.issue_type)).toBe('BWSSB')
  })
})

describe('extract: urgency', () => {
  it('a power cut is not an emergency', () => {
    expect(detectEmergency('2 din se current nahi hai')).toBe(false)
    expect(detectEmergency('current nahi aa raha')).toBe(false)
    expect(extract('Hebbal me light nahi hai').urgency).toBe('normal')
  })

  it('fire, gas, accident and fallen poles are emergencies', () => {
    expect(detectEmergency('ghar ke paas aag lagi hai')).toBe(true)
    expect(detectEmergency('gas leak ho raha hai')).toBe(true)
    expect(detectEmergency('road pe accident hua')).toBe(true)
    expect(detectEmergency('khamba gira hai road pe')).toBe(true)
    expect(detectEmergency('ವೈರ್ ಬಿದ್ದಿದೆ')).toBe(true)
  })
})

describe('extract: durations, scope, street', () => {
  it.each([
    ['3 din se', 3],
    ['teen din se', 3],
    ['3 dina', 3],
    ['3 days', 3],
    ['kal se', 1],
    ['ek hafta', 7],
    ['do hafte se', 14],
    ['ek mahine se', 30],
    ['since yesterday', 1],
    ['mooru dinadinda', 3],
    ['3din', 3],
    ['subah se', 0],
  ])('%s -> %i days', (text, days) => {
    expect(parseDuration(text)?.days).toBe(days)
  })

  it('no duration when none is said', () => {
    expect(parseDuration('paani nahi aa raha')).toBeNull()
  })

  it('scope words', () => {
    expect(parseScope('poori gali me')).toBe('street')
    expect(parseScope('whole street')).toBe('street')
    expect(parseScope('namma beedi')).toBe('street')
    expect(parseScope('sirf mera ghar')).toBe('house')
    expect(parseScope('namma mane')).toBe('house')
    expect(parseScope('my house')).toBe('house')
  })

  it('street parts', () => {
    expect(parseStreet('Malleshwaram 8th cross')).toBe('8th Cross')
    expect(parseStreet('2nd main road')).toBe('2nd Main')
    expect(parseStreet('jayanagar 4 block')).toBe('4th Block')
    expect(parseStreet('gali number 3')).toBe('Gali 3')
  })
})

describe('extract: language', () => {
  it.each([
    ['Mere ghar me paani nahi hai', 'hinglish'],
    ['There is no water in my house since 3 days', 'en'],
    ['Namma mane water illa', 'kn'],
    ['मेरे घर में पानी नहीं है', 'hi'],
    ['ನಮ್ಮ ಮನೆಗೆ ನೀರು ಇಲ್ಲ', 'kn'],
    ['Please help me', 'en'],
  ])('%s -> %s', (text, lang) => {
    expect(detectLanguage(text).lang).toBe(lang)
  })
})

describe('short answers', () => {
  it('yes and no in three languages', () => {
    expect(yesNo('haan')).toBe('yes')
    expect(yesNo('houdu')).toBe('yes')
    expect(yesNo('Yes, send it')).toBe('yes')
    expect(yesNo('haan bhejo')).toBe('yes')
    expect(yesNo('nahi')).toBe('no')
    expect(yesNo('illa')).toBe('no')
    expect(yesNo('nahi, galat hai')).toBe('no')
    expect(yesNo('Whitefield')).toBeNull()
  })

  it('first or second', () => {
    expect(pickOrdinal('pehla')).toBe(0)
    expect(pickOrdinal('doosra wala')).toBe(1)
    expect(pickOrdinal('second one')).toBe(1)
    expect(pickOrdinal('eradu')).toBe(1)
  })

  it('which field is wrong', () => {
    expect(whichField('jagah galat hai')).toBe('location')
    expect(whichField('problem galat hai')).toBe('issue')
    expect(whichField('din galat')).toBe('duration')
  })

  it('intents', () => {
    expect(isDontKnow('pata nahi')).toBe(true)
    expect(isDontKnow('gottilla')).toBe(true)
    expect(isTrackIntent('Meri complaint ka kya hua?')).toBe(true)
    expect(isTrackIntent('Nanna dooru enaaytu')).toBe(true)
    expect(isHelperIntent('Meri dadi ke liye complaint karni hai')).toBe(true)
    expect(isHelperIntent('for my grandmother')).toBe(true)
    expect(isHelperIntent('Mere ghar me paani nahi')).toBe(false)
  })

  it('agency mentions for re-routing', () => {
    expect(detectDept('Yeh BBMP ka hai')).toBe('BBMP')
    expect(detectDept('b b m p ko bhejo')).toBe('BBMP')
    expect(detectDept('bescom ka kaam hai')).toBe('BESCOM')
    expect(detectDept('water board')).toBe('BWSSB')
    expect(detectDept('paani nahi')).toBeNull()
  })

  it('helper name and phone', () => {
    expect(extractPhone('Unka number 98450 12345 hai')).toBe('9845012345')
    expect(extractPhone('+91 98450-12345')).toBe('9845012345')
    expect(extractPhone('12345')).toBeNull()
    expect(extractName('Unka naam Kamala hai, phone 9845012345')).toBe('Kamala')
    expect(extractName('Kamala Devi 9845012345')).toBe('Kamala Devi')
  })
})
