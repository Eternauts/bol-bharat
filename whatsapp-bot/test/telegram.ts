import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { handleInbound, createApp, type Config, type Logger } from '../src/server'
import { openStore, type Store } from '../src/store'
import { LOCATION_KEYBOARD, REMOVE_KEYBOARD, telegramClient, type ReplyMarkup, type TelegramClient } from '../src/telegram'

// Test values only. The real token and secret live in Secret Manager.
const SECRET = 'test-webhook-secret-not-real'
const CHAT = 987654321
const NOW = Date.UTC(2026, 10, 30, 6, 0)

const GREET = 'Namaste! Main Bol Bharat hoon. Apni problem likhiye ya Wispr Flow se boliye, jaise padosi ko batate hain.'
const ASK_LOCATION_TG = 'Kaunsa area aur gali? Aap neeche button se location bhi bhej sakte hain.'
const FILED = /^Shikayat bhej di\. Aapka number: (BB-2026-\d{4})\. Status ke liye 'status' likhiye\.$/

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
  await Promise.all(servers.map((s) => new Promise((r) => s.close(r))))
  servers = []
})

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
  const say = async (text: string) => {
    expect(await post({ text })).toBe(200)
    return sent[sent.length - 1]
  }
  return { store, sent, logs, post, say, advance: (ms: number) => (now += ms) }
}

describe('Telegram: happy path', () => {
  it('/start to ticket ID, replying to the same chat', async () => {
    const t = await boot()
    expect((await t.say('/start')).text).toBe(GREET)
    const ask = await t.say('Paani nahi aa raha hai')
    expect(ask.text).toBe(ASK_LOCATION_TG)
    expect(await t.say('Whitefield 5th Cross')).toMatchObject({ text: 'Kitne din se ho raha hai?', markup: REMOVE_KEYBOARD })
    expect((await t.say('4 din se')).text).toBe('Sirf aapka ghar ya poori gali?')
    expect((await t.say('poori gali')).text).toBe(
      'Maine likha: Whitefield 5th Cross me 4 din se poori gali me paani nahi. BWSSB ko bhejun? Haan ya nahi likhiye.',
    )
    const filed = await t.say('haan')
    expect(filed.text).toMatch(FILED)
    const id = filed.text.match(FILED)![1]
    expect((await t.say('status')).text).toBe(`Shikayat ${id} (paani, Whitefield 5th Cross): Darj. BWSSB ko bhej di gayi hai.`)

    expect(t.sent.every((s) => s.chatId === CHAT)).toBe(true)
    expect(t.store.getComplaint(id)).toMatchObject({ phone: `telegram:${CHAT}`, area: 'Whitefield', department: 'BWSSB' })
  })

  it('/start with the bot name or a payload still greets', async () => {
    const t = await boot()
    expect((await t.say('/start@BolBharat_Bot')).text).toBe(GREET)
    expect((await t.say('/start campaign42')).text).toBe(GREET)
  })
})

describe('Telegram: location button', () => {
  it('the location question carries a one-time "📍 Location bhejiye" button', async () => {
    const t = await boot()
    const ask = await t.say('Kachra 3 din se pada hai')
    expect(ask.text).toBe(ASK_LOCATION_TG)
    expect(ask.markup).toEqual({
      keyboard: [[{ text: '📍 Location bhejiye', request_location: true }]],
      one_time_keyboard: true,
      resize_keyboard: true,
    })
    expect(ask.markup).toEqual(LOCATION_KEYBOARD)
  })

  it('a shared location answers it and the button goes away', async () => {
    const t = await boot()
    await t.say('Kachra 3 din se pada hai')
    expect(await t.post({ location: { latitude: 12.9716, longitude: 77.5946 } })).toBe(200)
    expect(t.sent.at(-1)).toMatchObject({ text: 'Sirf aapka ghar ya poori gali?', markup: REMOVE_KEYBOARD })
    expect((await t.say('poori gali')).text).toContain('Maine likha: aapki bheji location par 3 din se')
    const id = (await t.say('haan')).text.match(FILED)![1]
    expect(t.store.getComplaint(id)).toMatchObject({ lat: 12.9716, lng: 77.5946 })
  })

  it('other questions carry no keyboard', async () => {
    const t = await boot()
    expect((await t.say('/start')).markup).toBeUndefined()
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

  it('replies with the existing voice-note message', async () => {
    const t = await boot()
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
  })
})

describe('one engine, separate channels', () => {
  it('state is kept per channel + user, and Telegram does not spend the WhatsApp budget', async () => {
    const store = openStore(':memory:')
    const t = await boot({}, { store })
    await t.say('Paani nahi aa raha hai')
    // The same digits on WhatsApp are a different user with their own state.
    const wa = handleInbound(store, 80, `whatsapp:+${CHAT}`, 'SM1', { text: 'Jayanagar' }, NOW)
    expect(wa.kind === 'reply' && wa.reply).toBe(GREET)
    expect(store.getSession(`telegram:${CHAT}`)?.step).toBe('location')
    expect(store.outgoingSent()).toBe(1)
    expect(store.counter('sent:telegram')).toBe(1)
  })
})

describe('Telegram: start-up check', () => {
  it('getMe returns the username and never leaks the token', async () => {
    const { telegramGetMe } = await import('../src/telegram')
    const token = '123456789:AAFakeTokenForTestsOnly_abcdefghijklmn'
    const ok = (async () => new Response(JSON.stringify({ ok: true, result: { username: 'BolBharat_Bot' } }))) as typeof fetch
    await expect(telegramGetMe(token, ok)).resolves.toBe('BolBharat_Bot')
    const bad = (async () => {
      throw new Error(`getaddrinfo ENOTFOUND https://api.telegram.org/bot${token}/getMe`)
    }) as typeof fetch
    await expect(telegramGetMe(token, bad)).rejects.not.toThrow(token)
  })
})
