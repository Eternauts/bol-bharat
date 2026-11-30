import { afterEach, describe, expect, it } from 'vitest'
import { ANITA, DAY, HOUR, MINUTE, RAJU, makeChat } from './support/chat'

const GREET = 'Namaste! Main Bol Bharat hoon. Apni problem likhiye ya Wispr Flow se boliye, jaise padosi ko batate hain.'
const ASK_LOCATION = 'Kaunsa area aur gali? Aap WhatsApp location bhi bhej sakte hain.'
const ASK_DURATION = 'Kitne din se ho raha hai?'
const ASK_SCOPE = 'Sirf aapka ghar ya poori gali?'
const WHAT_WRONG = 'Kya galat hai? Jagah, problem, ya din?'
const UNKNOWN = 'Samajh nahi aaya. Problem thoda detail me likhiye, jaise: 3 din se paani nahi aa raha, Jayanagar.'
const EMERGENCY = 'Yeh khatarnaak hai. Abhi 112 par call kariye.'
const FILED = /^Shikayat bhej di\. Aapka number: (BB-2026-\d{4})\. Status ke liye 'status' likhiye\.$/

let chat = makeChat()
afterEach(() => {
  for (const r of chat.replies) {
    expect(r.length).toBeLessThanOrEqual(1500)
    expect(r).not.toMatch(/\b(category|ward|department)\b/i)
  }
  chat = makeChat()
})

describe('happy path', () => {
  it('first message to ticket ID, asking only what is missing', () => {
    expect(chat.send(ANITA, 'hi')).toBe(GREET)
    expect(chat.send(ANITA, 'Paani nahi aa raha hai')).toBe(ASK_LOCATION)
    expect(chat.send(ANITA, 'Whitefield 5th Cross')).toBe(ASK_DURATION)
    expect(chat.send(ANITA, '4 din se')).toBe(ASK_SCOPE)
    expect(chat.send(ANITA, 'poori gali')).toBe(
      'Maine likha: Whitefield 5th Cross me 4 din se poori gali me paani nahi. BWSSB ko bhejun? Haan ya nahi likhiye.',
    )
    const filed = chat.send(ANITA, 'haan')
    expect(filed).toMatch(FILED)
    const id = filed.match(FILED)![1]

    const c = chat.store.getComplaint(id)!
    expect(c).toMatchObject({
      phone: ANITA,
      issue_type: 'water',
      area: 'Whitefield',
      street: '5th Cross',
      durationDays: 4,
      scope: 'street',
      department: 'BWSSB',
    })
    expect(chat.step(ANITA)).toBe('start')
  })

  it('one full sentence goes straight to the read-back', () => {
    expect(chat.send(ANITA, 'Mere area me 4 din se paani nahi aa raha, Whitefield 5th Cross')).toBe(
      'Maine likha: Whitefield 5th Cross me 4 din se poori gali me paani nahi. BWSSB ko bhejun? Haan ya nahi likhiye.',
    )
    expect(chat.send(ANITA, '1')).toMatch(FILED)
  })

  it.each(['haan', 'houdu', 'yes', 'ha', '1'])('%j confirms', (yes) => {
    chat.send(RAJU, 'Jayanagar me 2 din se kachra pada hai, poori gali')
    expect(chat.send(RAJU, yes)).toMatch(FILED)
  })

  it('a first message with a problem in it is not answered with the greeting', () => {
    expect(chat.send(RAJU, 'Paani nahi aa raha hai')).toBe(ASK_LOCATION)
  })

  it('any other first message gets the greeting', () => {
    expect(chat.send(RAJU, 'kya aap sun rahe ho')).toBe(GREET)
    expect(chat.send(RAJU, 'kya aap sun rahe ho')).toBe(UNKNOWN)
  })

  it('streetlights and roads skip "house or street"', () => {
    chat.send(RAJU, 'Street light kharab hai Jayanagar me')
    expect(chat.send(RAJU, 'kal se')).toBe(
      'Maine likha: Jayanagar me kal se poori gali me street light band. BESCOM ko bhejun? Haan ya nahi likhiye.',
    )
  })
})

