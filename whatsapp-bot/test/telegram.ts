import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { routeIn } from '../src/regions'
import { createApp, handleInbound, type Config, type Logger } from '../src/server'
import { openStore, type Store } from '../src/store'
import { LOCATION_KEYBOARD, REMOVE_KEYBOARD, telegramClient, telegramGetMe, type ReplyMarkup, type TelegramClient } from '../src/telegram'

// Test values only. The real token and secret live in Secret Manager.
const SECRET = 'test-webhook-secret-not-real'
const CHAT = 987654321
const NOW = Date.UTC(2026, 10, 30, 6, 0)
const FILED_ID = /BB-2026-\d{4}/

interface Sent {
  chatId: number
  text: string
  markup?: ReplyMarkup
}

const config = (over: Partial<Config> = {}): Config => ({
  port: 0,
  dataDir: ':memory:',
  accountSid: null,
  authToken: 'unused',
  whatsappFrom: null,
  publicUrl: null,
  validateSignature: true,
  maxOutgoing: 80,
  telegramBotToken: 'unused-in-tests',
  telegramWebhookSecret: SECRET,
  ...over,
})

let servers: Server[] = []
afterEach(async () => {
  // Drop kept-alive sockets so the next test's fetch never reuses a closed one.
  await Promise.all(
    servers.map((s) => {
      s.closeAllConnections()
      return new Promise((r) => s.close(r))
    }),
  )
  servers = []
})

/** Button labels of a keyboard, row by row flattened. */
const labels = (m?: ReplyMarkup) => (m && 'keyboard' in m ? m.keyboard.flat().map((b) => b.text) : [])

async function boot(over: Partial<Config> = {}, opts: { failSend?: boolean; store?: Store } = {}) {
  const store = opts.store ?? openStore(':memory:')
  const sent: Sent[] = []
  const client: TelegramClient = {
    async sendMessage(chatId, text, markup) {
      if (opts.failSend) throw new Error('sendMessage failed: HTTP 403 Forbidden: bot was blocked by the user')
      sent.push({ chatId, text, markup })
    },
  }
  const logs: { level: string; line: string }[] = []
  const rec = (level: string) => (message: string, fields?: Record<string, unknown>) =>
    logs.push({ level, line: JSON.stringify({ message, ...fields }) })
  const log: Logger = { info: rec('info'), warn: rec('warn'), error: rec('error') }
  let now = NOW
  const server = await new Promise<Server>((resolve) => {
    const s = createApp(config(over), store, log, () => now, client).listen(0, () => resolve(s))
  })
  servers.push(server)
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  let updateId = 1000

  async function post(message: Record<string, unknown>, o: { secret?: string | null; updateId?: number; date?: number } = {}) {
    const headers: Record<string, string> = { 'content-type': 'application/json' }
    const secret = o.secret === undefined ? SECRET : o.secret
    if (secret !== null) headers['x-telegram-bot-api-secret-token'] = secret
    const update = {
      update_id: o.updateId ?? ++updateId,
      message: { message_id: updateId, date: o.date ?? Math.floor(now / 1000), chat: { id: CHAT, type: 'private' }, ...message },
    }
    const res = await fetch(`${base}/telegram`, { method: 'POST', headers, body: JSON.stringify(update) })
    return res.status
  }
  /** Type (or tap a button: Telegram sends its label as text). */
  const say = async (text: string) => {
    expect(await post({ text })).toBe(200)
    return sent[sent.length - 1]
  }
  /** Start, pick a language and a state. */
  const onboard = async (language: string, state: string) => {
    await say('/start')
    await say(language)
    return say(state)
  }
  return { store, sent, logs, post, say, onboard, advance: (ms: number) => (now += ms) }
}

