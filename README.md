# Bol Bharat: Speak Your Complaint, We'll Get It Fixed

File a Bengaluru civic complaint in under 90 seconds by voice, in Hindi, Hinglish, Kannada or English, without knowing which office, ward or category it belongs to, then track it.

<p align="center">
  <a href="public/bol_bharat_intro.mp4">
    <img src="docs/bol_bharat_intro.gif" width="720" alt="10-second intro: Day 4 with no water in Whitefield. She speaks in Hinglish, Wispr Flow turns it into a clean complaint, and Bol Bharat sends it to BWSSB with reference number BB-2026-4712.">
  </a>
  <br>
  <sub>10-second intro. <a href="public/bol_bharat_intro.mp4">Open the MP4</a>.</sub>
</p>

**Live demo:** <https://bol-bharat-899504874864.asia-south1.run.app>

## Quick start

```bash
docker compose up
```

Open <http://localhost:8080>. That's it: no keys, no `.env`, no backend.

Without Docker:

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (Vitest)
npm run build      # production build in dist/
```

## Using it with Wispr Flow

Wispr Flow turns messy Hindi, Hinglish or English speech into clean text in any text field, so the main input is a plain text box.

1. Open the app and tap the box labelled **Wispr Flow se yahan boliye / Dictate here with Wispr Flow**.
2. Start Flow and speak, for example: *"Mere area me 4 din se paani nahi aa raha, Whitefield 5th Cross"*.
3. When Flow drops the text in, the app sends it automatically after 2 seconds (a countdown shows on the Send button; keep typing to cancel). Nobody has to type or even tap Send.
4. Answer follow-up questions the same way, or tap the big picture buttons.

The big **mic** button is the fallback. It uses the browser's Web Speech API (`kn-IN` when Kannada is selected, `hi-IN` otherwise). If the browser has no speech recognition, the mic is hidden and a note points to Flow or the picture buttons.

Everything the app says is spoken aloud (speechSynthesis) and shown in large text, in the language you last spoke, with English underneath. Every screen has a replay button.

## Demo walkthrough

These all work on the [live link](https://bol-bharat-899504874864.asia-south1.run.app) or on `localhost:8080`. Chrome on Android or desktop is best.

**1. File a complaint (Anita, Hinglish).** Dictate or type *"Mere area me 4 din se paani nahi aa raha, Whitefield 5th Cross"*. One sentence is enough: the app reads back *"Maine likha: Whitefield 5th Cross, poori gali me 4 din se paani nahi. BWSSB ko bhejun?"*. Tap **Haan, bhejo** or say *haan / houdu / yes*. You get a green tick, an ID like `BB-2026-4517` read out digit by digit twice, and the formal English complaint (Subject, Location, Issue, Since, Request).

**2. Buttons only (Kamala).** Tap the **Water** picture, then answer with the big buttons: area, *3 din*, *Poori gali*, *Haan, bhejo*. No typing.

**3. Misheard area.** Say *"Vaitfeeld me streetlight band hai"*: it resolves to Whitefield and routes to BESCOM. Say *"Benur"* when asked for the area: two places sound alike, so the app asks *"Pehla Hennur, doosra Begur. Pehla ya doosra?"*. Say *"pata nahi"* instead and it offers a mock GPS pin: *"Kya yeh jagah hai?"*.

**4. Wrong read-back.** Tap **Nahi, badlo**. The app asks *"Kya galat hai? Jagah, problem, ya din?"*, changes only that field and reads back again. Saying *"Nahi, 5 din se"* fixes the days in one go. Saying *"Yeh BBMP ka hai"* re-routes.

**5. Unclear problem.** Say just *"haan ji woh"*. The app does not guess: it asks *"Paani ki problem ya light ki?"* and then shows six pictures (tap, bulb, bin, road, drain, plug).

**6. Emergency.** Say *"wire gira hai current aa raha"*. The flow stops, a large red **Call 112** button appears (`tel:112`) and the app says *"Yeh khatarnaak hai. Abhi 112 par call kariye."*. You can still file the complaint afterwards.

**7. Track.** Home shows a card such as *"Water, Malleshwaram, In progress"*. Say or type *"Meri complaint ka kya hua?"* and the app answers *"BWSSB kaam kar raha hai."* with a Filed, Assigned, In progress, Fixed timeline.

**8. Admin escalation.** Open **Admin** (`#/admin`) for the office list (department, location, status). Press **Advance time 4 days**, then go back to **My complaints**: anything not fixed is now *Escalated* and the app says *"3 din ho gaye, maine upar bhej diya."*.

