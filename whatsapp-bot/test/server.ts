import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import twilio from 'twilio'
import { afterEach, describe, expect, it } from 'vitest'
import { createApp, loadConfig, maskPhone, type Config, type Logger } from '../src/server'
import { openStore, type Store } from '../src/store'

// Test values only. Real credentials come from the environment and are never used here.
const TOKEN = 'test-auth-token-not-real'
const ACCOUNT = 'ACtest00000000000000000000000000'
const SANDBOX = 'whatsapp:+14155238886'
const PHONE = 'whatsapp:+919812345678'
const PUBLIC_URL = 'https://bol-bharat-whatsapp.example.run.app/whatsapp'

const baseConfig = (over: Partial<Config> = {}): Config => ({
  port: 0,
  dataDir: ':memory:',
  accountSid: ACCOUNT,
  authToken: TOKEN,
  whatsappFrom: null,
  publicUrl: PUBLIC_URL,
  validateSignature: true,
  maxOutgoing: 80,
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

async function boot(over: Partial<Config> = {}, store: Store = openStore(':memory:')) {
  const config = baseConfig(over)
  const logs: { level: string; line: string }[] = []
  const rec = (level: string) => (message: string, fields?: Record<string, unknown>) =>
    logs.push({ level, line: JSON.stringify({ message, ...fields }) })
  const log: Logger = { info: rec('info'), warn: rec('warn'), error: rec('error') }
  const server = await new Promise<Server>((resolve) => {
    const s = createApp(config, store, log).listen(0, () => resolve(s))
  })
  servers.push(server)
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  let n = 0

  async function post(params: Record<string, string> = {}, sign: 'good' | 'bad' | 'none' = 'good', signedUrl?: string) {
    const body: Record<string, string> = {
      MessageSid: `SM${String(++n).padStart(32, '0')}`,
      AccountSid: ACCOUNT,
      From: PHONE,
      To: SANDBOX,
      Body: 'Mere area me 4 din se paani nahi aa raha, Whitefield 5th Cross',
      NumMedia: '0',
      ...params,
    }
    const headers: Record<string, string> = { 'content-type': 'application/x-www-form-urlencoded' }
    // Twilio signs the URL configured in its console, which is PUBLIC_URL.
    const url = signedUrl ?? config.publicUrl ?? `${base}/whatsapp`
    if (sign === 'good') headers['x-twilio-signature'] = twilio.getExpectedTwilioSignature(TOKEN, url, body)
    if (sign === 'bad') headers['x-twilio-signature'] = twilio.getExpectedTwilioSignature('wrong-token', url, body)
    const res = await fetch(`${base}/whatsapp`, { method: 'POST', headers, body: new URLSearchParams(body) })
    return { status: res.status, type: res.headers.get('content-type') ?? '', text: await res.text() }
  }

  return { base, store, logs, post }
}

const EMPTY = '<?xml version="1.0" encoding="UTF-8"?><Response/>'
const messages = (xml: string) => xml.match(/<Message>/g)?.length ?? 0

describe('GET /healthz', () => {
  it('returns 200 with the budget', async () => {
    const { base } = await boot()
    for (const path of ['/healthz', '/health']) {
      const res = await fetch(`${base}${path}`)
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ ok: true, outgoing: { sent: 0, cap: 80 } })
    }
  })
})