describe('Telegram: onboarding', () => {
  it('/start says Namaste and offers languages in their own scripts', async () => {
    const t = await boot()
    const first = await t.say('/start')
    expect(first.text).toMatch(/^🙏 Namaste · नमस्ते · ನಮಸ್ಕಾರ · வணக்கம்/)
    expect(first.text).toContain('Which language do you prefer?')
    expect(labels(first.markup)).toEqual(['हिन्दी', 'Hinglish', 'English', 'ಕನ್ನಡ', 'தமிழ்'])
  })

  it('then asks the state in the chosen language', async () => {
    const t = await boot()
    await t.say('/start')
    const ask = await t.say('தமிழ்')
    expect(ask.text).toMatch(/^சரி! 👍 நீங்கள் எந்த மாநிலத்தில்/)
    expect(labels(ask.markup)).toEqual(['கர்நாடகா (பெங்களூரு)', 'தமிழ்நாடு (சென்னை)', 'வேறு மாநிலம்'])
  })

  it('then asks for the problem and points to Wispr Flow, with a local example', async () => {
    const t = await boot()
    const intro = await t.onboard('Hinglish', 'Tamil Nadu (Chennai)')
    expect(intro.text).toContain('Wispr Flow se boliye')
    expect(intro.text).toContain('Jaise: "Adyar 2nd Main Road mein 3 din se paani nahi aa raha"')
    expect(labels(intro.markup)).toEqual(['🎙️ Wispr Flow kaise?', '🏛️ Kaun kya karta hai?', '🌐 Bhasha badlein'])
  })

  it('a typed language or state works as well as a tap', async () => {
    const t = await boot()
    await t.say('/start')
    expect((await t.say('kannada')).text).toMatch(/^ಸರಿ! 👍/)
    expect((await t.say('Bengaluru')).text).toMatch(/^ಆಯ್ತು! ಈಗ ನಿಮ್ಮ ಸಮಸ್ಯೆ ಹೇಳಿ/)
  })

  it('anything else re-asks for a language', async () => {
    const t = await boot()
    await t.say('/start')
    expect((await t.say('kuch bhi')).text).toBe('👇 Neeche se apni bhasha chuniye · Please pick a language below.')
  })

  it('a problem sent before onboarding is kept and handled once the state is known', async () => {
    const t = await boot()
    expect((await t.say('Jayanagar me 3 din se paani nahi aa raha, poori gali')).text).toMatch(/^🙏 Namaste/)
    await t.say('Hinglish')
    const after = await t.say('Karnataka (Bengaluru)')
    expect(after.text).toContain('Maine likha: Jayanagar me 3 din se poori gali me paani nahi. BWSSB ko bhejun?')
  })

  it('🌐 changes the language and keeps the state', async () => {
    const t = await boot()
    await t.onboard('Hinglish', 'Karnataka (Bengaluru)')
    expect(labels((await t.say('🌐 Bhasha badlein')).markup)).toContain('English')
    const intro = await t.say('English')
    expect(intro.text).toContain('For example: "No water in Malleshwaram 8th Cross for 3 days"')
  })
})

