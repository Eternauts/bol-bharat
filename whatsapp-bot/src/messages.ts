/**
 * Everything the bot says, in Hinglish (Roman Hindi), Hindi (Devanagari) and
 * English. The Hinglish lines are the spec's wording, word for word.
 * Replies never mention categories, wards or which office handles what.
 */
import { areaByName } from './shared/data/areas'
import type { Dept, IssueType, Scope, Status } from './shared/types'
import type { Channel } from './flow'

export type ReplyLang = 'hinglish' | 'hi' | 'en'
type Text = Record<ReplyLang, string>

const pick = (t: Text, lang: ReplyLang) => t[lang]

const squash = (s: string) =>
  s
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([.,?!।:])/g, '$1')
    .trim()

const ISSUE_NAME: Record<IssueType, Text> = {
  water: { hinglish: 'paani', hi: 'पानी', en: 'water' },
  power: { hinglish: 'bijli', hi: 'बिजली', en: 'power' },
  streetlight: { hinglish: 'street light', hi: 'स्ट्रीट लाइट', en: 'streetlight' },
  garbage: { hinglish: 'kachra', hi: 'कचरा', en: 'garbage' },
  road: { hinglish: 'sadak', hi: 'सड़क', en: 'road' },
  drainage: { hinglish: 'naali', hi: 'नाली', en: 'drain' },
  other: { hinglish: 'doosri problem', hi: 'दूसरी समस्या', en: 'other problem' },
}

const ISSUE_PROBLEM: Record<IssueType, Text> = {
  water: { hinglish: 'paani nahi', hi: 'पानी नहीं', en: 'no water' },
  power: { hinglish: 'bijli nahi', hi: 'बिजली नहीं', en: 'no power' },
  streetlight: { hinglish: 'street light band', hi: 'स्ट्रीट लाइट बंद', en: 'streetlight not working' },
  garbage: { hinglish: 'kachra pada hai', hi: 'कचरा पड़ा है', en: 'garbage not cleared' },
  road: { hinglish: 'sadak kharab', hi: 'सड़क ख़राब', en: 'road damaged' },
  drainage: { hinglish: 'naali band', hi: 'नाली बंद', en: 'drain blocked' },
  other: { hinglish: 'problem hai', hi: 'समस्या है', en: 'a problem' },
}

const STATUS_LABEL: Record<Status, Text> = {
  Filed: { hinglish: 'Darj', hi: 'दर्ज', en: 'Filed' },
  Assigned: { hinglish: 'Saunpa gaya', hi: 'सौंपा गया', en: 'Assigned' },
  'In progress': { hinglish: 'Kaam chalu', hi: 'काम चालू', en: 'In progress' },
  Escalated: { hinglish: 'Upar bheja', hi: 'ऊपर भेजा', en: 'Escalated' },
  Fixed: { hinglish: 'Theek ho gaya', hi: 'ठीक हो गया', en: 'Fixed' },
}

export interface Place {
  area: string | null
  street: string | null
  location_text: string | null
  lat: number | null
  lng: number | null
}

/** "Whitefield 5th Cross" (area in Devanagari for Hindi), or the typed place. */
export function placeName(p: Place, lang: ReplyLang): string | null {
  const a = areaByName(p.area)
  const area = a && lang === 'hi' ? a.hi : p.area
  if (area) return [area, p.street].filter(Boolean).join(' ')
  if (p.location_text) return p.location_text
  return null
}

function durationText(days: number | null, lang: ReplyLang): string {
  if (days === null) return ''
  if (lang === 'en') {
    if (days === 0) return 'since today'
    if (days === 1) return 'since yesterday'
    return `for ${days} days`
  }
  const hi = lang === 'hi'
  if (days === 0) return hi ? 'आज से' : 'aaj se'
  if (days === 1) return hi ? 'कल से' : 'kal se'
  return hi ? `${days} दिन से` : `${days} din se`
}

