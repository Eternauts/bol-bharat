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