describe('Telegram: happy path with buttons', () => {
  it('Bengaluru, Hinglish: problem to ticket with DigiLocker and department details', async () => {
    const t = await boot()
    await t.onboard('Hinglish', 'Karnataka (Bengaluru)')
    const ask = await t.say('Paani nahi aa raha hai')
    expect(ask.text).toBe('💧 Samajh gaya: paani ki problem.\n\nKaunsa area aur gali? Aap neeche button se location bhi bhej sakte hain.')
    expect(ask.markup).toEqual(LOCATION_KEYBOARD)
    expect(labels((await t.say('Whitefield 5th Cross')).markup)).toEqual(['Aaj se', 'Kal se', '3 din', '1 hafta', 'Pata nahi'])
    expect(labels((await t.say('3 din')).markup)).toEqual(['🏠 Sirf mera ghar', '🏘️ Poori gali'])
    const readback = await t.say('🏘️ Poori gali')
    expect(readback.text).toBe('Maine likha: Whitefield 5th Cross me 3 din se poori gali me paani nahi. BWSSB ko bhejun? Haan ya nahi likhiye.')
    expect(labels(readback.markup)).toEqual(['✅ Haan, bhejo', '✏️ Nahi, badlo'])
    expect((await t.say('✅ Haan, bhejo')).text).toContain('DigiLocker')
    const filed = await t.say('🔐 Haan, DigiLocker jodo')
    expect(filed.text).toMatch(FILED_ID)
    expect(filed.text).toContain('🏛️ Kisko gayi: BWSSB (Bangalore Water Supply and Sewerage Board)')
    expect(filed.text).toContain('Yeh vibhag dekhta hai: paani ki supply, pipeline, sewage aur naaliyan.')
    expect(filed.text).toContain('☎️ Helpline: 1916')
    expect(filed.text).toContain('• DigiLocker: pata verify hua')
    expect(labels(filed.markup)).toEqual(['📊 Status', '➕ Nayi shikayat', '🏛️ Kaun kya karta hai?'])

    const id = filed.text.match(FILED_ID)![0]
    expect(t.store.getComplaint(id)).toMatchObject({ phone: `telegram:${CHAT}`, area: 'Whitefield', department: 'BWSSB' })
    const status = await t.say('📊 Status')
    expect(status.text).toBe(`Shikayat ${id} (paani, Whitefield 5th Cross): Darj. BWSSB ko bhej di gayi hai.\n☎️ BWSSB: 1916`)
  })

  it('one full sentence goes straight to the read-back', async () => {
    const t = await boot()
    await t.onboard('Hinglish', 'Karnataka (Bengaluru)')
    expect((await t.say('Mere area me 4 din se paani nahi aa raha, Whitefield 5th Cross')).text).toBe(
      '👌 Ek hi message mein sab samajh gaya!\n\nMaine likha: Whitefield 5th Cross me 4 din se poori gali me paani nahi. BWSSB ko bhejun? Haan ya nahi likhiye.',
    )
  })

  it('"Abhi nahi" files without DigiLocker', async () => {
    const t = await boot()
    await t.onboard('Hinglish', 'Karnataka (Bengaluru)')
    await t.say('Mere area me 4 din se paani nahi aa raha, Whitefield 5th Cross')
    await t.say('✅ Haan, bhejo')
    const filed = await t.say('Abhi nahi')
    expect(filed.text).toMatch(FILED_ID)
    expect(filed.text).not.toContain('DigiLocker')
  })
})

describe('Telegram: a reply that never arrived', () => {
  it('a state button from an older keyboard still works', async () => {
    const t = await boot()
    await t.say('/start')
    await t.say('தமிழ்')
    await t.say('தமிழ்நாடு (சென்னை)') // pretend this reply was lost: the user taps the state again
    const again = await t.say('தமிழ்நாடு (சென்னை)')
    expect(again.text).toMatch(/^சரி! இப்போது உங்கள் பிரச்சனையைச் சொல்லுங்கள்/)
    expect(labels(again.markup)).toContain('🎙️ Wispr Flow எப்படி?')
  })

  it('a language button from an older keyboard switches language and keeps the state', async () => {
    const t = await boot()
    await t.onboard('Hinglish', 'Karnataka (Bengaluru)')
    await t.say('Paani nahi aa raha hai')
    expect((await t.say('English')).text).toMatch(/^All set! Now tell me the problem/)
  })

  it('the client tries a failed send once more', async () => {
    let calls = 0
    const flaky = (async () => {
      calls++
      if (calls === 1) throw new Error('The operation was aborted due to timeout')
      return new Response('{"ok":true}', { status: 200 })
    }) as typeof fetch
    await telegramClient('t', flaky).sendMessage(1, 'hi')
    expect(calls).toBe(2)
  })
})

