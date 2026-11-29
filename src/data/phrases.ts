import type { Dept, IssueType, Lang, Scope } from '../types'
import { areaByName } from './areas'

/**
 * Everything the app says out loud. Each phrase has:
 *  - hi: [Roman Hinglish (shown on screen), Devanagari (spoken by a Hindi voice)]
 *  - kn: [Roman Kannada (spoken if no Kannada voice), Kannada script (shown and spoken)]
 *  - en: English (shown under every prompt, spoken in English mode)
 * Rules: under 20 words, and never the words "category", "ward" or "department".
 */

export type PhraseKey =
  | 'greet'
  | 'askProblemNow'
  | 'chipStart'
  | 'askLocation'
  | 'fixLocation'
  | 'gpsConfirm'
  | 'areaPick'
  | 'askDuration'
  | 'askScope'
  | 'clarify'
  | 'pickIssue'
  | 'fixIssue'
  | 'readback'
  | 'privacy'
  | 'whatWrong'
  | 'emergency'
  | 'duplicate'
  | 'offline'
  | 'sentLater'
  | 'success'
  | 'idSay'
  | 'idRepeat'
  | 'noise'
  | 'notHeard'
  | 'micError'
  | 'askHelper'
  | 'askHelperPhone'
  | 'helperSaved'
  | 'reroute'
  | 'yesOrNo'
  | 'trackFiled'
  | 'trackAssigned'
  | 'trackProgress'
  | 'trackFixed'
  | 'trackEscalated'
  | 'trackNone'
  | 'adminHello'

export interface PhraseArgs {
  issue?: IssueType | null
  area?: string | null
  street?: string | null
  loc?: string | null
  days?: number | null
  scope?: Scope | null
  dept?: Dept
  id?: string
  name?: string | null
  a?: string
  b?: string
  count?: number
}

export interface Prompt {
  key: PhraseKey
  args?: PhraseArgs
}

interface Variants {
  hi: [string, string]
  kn: [string, string]
  en: string
}

export interface Rendered {
  lang: Lang
  /** Text shown big on screen in the user's language. */
  display: string
  /** English line shown underneath. */
  en: string
  /** Roman-script version (for voices that cannot read the native script). */
  roman: string
  /** Native-script version for a Hindi or Kannada voice. */
  native: string
}

/* ------------------------------------------------------------------ */
/* Words that get slotted into phrases                                 */
/* ------------------------------------------------------------------ */

export const ISSUE_NAME: Record<IssueType, { hi: [string, string]; kn: [string, string]; en: string }> = {
  water: { hi: ['Paani', 'पानी'], kn: ['Neeru', 'ನೀರು'], en: 'Water' },
  power: { hi: ['Bijli', 'बिजली'], kn: ['Current', 'ಕರೆಂಟ್'], en: 'Power' },
  streetlight: { hi: ['Street light', 'स्ट्रीट लाइट'], kn: ['Beedi deepa', 'ಬೀದಿ ದೀಪ'], en: 'Streetlight' },
  garbage: { hi: ['Kachra', 'कचरा'], kn: ['Kasa', 'ಕಸ'], en: 'Garbage' },
  road: { hi: ['Sadak', 'सड़क'], kn: ['Raste', 'ರಸ್ತೆ'], en: 'Road' },
  drainage: { hi: ['Naali', 'नाली'], kn: ['Charandi', 'ಚರಂಡಿ'], en: 'Drainage' },
  other: { hi: ['Doosri problem', 'दूसरी प्रॉब्लम'], kn: ['Bere samasye', 'ಬೇರೆ ಸಮಸ್ಯೆ'], en: 'Other' },
}

