/**
 * Everything the bot says, in Hinglish (Roman Hindi), Hindi (Devanagari),
 * English, Kannada and Tamil. The original Hinglish lines are the spec's
 * wording, word for word. Replies never mention categories or wards; the bot
 * picks the office itself and can explain who does what.
 *
 * Kannada and Tamil were written for this prototype; have a native speaker
 * review them before real use.
 */
import { areaByName } from './shared/data/areas'
import type { IssueType, Scope, Status } from './shared/types'
import type { Channel } from './flow'
import { REGIONS, departmentInfo, type StateCode } from './regions'

export type ReplyLang = 'hinglish' | 'hi' | 'en' | 'kn' | 'ta'
export const REPLY_LANGS: ReplyLang[] = ['hi', 'hinglish', 'en', 'kn', 'ta']
type Text = Record<ReplyLang, string>

const pick = (t: Text, lang: ReplyLang) => t[lang]

const squash = (s: string) =>
  s
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([.,?!।:])/g, '$1')
    .trim()

/** How each language names itself, for the picker. */
export const LANG_NAME: Text = { hi: 'हिन्दी', hinglish: 'Hinglish', en: 'English', kn: 'ಕನ್ನಡ', ta: 'தமிழ்' }

const ISSUE_ICON: Record<IssueType, string> = {
  water: '💧',
  power: '⚡',
  streetlight: '💡',
  garbage: '🗑️',
  road: '🛣️',
  drainage: '🚰',
  other: '📝',
}

const ISSUE_NAME: Record<IssueType, Text> = {
  water: { hinglish: 'paani', hi: 'पानी', en: 'water', kn: 'ನೀರು', ta: 'தண்ணீர்' },
  power: { hinglish: 'bijli', hi: 'बिजली', en: 'power', kn: 'ಕರೆಂಟ್', ta: 'மின்சாரம்' },
  streetlight: { hinglish: 'street light', hi: 'स्ट्रीट लाइट', en: 'streetlight', kn: 'ಬೀದಿ ದೀಪ', ta: 'தெரு விளக்கு' },
  garbage: { hinglish: 'kachra', hi: 'कचरा', en: 'garbage', kn: 'ಕಸ', ta: 'குப்பை' },
  road: { hinglish: 'sadak', hi: 'सड़क', en: 'road', kn: 'ರಸ್ತೆ', ta: 'சாலை' },
  drainage: { hinglish: 'naali', hi: 'नाली', en: 'drain', kn: 'ಚರಂಡಿ', ta: 'சாக்கடை' },
  other: { hinglish: 'doosri problem', hi: 'दूसरी समस्या', en: 'other problem', kn: 'ಬೇರೆ ಸಮಸ್ಯೆ', ta: 'வேறு பிரச்சனை' },
}

const ISSUE_PROBLEM: Record<IssueType, Text> = {
  water: { hinglish: 'paani nahi', hi: 'पानी नहीं', en: 'no water', kn: 'ನೀರು ಇಲ್ಲ', ta: 'தண்ணீர் வரவில்லை' },
  power: { hinglish: 'bijli nahi', hi: 'बिजली नहीं', en: 'no power', kn: 'ಕರೆಂಟ್ ಇಲ್ಲ', ta: 'மின்சாரம் இல்லை' },
  streetlight: {
    hinglish: 'street light band',
    hi: 'स्ट्रीट लाइट बंद',
    en: 'streetlight not working',
    kn: 'ಬೀದಿ ದೀಪ ಉರಿಯುತ್ತಿಲ್ಲ',
    ta: 'தெரு விளக்கு எரியவில்லை',
  },
  garbage: { hinglish: 'kachra pada hai', hi: 'कचरा पड़ा है', en: 'garbage not cleared', kn: 'ಕಸ ಬಿದ್ದಿದೆ', ta: 'குப்பை அள்ளப்படவில்லை' },
  road: { hinglish: 'sadak kharab', hi: 'सड़क ख़राब', en: 'road damaged', kn: 'ರಸ್ತೆ ಹಾಳಾಗಿದೆ', ta: 'சாலை சேதமடைந்துள்ளது' },
  drainage: { hinglish: 'naali band', hi: 'नाली बंद', en: 'drain blocked', kn: 'ಚರಂಡಿ ಕಟ್ಟಿಕೊಂಡಿದೆ', ta: 'சாக்கடை அடைத்துள்ளது' },
  other: { hinglish: 'problem hai', hi: 'समस्या है', en: 'a problem', kn: 'ಸಮಸ್ಯೆ ಇದೆ', ta: 'பிரச்சனை உள்ளது' },
}

const STATUS_LABEL: Record<Status, Text> = {
  Filed: { hinglish: 'Darj', hi: 'दर्ज', en: 'Filed', kn: 'ದಾಖಲಾಗಿದೆ', ta: 'பதிவானது' },
  Assigned: { hinglish: 'Saunpa gaya', hi: 'सौंपा गया', en: 'Assigned', kn: 'ವಹಿಸಲಾಗಿದೆ', ta: 'ஒப்படைக்கப்பட்டது' },
  'In progress': { hinglish: 'Kaam chalu', hi: 'काम चालू', en: 'In progress', kn: 'ಕೆಲಸ ನಡೆಯುತ್ತಿದೆ', ta: 'வேலை நடக்கிறது' },
  Escalated: { hinglish: 'Upar bheja', hi: 'ऊपर भेजा', en: 'Escalated', kn: 'ಮೇಲಕ್ಕೆ ಕಳುಹಿಸಲಾಗಿದೆ', ta: 'மேலதிகாரிக்கு அனுப்பப்பட்டது' },
  Fixed: { hinglish: 'Theek ho gaya', hi: 'ठीक हो गया', en: 'Fixed', kn: 'ಸರಿಯಾಗಿದೆ', ta: 'சரி செய்யப்பட்டது' },
}

export interface Place {
  area: string | null
  street: string | null
  location_text: string | null
  lat: number | null
  lng: number | null
}

/** "Whitefield 5th Cross", with the area in the reply's script where we have it. */
export function placeName(p: Place, lang: ReplyLang): string | null {
  const a = areaByName(p.area)
  const area = !a ? p.area : lang === 'hi' ? a.hi : lang === 'kn' ? (a.kn ?? a.name) : lang === 'ta' ? (a.ta ?? a.name) : p.area
  if (area) return [area, p.street].filter(Boolean).join(' ')
  if (p.location_text) return p.location_text
  return null
}

function durationText(days: number | null, lang: ReplyLang): string {
  if (days === null) return ''
  switch (lang) {
    case 'en':
      return days === 0 ? 'since today' : days === 1 ? 'since yesterday' : `for ${days} days`
    case 'hi':
      return days === 0 ? 'आज से' : days === 1 ? 'कल से' : `${days} दिन से`
    case 'kn':
      return days === 0 ? 'ಇವತ್ತಿನಿಂದ' : days === 1 ? 'ನಿನ್ನೆಯಿಂದ' : `${days} ದಿನದಿಂದ`
    case 'ta':
      return days === 0 ? 'இன்றிலிருந்து' : days === 1 ? 'நேற்றிலிருந்து' : `${days} நாளாக`
    default:
      return days === 0 ? 'aaj se' : days === 1 ? 'kal se' : `${days} din se`
  }
}