describe('Telegram: Tamil and Chennai', () => {
  it('Tamil script in, Tamil out, routed to Chennai Metrowater', async () => {
    const t = await boot()
    await t.onboard('தமிழ்', 'தமிழ்நாடு (சென்னை)')
    expect((await t.say('அடையாறில் தண்ணி வரல')).text).toBe('💧 புரிந்தது: தண்ணீர் பிரச்சனை.\n\nஎத்தனை நாளாக இப்படி இருக்கிறது?')
    await t.say('3 நாள்')
    expect((await t.say('🏘️ முழு தெரு')).text).toBe(
      'நான் எழுதியது: அடையாறு-ல் 3 நாளாக முழு தெருவிலும் தண்ணீர் வரவில்லை. Chennai Metrowater-க்கு அனுப்பட்டுமா? ஆம் அல்லது இல்லை என்று எழுதுங்கள்.',
    )
    await t.say('✅ ஆம், அனுப்பு')
    const filed = await t.say('இப்போது வேண்டாம்')
    expect(filed.text).toMatch(/^✅ புகார் பதிவானது!/)
    expect(filed.text).toContain('☎️ உதவி எண்: 1916 / 044-4567 4567')
    const id = filed.text.match(FILED_ID)![0]
    expect(t.store.getComplaint(id)).toMatchObject({ area: 'Adyar', durationDays: 3, scope: 'street', department: 'CMWSSB' })
  })

  it('Tanglish works too, and Chennai streetlights go to the Corporation', async () => {
    const t = await boot()
    await t.onboard('தமிழ்', 'தமிழ்நாடு (சென்னை)')
    const r = await t.say('Velachery la rendu naala theru vilakku eriyala')
    expect(r.text).toContain('Chennai Corporation-க்கு அனுப்பட்டுமா?')
    expect(r.text).toContain('வேளச்சேரி')
  })

  it.each([
    ['வேளச்சேரியில் இரண்டு நாட்களாக தெரு விளக்கு எரியவில்லை.', 'Chennai Corporation', 'வேளச்சேரி-ல் 2 நாளாக'],
    ['அடையாறில் மூன்று நாட்களாக தண்ணீர் வரவில்லை, முழு தெருவிலும்.', 'Chennai Metrowater', 'அடையாறு-ல் 3 நாளாக முழு தெருவிலும்'],
    ['அண்ணா நகர்ல நேத்துலேர்ந்து கரண்ட் இல்ல, எங்க வீட்ல மட்டும்.', 'TNPDCL', 'அண்ணா நகர்-ல் நேற்றிலிருந்து உங்கள் வீட்டில் மட்டும்'],
  ])('demo line in one message: %s', async (line, dept, part) => {
    const t = await boot()
    await t.onboard('தமிழ்', 'தமிழ்நாடு (சென்னை)')
    const r = (await t.say(line)).text
    expect(r).toMatch(/^👌 ஒரே மெசேஜில் எல்லாம் புரிந்தது!/)
    expect(r).toContain(part)
    expect(r).toContain(`${dept}-க்கு அனுப்பட்டுமா?`)
  })

  it('a Tamil yes is understood when typed', async () => {
    const t = await boot()
    await t.onboard('தமிழ்', 'தமிழ்நாடு (சென்னை)')
    await t.say('Adyar la 3 naala thanni varala, muzhu theru')
    expect((await t.say('ஆமா')).text).toContain('DigiLocker')
  })

  it('Tamil Nadu: who does what, with helplines', async () => {
    const t = await boot()
    await t.onboard('English', 'Tamil Nadu (Chennai)')
    const depts = (await t.say('🏛️ Who does what?')).text
    expect(depts).toContain('🏛️ Who does what in Chennai:')
    expect(depts).toContain('💧 Chennai Metrowater: water supply, pipelines and sewage.')
    expect(depts).toContain('⚡ TNPDCL: electricity, power cuts, transformers and meters.\n   ☎️ Minnagam 94987 94987')
    expect(depts).toContain('🏙️ Chennai Corporation: roads, garbage, streetlights and storm-water drains.\n   ☎️ 1913')
  })

  it('a Tanglish emergency gets 112 in Tamil', async () => {
    const t = await boot()
    await t.onboard('தமிழ்', 'தமிழ்நாடு (சென்னை)')
    expect((await t.say('Road-la current kambi vizhundhirukku')).text).toBe('இது ஆபத்தானது. உடனே 112-க்கு அழையுங்கள்.')
  })

  it('a Tamil emergency gets 112 in Tamil', async () => {
    const t = await boot()
    await t.onboard('தமிழ்', 'தமிழ்நாடு (சென்னை)')
    expect((await t.say('ரோட்டுல மின்சாரம் கம்பி விழுந்திருக்கு')).text).toBe('இது ஆபத்தானது. உடனே 112-க்கு அழையுங்கள்.')
  })
})