const ISSUE_PROBLEM: Record<IssueType, { hi: [string, string]; kn: [string, string]; en: string }> = {
  water: { hi: ['paani nahi', 'पानी नहीं'], kn: ['neeru illa', 'ನೀರು ಇಲ್ಲ'], en: 'no water' },
  power: { hi: ['bijli nahi', 'बिजली नहीं'], kn: ['current illa', 'ಕರೆಂಟ್ ಇಲ್ಲ'], en: 'no power' },
  streetlight: { hi: ['street light band', 'स्ट्रीट लाइट बंद'], kn: ['beedi deepa uriyuttilla', 'ಬೀದಿ ದೀಪ ಉರಿಯುತ್ತಿಲ್ಲ'], en: 'streetlight not working' },
  garbage: { hi: ['kachra pada hai', 'कचरा पड़ा है'], kn: ['kasa biddide', 'ಕಸ ಬಿದ್ದಿದೆ'], en: 'garbage not cleared' },
  road: { hi: ['sadak kharab', 'सड़क ख़राब'], kn: ['raste haalagide', 'ರಸ್ತೆ ಹಾಳಾಗಿದೆ'], en: 'road damaged' },
  drainage: { hi: ['naali band', 'नाली बंद'], kn: ['charandi block', 'ಚರಂಡಿ ಬ್ಲಾಕ್'], en: 'drain blocked' },
  other: { hi: ['problem hai', 'प्रॉब्लम है'], kn: ['samasye ide', 'ಸಮಸ್ಯೆ ಇದೆ'], en: 'a problem' },
}

function durHi(days: number | null | undefined): [string, string] {
  if (days == null) return ['', '']
  if (days === 0) return ['aaj se', 'आज से']
  if (days === 1) return ['kal se', 'कल से']
  if (days % 30 === 0) return [`${days / 30} mahine se`, `${days / 30} महीने से`]
  if (days % 7 === 0) return [`${days / 7} hafte se`, `${days / 7} हफ़्ते से`]
  return [`${days} din se`, `${days} दिन से`]
}

function durKn(days: number | null | undefined): [string, string] {
  if (days == null) return ['', '']
  if (days === 0) return ['ivattininda', 'ಇವತ್ತಿನಿಂದ']
  if (days === 1) return ['ninneyinda', 'ನಿನ್ನೆಯಿಂದ']
  if (days % 30 === 0) return [`${days / 30} tingalinda`, `${days / 30} ತಿಂಗಳಿನಿಂದ`]
  if (days % 7 === 0) return [`${days / 7} vaaradinda`, `${days / 7} ವಾರದಿಂದ`]
  return [`${days} dinadinda`, `${days} ದಿನದಿಂದ`]
}

function durEn(days: number | null | undefined): string {
  if (days == null) return ''
  if (days === 0) return 'since today'
  if (days === 1) return 'since yesterday'
  if (days % 30 === 0) return `for ${days / 30} month${days === 30 ? '' : 's'}`
  if (days % 7 === 0) return `for ${days / 7} week${days === 7 ? '' : 's'}`
  return `for ${days} days`
}

/** Place label: "Malleshwaram 8th Cross", with the area in the chosen script. */
export function placeLabel(args: PhraseArgs, script: 'latin' | 'hi' | 'kn' = 'latin'): string {
  const a = areaByName(args.area)
  let areaName = args.area ?? ''
  if (a && script === 'hi') areaName = a.hi
  if (a && script === 'kn') areaName = a.kn
  if (!areaName && args.loc) return args.loc.split(/\s+/).slice(0, 5).join(' ')
  return [areaName, args.street].filter(Boolean).join(' ')
}

/** "BB-2026-4517" -> "B, B. 2, 0, 2, 6. 4, 5, 1, 7." so voices read it digit by digit. */
export function spellId(id: string): string {
  return id
    .split('-')
    .map((part) => part.split('').join(', '))
    .join('. ')
    .concat('.')
}

const squash = (s: string) => s.replace(/\s+/g, ' ').replace(/\s+([.,?!।])/g, '$1').trim()

/* ------------------------------------------------------------------ */
/* Phrase table                                                        */
/* ------------------------------------------------------------------ */