describe('POST /whatsapp', () => {
  it('a signed message gets one TwiML message and spends one', async () => {
    const { post, store } = await boot()
    const r = await post()
    expect(r.status).toBe(200)
    expect(r.type).toMatch(/text\/xml/)
    expect(messages(r.text)).toBe(1)
    expect(r.text).toContain('Maine likha: Whitefield 5th Cross me 4 din se poori gali me paani nahi. BWSSB ko bhejun?')
    expect(store.outgoingSent()).toBe(1)
  })

  it('an invalid signature returns 403, with no reply and nothing spent', async () => {
    const { post, store } = await boot()
    expect((await post({}, 'bad')).status).toBe(403)
    expect((await post({}, 'none')).status).toBe(403)
    expect(store.outgoingSent()).toBe(0)
  })

  it('signatures are checked against PUBLIC_URL', async () => {
    const { post } = await boot()
    expect((await post({}, 'good', PUBLIC_URL)).status).toBe(200)
    expect((await post({}, 'good', 'https://someone-else.example/whatsapp')).status).toBe(403)
  })

  it('no auth token: every request is rejected', async () => {
    const { post, logs } = await boot({ authToken: null })
    expect((await post()).status).toBe(403)
    expect(logs.some((l) => l.level === 'error' && l.line.includes('TWILIO_AUTH_TOKEN is not set'))).toBe(true)
  })

  it('NODE_ENV=test skips signature checks', async () => {
    expect(loadConfig({ NODE_ENV: 'test' }).validateSignature).toBe(false)
    expect(loadConfig({ NODE_ENV: 'production' }).validateSignature).toBe(true)
    expect(loadConfig({}).validateSignature).toBe(true)
    const { post } = await boot({ validateSignature: false })
    expect((await post({}, 'none')).status).toBe(200)
  })

  it('TWILIO_WHATSAPP_FROM, when set, must match To; otherwise empty TwiML', async () => {
    const { post, store } = await boot({ whatsappFrom: SANDBOX })
    expect(messages((await post({ To: 'whatsapp:+17372212163' })).text)).toBe(0)
    expect(store.outgoingSent()).toBe(0)
    expect(messages((await post({ To: SANDBOX })).text)).toBe(1)
  })

  it('a Twilio retry of the same message gets no second reply', async () => {
    const { post, store } = await boot()
    expect(messages((await post({ MessageSid: 'SMsame' })).text)).toBe(1)
    expect((await post({ MessageSid: 'SMsame' })).text).toBe(EMPTY)
    expect(store.outgoingSent()).toBe(1)
  })

  it('reads a location pin and a voice note from the Twilio fields', async () => {
    const { post } = await boot()
    expect((await post({ Body: 'Kachra 3 din se pada hai' })).text).toContain('Kaunsa area aur gali?')
    expect((await post({ Body: '', Latitude: '12.9716', Longitude: '77.5946' })).text).toContain(
      'Sirf aapka ghar ya poori gali?',
    )
    const voice = await post({ Body: '', NumMedia: '1', MediaContentType0: 'audio/ogg', MediaUrl0: 'https://api.twilio.com/media/x' })
    expect(voice.text).toContain('Voice note mila.')
  })
})

describe('the 80-message cap', () => {
  it('replies 80 times, then stops replying and logs a warning', async () => {
    const { post, store, logs } = await boot()
    for (let i = 0; i < 80; i++) expect(messages((await post({ Body: 'status' })).text)).toBe(1)
    const after = await post({ Body: 'status' })
    expect(after.status).toBe(200)
    expect(after.text).toBe(EMPTY)
    expect(store.outgoingSent()).toBe(80)
    expect(logs.some((l) => l.level === 'warn' && l.line.includes('Outgoing message cap reached (80/80)'))).toBe(true)
  })

  it('MAX_OUTGOING can lower the cap but never raise it past 80', () => {
    expect(loadConfig({ MAX_OUTGOING: '500' }).maxOutgoing).toBe(80)
    expect(loadConfig({ MAX_OUTGOING: '20' }).maxOutgoing).toBe(20)
    expect(loadConfig({}).maxOutgoing).toBe(80)
  })
})

describe('robustness and privacy', () => {
  it('a crash still gets exactly one (error) reply', async () => {
    const store = openStore(':memory:')
    const broken: Store = {
      ...store,
      getSession: () => {
        throw new Error('disk on fire')
      },
    }
    const { post } = await boot({}, broken)
    expect((await post({ MessageSid: 'SMcrash' })).text).toContain('Maaf kijiye, kuch gadbad ho gayi.')
    expect((await post({ MessageSid: 'SMcrash' })).text).toBe(EMPTY)
    expect(store.outgoingSent()).toBe(1)
  })

  it('logs show only the last 4 digits, never the token, account or message', async () => {
    const { post, logs } = await boot({ maxOutgoing: 1 })
    await post()
    await post({ Body: 'Jayanagar' })
    await post({}, 'bad')
    const all = logs.map((l) => l.line).join('\n')
    expect(all).not.toContain(TOKEN)
    expect(all).not.toContain(ACCOUNT)
    expect(all).not.toContain('9812345678')
    expect(all).not.toContain('paani')
    expect(all).toContain('…5678')
    expect(maskPhone('whatsapp:+919812345678')).toBe('…5678')
  })
})