describe('Telegram: Kannada and Hindi', () => {
  it('Kannada in Bengaluru', async () => {
    const t = await boot()
    await t.onboard('ಕನ್ನಡ', 'ಕರ್ನಾಟಕ (ಬೆಂಗಳೂರು)')
    const r = await t.say('ಮಲ್ಲೇಶ್ವರಂ ನಲ್ಲಿ 3 ದಿನದಿಂದ ನೀರು ಬರ್ತಿಲ್ಲ, ಪೂರ್ತಿ ಬೀದಿ')
    expect(r.text).toContain('ನಾನು ಬರೆದದ್ದು: ಮಲ್ಲೇಶ್ವರಂ ನಲ್ಲಿ 3 ದಿನದಿಂದ ಪೂರ್ತಿ ಬೀದಿಯಲ್ಲಿ ನೀರು ಇಲ್ಲ. BWSSB ಗೆ ಕಳುಹಿಸಲೇ?')
  })

  it('Hindi in Bengaluru', async () => {
    const t = await boot()
    await t.onboard('हिन्दी', 'कर्नाटक (बेंगलुरु)')
    const r = await t.say('हमारी गली में 3 दिन से बिजली नहीं है, जयनगर')
    expect(r.text).toBe('⚡ समझ गया: बिजली की समस्या।\n\nसिर्फ़ आपका घर या पूरी गली?')
    expect((await t.say('🏘️ पूरी गली')).text).toBe('मैंने लिखा: जयनगर में 3 दिन से पूरी गली में बिजली नहीं। BESCOM को भेजूँ? हाँ या नहीं लिखिए।')
  })
})

describe('Telegram: Wispr Flow help', () => {
  it('explains iPhone keyboard and Android floating button, in the chosen language', async () => {
    const t = await boot()
    await t.onboard('English', 'Karnataka (Bengaluru)')
    const help = (await t.say('🎙️ How to use Wispr Flow')).text
    expect(help).toContain('iPhone: tap the mic on the Flow keyboard')
    expect(help).toContain("Android: tap Flow's floating button")
    expect(help).toContain('choose "Hinglish"')
  })

  it('an unclear message gets a Wispr Flow tip', async () => {
    const t = await boot()
    await t.onboard('Hinglish', 'Karnataka (Bengaluru)')
    expect((await t.say('kuch to gadbad hai')).text).toContain('💡 Tip: Wispr Flow se bolkar bataiye')
  })
})

describe('Telegram: location button', () => {
  it('a shared location answers the location question', async () => {
    const t = await boot()
    await t.onboard('Hinglish', 'Karnataka (Bengaluru)')
    await t.say('Kachra 3 din se pada hai')
    expect(await t.post({ location: { latitude: 12.9716, longitude: 77.5946 } })).toBe(200)
    expect(t.sent.at(-1)?.text).toBe('Sirf aapka ghar ya poori gali?')
    await t.say('🏘️ Poori gali')
    await t.say('✅ Haan, bhejo')
    const id = (await t.say('Abhi nahi')).text.match(FILED_ID)![0]
    expect(t.store.getComplaint(id)).toMatchObject({ lat: 12.9716, lng: 77.5946 })
  })

  it('the button is in the chosen language and shares the location', async () => {
    const t = await boot()
    await t.onboard('தமிழ்', 'தமிழ்நாடு (சென்னை)')
    const ask = await t.say('குப்பை 3 நாளா அள்ளல')
    expect(ask.markup).toEqual({
      keyboard: [[{ text: '📍 இருப்பிடத்தை அனுப்பு', request_location: true }]],
      one_time_keyboard: true,
      resize_keyboard: true,
    })
  })
})