describe('location pin', () => {
  it('a pin replaces the location question and its coordinates are kept', () => {
    expect(chat.send(RAJU, 'Kachra 3 din se pada hai')).toBe(ASK_LOCATION)
    expect(chat.send(RAJU, '', { location: { lat: 12.9716, lng: 77.5946 } })).toBe(ASK_SCOPE)
    expect(chat.send(RAJU, 'poori gali')).toBe(
      'Maine likha: aapki bheji location par 3 din se poori gali me kachra pada hai. BBMP ko bhejun? Haan ya nahi likhiye.',
    )
    const id = chat.send(RAJU, 'haan').match(FILED)![1]
    expect(chat.store.getComplaint(id)).toMatchObject({
      lat: 12.9716,
      lng: 77.5946,
      area: null,
      location_text: 'WhatsApp location 12.97160, 77.59460',
    })
  })

  it('a pin sent first is kept, and the location question is never asked', () => {
    expect(chat.send(RAJU, '', { location: { lat: 12.97, lng: 77.59 } })).toBe(
      'Location mil gayi. Ab problem likhiye, jaise: 3 din se paani nahi aa raha.',
    )
    expect(chat.send(RAJU, 'Street light 2 din se band hai')).toContain('aapki bheji location par 2 din se')
  })
})

describe('correction after "nahi"', () => {
  it('asks what is wrong, changes only that field, reads back again', () => {
    chat.send(RAJU, 'Jayanagar me 2 din se bijli nahi hai, poori gali')
    expect(chat.send(RAJU, 'nahi')).toBe(WHAT_WRONG)
    expect(chat.send(RAJU, 'din')).toBe(ASK_DURATION)
    expect(chat.send(RAJU, '5')).toBe(
      'Maine likha: Jayanagar me 5 din se poori gali me bijli nahi. BESCOM ko bhejun? Haan ya nahi likhiye.',
    )
    expect(chat.send(RAJU, 'galat')).toBe(WHAT_WRONG)
    expect(chat.send(RAJU, 'jagah')).toBe(ASK_LOCATION)
    expect(chat.send(RAJU, 'Malleshwaram 8th Cross')).toBe(
      'Maine likha: Malleshwaram 8th Cross me 5 din se poori gali me bijli nahi. BESCOM ko bhejun? Haan ya nahi likhiye.',
    )
    expect(chat.send(RAJU, 'no')).toBe(WHAT_WRONG)
    expect(chat.send(RAJU, 'problem')).toBe('Kya problem hai? Jaise: paani nahi aa raha.')
    expect(chat.send(RAJU, 'paani nahi aa raha')).toBe(
      'Maine likha: Malleshwaram 8th Cross me 5 din se poori gali me paani nahi. BWSSB ko bhejun? Haan ya nahi likhiye.',
    )
  })

  it('"Nahi, 5 din se" fixes the days in one go', () => {
    chat.send(RAJU, 'Jayanagar me 2 din se kachra pada hai, poori gali')
    expect(chat.send(RAJU, 'Nahi, 5 din se')).toBe(
      'Maine likha: Jayanagar me 5 din se poori gali me kachra pada hai. BBMP ko bhejun? Haan ya nahi likhiye.',
    )
  })

  it('"Yeh BBMP ka hai" re-routes', () => {
    chat.send(RAJU, 'Hennur me 3 din se naali band hai, poori gali')
    expect(chat.send(RAJU, 'Yeh BBMP ka hai')).toContain('BBMP ko bhejun?')
  })

  it('anything else gets a short nudge', () => {
    chat.send(RAJU, 'Jayanagar me 2 din se kachra pada hai, poori gali')
    expect(chat.send(RAJU, 'hmm')).toBe('Haan ya nahi likhiye.')
  })
})