/** A tap-able answer. `value` is what the flow receives when it is tapped. */
export interface Option {
  label: string
  value: string
  /** Telegram: the button shares the phone's location. */
  location?: boolean
}

const opts = (lang: ReplyLang, pairs: [Text, string][]): Option[] => pairs.map(([t, value]) => ({ label: t[lang], value }))

export const BUTTONS = {
  languages: (): Option[] => (['hi', 'hinglish', 'en', 'kn', 'ta'] as ReplyLang[]).map((l) => ({ label: LANG_NAME[l], value: `__lang:${l}` })),

  states: (lang: ReplyLang): Option[] =>
    (['KA', 'TN', 'OTHER'] as StateCode[]).map((code) => {
      const r = REGIONS[code]
      return { label: code === 'OTHER' ? r.name[lang] : `${r.name[lang]} (${r.city[lang]})`, value: `__state:${code}` }
    }),

  intro: (lang: ReplyLang): Option[] =>
    opts(lang, [
      [{ hinglish: '🎙️ Wispr Flow kaise?', hi: '🎙️ Wispr Flow कैसे?', en: '🎙️ How to use Wispr Flow', kn: '🎙️ Wispr Flow ಹೇಗೆ?', ta: '🎙️ Wispr Flow எப்படி?' }, '__wispr'],
      [{ hinglish: '🏛️ Kaun kya karta hai?', hi: '🏛️ कौन क्या करता है?', en: '🏛️ Who does what?', kn: '🏛️ ಯಾರು ಏನು ಮಾಡುತ್ತಾರೆ?', ta: '🏛️ யார் என்ன செய்கிறார்கள்?' }, '__depts'],
      [{ hinglish: '🌐 Bhasha badlein', hi: '🌐 भाषा बदलें', en: '🌐 Change language', kn: '🌐 ಭಾಷೆ ಬದಲಿಸಿ', ta: '🌐 மொழியை மாற்று' }, '__lang'],
    ]),

  location: (lang: ReplyLang): Option[] => [
    {
      label: pick({ hinglish: '📍 Location bhejiye', hi: '📍 लोकेशन भेजिए', en: '📍 Send location', kn: '📍 ಲೊಕೇಶನ್ ಕಳುಹಿಸಿ', ta: '📍 இருப்பிடத்தை அனுப்பு' }, lang),
      value: '__location',
      location: true,
    },
  ],

  yesNo: (lang: ReplyLang): Option[] =>
    opts(lang, [
      [{ hinglish: '✅ Haan', hi: '✅ हाँ', en: '✅ Yes', kn: '✅ ಹೌದು', ta: '✅ ஆம்' }, '__yes'],
      [{ hinglish: '❌ Nahi', hi: '❌ नहीं', en: '❌ No', kn: '❌ ಇಲ್ಲ', ta: '❌ இல்லை' }, '__no'],
    ]),

  confirm: (lang: ReplyLang): Option[] =>
    opts(lang, [
      [{ hinglish: '✅ Haan, bhejo', hi: '✅ हाँ, भेजो', en: '✅ Yes, send', kn: '✅ ಹೌದು, ಕಳುಹಿಸಿ', ta: '✅ ஆம், அனுப்பு' }, '__yes'],
      [{ hinglish: '✏️ Nahi, badlo', hi: '✏️ नहीं, बदलो', en: '✏️ No, change', kn: '✏️ ಇಲ್ಲ, ಬದಲಿಸಿ', ta: '✏️ இல்லை, மாற்று' }, '__no'],
    ]),

  duration: (lang: ReplyLang): Option[] =>
    opts(lang, [
      [{ hinglish: 'Aaj se', hi: 'आज से', en: 'Today', kn: 'ಇವತ್ತಿನಿಂದ', ta: 'இன்றிலிருந்து' }, '__days:0'],
      [{ hinglish: 'Kal se', hi: 'कल से', en: 'Since yesterday', kn: 'ನಿನ್ನೆಯಿಂದ', ta: 'நேற்றிலிருந்து' }, '__days:1'],
      [{ hinglish: '3 din', hi: '3 दिन', en: '3 days', kn: '3 ದಿನ', ta: '3 நாள்' }, '__days:3'],
      [{ hinglish: '1 hafta', hi: '1 हफ़्ता', en: '1 week', kn: '1 ವಾರ', ta: '1 வாரம்' }, '__days:7'],
      [{ hinglish: 'Pata nahi', hi: 'पता नहीं', en: 'Not sure', kn: 'ಗೊತ್ತಿಲ್ಲ', ta: 'தெரியவில்லை' }, '__days:?'],
    ]),

  scope: (lang: ReplyLang): Option[] =>
    opts(lang, [
      [{ hinglish: '🏠 Sirf mera ghar', hi: '🏠 सिर्फ़ मेरा घर', en: '🏠 Only my house', kn: '🏠 ನನ್ನ ಮನೆ ಮಾತ್ರ', ta: '🏠 என் வீடு மட்டும்' }, '__scope:house'],
      [{ hinglish: '🏘️ Poori gali', hi: '🏘️ पूरी गली', en: '🏘️ Whole street', kn: '🏘️ ಪೂರ್ತಿ ಬೀದಿ', ta: '🏘️ முழு தெரு' }, '__scope:street'],
    ]),

  fields: (lang: ReplyLang): Option[] =>
    opts(lang, [
      [{ hinglish: '📍 Jagah', hi: '📍 जगह', en: '📍 Place', kn: '📍 ಜಾಗ', ta: '📍 இடம்' }, '__field:location'],
      [{ hinglish: '❓ Problem', hi: '❓ समस्या', en: '❓ Problem', kn: '❓ ಸಮಸ್ಯೆ', ta: '❓ பிரச்சனை' }, '__field:issue'],
      [{ hinglish: '📅 Din', hi: '📅 दिन', en: '📅 Days', kn: '📅 ದಿನ', ta: '📅 நாட்கள்' }, '__field:duration'],
    ]),

  issues: (lang: ReplyLang): Option[] =>
    (['water', 'power', 'streetlight', 'garbage', 'road', 'drainage'] as IssueType[]).map((i) => ({
      label: `${ISSUE_ICON[i]} ${ISSUE_NAME[i][lang]}`,
      value: `__issue:${i}`,
    })),

  digilocker: (lang: ReplyLang): Option[] =>
    opts(lang, [
      [{ hinglish: '🔐 Haan, DigiLocker jodo', hi: '🔐 हाँ, DigiLocker जोड़ो', en: '🔐 Yes, link DigiLocker', kn: '🔐 ಹೌದು, DigiLocker ಜೋಡಿಸಿ', ta: '🔐 ஆம், DigiLocker இணை' }, '__yes'],
      [{ hinglish: 'Abhi nahi', hi: 'अभी नहीं', en: 'Not now', kn: 'ಈಗ ಬೇಡ', ta: 'இப்போது வேண்டாம்' }, '__no'],
    ]),

  after: (lang: ReplyLang): Option[] =>
    opts(lang, [
      [{ hinglish: '📊 Status', hi: '📊 स्टेटस', en: '📊 Status', kn: '📊 ಸ್ಥಿತಿ', ta: '📊 நிலை' }, '__status'],
      [{ hinglish: '➕ Nayi shikayat', hi: '➕ नई शिकायत', en: '➕ New complaint', kn: '➕ ಹೊಸ ದೂರು', ta: '➕ புதிய புகார்' }, '__new'],
      [{ hinglish: '🏛️ Kaun kya karta hai?', hi: '🏛️ कौन क्या करता है?', en: '🏛️ Who does what?', kn: '🏛️ ಯಾರು ಏನು ಮಾಡುತ್ತಾರೆ?', ta: '🏛️ யார் என்ன செய்கிறார்கள்?' }, '__depts'],
    ]),
}