const P: Record<PhraseKey, (a: PhraseArgs) => Variants> = {
  greet: () => ({
    hi: ['Namaste! Apni problem boliye.', 'नमस्ते! अपनी प्रॉब्लम बोलिए।'],
    kn: ['Namaskara! Nimage enu samasye? Helirri.', 'ನಮಸ್ಕಾರ! ನಿಮಗೆ ಏನು ಸಮಸ್ಯೆ? ಹೇಳಿರಿ.'],
    en: 'Namaste! Tell me your problem.',
  }),
  askProblemNow: () => ({
    hi: ['Ab unki problem boliye.', 'अब उनकी प्रॉब्लम बोलिए।'],
    kn: ['Eega avara samasye heli.', 'ಈಗ ಅವರ ಸಮಸ್ಯೆ ಹೇಳಿ.'],
    en: 'Now tell me their problem.',
  }),
  chipStart: (a) => {
    const n = ISSUE_NAME[a.issue ?? 'other']
    return {
      hi: [`Theek hai, ${n.hi[0].toLowerCase()}. Kaunsa area aur gali?`, `ठीक है, ${n.hi[1]}। कौन सा एरिया और गली?`],
      kn: [`Sari, ${n.kn[0].toLowerCase()}. Yaava area, yaava raste?`, `ಸರಿ, ${n.kn[1]}. ಯಾವ ಏರಿಯಾ, ಯಾವ ರಸ್ತೆ?`],
      en: `Okay, ${n.en.toLowerCase()}. Which area and street?`,
    }
  },
  askLocation: () => ({
    hi: ['Kaunsa area aur gali?', 'कौन सा एरिया और गली?'],
    kn: ['Yaava area, yaava raste?', 'ಯಾವ ಏರಿಯಾ, ಯಾವ ರಸ್ತೆ?'],
    en: 'Which area and street?',
  }),
  fixLocation: () => ({
    hi: ['Sahi jagah boliye. Area aur gali.', 'सही जगह बोलिए। एरिया और गली।'],
    kn: ['Sariyaada jaaga heli. Area mattu raste.', 'ಸರಿಯಾದ ಜಾಗ ಹೇಳಿ. ಏರಿಯಾ ಮತ್ತು ರಸ್ತೆ.'],
    en: 'Say the correct place. Area and street.',
  }),
  gpsConfirm: (a) => {
    const lat = placeLabel(a)
    return {
      hi: [`Kya yeh jagah hai? ${lat}.`, `क्या यह जगह है? ${placeLabel(a, 'hi')}।`],
      kn: [`Ee jaaga sariyaa? ${lat}.`, `ಈ ಜಾಗ ಸರಿಯಾ? ${placeLabel(a, 'kn')}.`],
      en: `Is this the place? ${lat}.`,
    }
  },
  areaPick: (a) => {
    const A = areaByName(a.a)
    const B = areaByName(a.b)
    return {
      hi: [`Pehla ${a.a}, doosra ${a.b}. Pehla ya doosra?`, `पहला ${A?.hi ?? a.a}, दूसरा ${B?.hi ?? a.b}। पहला या दूसरा?`],
      kn: [`Modalaneyadu ${a.a}, eradaneyadu ${a.b}. Yaavudu?`, `ಮೊದಲನೆಯದು ${A?.kn ?? a.a}, ಎರಡನೆಯದು ${B?.kn ?? a.b}. ಯಾವುದು?`],
      en: `First ${a.a}, second ${a.b}. First or second?`,
    }
  },
  askDuration: () => ({
    hi: ['Kitne din se?', 'कितने दिन से?'],
    kn: ['Eshtu dinadinda?', 'ಎಷ್ಟು ದಿನದಿಂದ?'],
    en: 'Since how many days?',
  }),
  askScope: () => ({
    hi: ['Sirf aapka ghar ya poori gali?', 'सिर्फ़ आपका घर या पूरी गली?'],
    kn: ['Nimma mane maatra, athava poora beedi?', 'ನಿಮ್ಮ ಮನೆ ಮಾತ್ರ, ಅಥವಾ ಪೂರ್ತಿ ಬೀದಿ?'],
    en: 'Only your house, or the whole street?',
  }),
  clarify: () => ({
    hi: ['Paani ki problem ya light ki?', 'पानी की प्रॉब्लम या लाइट की?'],
    kn: ['Neerina samasyeyaa, current samasyeyaa?', 'ನೀರಿನ ಸಮಸ್ಯೆಯಾ, ಕರೆಂಟ್ ಸಮಸ್ಯೆಯಾ?'],
    en: 'Is it a water problem or a light problem?',
  }),
  pickIssue: () => ({
    hi: ['Tasveer par tap kariye.', 'तस्वीर पर टैप करिए।'],
    kn: ['Chitrada mele ottiri.', 'ಚಿತ್ರದ ಮೇಲೆ ಒತ್ತಿರಿ.'],
    en: 'Tap a picture.',
  }),
  fixIssue: () => ({
    hi: ['Kya problem hai? Tasveer chuniye ya boliye.', 'क्या प्रॉब्लम है? तस्वीर चुनिए या बोलिए।'],
    kn: ['Enu samasye? Chitra ottiri athava heli.', 'ಏನು ಸಮಸ್ಯೆ? ಚಿತ್ರ ಒತ್ತಿರಿ ಅಥವಾ ಹೇಳಿ.'],
    en: 'What is the problem? Tap a picture or say it.',
  }),
  readback: (a) => {
    const issue = ISSUE_PROBLEM[a.issue ?? 'other']
    const street = a.scope === 'street'
    const [dhR, dhN] = durHi(a.days)
    const [dkR, dkN] = durKn(a.days)
    const dept = a.dept ?? 'BBMP'
    return {
      hi: [
        squash(`Maine likha: ${placeLabel(a)}${street ? ', poori gali' : ''} me ${dhR} ${issue.hi[0]}. ${dept} ko bhejun?`),
        squash(`मैंने लिखा: ${placeLabel(a, 'hi')}${street ? ', पूरी गली' : ''} में ${dhN} ${issue.hi[1]}। ${dept} को भेजूँ?`),
      ],
      kn: [
        squash(`Naanu barede: ${placeLabel(a)}${street ? ', poora beediyalli' : ' nalli'} ${dkR} ${issue.kn[0]}. ${dept} ge kalisali?`),
        squash(`ನಾನು ಬರೆದೆ: ${placeLabel(a, 'kn')}${street ? ', ಪೂರ್ತಿ ಬೀದಿಯಲ್ಲಿ' : ' ನಲ್ಲಿ'} ${dkN} ${issue.kn[1]}. ${dept} ಗೆ ಕಳುಹಿಸಲೇ?`),
      ],
      en: squash(`I noted: ${issue.en} at ${placeLabel(a)}${street ? ', whole street,' : ''} ${durEn(a.days)}. Send to ${dept}?`),
    }
  },
  privacy: () => ({
    hi: ['Aapki awaaz aur jagah sirf is shikayat ke liye use hogi.', 'आपकी आवाज़ और जगह सिर्फ़ इस शिकायत के लिए यूज़ होगी।'],
    kn: ['Nimma dhwani mattu jaaga ee doorige maatra balasuttheve.', 'ನಿಮ್ಮ ಧ್ವನಿ ಮತ್ತು ಜಾಗ ಈ ದೂರಿಗೆ ಮಾತ್ರ ಬಳಸುತ್ತೇವೆ.'],
    en: 'Your voice and location are used only for this complaint.',
  }),
  whatWrong: () => ({
    hi: ['Kya galat hai? Jagah, problem, ya din?', 'क्या ग़लत है? जगह, प्रॉब्लम, या दिन?'],
    kn: ['Enu tappu? Jaaga, samasye, athava dina?', 'ಏನು ತಪ್ಪು? ಜಾಗ, ಸಮಸ್ಯೆ, ಅಥವಾ ದಿನ?'],
    en: 'What is wrong? Place, problem, or days?',
  }),
  emergency: () => ({
    hi: ['Yeh khatarnaak hai. Abhi 112 par call kariye.', 'यह ख़तरनाक है। अभी 112 पर कॉल करिए।'],
    kn: ['Idu apaayakaari. Eegale 112 ge call maadi.', 'ಇದು ಅಪಾಯಕಾರಿ. ಈಗಲೇ 112 ಗೆ ಕಾಲ್ ಮಾಡಿ.'],
    en: 'This is dangerous. Call 112 right now.',
  }),
  duplicate: () => ({
    hi: ['Yeh shikayat pehle se hai, aapka naam jod diya.', 'यह शिकायत पहले से है, आपका नाम जोड़ दिया।'],
    kn: ['Ee dooru modale ide, nimma hesaru seriside.', 'ಈ ದೂರು ಮೊದಲೇ ಇದೆ, ನಿಮ್ಮ ಹೆಸರು ಸೇರಿಸಿದೆ.'],
    en: 'This complaint already exists. I added your name.',
  }),
  offline: () => ({
    hi: ['Internet nahi hai, baad me bhej dunga.', 'इंटरनेट नहीं है, बाद में भेज दूँगा।'],
    kn: ['Internet illa, aamele kalisuttene.', 'ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ, ಆಮೇಲೆ ಕಳುಹಿಸುತ್ತೇನೆ.'],
    en: 'No internet. I will send it later.',
  }),
  sentLater: () => ({
    hi: ['Internet aa gaya. Shikayat bhej di.', 'इंटरनेट आ गया। शिकायत भेज दी।'],
    kn: ['Internet bantu. Dooru kalisalaagide.', 'ಇಂಟರ್ನೆಟ್ ಬಂತು. ದೂರು ಕಳುಹಿಸಲಾಗಿದೆ.'],
    en: 'Back online. Your complaint was sent.',
  }),
  success: () => ({
    hi: ['Shikayat darj ho gayi. Aapka number suniye.', 'शिकायत दर्ज हो गई। आपका नंबर सुनिए।'],
    kn: ['Dooru daakhalaagide. Nimma sankhye keli.', 'ದೂರು ದಾಖಲಾಗಿದೆ. ನಿಮ್ಮ ಸಂಖ್ಯೆ ಕೇಳಿ.'],
    en: 'Complaint filed. Here is your number.',
  }),
  idSay: (a) => ({
    hi: [spellId(a.id ?? ''), spellId(a.id ?? '')],
    kn: [spellId(a.id ?? ''), spellId(a.id ?? '')],
    en: spellId(a.id ?? ''),
  }),
  idRepeat: (a) => ({
    hi: [`Phir se: ${spellId(a.id ?? '')}`, `फिर से: ${spellId(a.id ?? '')}`],
    kn: [`Matte: ${spellId(a.id ?? '')}`, `ಮತ್ತೆ: ${spellId(a.id ?? '')}`],
    en: `Again: ${spellId(a.id ?? '')}`,
  }),
  noise: () => ({
    hi: ['Aas paas shor hai. Phone munh ke paas rakhiye aur phir boliye.', 'आस पास शोर है। फ़ोन मुँह के पास रखिए और फिर बोलिए।'],
    kn: ['Suttalu gaddala ide. Phone baayi hattira ittu matte heli.', 'ಸುತ್ತಲೂ ಗದ್ದಲ ಇದೆ. ಫೋನ್ ಬಾಯಿ ಹತ್ತಿರ ಇಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.'],
    en: 'It is noisy around you. Hold the phone near your mouth and speak again.',
  }),
  notHeard: () => ({
    hi: ['Kuch sunai nahi diya. Phir se boliye.', 'कुछ सुनाई नहीं दिया। फिर से बोलिए।'],
    kn: ['Enu kelisalilla. Matte heli.', 'ಏನೂ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಹೇಳಿ.'],
    en: 'I could not hear you. Please say it again.',
  }),
  micError: () => ({
    hi: ['Mic nahi chal raha. Box me boliye ya tasveer dabaiye.', 'माइक नहीं चल रहा। बॉक्स में बोलिए या तस्वीर दबाइए।'],
    kn: ['Mic kelasa maadtilla. Box nalli heli athava chitra ottiri.', 'ಮೈಕ್ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ. ಬಾಕ್ಸ್‌ನಲ್ಲಿ ಹೇಳಿ ಅಥವಾ ಚಿತ್ರ ಒತ್ತಿರಿ.'],
    en: 'The mic is not working. Use the text box or tap a picture.',
  }),
  askHelper: () => ({
    hi: ['Unka naam aur phone number boliye.', 'उनका नाम और फ़ोन नंबर बोलिए।'],
    kn: ['Avara hesaru mattu phone number heli.', 'ಅವರ ಹೆಸರು ಮತ್ತು ಫೋನ್ ನಂಬರ್ ಹೇಳಿ.'],
    en: 'Tell me their name and phone number.',
  }),
  askHelperPhone: () => ({
    hi: ['Unka phone number boliye.', 'उनका फ़ोन नंबर बोलिए।'],
    kn: ['Avara phone number heli.', 'ಅವರ ಫೋನ್ ನಂಬರ್ ಹೇಳಿ.'],
    en: 'Tell me their phone number.',
  }),
  helperSaved: (a) => ({
    hi: [`${a.name || 'Unko'} SMS se update paayenge.`, `${a.name || 'उनको'} SMS से अपडेट पाएँगे।`],
    kn: [`${a.name || 'Avarige'} SMS update baruttade.`, `${a.name || 'ಅವರಿಗೆ'} SMS ಅಪ್‌ಡೇಟ್ ಬರುತ್ತದೆ.`],
    en: `${a.name || 'They'} will get SMS updates.`,
  }),
  reroute: (a) => ({
    hi: [`Theek hai, ${a.dept} ko bhejunga.`, `ठीक है, ${a.dept} को भेजूँगा।`],
    kn: [`Sari, ${a.dept} ge kalisuttene.`, `ಸರಿ, ${a.dept} ಗೆ ಕಳುಹಿಸುತ್ತೇನೆ.`],
    en: `Okay, I will send it to ${a.dept}.`,
  }),
  yesOrNo: () => ({
    hi: ['Haan ya nahi? Bhejun?', 'हाँ या नहीं? भेजूँ?'],
    kn: ['Houdu athava illa? Kalisali?', 'ಹೌದು ಅಥವಾ ಇಲ್ಲ? ಕಳುಹಿಸಲೇ?'],
    en: 'Yes or no? Shall I send it?',
  }),
  trackFiled: (a) => ({
    hi: [`Shikayat darj hai. Jaldi ${a.dept} ko jayegi.`, `शिकायत दर्ज है। जल्दी ${a.dept} को जाएगी।`],
    kn: [`Dooru daakhalaagide. Bega ${a.dept} ge hoguttade.`, `ದೂರು ದಾಖಲಾಗಿದೆ. ಬೇಗ ${a.dept} ಗೆ ಹೋಗುತ್ತದೆ.`],
    en: `Your complaint is filed. It will reach ${a.dept} soon.`,
  }),
  trackAssigned: (a) => ({
    hi: [`${a.dept} ko shikayat mil gayi hai.`, `${a.dept} को शिकायत मिल गई है।`],
    kn: [`${a.dept} ge dooru talupide.`, `${a.dept} ಗೆ ದೂರು ತಲುಪಿದೆ.`],
    en: `${a.dept} has received your complaint.`,
  }),
  trackProgress: (a) => ({
    hi: [`${a.dept} kaam kar raha hai.`, `${a.dept} काम कर रहा है।`],
    kn: [`${a.dept} kelasa maaduttide.`, `${a.dept} ಕೆಲಸ ಮಾಡುತ್ತಿದೆ.`],
    en: `${a.dept} is working on it.`,
  }),
  trackFixed: () => ({
    hi: ['Kaam ho gaya. Problem theek ho gayi.', 'काम हो गया। प्रॉब्लम ठीक हो गई।'],
    kn: ['Kelasa aaytu. Samasye sariyaagide.', 'ಕೆಲಸ ಆಯ್ತು. ಸಮಸ್ಯೆ ಸರಿಯಾಗಿದೆ.'],
    en: 'Done. The problem is fixed.',
  }),
  trackEscalated: () => ({
    hi: ['3 din ho gaye, maine upar bhej diya.', '3 दिन हो गए, मैंने ऊपर भेज दिया।'],
    kn: ['Mooru dina aaytu, naanu mele kalisiddene.', 'ಮೂರು ದಿನ ಆಯ್ತು, ನಾನು ಮೇಲೆ ಕಳುಹಿಸಿದ್ದೇನೆ.'],
    en: 'It has been 3 days. I have escalated it.',
  }),
  trackNone: () => ({
    hi: ['Abhi koi shikayat nahi hai.', 'अभी कोई शिकायत नहीं है।'],
    kn: ['Eega yaava dooru illa.', 'ಈಗ ಯಾವ ದೂರು ಇಲ್ಲ.'],
    en: 'You have no complaints yet.',
  }),
  adminHello: (a) => ({
    hi: [`Admin list. ${a.count ?? 0} shikayatein.`, `एडमिन लिस्ट। ${a.count ?? 0} शिकायतें।`],
    kn: [`Admin list. ${a.count ?? 0} doorugalu.`, `ಅಡ್ಮಿನ್ ಪಟ್ಟಿ. ${a.count ?? 0} ದೂರುಗಳು.`],
    en: `Admin list. ${a.count ?? 0} complaints.`,
  }),
}

export const PHRASE_KEYS = Object.keys(P) as PhraseKey[]

export function render(prompt: Prompt, lang: Lang): Rendered {
  const v = P[prompt.key](prompt.args ?? {})
  if (lang === 'hi') return { lang, display: v.hi[0], en: v.en, roman: v.hi[0], native: v.hi[1] }
  if (lang === 'kn') return { lang, display: v.kn[1], en: v.en, roman: v.kn[0], native: v.kn[1] }
  return { lang, display: v.en, en: v.en, roman: v.en, native: v.en }
}

/** All variants of a phrase, for tests. */
export function variants(prompt: Prompt): string[] {
  const v = P[prompt.key](prompt.args ?? {})
  return [v.hi[0], v.hi[1], v.kn[0], v.kn[1], v.en]
}
