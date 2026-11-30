import { describe, expect, it } from 'vitest'
import {
  answerYesNo,
  detectEmergency,
  extract,
  isGreeting,
  isStatusRequest,
  landmarkText,
  parseBareDays,
  parseChoice,
  replyLanguage,
  wordCount,
} from '../src/extract'
import { MIN_AREA_SCORE, matchArea } from '../src/shared/lib/fuzzy'

describe('landmarks are not areas (fix in the copied fuzzy.ts)', () => {
  it('"Ram Mandir ke paas, Jayanagar 4th Block" is Jayanagar, not Ramamurthy Nagar', () => {
    const e = extract('Ram Mandir ke paas, Jayanagar 4th Block')
    expect(e.area).toBe('Jayanagar')
    expect(e.area).not.toBe('Ramamurthy Nagar')
    expect(e.street).toBe('4th Block')
    expect(e.location_text).toBe('Jayanagar 4th Block, Ram Mandir ke paas')
    expect(matchArea('Ram Mandir ke paas, Jayanagar 4th Block').ranked.map((r) => r.area)).not.toContain('Ramamurthy Nagar')
  })

  it('a landmark alone matches no area but is kept as the place', () => {
    const e = extract('Ram Mandir ke paas')
    expect(e.area).toBeNull()
    expect(e.location_text).toBe('Ram Mandir ke paas')
  })

  it.each([
    ['Jayanagar 4th Block near Ram Mandir', 'Jayanagar', 'near Ram Mandir'],
    ['Sai Baba temple ke paas, Malleshwaram', 'Malleshwaram', 'Sai Baba temple ke paas'],
    ['Shanti Sagar hotel ke saamne', null, 'Shanti Sagar hotel ke saamne'],
    ['opposite St Joseph school, Koramangala', 'Koramangala', 'opposite St Joseph school'],
  ])('%j -> area %s, landmark %j', (text, area, landmark) => {
    expect(extract(text).area).toBe(area)
    expect(landmarkText(text)).toBe(landmark)
  })

  it('an exact area name after "near" is still the area', () => {
    expect(extract('near Jayanagar bus stop').area).toBe('Jayanagar')
  })

  it('needs a match score of at least 0.8', () => {
    expect(MIN_AREA_SCORE).toBe(0.8)
    for (const t of ['Ram Mandir', 'Wfield', 'Wytfeild']) {
      const m = matchArea(t)
      for (const r of m.ranked) expect(1 - r.distance).toBeGreaterThanOrEqual(0.8)
    }
  })

  it('still understands misspelt areas', () => {
    expect(extract('Vaitfeeld me streetlight band hai').area).toBe('Whitefield')
    expect(extract('Koramangla').area).toBe('Koramangala')
    expect(extract('Rajaji').area).toBe('Rajajinagar')
    expect(matchArea('Benur').candidates).toEqual(['Hennur', 'Begur'])
  })
})

describe('the shared extractor, as the bot uses it', () => {
  it('the Hinglish demo sentence', () => {
    expect(extract('Mere area me 4 din se paani nahi aa raha, Whitefield 5th Cross')).toMatchObject({
      issue_type: 'water',
      area: 'Whitefield',
      street: '5th Cross',
      durationDays: 4,
    })
  })

  it('Devanagari with the area in script', () => {
    expect(extract('हमारी गली में 3 दिन से बिजली नहीं है, जयनगर')).toMatchObject({ issue_type: 'power', area: 'Jayanagar', durationDays: 3 })
  })

  it.each(['ghar me aag lagi hai', 'fire in the building', 'current laga mujhe', 'wire gira hai', 'gas leak ho raha hai', 'accident hua hai road pe'])(
    'emergency: %j',
    (t) => {
      expect(detectEmergency(t)).toBe(true)
    },
  )

  it('routing table', () => {
    const dept = (t: string) => extract(t).deptMention
    expect(dept('yeh BBMP ka hai')).toBe('BBMP')
  })
})

describe('short answers', () => {
  it.each([
    ['haan', 'yes'],
    ['houdu', 'yes'],
    ['yes', 'yes'],
    ['ha', 'yes'],
    ['1', 'yes'],
    ['nahi', 'no'],
    ['galat', 'no'],
    ['no', 'no'],
    ['2', 'no'],
    ['Whitefield', null],
  ])('%j -> %s', (text, answer) => {
    expect(answerYesNo(text)).toBe(answer)
  })

  it('numbers', () => {
    expect(parseChoice('2️⃣', 2)).toBe(2)
    expect(parseChoice('२', 2)).toBe(2)
    expect(parseChoice('3', 2)).toBeNull()
    expect(parseBareDays('5')).toBe(5)
    expect(parseBareDays('5 din')).toBeNull()
  })

  it('greetings and help', () => {
    for (const t of ['hi', 'Namaste', 'namaste ji', 'help', 'नमस्ते', 'Hello Bol Bharat']) expect(isGreeting(t)).toBe(true)
    for (const t of ['hi paani nahi aa raha', 'Whitefield']) expect(isGreeting(t)).toBe(false)
  })

  it('status requests', () => {
    expect(isStatusRequest('status')).toBe(true)
    expect(isStatusRequest('meri complaint ka kya hua')).toBe(true)
    expect(isStatusRequest('paani nahi aa raha')).toBe(false)
  })

  it('word count', () => {
    expect(wordCount('paani nahi')).toBe(2)
    expect(wordCount('3 din se paani nahi')).toBe(5)
  })
})

describe('reply language', () => {
  it('Devanagari -> Hindi', () => expect(replyLanguage('हमारी गली में बिजली नहीं है', 'en')).toBe('hi'))
  it('Roman Hindi -> Hinglish', () => expect(replyLanguage('mere ghar me paani nahi aa raha', 'en')).toBe('hinglish'))
  it('English -> English', () => expect(replyLanguage('There is no water in my street', 'hinglish')).toBe('en'))
  it('Kannada (Roman) -> English', () => expect(replyLanguage('namma mane neeru illa', 'hinglish')).toBe('en'))
  it('Kannada (script) -> English', () => expect(replyLanguage('ನಮ್ಮ ಮನೆಗೆ ನೀರು ಬರ್ತಿಲ್ಲ', 'hinglish')).toBe('en'))
  it('short answers keep the language', () => {
    expect(replyLanguage('1', 'hi')).toBe('hi')
    expect(replyLanguage('haan', 'en')).toBe('en')
  })
})