More to try:

- **Duplicate:** file garbage in Koramangala (a sample complaint already exists): *"Yeh shikayat pehle se hai, aapka naam jod diya."*
- **Offline:** in Admin, turn on **Simulate offline**, file a complaint (*"Internet nahi hai, baad me bhej dunga."*), then turn it off. It is sent automatically and you get the ID.
- **Noisy street (Raju):** with the mic, if background noise stays above the threshold for 2 seconds the app says *"Aas paas shor hai. Phone munh ke paas rakhiye aur phir boliye."* and keeps listening 5 more seconds. The threshold (default 0.08 RMS) is adjustable in Admin.
- **Help a neighbour:** say *"Meri dadi ke liye"* or tap **Kisi aur ke liye**; the app asks for their name and phone for SMS updates.

## What's mocked

| Real system | In this prototype |
| --- | --- |
| Submitting to BWSSB, BESCOM or BBMP | A mock `/api/complaints` module backed by `localStorage`. It returns an ID and status, with network-like latency. |
| Status updates | A simulated clock: Assigned after 1 minute, In progress after 3 minutes, Escalated after 3 days without a fix. |
| SMS to a neighbour or relative | Shown on screen only; nothing is sent. |
| GPS | A fixed mock location (Rajajinagar, 2nd Block) with a drawn map pin. No map tiles, no location permission. |
| Language understanding | Rule-based: multilingual keywords, phonetic fuzzy matching against 53 Bengaluru areas, duration and scope patterns. |

Three sample complaints are seeded on first load. **Admin → Reset demo data** restores them.

## Languages supported today

| Language | Via Wispr Flow (text box) | Via the fallback mic |
| --- | --- | --- |
| Hindi | Yes | Yes (`hi-IN`) |
| Hinglish | Yes | Yes (`hi-IN`) |
| English | Yes | Yes (`hi-IN` understands Indian English) |
| Kannada | Roman-script Kannada typed or dictated is understood | Yes (`kn-IN`, Kannada script) |

The extractor reads Roman script, Devanagari and Kannada script, and common Telugu and Bengali words heard in code-mixed speech (for example *neellu*, *jol*). Replies come back in the language the user last spoke; the app never asks anyone to switch language.

## No keys required

Nothing in the app needs an API key, account or server. There are no secrets in this repository.

Optional: setting `VITE_LLM_ENDPOINT` at build time points the first problem statement at your own LLM proxy (which must return the strict JSON shape in `src/lib/llm.ts`). The rule-based extractor still fills gaps and takes over on any error. It is unset in the default build and the demo does not use it.

## How it's built

React 19, TypeScript and Tailwind CSS 4 on Vite. Frontend only: a static build served by nginx.

```
src/
  data/areas.ts       53 Bengaluru areas with aliases and Kannada/Devanagari names
  data/keywords.ts    multilingual issue, scope, duration, yes/no and danger words
  data/routing.ts     issue_type -> BWSSB / BESCOM / BBMP
  data/phrases.ts     everything the app says (Hindi, Kannada, English; under 20 words)
  lib/extract.ts      rule-based extraction (default)
  lib/fuzzy.ts        Levenshtein + phonetic normalisation + area matching
  lib/translit.ts     Devanagari / Kannada script to Latin for matching
  lib/flow.ts         the conversation as a pure state machine
  lib/llm.ts          optional LLM extraction (only with VITE_LLM_ENDPOINT)
  lib/speech.ts       Web Speech recognition wrapper
  lib/tts.ts          speechSynthesis with voice fallback
  lib/noise.ts        Web Audio AnalyserNode noise meter
  lib/store.ts        localStorage store, mock API, outbox, seed data
  screens/            Home, Listening, Confirm, Success, Track, Admin
  App.tsx             hash routing: #/, #/track, #/admin
```