describe('unsure area', () => {
  it('asks before taking a loose match', () => {
    chat.send(RAJU, 'Paani nahi aa raha hai')
    expect(chat.send(RAJU, 'Waitfil')).toBe('Kya aapka matlab Whitefield hai? Haan ya nahi likhiye.')
    expect(chat.send(RAJU, 'haan')).toBe(ASK_DURATION)
  })

  it('"nahi" goes back to the location question', () => {
    expect(chat.send(RAJU, 'Benur me kachra pada hai')).toBe('Kya aapka matlab Hennur hai? Haan ya nahi likhiye.')
    expect(chat.send(RAJU, 'nahi')).toBe(ASK_LOCATION)
  })
})

describe('landmarks', () => {
  it('"Ram Mandir ke paas, Jayanagar 4th Block" files under Jayanagar and keeps the landmark', () => {
    chat.send(RAJU, 'Kachra pada hai 3 din se')
    expect(chat.send(RAJU, 'Ram Mandir ke paas, Jayanagar 4th Block')).toBe(ASK_SCOPE)
    expect(chat.send(RAJU, 'poori gali')).toContain('Maine likha: Jayanagar 4th Block me 3 din se')
    const id = chat.send(RAJU, 'haan').match(FILED)![1]
    expect(chat.store.getComplaint(id)).toMatchObject({
      area: 'Jayanagar',
      location_text: 'Jayanagar 4th Block, Ram Mandir ke paas',
    })
  })

  it('a place we do not know is kept as typed', () => {
    chat.send(RAJU, 'Kachra pada hai 3 din se')
    // "colony" also tells us it is the whole street, so no scope question.
    expect(chat.send(RAJU, 'Ganesh Colony')).toBe(
      'Maine likha: Ganesh Colony me 3 din se poori gali me kachra pada hai. BBMP ko bhejun? Haan ya nahi likhiye.',
    )
    const id = chat.send(RAJU, 'haan').match(FILED)![1]
    expect(chat.store.getComplaint(id)).toMatchObject({ area: null, location_text: 'Ganesh Colony' })
  })

  it('an area answer with an English word does not switch the language', () => {
    chat.send(RAJU, 'Kachra pada hai 3 din se')
    expect(chat.send(RAJU, 'Kaggadasapura main road')).toBe(ASK_SCOPE)
  })

  it('"houdu" is yes, not the area Hoodi', () => {
    chat.send(RAJU, 'Jayanagar me 2 din se kachra pada hai, poori gali')
    expect(chat.send(RAJU, 'houdu')).toMatch(FILED)
  })
})

describe('emergency', () => {
  it('says 112 and ends the flow', () => {
    expect(chat.send(RAJU, 'wire gira hai current aa raha')).toBe(EMERGENCY)
    expect(chat.step(RAJU)).toBe('start')
    expect(chat.store.latestFor(RAJU)).toBeNull()
  })

  it('stops a complaint in progress too', () => {
    chat.send(RAJU, 'Paani nahi aa raha hai')
    expect(chat.send(RAJU, 'ghar me aag lagi hai')).toBe(EMERGENCY)
    expect(chat.store.getSession(RAJU)?.draft.issue_type).toBeNull()
  })
})

describe('voice notes and unclear messages', () => {
  it('a voice note gets a "please type" reply and the state is kept', () => {
    chat.send(RAJU, 'Paani nahi aa raha hai')
    expect(chat.send(RAJU, '', { mediaCount: 1, mediaType: 'audio/ogg' })).toBe(
      'Voice note mila. Abhi ke liye text me likhiye, ya Wispr Flow se bolkar likhiye.',
    )
    expect(chat.step(RAJU)).toBe('location')
  })

  it('under 3 words, or no problem, asks for detail', () => {
    chat.send(RAJU, 'hi')
    expect(chat.send(RAJU, 'paani nahi')).toBe(UNKNOWN)
    expect(chat.send(RAJU, 'kuch to gadbad hai bhai')).toBe(UNKNOWN)
  })
})