export const M = {
  greet: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Namaste! Main Bol Bharat hoon. Apni problem likhiye ya Wispr Flow se boliye, jaise padosi ko batate hain.',
        hi: 'नमस्ते! मैं बोल भारत हूँ। अपनी समस्या लिखिए या Wispr Flow से बोलिए, जैसे पड़ोसी को बताते हैं।',
        en: "Namaste! I'm Bol Bharat. Type your problem or say it with Wispr Flow, the way you'd tell a neighbour.",
      },
      lang,
    ),

  unknown: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Samajh nahi aaya. Problem thoda detail me likhiye, jaise: 3 din se paani nahi aa raha, Jayanagar.',
        hi: 'समझ नहीं आया। समस्या थोड़ा विस्तार से लिखिए, जैसे: 3 दिन से पानी नहीं आ रहा, जयनगर।',
        en: "Sorry, I didn't get that. Please describe the problem in a bit more detail, like: no water for 3 days, Jayanagar.",
      },
      lang,
    ),

  didntGet: (lang: ReplyLang) => pick({ hinglish: 'Samajh nahi aaya.', hi: 'समझ नहीं आया।', en: "Sorry, I didn't get that." }, lang),

  askLocation: (lang: ReplyLang, channel: Channel = 'whatsapp') =>
    pick(
      channel === 'telegram'
        ? {
            hinglish: 'Kaunsa area aur gali? Aap neeche button se location bhi bhej sakte hain.',
            hi: 'कौन सा एरिया और गली? आप नीचे बटन से लोकेशन भी भेज सकते हैं।',
            en: 'Which area and street? You can also tap the button below to send your location.',
          }
        : {
            hinglish: 'Kaunsa area aur gali? Aap WhatsApp location bhi bhej sakte hain.',
            hi: 'कौन सा एरिया और गली? आप WhatsApp लोकेशन भी भेज सकते हैं।',
            en: 'Which area and street? You can also send your WhatsApp location.',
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
          }
        : {
            hinglish: 'Koi baat nahi. WhatsApp location bhej dijiye, ya paas ka koi landmark likhiye.',
            hi: 'कोई बात नहीं। WhatsApp लोकेशन भेज दीजिए, या पास का कोई लैंडमार्क लिखिए।',
            en: 'No problem. Send your WhatsApp location, or type a nearby landmark.',
          },
      lang,
    ),

  confirmArea: (area: string, lang: ReplyLang) =>
    pick(
      {
        hinglish: `Kya aapka matlab ${area} hai? Haan ya nahi likhiye.`,
        hi: `क्या आपका मतलब ${areaByName(area)?.hi ?? area} है? हाँ या नहीं लिखिए।`,
        en: `Did you mean ${area}? Reply yes or no.`,
      },
      lang,
    ),

  askDuration: (lang: ReplyLang) =>
    pick({ hinglish: 'Kitne din se ho raha hai?', hi: 'कितने दिन से हो रहा है?', en: 'How many days has this been going on?' }, lang),

  askScope: (lang: ReplyLang) =>
    pick({ hinglish: 'Sirf aapka ghar ya poori gali?', hi: 'सिर्फ़ आपका घर या पूरी गली?', en: 'Only your house, or the whole street?' }, lang),

  askProblem: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Kya problem hai? Jaise: paani nahi aa raha.',
        hi: 'क्या समस्या है? जैसे: पानी नहीं आ रहा।',
        en: 'What is the problem? For example: no water.',
      },
      lang,
    ),

  pinFirst: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Location mil gayi. Ab problem likhiye, jaise: 3 din se paani nahi aa raha.',
        hi: 'लोकेशन मिल गई। अब समस्या लिखिए, जैसे: 3 दिन से पानी नहीं आ रहा।',
        en: 'Got your location. Now tell me the problem, like: no water for 3 days.',
      },
      lang,
    ),

  readback: (
    d: Place & { issue_type: IssueType; durationDays: number | null; scope: Scope | null; dept: Dept },
    lang: ReplyLang,
  ) => {
    const pinOnly = !d.area && !d.location_text && d.lat !== null
    const name = placeName(d, lang)
    const problem = ISSUE_PROBLEM[d.issue_type][lang]
    const dur = durationText(d.durationDays, lang)
    if (lang === 'en') {
      const where = pinOnly ? 'at your shared location' : `at ${name}`
      const scope = d.scope === 'street' ? ', whole street' : d.scope === 'house' ? ', your house only' : ''
      return squash(`I noted: ${problem} ${where}${scope}${dur ? `, ${dur}` : ''}. Send to ${d.dept}? Reply yes or no.`)
    }
    if (lang === 'hi') {
      const where = pinOnly ? 'आपकी भेजी लोकेशन पर' : `${name} में`
      const scope = d.scope === 'street' ? 'पूरी गली में' : d.scope === 'house' ? 'सिर्फ़ आपके घर में' : ''
      return squash(`मैंने लिखा: ${where} ${dur} ${scope} ${problem}। ${d.dept} को भेजूँ? हाँ या नहीं लिखिए।`)
    }
    const where = pinOnly ? 'aapki bheji location par' : `${name} me`
    const scope = d.scope === 'street' ? 'poori gali me' : d.scope === 'house' ? 'sirf aapke ghar me' : ''
    return squash(`Maine likha: ${where} ${dur} ${scope} ${problem}. ${d.dept} ko bhejun? Haan ya nahi likhiye.`)
  },

  yesOrNo: (lang: ReplyLang) => pick({ hinglish: 'Haan ya nahi likhiye.', hi: 'हाँ या नहीं लिखिए।', en: 'Reply yes or no.' }, lang),

  whatWrong: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Kya galat hai? Jagah, problem, ya din?',
        hi: 'क्या ग़लत है? जगह, समस्या, या दिन?',
        en: "What's wrong? The place, the problem, or the days?",
      },
      lang,
    ),

  filed: (id: string, lang: ReplyLang) =>
    pick(
      {
        hinglish: `Shikayat bhej di. Aapka number: ${id}. Status ke liye 'status' likhiye.`,
        hi: `शिकायत भेज दी। आपका नंबर: ${id}। स्टेटस के लिए 'status' लिखिए।`,
        en: `Complaint sent. Your number: ${id}. Send 'status' to check on it.`,
      },
      lang,
    ),

  emergency: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Yeh khatarnaak hai. Abhi 112 par call kariye.',
        hi: 'यह ख़तरनाक है। अभी 112 पर कॉल कीजिए।',
        en: 'This is dangerous. Call 112 now.',
      },
      lang,
    ),

  voiceNote: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Voice note mila. Abhi ke liye text me likhiye, ya Wispr Flow se bolkar likhiye.',
        hi: 'वॉइस नोट मिला। अभी के लिए टेक्स्ट में लिखिए, या Wispr Flow से बोलकर लिखिए।',
        en: 'Got your voice note. For now, please type it, or dictate it with Wispr Flow.',
      },
      lang,
    ),

  noComplaints: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Abhi koi shikayat nahi hai. Apni problem likhiye.',
        hi: 'अभी कोई शिकायत नहीं है। अपनी समस्या लिखिए।',
        en: 'You have no complaints yet. Tell me your problem.',
      },
      lang,
    ),

  status: (
    c: Place & { id: string; issue_type: IssueType; department: Dept },
    status: Status,
    lang: ReplyLang,
  ) => {
    const dept = c.department
    const progress: Record<Status, Text> = {
      Filed: { hinglish: `${dept} ko bhej di gayi hai.`, hi: `${dept} को भेज दी गई है।`, en: `It has been sent to ${dept}.` },
      Assigned: { hinglish: `${dept} ne kaam saunp diya hai.`, hi: `${dept} ने काम सौंप दिया है।`, en: `${dept} has assigned it.` },
      'In progress': { hinglish: `${dept} kaam kar raha hai.`, hi: `${dept} काम कर रहा है।`, en: `${dept} is working on it.` },
      Escalated: { hinglish: '3 din ho gaye, maine upar bhej diya.', hi: '3 दिन हो गए, मैंने ऊपर भेज दिया।', en: "It's been 3 days, so I escalated it." },
      Fixed: { hinglish: 'Kaam ho gaya!', hi: 'काम हो गया!', en: 'It has been fixed!' },
    }
    const what = [ISSUE_NAME[c.issue_type][lang], placeName(c, lang)].filter(Boolean).join(', ')
    const head = pick({ hinglish: 'Shikayat', hi: 'शिकायत', en: 'Complaint' }, lang)
    const end = lang === 'hi' ? '।' : '.'
    return `${head} ${c.id} (${what}): ${STATUS_LABEL[status][lang]}${end} ${progress[status][lang]}`
  },

  error: (lang: ReplyLang) =>
    pick(
      {
        hinglish: 'Maaf kijiye, kuch gadbad ho gayi. Phir se bhejiye.',
        hi: 'माफ़ कीजिए, कुछ गड़बड़ हो गई। फिर से भेजिए।',
        en: 'Sorry, something went wrong. Please send that again.',
      },
      lang,
    ),
}

/** WhatsApp messages through Twilio are capped at 1600 characters. */
export const MAX_REPLY_CHARS = 1500

export function clip(text: string): string {
  return text.length <= MAX_REPLY_CHARS ? text : `${text.slice(0, MAX_REPLY_CHARS - 1)}…`
}