describe('Telegram: voice note', () => {
  it('gets the voice-note reply and is never downloaded', async () => {
    const calls: string[] = []
    const fakeFetch = (async (url: string | URL | Request) => {
      calls.push(String(url))
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }) as typeof fetch
    const store = openStore(':memory:')
    const real = telegramClient('123456:FAKE-TOKEN', fakeFetch)
    const server = await new Promise<Server>((resolve) => {
      const s = createApp(config(), store, { info() {}, warn() {}, error() {} }, () => NOW, real).listen(0, () => resolve(s))
    })
    servers.push(server)
    const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/telegram`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': SECRET },
      body: JSON.stringify({
        update_id: 1,
        message: { message_id: 1, date: NOW / 1000, chat: { id: CHAT }, voice: { file_id: 'AwACAgIAAxkB', duration: 4, mime_type: 'audio/ogg' } },
      }),
    })
    expect(res.status).toBe(200)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatch(/\/sendMessage$/)
    expect(calls.some((u) => /getFile|file\/bot/.test(u))).toBe(false)
  })

  it('replies in the chosen language', async () => {
    const t = await boot()
    await t.onboard('Hinglish', 'Karnataka (Bengaluru)')
    expect(await t.post({ voice: { file_id: 'x', duration: 3 } })).toBe(200)
    expect(t.sent.at(-1)?.text).toBe('Voice note mila. Abhi ke liye text me likhiye, ya Wispr Flow se bolkar likhiye.')
  })
})

describe('Telegram: webhook secret', () => {
  it('a wrong or missing secret returns 403 and nothing is sent', async () => {
    const t = await boot()
    expect(await t.post({ text: '/start' }, { secret: 'wrong' })).toBe(403)
    expect(await t.post({ text: '/start' }, { secret: null })).toBe(403)
    expect(t.sent).toHaveLength(0)
  })

  it('with no TELEGRAM_WEBHOOK_SECRET configured, everything is rejected', async () => {
    const t = await boot({ telegramWebhookSecret: null })
    expect(await t.post({ text: '/start' })).toBe(403)
    expect(t.logs.some((l) => l.level === 'error' && l.line.includes('TELEGRAM_WEBHOOK_SECRET is not set'))).toBe(true)
  })
})

describe('Telegram: duplicates and old updates', () => {
  it('a duplicate update_id is ignored', async () => {
    const t = await boot()
    expect(await t.post({ text: '/start' }, { updateId: 555 })).toBe(200)
    expect(await t.post({ text: '/start' }, { updateId: 555 })).toBe(200)
    expect(t.sent).toHaveLength(1)
  })

  it('an update older than 2 minutes is ignored', async () => {
    const t = await boot()
    expect(await t.post({ text: '/start' }, { date: Math.floor(NOW / 1000) - 121 })).toBe(200)
    expect(t.sent).toHaveLength(0)
    expect(await t.post({ text: '/start' }, { date: Math.floor(NOW / 1000) - 119 })).toBe(200)
    expect(t.sent).toHaveLength(1)
  })
})

describe('Telegram: failures and privacy', () => {
  it('a failed reply still answers Telegram 200 and logs the chat id masked', async () => {
    const t = await boot({}, { failSend: true })
    expect(await t.post({ text: '/start' })).toBe(200)
    const failure = t.logs.find((l) => l.level === 'error' && l.line.includes('Telegram reply failed'))
    expect(failure?.line).toContain('…4321')
    expect(t.logs.map((l) => l.line).join('\n')).not.toContain(String(CHAT))
  })

  it('the client never puts the token in an error', async () => {
    const token = '123456789:AAFakeTokenForTestsOnly_abcdefghijklmn'
    const failing = (async () => {
      throw new Error(`connect ECONNREFUSED https://api.telegram.org/bot${token}/sendMessage`)
    }) as typeof fetch
    await expect(telegramClient(token, failing).sendMessage(1, 'hi')).rejects.toThrow(/<token>/)
    await expect(telegramClient(token, failing).sendMessage(1, 'hi')).rejects.not.toThrow(token)
    const refused = (async () => new Response(JSON.stringify({ ok: false, description: 'Bad Request: chat not found' }), { status: 400 })) as typeof fetch
    await expect(telegramClient(token, refused).sendMessage(1, 'hi')).rejects.toThrow('sendMessage failed: HTTP 400 Bad Request: chat not found')
  })

  it('the client sends chat_id, text and the keyboard as JSON', async () => {
    let body: unknown
    const capture = (async (_url: string | URL | Request, init?: RequestInit) => {
      body = JSON.parse(String(init?.body))
      return new Response('{"ok":true}', { status: 200 })
    }) as typeof fetch
    await telegramClient('t', capture).sendMessage(42, 'Kaunsa area?', LOCATION_KEYBOARD)
    expect(body).toEqual({ chat_id: 42, text: 'Kaunsa area?', reply_markup: LOCATION_KEYBOARD })
    await telegramClient('t', capture).sendMessage(42, 'ok', REMOVE_KEYBOARD)
    expect(body).toEqual({ chat_id: 42, text: 'ok', reply_markup: { remove_keyboard: true } })
  })

  it('getMe returns the username and never leaks the token', async () => {
    const token = '123456789:AAFakeTokenForTestsOnly_abcdefghijklmn'
    const ok = (async () => new Response(JSON.stringify({ ok: true, result: { username: 'BolBharat_Bot' } }))) as typeof fetch
    await expect(telegramGetMe(token, ok)).resolves.toBe('BolBharat_Bot')
    const bad = (async () => {
      throw new Error(`getaddrinfo ENOTFOUND https://api.telegram.org/bot${token}/getMe`)
    }) as typeof fetch
    await expect(telegramGetMe(token, bad)).rejects.not.toThrow(token)
  })
})