const EXAMPLE: Record<StateCode, Text> = {
  KA: {
    hinglish: 'Malleshwaram 8th Cross mein 3 din se paani nahi aa raha',
    hi: 'मल्लेश्वरम 8th Cross में 3 दिन से पानी नहीं आ रहा',
    en: 'No water in Malleshwaram 8th Cross for 3 days',
    kn: 'ಮಲ್ಲೇಶ್ವರಂ 8th Cross ನಲ್ಲಿ 3 ದಿನದಿಂದ ನೀರು ಬರ್ತಿಲ್ಲ',
    ta: 'மல்லேஸ்வரம் 8th Cross-ல 3 நாளா தண்ணி வரல',
  },
  TN: {
    hinglish: 'Adyar 2nd Main Road mein 3 din se paani nahi aa raha',
    hi: 'अड्यार 2nd Main Road में 3 दिन से पानी नहीं आ रहा',
    en: 'No water in Adyar 2nd Main Road for 3 days',
    kn: 'ಅಡ್ಯಾರ್ 2nd Main Road ನಲ್ಲಿ 3 ದಿನದಿಂದ ನೀರು ಬರ್ತಿಲ್ಲ',
    ta: 'அடையாறு 2nd Main Road-ல 3 நாளா தண்ணி வரல',
  },
  OTHER: {
    hinglish: 'Mere mohalle mein 3 din se paani nahi aa raha',
    hi: 'मेरे मोहल्ले में 3 दिन से पानी नहीं आ रहा',
    en: 'No water in my neighbourhood for 3 days',
    kn: 'ನಮ್ಮ ಬಡಾವಣೆಯಲ್ಲಿ 3 ದಿನದಿಂದ ನೀರು ಬರ್ತಿಲ್ಲ',
    ta: 'எங்க ஏரியாவுல 3 நாளா தண்ணி வரல',
  },
}