Accessibility: minimum 20px text, buttons at least 64px tall, 7:1 contrast, an `aria-label` on every button, and a layout built for 390px-wide phones.

## Deploying

The image serves on `$PORT` (default 8080), so it runs as-is on Google Cloud Run:

```bash
gcloud builds submit --tag REGION-docker.pkg.dev/PROJECT/bol-bharat/bol-bharat:v1
gcloud run deploy bol-bharat --image REGION-docker.pkg.dev/PROJECT/bol-bharat/bol-bharat:v1 \
  --region REGION --allow-unauthenticated --port 8080
```

The mic needs a secure context, so use the `https://` Cloud Run URL (or `localhost`).

## WhatsApp channel (optional)

The same complaints can be filed by chatting on WhatsApp, through the Twilio WhatsApp Sandbox. It is a separate service in [`whatsapp-bot/`](whatsapp-bot/). The web app above is untouched and still needs no keys; **only the WhatsApp bot needs Twilio keys**.

**What it does.** Write the problem the way you would tell a neighbour, in Hinglish, Hindi or English (Kannada is understood and answered in English). The bot uses the web app's extractor (copied into `whatsapp-bot/src/shared/`) and asks only for what is missing, one question per message: the area and street (or a WhatsApp location pin), how many days, and house or whole street. It reads the complaint back (*"Maine likha: Whitefield 5th Cross me 4 din se poori gali me paani nahi. BWSSB ko bhejun? Haan ya nahi likhiye."*), and on *haan* it files it with a number like `BB-2026-4517`. Send *status* to check on it later. A landmark such as *"Ram Mandir ke paas"* is kept in the address but never mistaken for an area. Danger words (fire, aag, current laga, wire gira, gas, accident) get *"Yeh khatarnaak hai. Abhi 112 par call kariye."* and end the chat. Voice notes are not transcribed yet: the bot asks for text or Wispr Flow dictation.

**Join the sandbox.** From your phone, send `join <sandbox code>` to the sandbox number **+1 415 523 8886**. The code is in Twilio Console > Messaging > Try it out > Send a WhatsApp message. Then send *hi*.

**Message cap.** The trial account has about 100 free messages, so the bot sends exactly one reply per incoming message, never messages anyone first, and stops replying after **80** replies in total (a warning is logged). The count is kept with the bot's state. The Twilio trial balance is the real hard limit; the in-app cap is a safety net.

**State resets on redeploy.** On Cloud Run the bot keeps its state, complaints and message count in SQLite under `/tmp/data` on a single always-on instance (`--min-instances 1 --max-instances 1`). A redeploy, or Cloud Run replacing the instance, starts it empty, including the message count.

**Run it locally.**

```bash
cp whatsapp-bot/.env.example whatsapp-bot/.env   # fill in TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN
docker compose --profile whatsapp up              # web app on :8080, bot on :3001
cd whatsapp-bot && npm install && npm test        # tests (Node 22)
```

Plain `docker compose up` still starts only the web app. Twilio can only reach a public HTTPS URL, so to chat with a local bot you need a tunnel; otherwise use the Cloud Run deployment.

**Deploy to Cloud Run.** The two Twilio values live in Secret Manager as `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN`.