describe('one engine, separate channels', () => {
  it('state is kept per channel + user, and Telegram does not spend the WhatsApp budget', async () => {
    const store = openStore(':memory:')
    const t = await boot({}, { store })
    await t.onboard('Hinglish', 'Tamil Nadu (Chennai)')
    await t.say('Paani nahi aa raha hai')
    // The same digits on WhatsApp are a different user with their own (plain) flow.
    const wa = handleInbound(store, 80, `whatsapp:+${CHAT}`, 'SM1', { text: 'Jayanagar me 2 din se kachra pada hai, poori gali' }, NOW)
    expect(wa.kind === 'reply' && wa.reply).toBe('Maine likha: Jayanagar me 2 din se poori gali me kachra pada hai. BBMP ko bhejun? Haan ya nahi likhiye.')
    expect(store.getSession(`telegram:${CHAT}`)?.step).toBe('location')
    expect(store.outgoingSent()).toBe(1)
    expect(store.counter('sent:telegram')).toBe(4)
  })

  it('routing per state', () => {
    expect(routeIn('KA', 'water')).toBe('BWSSB')
    expect(routeIn('KA', 'streetlight')).toBe('BESCOM')
    expect(routeIn('TN', 'water')).toBe('CMWSSB')
    expect(routeIn('TN', 'power')).toBe('TNPDCL')
    expect(routeIn('TN', 'streetlight')).toBe('GCC')
    expect(routeIn('TN', 'garbage')).toBe('GCC')
    expect(routeIn('OTHER', 'road')).toBe('CPGRAMS')
    expect(routeIn('KA', 'water', 'BBMP')).toBe('BBMP')
    expect(routeIn('TN', 'water', 'BBMP')).toBe('CMWSSB')
  })
})