export const M = {
  greet: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Namaste! Main Bol Bharat hoon. Apni problem likhiye ya Wispr Flow se boliye, jaise padosi ko batate hain.',
        hi: 'नमस्ते! मैं बोल भारत हूँ। अपनी समस्या लिखिए या Wispr Flow से बोलिए, जैसे पड़ोसी को बताते हैं।',
        en: "Namaste! I'm Bol Bharat. Type your problem or say it with Wispr Flow, the way you'd tell a neighbour.",
        kn: 'ನಮಸ್ಕಾರ! ನಾನು ಬೋಲ್ ಭಾರತ್. ನಿಮ್ಮ ಸಮಸ್ಯೆ ಬರೆಯಿರಿ ಅಥವಾ Wispr Flow ನಲ್ಲಿ ಹೇಳಿ, ನೆರೆಹೊರೆಯವರಿಗೆ ಹೇಳುವ ಹಾಗೆ.',
        ta: 'வணக்கம்! நான் போல் பாரத். உங்கள் பிரச்சனையை எழுதுங்கள், அல்லது Wispr Flow-ல் பேசுங்கள், பக்கத்து வீட்டுக்காரரிடம் சொல்வது போல.',
      },
      lang,
    ),

  /** The very first message on Telegram: Namaste in four scripts, then the language question. */
  chooseLanguage: () =>
    '🙏 Namaste · नमस्ते · ನಮಸ್ಕಾರ · வணக்கம்\n\n' +
    'Main Bol Bharat hoon. Aapki shikayat, aapki bhasha mein, seedhe sahi vibhag tak.\n\n' +
    'Aap kis bhasha mein baat karna chahenge?\nWhich language do you prefer?',

  chooseLanguageAgain: () => '👇 Neeche se apni bhasha chuniye · Please pick a language below.',

  chooseState: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Badhiya! 👍 Aap kis rajya mein hain? Isse main aapke shehar ka sahi vibhag chun paunga.',
        hi: 'बढ़िया! 👍 आप किस राज्य में हैं? इससे मैं आपके शहर का सही विभाग चुन पाऊँगा।',
        en: 'Great! 👍 Which state are you in? That tells me which offices serve your city.',
        kn: 'ಸರಿ! 👍 ನೀವು ಯಾವ ರಾಜ್ಯದಲ್ಲಿ ಇದ್ದೀರಿ? ಇದರಿಂದ ನಿಮ್ಮ ನಗರದ ಸರಿಯಾದ ಇಲಾಖೆಯನ್ನು ಆರಿಸುತ್ತೇನೆ.',
        ta: 'சரி! 👍 நீங்கள் எந்த மாநிலத்தில் இருக்கிறீர்கள்? அதை வைத்து உங்கள் நகரத்தின் சரியான துறையைத் தேர்ந்தெடுப்பேன்.',
      },
      lang,
    ),

  chooseStateAgain: (lang: ReplyLang) =>
    pick(
      {
        hinglish: '👇 Neeche se apna rajya chuniye.',
        hi: '👇 नीचे से अपना राज्य चुनिए।',
        en: '👇 Please pick your state below.',
        kn: '👇 ಕೆಳಗಿನಿಂದ ನಿಮ್ಮ ರಾಜ್ಯ ಆರಿಸಿ.',
        ta: '👇 கீழே உங்கள் மாநிலத்தைத் தேர்ந்தெடுங்கள்.',
      },
      lang,
    ),

  /** After language and state: ask for the problem, and steer to Wispr Flow. */
  intro: (state: StateCode, lang: ReplyLang) => {
    const ex = EXAMPLE[state][lang]
    const body = pick(
      {
        hinglish: `Ho gaya! Ab apni problem bataiye. 🎙️\n\nSabse aasaan: Wispr Flow se boliye, jaise padosi ko batate hain. Flow aapki awaaz ko saaf likhaai mein badal deta hai aur "umm", "matlab" hata deta hai.\n\nEk hi baar mein bataiye: kya problem hai, kahan, aur kab se.\nJaise: "${ex}"`,
        hi: `हो गया! अब अपनी समस्या बताइए। 🎙️\n\nसबसे आसान: Wispr Flow से बोलिए, जैसे पड़ोसी को बताते हैं। Flow आपकी आवाज़ को साफ़ लिखाई में बदल देता है और "उम्म" जैसे शब्द हटा देता है।\n\nएक ही बार में बताइए: क्या समस्या है, कहाँ, और कब से।\nजैसे: "${ex}"`,
        en: `All set! Now tell me the problem. 🎙️\n\nEasiest way: say it with Wispr Flow, the way you'd tell a neighbour. Flow turns your voice into clean text and drops the "umm"s.\n\nSay it all in one go: what's wrong, where, and since when.\nFor example: "${ex}"`,
        kn: `ಆಯ್ತು! ಈಗ ನಿಮ್ಮ ಸಮಸ್ಯೆ ಹೇಳಿ. 🎙️\n\nಸುಲಭ ದಾರಿ: Wispr Flow ನಲ್ಲಿ ಮಾತಾಡಿ, ನೆರೆಹೊರೆಯವರಿಗೆ ಹೇಳುವ ಹಾಗೆ. Flow ನಿಮ್ಮ ಧ್ವನಿಯನ್ನು ಸ್ಪಷ್ಟ ಬರಹವಾಗಿ ಬದಲಿಸುತ್ತದೆ.\n\nಒಂದೇ ಸಲ ಹೇಳಿ: ಏನು ಸಮಸ್ಯೆ, ಎಲ್ಲಿ, ಎಷ್ಟು ದಿನದಿಂದ.\nಉದಾ: "${ex}"`,
        ta: `சரி! இப்போது உங்கள் பிரச்சனையைச் சொல்லுங்கள். 🎙️\n\nசுலபமான வழி: Wispr Flow-ல் பேசுங்கள், பக்கத்து வீட்டுக்காரரிடம் சொல்வது போல. Flow உங்கள் குரலைத் தெளிவான எழுத்தாக மாற்றும்.\n\nஒரே தடவையில் சொல்லுங்கள்: என்ன பிரச்சனை, எங்கே, எத்தனை நாளாக.\nஉதா: "${ex}"`,
      },
      lang,
    )
    if (state !== 'OTHER') return body
    const note = pick(
      {
        hinglish: 'ℹ️ Abhi poori routing Bengaluru aur Chennai ke liye hai. Doosre rajyon ki shikayat CPGRAMS (rashtriya shikayat portal) par jaayegi.',
        hi: 'ℹ️ अभी पूरी रूटिंग बेंगलुरु और चेन्नई के लिए है। दूसरे राज्यों की शिकायत CPGRAMS (राष्ट्रीय शिकायत पोर्टल) पर जाएगी।',
        en: 'ℹ️ Full routing is ready for Bengaluru and Chennai. Complaints from other states go to CPGRAMS, the national grievance portal.',
        kn: 'ℹ️ ಸದ್ಯಕ್ಕೆ ಬೆಂಗಳೂರು ಮತ್ತು ಚೆನ್ನೈಗೆ ಪೂರ್ಣ ವ್ಯವಸ್ಥೆ ಇದೆ. ಬೇರೆ ರಾಜ್ಯಗಳ ದೂರುಗಳು CPGRAMS (ರಾಷ್ಟ್ರೀಯ ದೂರು ಪೋರ್ಟಲ್) ಗೆ ಹೋಗುತ್ತವೆ.',
        ta: 'ℹ️ இப்போது பெங்களூரு, சென்னைக்கு முழு வசதி உள்ளது. மற்ற மாநிலப் புகார்கள் CPGRAMS (தேசிய புகார் தளம்) க்குச் செல்லும்.',
      },
      lang,
    )
    return `${body}\n\n${note}`
  },

  wisprHelp: (lang: ReplyLang) =>
    pick(
      {
        hinglish:
          '🎙️ Wispr Flow se kaise bolein:\n\n1. Wispr Flow install kariye: iPhone (App Store) ya Android (Play Store).\n2. Flow mein apni bhasha chuniye. Hindi, Tamil, Kannada samet 100 se zyada bhashayein hain. Hinglish ke liye "Hinglish" chuniye.\n3. Is chat ke message box par tap kariye.\n   • iPhone: Flow keyboard ka mic dabaiye.\n   • Android: Flow ka floating button dabaiye.\n4. Aaram se boliye, phir Send.\n\n✨ Flow "umm", "matlab" hata deta hai aur saaf vaakya likhta hai. Aapko type nahi karna padta.',
        hi: '🎙️ Wispr Flow से कैसे बोलें:\n\n1. Wispr Flow इंस्टॉल कीजिए: iPhone (App Store) या Android (Play Store)।\n2. Flow में अपनी भाषा चुनिए। हिन्दी, तमिल, कन्नड़ समेत 100 से ज़्यादा भाषाएँ हैं।\n3. इस चैट के मैसेज बॉक्स पर टैप कीजिए।\n   • iPhone: Flow कीबोर्ड का माइक दबाइए।\n   • Android: Flow का फ़्लोटिंग बटन दबाइए।\n4. आराम से बोलिए, फिर Send।\n\n✨ Flow "उम्म" जैसे शब्द हटाकर साफ़ वाक्य लिखता है। आपको टाइप नहीं करना पड़ता।',
        en: '🎙️ How to speak with Wispr Flow:\n\n1. Install Wispr Flow: iPhone (App Store) or Android (Play Store).\n2. Pick your language in Flow. It has 100+ languages, including Hindi, Tamil and Kannada; choose "Hinglish" for Hindi in English letters.\n3. Tap the message box in this chat.\n   • iPhone: tap the mic on the Flow keyboard.\n   • Android: tap Flow\'s floating button.\n4. Speak naturally, then Send.\n\n✨ Flow removes the "umm"s and writes clean sentences, so you never have to type.',
        kn: '🎙️ Wispr Flow ನಲ್ಲಿ ಹೇಗೆ ಮಾತಾಡುವುದು:\n\n1. Wispr Flow ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ: iPhone (App Store) ಅಥವಾ Android (Play Store).\n2. Flow ನಲ್ಲಿ ನಿಮ್ಮ ಭಾಷೆ ಆರಿಸಿ. ಕನ್ನಡ, ಹಿಂದಿ, ತಮಿಳು ಸೇರಿ 100ಕ್ಕೂ ಹೆಚ್ಚು ಭಾಷೆಗಳಿವೆ.\n3. ಈ ಚಾಟ್‌ನ ಮೆಸೇಜ್ ಬಾಕ್ಸ್ ಒತ್ತಿ.\n   • iPhone: Flow ಕೀಬೋರ್ಡ್‌ನ ಮೈಕ್ ಒತ್ತಿ.\n   • Android: Flow ನ ತೇಲುವ ಬಟನ್ ಒತ್ತಿ.\n4. ನಿಧಾನವಾಗಿ ಮಾತಾಡಿ, ನಂತರ Send.\n\n✨ Flow "ಅಂ", "ಅದು" ಮುಂತಾದವನ್ನು ತೆಗೆದು ಸ್ಪಷ್ಟ ವಾಕ್ಯ ಬರೆಯುತ್ತದೆ. ಟೈಪ್ ಮಾಡುವ ಅಗತ್ಯವಿಲ್ಲ.',
        ta: '🎙️ Wispr Flow-ல் எப்படிப் பேசுவது:\n\n1. Wispr Flow-ஐ நிறுவுங்கள்: iPhone (App Store) அல்லது Android (Play Store).\n2. Flow-ல் உங்கள் மொழியைத் தேர்ந்தெடுங்கள். தமிழ், இந்தி, கன்னடம் உட்பட 100-க்கும் மேற்பட்ட மொழிகள் உள்ளன.\n3. இந்த சாட்டின் மெசேஜ் பெட்டியைத் தொடுங்கள்.\n   • iPhone: Flow கீபோர்டின் மைக்கை அழுத்துங்கள்.\n   • Android: Flow-வின் மிதக்கும் பட்டனை அழுத்துங்கள்.\n4. இயல்பாகப் பேசுங்கள், பிறகு Send.\n\n✨ Flow "ம்ம்", "அது வந்து" போன்றவற்றை நீக்கி தெளிவான வாக்கியம் எழுதும். டைப் செய்ய வேண்டியதில்லை.',
      },
      lang,
    ),

  /** Who does what in the user's state. */
  departments: (state: StateCode, lang: ReplyLang) => {
    const r = REGIONS[state]
    const head = pick(
      {
        hinglish: `🏛️ ${r.city.hinglish} mein kaun kya karta hai:`,
        hi: `🏛️ ${r.city.hi} में कौन क्या करता है:`,
        en: `🏛️ Who does what in ${r.city.en}:`,
        kn: `🏛️ ${r.city.kn} ನಲ್ಲಿ ಯಾರು ಏನು ಮಾಡುತ್ತಾರೆ:`,
        ta: `🏛️ ${r.city.ta}-ல் யார் என்ன செய்கிறார்கள்:`,
      },
      lang,
    )
    const lines = r.departments.map((d) => `${d.icon} ${d.short}: ${d.handles[lang]}.\n   ☎️ ${d.helpline}`)
    const tail = pick(
      {
        hinglish: '🚨 Khatra ho to: 112\n\nAapko yeh yaad rakhne ki zaroorat nahi: main khud sahi vibhag chunta hoon.',
        hi: '🚨 ख़तरा हो तो: 112\n\nआपको यह याद रखने की ज़रूरत नहीं: मैं ख़ुद सही विभाग चुनता हूँ।',
        en: "🚨 Danger: call 112\n\nYou don't need to remember any of this: I pick the right office for you.",
        kn: '🚨 ಅಪಾಯವಿದ್ದರೆ: 112\n\nಇದನ್ನೆಲ್ಲ ನೆನಪಿಡುವ ಅಗತ್ಯವಿಲ್ಲ: ಸರಿಯಾದ ಇಲಾಖೆಯನ್ನು ನಾನೇ ಆರಿಸುತ್ತೇನೆ.',
        ta: '🚨 ஆபத்து என்றால்: 112\n\nஇதை நினைவில் வைக்கத் தேவையில்லை: சரியான துறையை நானே தேர்ந்தெடுப்பேன்.',
      },
      lang,
    )
    return [head, ...lines, tail].join('\n\n')
  },

  /** Acknowledges the problem before the first question (Telegram). */
  gotIt: (issue: IssueType, lang: ReplyLang) => {
    const n = ISSUE_NAME[issue][lang]
    const i = ISSUE_ICON[issue]
    return pick(
      {
        hinglish: `${i} Samajh gaya: ${n} ki problem.`,
        hi: `${i} समझ गया: ${n} की समस्या।`,
        en: `${i} Got it: a ${n} problem.`,
        kn: `${i} ಅರ್ಥವಾಯಿತು: ${n} ಸಮಸ್ಯೆ.`,
        ta: `${i} புரிந்தது: ${n} பிரச்சனை.`,
      },
      lang,
    )
  },

  /** Everything came in one message (Telegram). */
  allInOne: (lang: ReplyLang) =>
    pick(
      {
        hinglish: '👌 Ek hi message mein sab samajh gaya!',
        hi: '👌 एक ही मैसेज में सब समझ गया!',
        en: '👌 Got everything from one message!',
        kn: '👌 ಒಂದೇ ಮೆಸೇಜ್‌ನಲ್ಲಿ ಎಲ್ಲಾ ಅರ್ಥವಾಯಿತು!',
        ta: '👌 ஒரே மெசேஜில் எல்லாம் புரிந்தது!',
      },
      lang,
    ),

  wisprTip: (lang: ReplyLang) =>
    pick(
      {
        hinglish: '💡 Tip: Wispr Flow se bolkar bataiye, poori baat ek saath likh jaayegi.',
        hi: '💡 टिप: Wispr Flow से बोलकर बताइए, पूरी बात एक साथ लिख जाएगी।',
        en: '💡 Tip: say it with Wispr Flow and the whole thing gets written in one go.',
        kn: '💡 ಸಲಹೆ: Wispr Flow ನಲ್ಲಿ ಹೇಳಿ, ಎಲ್ಲವೂ ಒಮ್ಮೆಲೇ ಬರೆಯಲ್ಪಡುತ್ತದೆ.',
        ta: '💡 குறிப்பு: Wispr Flow-ல் பேசிச் சொல்லுங்கள், முழு விவரமும் ஒரே தடவையில் எழுதப்படும்.',
      },
      lang,
    ),

  unknown: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Samajh nahi aaya. Problem thoda detail me likhiye, jaise: 3 din se paani nahi aa raha, Jayanagar.',
        hi: 'समझ नहीं आया। समस्या थोड़ा विस्तार से लिखिए, जैसे: 3 दिन से पानी नहीं आ रहा, जयनगर।',
        en: "Sorry, I didn't get that. Please describe the problem in a bit more detail, like: no water for 3 days, Jayanagar.",
        kn: 'ಅರ್ಥವಾಗಲಿಲ್ಲ. ಸಮಸ್ಯೆಯನ್ನು ಸ್ವಲ್ಪ ವಿವರವಾಗಿ ಬರೆಯಿರಿ, ಉದಾ: 3 ದಿನದಿಂದ ನೀರು ಬರ್ತಿಲ್ಲ, ಜಯನಗರ.',
        ta: 'புரியவில்லை. பிரச்சனையைக் கொஞ்சம் விவரமாக எழுதுங்கள், உதா: 3 நாளா தண்ணி வரல, அடையாறு.',
      },
      lang,
    ),

  didntGet: (lang: ReplyLang) =>
    pick({ hinglish: 'Samajh nahi aaya.', hi: 'समझ नहीं आया।', en: "Sorry, I didn't get that.", kn: 'ಅರ್ಥವಾಗಲಿಲ್ಲ.', ta: 'புரியவில்லை.' }, lang),

  askLocation: (lang: ReplyLang, channel: Channel = 'whatsapp') =>
    pick(
      channel === 'telegram'
        ? {
            hinglish: 'Kaunsa area aur gali? Aap neeche button se location bhi bhej sakte hain.',
            hi: 'कौन सा एरिया और गली? आप नीचे बटन से लोकेशन भी भेज सकते हैं।',
            en: 'Which area and street? You can also tap the button below to send your location.',
            kn: 'ಯಾವ ಏರಿಯಾ, ಯಾವ ರಸ್ತೆ? ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ ಲೊಕೇಶನ್ ಕೂಡ ಕಳುಹಿಸಬಹುದು.',
            ta: 'எந்த ஏரியா, எந்த தெரு? கீழே உள்ள பட்டனை அழுத்தி இருப்பிடத்தையும் அனுப்பலாம்.',
          }
        : {
            hinglish: 'Kaunsa area aur gali? Aap WhatsApp location bhi bhej sakte hain.',
            hi: 'कौन सा एरिया और गली? आप WhatsApp लोकेशन भी भेज सकते हैं।',
            en: 'Which area and street? You can also send your WhatsApp location.',
            kn: 'ಯಾವ ಏರಿಯಾ, ಯಾವ ರಸ್ತೆ? WhatsApp ಲೊಕೇಶನ್ ಕೂಡ ಕಳುಹಿಸಬಹುದು.',
            ta: 'எந்த ஏரியா, எந்த தெரு? WhatsApp இருப்பிடத்தையும் அனுப்பலாம்.',
          },
      lang,
    ),

  locationDontKnow: (lang: ReplyLang, channel: Channel = 'whatsapp') =>
    pick(
      channel === 'telegram'
        ? {
            hinglish: 'Koi baat nahi. Neeche button se location bhej dijiye, ya paas ka koi landmark likhiye.',
            hi: 'कोई बात नहीं। नीचे बटन से लोकेशन भेज दीजिए, या पास का कोई लैंडमार्क लिखिए।',
            en: 'No problem. Tap the button below to send your location, or type a nearby landmark.',
            kn: 'ಪರವಾಗಿಲ್ಲ. ಕೆಳಗಿನ ಬಟನ್‌ನಿಂದ ಲೊಕೇಶನ್ ಕಳುಹಿಸಿ, ಅಥವಾ ಹತ್ತಿರದ ಗುರುತು (landmark) ಬರೆಯಿರಿ.',
            ta: 'பரவாயில்லை. கீழே உள்ள பட்டனில் இருப்பிடத்தை அனுப்புங்கள், அல்லது அருகில் உள்ள அடையாளத்தை (landmark) எழுதுங்கள்.',
          }
        : {
            hinglish: 'Koi baat nahi. WhatsApp location bhej dijiye, ya paas ka koi landmark likhiye.',
            hi: 'कोई बात नहीं। WhatsApp लोकेशन भेज दीजिए, या पास का कोई लैंडमार्क लिखिए।',
            en: 'No problem. Send your WhatsApp location, or type a nearby landmark.',
            kn: 'ಪರವಾಗಿಲ್ಲ. WhatsApp ಲೊಕೇಶನ್ ಕಳುಹಿಸಿ, ಅಥವಾ ಹತ್ತಿರದ ಗುರುತು (landmark) ಬರೆಯಿರಿ.',
            ta: 'பரவாயில்லை. WhatsApp இருப்பிடத்தை அனுப்புங்கள், அல்லது அருகில் உள்ள அடையாளத்தை (landmark) எழுதுங்கள்.',
          },
      lang,
    ),

  confirmArea: (area: string, lang: ReplyLang) => {
    const a = areaByName(area)
    return pick(
      {
        hinglish: `Kya aapka matlab ${area} hai? Haan ya nahi likhiye.`,
        hi: `क्या आपका मतलब ${a?.hi ?? area} है? हाँ या नहीं लिखिए।`,
        en: `Did you mean ${area}? Reply yes or no.`,
        kn: `ನೀವು ಹೇಳಿದ್ದು ${a?.kn ?? area} ಅಲ್ಲವೇ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಬರೆಯಿರಿ.`,
        ta: `நீங்கள் சொன்னது ${a?.ta ?? area} தானே? ஆம் அல்லது இல்லை என்று எழுதுங்கள்.`,
      },
      lang,
    )
  },

  askDuration: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Kitne din se ho raha hai?',
        hi: 'कितने दिन से हो रहा है?',
        en: 'How many days has this been going on?',
        kn: 'ಎಷ್ಟು ದಿನದಿಂದ ಹೀಗಾಗುತ್ತಿದೆ?',
        ta: 'எத்தனை நாளாக இப்படி இருக்கிறது?',
      },
      lang,
    ),

  askScope: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Sirf aapka ghar ya poori gali?',
        hi: 'सिर्फ़ आपका घर या पूरी गली?',
        en: 'Only your house, or the whole street?',
        kn: 'ನಿಮ್ಮ ಮನೆ ಮಾತ್ರವೇ, ಅಥವಾ ಪೂರ್ತಿ ಬೀದಿಯೇ?',
        ta: 'உங்கள் வீட்டில் மட்டுமா, அல்லது முழு தெருவிலுமா?',
      },
      lang,
    ),

  askProblem: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Kya problem hai? Jaise: paani nahi aa raha.',
        hi: 'क्या समस्या है? जैसे: पानी नहीं आ रहा।',
        en: 'What is the problem? For example: no water.',
        kn: 'ಏನು ಸಮಸ್ಯೆ? ಉದಾ: ನೀರು ಬರ್ತಿಲ್ಲ.',
        ta: 'என்ன பிரச்சனை? உதா: தண்ணி வரல.',
      },
      lang,
    ),

  pinFirst: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Location mil gayi. Ab problem likhiye, jaise: 3 din se paani nahi aa raha.',
        hi: 'लोकेशन मिल गई। अब समस्या लिखिए, जैसे: 3 दिन से पानी नहीं आ रहा।',
        en: 'Got your location. Now tell me the problem, like: no water for 3 days.',
        kn: 'ಲೊಕೇಶನ್ ಸಿಕ್ಕಿತು. ಈಗ ಸಮಸ್ಯೆ ಬರೆಯಿರಿ, ಉದಾ: 3 ದಿನದಿಂದ ನೀರು ಬರ್ತಿಲ್ಲ.',
        ta: 'இருப்பிடம் கிடைத்தது. இப்போது பிரச்சனையை எழுதுங்கள், உதா: 3 நாளா தண்ணி வரல.',
      },
      lang,
    ),

  readback: (
    d: Place & { issue_type: IssueType; durationDays: number | null; scope: Scope | null; dept: string },
    lang: ReplyLang,
  ) => {
    const pinOnly = !d.area && !d.location_text && d.lat !== null
    const name = placeName(d, lang)
    const problem = ISSUE_PROBLEM[d.issue_type][lang]
    const dur = durationText(d.durationDays, lang)
    switch (lang) {
      case 'en': {
        const where = pinOnly ? 'at your shared location' : `at ${name}`
        const scope = d.scope === 'street' ? ', whole street' : d.scope === 'house' ? ', your house only' : ''
        return squash(`I noted: ${problem} ${where}${scope}${dur ? `, ${dur}` : ''}. Send to ${d.dept}? Reply yes or no.`)
      }
      case 'hi': {
        const where = pinOnly ? 'आपकी भेजी लोकेशन पर' : `${name} में`
        const scope = d.scope === 'street' ? 'पूरी गली में' : d.scope === 'house' ? 'सिर्फ़ आपके घर में' : ''
        return squash(`मैंने लिखा: ${where} ${dur} ${scope} ${problem}। ${d.dept} को भेजूँ? हाँ या नहीं लिखिए।`)
      }
      case 'kn': {
        const where = pinOnly ? 'ನೀವು ಕಳುಹಿಸಿದ ಲೊಕೇಶನ್‌ನಲ್ಲಿ' : `${name} ನಲ್ಲಿ`
        const scope = d.scope === 'street' ? 'ಪೂರ್ತಿ ಬೀದಿಯಲ್ಲಿ' : d.scope === 'house' ? 'ನಿಮ್ಮ ಮನೆಯಲ್ಲಿ ಮಾತ್ರ' : ''
        return squash(`ನಾನು ಬರೆದದ್ದು: ${where} ${dur} ${scope} ${problem}. ${d.dept} ಗೆ ಕಳುಹಿಸಲೇ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಬರೆಯಿರಿ.`)
      }
      case 'ta': {
        const where = pinOnly ? 'நீங்கள் அனுப்பிய இடத்தில்' : `${name}-ல்`
        const scope = d.scope === 'street' ? 'முழு தெருவிலும்' : d.scope === 'house' ? 'உங்கள் வீட்டில் மட்டும்' : ''
        return squash(`நான் எழுதியது: ${where} ${dur} ${scope} ${problem}. ${d.dept}-க்கு அனுப்பட்டுமா? ஆம் அல்லது இல்லை என்று எழுதுங்கள்.`)
      }
      default: {
        const where = pinOnly ? 'aapki bheji location par' : `${name} me`
        const scope = d.scope === 'street' ? 'poori gali me' : d.scope === 'house' ? 'sirf aapke ghar me' : ''
        return squash(`Maine likha: ${where} ${dur} ${scope} ${problem}. ${d.dept} ko bhejun? Haan ya nahi likhiye.`)
      }
    }
  },

  yesOrNo: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Haan ya nahi likhiye.',
        hi: 'हाँ या नहीं लिखिए।',
        en: 'Reply yes or no.',
        kn: 'ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಬರೆಯಿರಿ.',
        ta: 'ஆம் அல்லது இல்லை என்று எழுதுங்கள்.',
      },
      lang,
    ),

  whatWrong: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Kya galat hai? Jagah, problem, ya din?',
        hi: 'क्या ग़लत है? जगह, समस्या, या दिन?',
        en: "What's wrong? The place, the problem, or the days?",
        kn: 'ಏನು ತಪ್ಪಾಗಿದೆ? ಜಾಗ, ಸಮಸ್ಯೆ, ಅಥವಾ ದಿನ?',
        ta: 'என்ன தவறு? இடம், பிரச்சனை, அல்லது நாட்கள்?',
      },
      lang,
    ),

  /** DigiLocker address proof (mocked: no real data is fetched). */
  askDigiLocker: (lang: ReplyLang) =>
    pick(
      {
        hinglish:
          'Ek aakhri cheez 🔐\nKya main DigiLocker se aapka pata (address proof) jod doon? Isse vibhag shikayat jaldi verify karta hai.\n(Demo: koi asli data nahi liya jaata.)',
        hi: 'एक आख़िरी चीज़ 🔐\nक्या मैं DigiLocker से आपका पता (पते का प्रमाण) जोड़ दूँ? इससे विभाग शिकायत जल्दी वेरिफ़ाई करता है।\n(डेमो: कोई असली डेटा नहीं लिया जाता।)',
        en: 'One last thing 🔐\nShall I attach your address proof from DigiLocker? It helps the office verify the complaint faster.\n(Demo: no real data is used.)',
        kn: 'ಕೊನೆಯದಾಗಿ ಒಂದು 🔐\nDigiLocker ನಿಂದ ನಿಮ್ಮ ವಿಳಾಸದ ಪುರಾವೆ ಜೋಡಿಸಲೇ? ಇದರಿಂದ ಇಲಾಖೆ ದೂರನ್ನು ಬೇಗ ಪರಿಶೀಲಿಸುತ್ತದೆ.\n(ಡೆಮೊ: ಯಾವುದೇ ನಿಜವಾದ ಮಾಹಿತಿ ಬಳಸುವುದಿಲ್ಲ.)',
        ta: 'கடைசியாக ஒன்று 🔐\nDigiLocker-இலிருந்து உங்கள் முகவரிச் சான்றை இணைக்கட்டுமா? இதனால் துறை புகாரை விரைவாகச் சரிபார்க்கும்.\n(டெமோ: உண்மையான தரவு எதுவும் எடுக்கப்படாது.)',
      },
      lang,
    ),

  filed: (id: string, lang: ReplyLang) =>
    pick(
      {
        hinglish: `Shikayat bhej di. Aapka number: ${id}. Status ke liye 'status' likhiye.`,
        hi: `शिकायत भेज दी। आपका नंबर: ${id}। स्टेटस के लिए 'status' लिखिए।`,
        en: `Complaint sent. Your number: ${id}. Send 'status' to check on it.`,
        kn: `ದೂರು ಕಳುಹಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಸಂಖ್ಯೆ: ${id}. ಸ್ಥಿತಿ ತಿಳಿಯಲು 'status' ಎಂದು ಬರೆಯಿರಿ.`,
        ta: `புகார் அனுப்பப்பட்டது. உங்கள் எண்: ${id}. நிலையை அறிய 'status' என்று எழுதுங்கள்.`,
      },
      lang,
    ),

  /** Telegram: the ticket, who got it and what they do, and the (mock) hand-offs. */
  filedRich: (id: string, deptCode: string, digilocker: boolean, lang: ReplyLang) => {
    const d = departmentInfo(deptCode)
    const L = (t: Text) => t[lang]
    const lines = [
      L({ hinglish: '✅ Shikayat darj ho gayi!', hi: '✅ शिकायत दर्ज हो गई!', en: '✅ Complaint filed!', kn: '✅ ದೂರು ದಾಖಲಾಗಿದೆ!', ta: '✅ புகார் பதிவானது!' }),
      `${L({ hinglish: '🎫 Number', hi: '🎫 नंबर', en: '🎫 Number', kn: '🎫 ಸಂಖ್ಯೆ', ta: '🎫 எண்' })}: ${id}`,
      '',
      `${L({ hinglish: '🏛️ Kisko gayi', hi: '🏛️ किसे भेजी', en: '🏛️ Sent to', kn: '🏛️ ಯಾರಿಗೆ', ta: '🏛️ யாருக்கு' })}: ${d.short} (${d.full})`,
      `${d.icon} ${L({ hinglish: 'Yeh vibhag dekhta hai', hi: 'यह विभाग देखता है', en: 'They handle', kn: 'ಈ ಇಲಾಖೆ ನೋಡಿಕೊಳ್ಳುವುದು', ta: 'இந்தத் துறை கவனிப்பது' })}: ${d.handles[lang]}.`,
      `☎️ ${L({ hinglish: 'Helpline', hi: 'हेल्पलाइन', en: 'Helpline', kn: 'ಸಹಾಯವಾಣಿ', ta: 'உதவி எண்' })}: ${d.helpline}`,
      '',
      L({ hinglish: '🔗 Jude hue system (demo):', hi: '🔗 जुड़े हुए सिस्टम (डेमो):', en: '🔗 Connected systems (demo):', kn: '🔗 ಜೋಡಿಸಿದ ವ್ಯವಸ್ಥೆಗಳು (ಡೆಮೊ):', ta: '🔗 இணைக்கப்பட்ட அமைப்புகள் (டெமோ):' }),
      `• ${d.portal}: ${L({ hinglish: 'shikayat bheji gayi', hi: 'शिकायत भेजी गई', en: 'complaint sent', kn: 'ದೂರು ಕಳುಹಿಸಲಾಗಿದೆ', ta: 'புகார் அனுப்பப்பட்டது' })}`,
      ...(digilocker
        ? [`• DigiLocker: ${L({ hinglish: 'pata verify hua', hi: 'पता वेरिफ़ाई हुआ', en: 'address verified', kn: 'ವಿಳಾಸ ಪರಿಶೀಲಿಸಲಾಗಿದೆ', ta: 'முகவரி சரிபார்க்கப்பட்டது' })}`]
        : []),
      `• ${L({ hinglish: 'Updates: isi chat mein', hi: 'अपडेट: इसी चैट में', en: 'Updates: right here in this chat', kn: 'ಅಪ್‌ಡೇಟ್: ಇದೇ ಚಾಟ್‌ನಲ್ಲಿ', ta: 'அப்டேட்: இதே சாட்டில்' })}`,
      '',
      L({
        hinglish: 'Status ke liye 📊 dabaiye ya "status" likhiye.',
        hi: 'स्टेटस के लिए 📊 दबाइए या "status" लिखिए।',
        en: 'Tap 📊 or send "status" to check on it.',
        kn: 'ಸ್ಥಿತಿ ತಿಳಿಯಲು 📊 ಒತ್ತಿ ಅಥವಾ "status" ಬರೆಯಿರಿ.',
        ta: 'நிலையை அறிய 📊 அழுத்துங்கள் அல்லது "status" என்று எழுதுங்கள்.',
      }),
    ]
    return lines.join('\n')
  },

  emergency: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Yeh khatarnaak hai. Abhi 112 par call kariye.',
        hi: 'यह ख़तरनाक है। अभी 112 पर कॉल कीजिए।',
        en: 'This is dangerous. Call 112 now.',
        kn: 'ಇದು ಅಪಾಯಕಾರಿ. ಈಗಲೇ 112 ಗೆ ಕರೆ ಮಾಡಿ.',
        ta: 'இது ஆபத்தானது. உடனே 112-க்கு அழையுங்கள்.',
      },
      lang,
    ),

  voiceNote: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Voice note mila. Abhi ke liye text me likhiye, ya Wispr Flow se bolkar likhiye.',
        hi: 'वॉइस नोट मिला। अभी के लिए टेक्स्ट में लिखिए, या Wispr Flow से बोलकर लिखिए।',
        en: 'Got your voice note. For now, please type it, or dictate it with Wispr Flow.',
        kn: 'ವಾಯ್ಸ್ ನೋಟ್ ಸಿಕ್ಕಿತು. ಸದ್ಯಕ್ಕೆ ಟೈಪ್ ಮಾಡಿ, ಅಥವಾ Wispr Flow ನಲ್ಲಿ ಹೇಳಿ ಬರೆಸಿ.',
        ta: 'வாய்ஸ் நோட் கிடைத்தது. இப்போதைக்கு டைப் செய்யுங்கள், அல்லது Wispr Flow-ல் பேசி எழுதுங்கள்.',
      },
      lang,
    ),

  noComplaints: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Abhi koi shikayat nahi hai. Apni problem likhiye.',
        hi: 'अभी कोई शिकायत नहीं है। अपनी समस्या लिखिए।',
        en: 'You have no complaints yet. Tell me your problem.',
        kn: 'ಇನ್ನೂ ಯಾವ ದೂರೂ ಇಲ್ಲ. ನಿಮ್ಮ ಸಮಸ್ಯೆ ಬರೆಯಿರಿ.',
        ta: 'இன்னும் எந்தப் புகாரும் இல்லை. உங்கள் பிரச்சனையை எழுதுங்கள்.',
      },
      lang,
    ),

  status: (
    c: Place & { id: string; issue_type: IssueType; department: string },
    status: Status,
    lang: ReplyLang,
    withHelpline = false,
  ) => {
    const info = departmentInfo(c.department)
    const dept = info.short
    const progress: Record<Status, Text> = {
      Filed: {
        hinglish: `${dept} ko bhej di gayi hai.`,
        hi: `${dept} को भेज दी गई है।`,
        en: `It has been sent to ${dept}.`,
        kn: `${dept} ಗೆ ಕಳುಹಿಸಲಾಗಿದೆ.`,
        ta: `${dept}-க்கு அனுப்பப்பட்டது.`,
      },
      Assigned: {
        hinglish: `${dept} ne kaam saunp diya hai.`,
        hi: `${dept} ने काम सौंप दिया है।`,
        en: `${dept} has assigned it.`,
        kn: `${dept} ಕೆಲಸ ವಹಿಸಿದೆ.`,
        ta: `${dept} வேலையை ஒப்படைத்துள்ளது.`,
      },
      'In progress': {
        hinglish: `${dept} kaam kar raha hai.`,
        hi: `${dept} काम कर रहा है।`,
        en: `${dept} is working on it.`,
        kn: `${dept} ಕೆಲಸ ಮಾಡುತ್ತಿದೆ.`,
        ta: `${dept} வேலை செய்கிறது.`,
      },
      Escalated: {
        hinglish: '3 din ho gaye, maine upar bhej diya.',
        hi: '3 दिन हो गए, मैंने ऊपर भेज दिया।',
        en: "It's been 3 days, so I escalated it.",
        kn: '3 ದಿನ ಆಯಿತು, ಮೇಲಧಿಕಾರಿಗಳಿಗೆ ಕಳುಹಿಸಿದ್ದೇನೆ.',
        ta: '3 நாள் ஆகிவிட்டது, மேலதிகாரிக்கு அனுப்பினேன்.',
      },
      Fixed: { hinglish: 'Kaam ho gaya!', hi: 'काम हो गया!', en: 'It has been fixed!', kn: 'ಕೆಲಸ ಮುಗಿದಿದೆ!', ta: 'வேலை முடிந்தது!' },
    }
    const what = [ISSUE_NAME[c.issue_type][lang], placeName(c, lang)].filter(Boolean).join(', ')
    const head = pick({ hinglish: 'Shikayat', hi: 'शिकायत', en: 'Complaint', kn: 'ದೂರು', ta: 'புகார்' }, lang)
    const end = lang === 'hi' ? '।' : '.'
    const line = `${head} ${c.id} (${what}): ${STATUS_LABEL[status][lang]}${end} ${progress[status][lang]}`
    return withHelpline ? `${line}\n☎️ ${info.short}: ${info.helpline}` : line
  },

  error: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Maaf kijiye, kuch gadbad ho gayi. Phir se bhejiye.',
        hi: 'माफ़ कीजिए, कुछ गड़बड़ हो गई। फिर से भेजिए।',
        en: 'Sorry, something went wrong. Please send that again.',
        kn: 'ಕ್ಷಮಿಸಿ, ಏನೋ ತಪ್ಪಾಯಿತು. ಮತ್ತೆ ಕಳುಹಿಸಿ.',
        ta: 'மன்னிக்கவும், ஏதோ தவறு நடந்தது. மீண்டும் அனுப்புங்கள்.',
      },
      lang,
    ),
}

/** WhatsApp messages through Twilio are capped at 1600 characters. */
export const MAX_REPLY_CHARS = 1500

export function clip(text: string): string {
  return text.length <= MAX_REPLY_CHARS ? text : `${text.slice(0, MAX_REPLY_CHARS - 1)}…`
}

/** Every button label the bot shows, in every language, and the value it stands for. */
export const KNOWN_BUTTONS: Map<string, string> = (() => {
  const m = new Map<string, string>()
  const add = (options: Option[]) => options.forEach((o) => m.has(o.label) || m.set(o.label, o.value))
  add(BUTTONS.languages())
  for (const lang of REPLY_LANGS) {
    for (const make of [
      BUTTONS.states, BUTTONS.intro, BUTTONS.location, BUTTONS.confirm, BUTTONS.yesNo, BUTTONS.duration,
      BUTTONS.scope, BUTTONS.fields, BUTTONS.issues, BUTTONS.digilocker, BUTTONS.after,
    ]) add(make(lang))
  }
  return m
})()