describe('status', () => {
  it('nothing filed yet', () => {
    expect(chat.send(RAJU, 'status')).toBe('Abhi koi shikayat nahi hai. Apni problem likhiye.')
  })

  it('simulated: Filed, Assigned after 1 hour, In progress after 1 day, Escalated after 3 days', () => {
    chat.send(RAJU, 'Whitefield 5th Cross me 4 din se paani nahi aa raha, poori gali')
    const id = chat.send(RAJU, 'haan').match(FILED)![1]
    const head = `Shikayat ${id} (paani, Whitefield 5th Cross)`
    expect(chat.send(RAJU, 'status')).toBe(`${head}: Darj. BWSSB ko bhej di gayi hai.`)
    chat.advance(59 * MINUTE)
    expect(chat.send(RAJU, 'status')).toContain(': Darj.')
    chat.advance(2 * MINUTE)
    expect(chat.send(RAJU, 'meri complaint ka kya hua')).toBe(`${head}: Saunpa gaya. BWSSB ne kaam saunp diya hai.`)
    chat.advance(DAY)
    expect(chat.send(RAJU, 'status')).toBe(`${head}: Kaam chalu. BWSSB kaam kar raha hai.`)
    chat.advance(2 * DAY)
    expect(chat.send(RAJU, 'status')).toBe(`${head}: Upar bheja. 3 din ho gaye, maine upar bhej diya.`)
  })

  it('the latest complaint is the one reported', () => {
    chat.send(RAJU, 'Whitefield 5th Cross me 4 din se paani nahi aa raha, poori gali')
    chat.send(RAJU, 'haan')
    chat.advance(HOUR)
    chat.send(RAJU, 'Jayanagar me 2 din se kachra pada hai, poori gali')
    const id = chat.send(RAJU, 'haan').match(FILED)![1]
    expect(chat.send(RAJU, 'status')).toContain(id)
  })

  it('"status" mid-complaint answers and repeats the question', () => {
    chat.send(RAJU, 'Paani nahi aa raha hai')
    expect(chat.send(RAJU, 'status')).toBe(`Abhi koi shikayat nahi hai. Apni problem likhiye.\n\n${ASK_LOCATION}`)
    expect(chat.step(RAJU)).toBe('location')
  })
})

describe('session', () => {
  it('expires after 30 minutes idle', () => {
    chat.send(RAJU, 'Paani nahi aa raha hai')
    chat.advance(31 * MINUTE)
    expect(chat.send(RAJU, 'Whitefield')).toBe(GREET)
    expect(chat.step(RAJU)).toBe('start')
  })

  it('survives 29 minutes', () => {
    chat.send(RAJU, 'Paani nahi aa raha hai')
    chat.advance(29 * MINUTE)
    expect(chat.send(RAJU, 'Whitefield')).toBe(ASK_DURATION)
  })

  it('"hi" mid-complaint starts over', () => {
    chat.send(RAJU, 'Paani nahi aa raha hai')
    expect(chat.send(RAJU, 'hi')).toBe(GREET)
    expect(chat.step(RAJU)).toBe('start')
  })
})

describe('languages', () => {
  it('Devanagari in, Hindi out', () => {
    expect(chat.send(RAJU, 'हमारी गली में 3 दिन से बिजली नहीं है, जयनगर')).toBe('सिर्फ़ आपका घर या पूरी गली?')
    expect(chat.send(RAJU, 'पूरी गली')).toBe(
      'मैंने लिखा: जयनगर में 3 दिन से पूरी गली में बिजली नहीं। BESCOM को भेजूँ? हाँ या नहीं लिखिए।',
    )
    expect(chat.send(RAJU, 'हाँ')).toMatch(/^शिकायत भेज दी। आपका नंबर: BB-2026-\d{4}। स्टेटस के लिए 'status' लिखिए।$/)
  })

  it('English in, English out', () => {
    expect(chat.send(ANITA, 'No water in Koramangala for 2 days whole street')).toBe(
      'I noted: no water at Koramangala, whole street, for 2 days. Send to BWSSB? Reply yes or no.',
    )
    expect(chat.send(ANITA, 'yes')).toMatch(/^Complaint sent\. Your number: BB-2026-\d{4}\. Send 'status' to check on it\.$/)
  })

  it('Kannada in, English out', () => {
    expect(chat.send(RAJU, 'namma mane neeru illa Malleshwaram')).toBe('How many days has this been going on?')
  })
})
