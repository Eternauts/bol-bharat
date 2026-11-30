import { setDefaultResultOrder } from 'node:dns'
import { join } from 'node:path'
import { consoleLogger as log, createApp, loadConfig } from './server'
import { openStore } from './store'
import { telegramClient, telegramGetMe } from './telegram'

// Cloud Run has no IPv6 egress; don't spend the first call trying it.
setDefaultResultOrder('ipv4first')

const config = loadConfig()
const store = openStore(join(config.dataDir, 'bol-bharat.db'))
const telegram = config.telegramBotToken ? telegramClient(config.telegramBotToken) : null
const app = createApp(config, store, log, Date.now, telegram)

const server = app.listen(config.port, () => {
  // Only whether each setting is present; never the values.
  log.info('Bol Bharat WhatsApp bot listening', {
    port: config.port,
    dataDir: config.dataDir,
    signatureCheck: config.validateSignature ? 'on' : 'off',
    accountSidSet: Boolean(config.accountSid),
    authTokenSet: Boolean(config.authToken),
    whatsappFromSet: Boolean(config.whatsappFrom),
    telegramTokenSet: Boolean(config.telegramBotToken),
    telegramSecretSet: Boolean(config.telegramWebhookSecret),
    outgoing: { sent: store.outgoingSent(), cap: config.maxOutgoing },
  })
  if (!config.validateSignature) log.warn('NODE_ENV=test: Twilio signature check is OFF.')
  else if (!config.authToken) log.error('TWILIO_AUTH_TOKEN is not set: /whatsapp will refuse requests.')
  else if (!config.publicUrl) log.warn('PUBLIC_URL is not set: signatures are checked against the request URL.')
  if (config.telegramBotToken) {
    telegramGetMe(config.telegramBotToken)
      .then((username) => log.info('Telegram bot ready', { username: `@${username}` }))
      .catch((err) => log.warn('Telegram getMe failed', { error: err instanceof Error ? err.message : String(err) }))
  }
})

function shutdown(signal: string) {
  log.info(`${signal} received, shutting down`)
  server.close(() => {
    store.close()
    process.exit(0)
  })
  setTimeout(() => process.exit(0), 5000).unref()
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