```bash
gcloud builds submit whatsapp-bot --tag REGION-docker.pkg.dev/PROJECT/bol-bharat/bol-bharat-whatsapp:v1
gcloud run deploy bol-bharat-whatsapp --image REGION-docker.pkg.dev/PROJECT/bol-bharat/bol-bharat-whatsapp:v1 \
  --region REGION --allow-unauthenticated --memory 256Mi --min-instances 1 --max-instances 1 \
  --set-secrets TWILIO_ACCOUNT_SID=TWILIO_ACCOUNT_SID:latest,TWILIO_AUTH_TOKEN=TWILIO_AUTH_TOKEN:latest \
  --set-env-vars DATA_DIR=/tmp/data
gcloud run services update bol-bharat-whatsapp --region REGION \
  --update-env-vars PUBLIC_URL=https://<service-url>/whatsapp
```

The service is public so Twilio can reach it; every request must carry a valid Twilio signature for `PUBLIC_URL`, or it gets a 403. Health check: `GET /health` (Cloud Run reserves `/healthz`; that path works locally). Then set Twilio Console > Messaging > Try it out > Send a WhatsApp message > Sandbox settings > *When a message comes in* to `https://<service-url>/whatsapp`, method POST.

When the demo is over, stop the always-on instance:

```bash
gcloud run services update bol-bharat-whatsapp --region REGION --min-instances 0
```

## Telegram channel

The same engine serves WhatsApp and Telegram. `whatsapp-bot/` has one conversation (`src/flow.ts`), and two thin adapters turn each platform's message into the same channel-neutral message: `POST /whatsapp` for Twilio and `POST /telegram` for the Telegram Bot API. Both give the same questions, read-back, `BB-2026-XXXX` numbers and `status` replies. State is kept separately per channel and user.

**Why the demo uses Telegram.** Messaging real people on WhatsApp needs a WhatsApp sender approved by Meta, which takes business verification and time. The Twilio sandbox works, but only for phones that first send a `join` code. A Telegram bot works for anyone straight away, so the demo uses Telegram, and the WhatsApp path stays ready for when a sender is approved.

**Try it.** Open [@BolBharat_Bot](https://t.me/BolBharat_Bot) in Telegram and tap **Start**. Describe the problem as you would to a neighbour. When the bot asks for the place, either type it or tap **📍 Location bhejiye** to share your location. Voice notes get a polite request to type instead (they are not downloaded), and `/start` begins again.

**How it is wired.**

- Telegram calls `POST /telegram` with the webhook secret in `X-Telegram-Bot-Api-Secret-Token`. Anything without the right secret gets a 403.
- The bot replies with one `sendMessage` call per update, then answers Telegram with 200, even if the reply failed (failures are logged with the chat id masked).
- Updates older than 2 minutes and repeated `update_id`s are ignored.
- Telegram messages are free, so they do not count against the 80-reply WhatsApp cap.
- State resets on redeploy, as for WhatsApp.

**Set it up.** Create a bot with [@BotFather](https://t.me/BotFather) and pick any random webhook secret. Then:

```bash
# Store both in Secret Manager (values read from whatsapp-bot/.env, never typed on the command line)
printf %s "$TELEGRAM_BOT_TOKEN"      | gcloud secrets create TELEGRAM_BOT_TOKEN --data-file=-
printf %s "$TELEGRAM_WEBHOOK_SECRET" | gcloud secrets create TELEGRAM_WEBHOOK_SECRET --data-file=-

gcloud run deploy bol-bharat-whatsapp --image REGION-docker.pkg.dev/PROJECT/bol-bharat/bol-bharat-whatsapp:TAG \
  --region REGION --min-instances 1 --max-instances 1 \
  --update-secrets TELEGRAM_BOT_TOKEN=TELEGRAM_BOT_TOKEN:latest,TELEGRAM_WEBHOOK_SECRET=TELEGRAM_WEBHOOK_SECRET:latest

# Point Telegram at the service (only "message" updates)
curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
  -d url=https://<service-url>/telegram -d secret_token="$TELEGRAM_WEBHOOK_SECRET" \
  --data-urlencode 'allowed_updates=["message"]'
curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/getWebhookInfo"
```

Locally, put `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` in `whatsapp-bot/.env`; `docker compose --profile whatsapp up` picks them up.
