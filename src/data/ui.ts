import type { Lang, Status } from '../types'

/** On-screen labels. Shown as "<user's language> / English". */
const UI = {
  appName: { hi: 'Bol Bharat', kn: 'ಬೋಲ್ ಭಾರತ್', en: 'Bol Bharat' },
  tagline: { hi: 'Boliye, hum theek karwayenge', kn: 'ಹೇಳಿ, ನಾವು ಸರಿಪಡಿಸುತ್ತೇವೆ', en: "Speak your complaint, we'll get it fixed" },
  speak: { hi: 'Boliye', kn: 'ಹೇಳಿರಿ', en: 'Speak' },
  flowLabel: { hi: 'Wispr Flow se yahan boliye', kn: 'Wispr Flow ಮೂಲಕ ಇಲ್ಲಿ ಹೇಳಿ', en: 'Dictate here with Wispr Flow' },
  flowHint: {
    hi: 'Box par tap karke Flow chalu kariye. Text aate hi apne aap bhej denge.',
    kn: 'ಬಾಕ್ಸ್ ಒತ್ತಿ Flow ಆನ್ ಮಾಡಿ. ಪಠ್ಯ ಬಂದ ತಕ್ಷಣ ಕಳುಹಿಸುತ್ತೇವೆ.',
    en: 'Tap the box and start Flow. Text is sent as soon as it arrives.',
  },
  placeholder: { hi: 'Jaise: Mere area me 3 din se paani nahi aa raha', kn: 'ಉದಾ: ನಮ್ಮ ಮನೆಗೆ ನೀರು ಬರ್ತಿಲ್ಲ', en: 'e.g. No water in my street for 3 days' },
  send: { hi: 'Bhejo', kn: 'ಕಳುಹಿಸಿ', en: 'Send' },
  sendingIn: { hi: 'Bhej raha hoon', kn: 'ಕಳುಹಿಸುತ್ತಿದ್ದೇನೆ', en: 'Sending in' },
  mic: { hi: 'Mic', kn: 'ಮೈಕ್', en: 'Mic' },
  stop: { hi: 'Ruko', kn: 'ನಿಲ್ಲಿಸಿ', en: 'Stop' },
  listening: { hi: 'Sun raha hoon…', kn: 'ಕೇಳುತ್ತಿದ್ದೇನೆ…', en: 'Listening…' },
  calibrating: { hi: 'Aas paas ki awaaz naap raha hoon…', kn: 'ಸುತ್ತಲಿನ ಶಬ್ದ ಅಳೆಯುತ್ತಿದ್ದೇನೆ…', en: 'Measuring background noise…' },
  noMic: {
    hi: 'Is browser me mic nahi hai. Wispr Flow ya tasveer use kariye.',
    kn: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮೈಕ್ ಇಲ್ಲ. Wispr Flow ಅಥವಾ ಚಿತ್ರ ಬಳಸಿ.',
    en: 'No mic in this browser. Use Wispr Flow or the pictures.',
  },
  replay: { hi: 'Phir suniye', kn: 'ಮತ್ತೆ ಕೇಳಿ', en: 'Replay' },
  home: { hi: 'Shuru', kn: 'ಮುಖಪುಟ', en: 'Home' },
  myComplaints: { hi: 'Meri shikayat', kn: 'ನನ್ನ ದೂರು', en: 'My complaints' },
  newComplaint: { hi: 'Nayi shikayat', kn: 'ಹೊಸ ದೂರು', en: 'New complaint' },
  forSomeone: { hi: 'Kisi aur ke liye', kn: 'ಬೇರೆಯವರಿಗಾಗಿ', en: 'For someone else' },
  orTapPicture: { hi: 'Ya tasveer dabaiye', kn: 'ಅಥವಾ ಚಿತ್ರ ಒತ್ತಿ', en: 'Or tap a picture' },
  youSaid: { hi: 'Aapne kaha', kn: 'ನೀವು ಹೇಳಿದ್ದು', en: 'You said' },
  understood: { hi: 'Maine samjha', kn: 'ನನಗೆ ಅರ್ಥವಾಗಿದ್ದು', en: 'What I understood' },
  dontKnow: { hi: 'Pata nahi, GPS lo', kn: 'ಗೊತ್ತಿಲ್ಲ, GPS ಬಳಸಿ', en: "Don't know, use GPS" },
  yes: { hi: 'Haan', kn: 'ಹೌದು', en: 'Yes' },
  no: { hi: 'Nahi', kn: 'ಇಲ್ಲ', en: 'No' },
  yesSend: { hi: 'Haan, bhejo', kn: 'ಹೌದು, ಕಳುಹಿಸಿ', en: 'Yes, send' },
  noChange: { hi: 'Nahi, badlo', kn: 'ಇಲ್ಲ, ಬದಲಿಸಿ', en: 'No, change' },
  first: { hi: 'Pehla', kn: 'ಮೊದಲನೆಯದು', en: 'First' },
  second: { hi: 'Doosra', kn: 'ಎರಡನೆಯದು', en: 'Second' },
  house: { hi: 'Sirf mera ghar', kn: 'ನನ್ನ ಮನೆ ಮಾತ್ರ', en: 'Only my house' },
  street: { hi: 'Poori gali', kn: 'ಪೂರ್ತಿ ಬೀದಿ', en: 'Whole street' },
  today: { hi: 'Aaj se', kn: 'ಇವತ್ತಿನಿಂದ', en: 'Since today' },
  yesterday: { hi: 'Kal se', kn: 'ನಿನ್ನೆಯಿಂದ', en: 'Since yesterday' },
  threeDays: { hi: '3 din', kn: '3 ದಿನ', en: '3 days' },
  oneWeek: { hi: '1 hafta', kn: '1 ವಾರ', en: '1 week' },
  longer: { hi: 'Zyada', kn: 'ಇನ್ನೂ ಹೆಚ್ಚು', en: 'Longer' },
  notSure: { hi: 'Pata nahi', kn: 'ಗೊತ್ತಿಲ್ಲ', en: 'Not sure' },
  skip: { hi: 'Chhodiye', kn: 'ಬಿಡಿ', en: 'Skip' },
  place: { hi: 'Jagah', kn: 'ಜಾಗ', en: 'Place' },
  problem: { hi: 'Problem', kn: 'ಸಮಸ್ಯೆ', en: 'Problem' },
  days: { hi: 'Din', kn: 'ದಿನ', en: 'Days' },
  somethingElse: { hi: 'Kuch aur', kn: 'ಬೇರೆ ಏನೋ', en: 'Something else' },
  call112: { hi: '112 par call karein', kn: '112 ಗೆ ಕರೆ ಮಾಡಿ', en: 'Call 112' },
  dangerTitle: { hi: 'Khatra!', kn: 'ಅಪಾಯ!', en: 'Danger!' },
  alsoFile: { hi: 'Shikayat bhi darj karein', kn: 'ದೂರು ಕೂಡ ದಾಖಲಿಸಿ', en: 'Also file a complaint' },
  complaintNo: { hi: 'Shikayat number', kn: 'ದೂರು ಸಂಖ್ಯೆ', en: 'Complaint number' },
  filed: { hi: 'Shikayat darj ho gayi', kn: 'ದೂರು ದಾಖಲಾಗಿದೆ', en: 'Complaint filed' },
  savedOffline: { hi: 'Phone me save hai', kn: 'ಫೋನ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ', en: 'Saved on this phone' },
  alreadyFiled: { hi: 'Pehle se darj hai', kn: 'ಮೊದಲೇ ದಾಖಲಾಗಿದೆ', en: 'Already reported' },
  listenNumber: { hi: 'Number suniye', kn: 'ಸಂಖ್ಯೆ ಕೇಳಿ', en: 'Hear the number' },
  sendTo: { hi: 'Kisko jayegi', kn: 'ಯಾರಿಗೆ ಹೋಗುತ್ತದೆ', en: 'Goes to' },
  since: { hi: 'Kab se', kn: 'ಯಾವಾಗಿನಿಂದ', en: 'Since' },
  affected: { hi: 'Kahan tak', kn: 'ಎಲ್ಲಿವರೆಗೆ', en: 'Affected' },
  smsTo: { hi: 'SMS update', kn: 'SMS ಅಪ್‌ಡೇಟ್', en: 'SMS updates' },
  askStatus: { hi: 'Poochiye: "Meri complaint ka kya hua?"', kn: 'ಕೇಳಿ: "ನನ್ನ ದೂರು ಏನಾಯ್ತು?"', en: 'Ask: "What happened to my complaint?"' },
  noComplaints: { hi: 'Abhi koi shikayat nahi', kn: 'ಇನ್ನೂ ಯಾವ ದೂರು ಇಲ್ಲ', en: 'No complaints yet' },
  people: { hi: 'log', kn: 'ಜನ', en: 'people' },
  formal: { hi: 'Bheji gayi shikayat', kn: 'ಕಳುಹಿಸಿದ ದೂರು', en: 'Complaint as sent' },
  back: { hi: 'Wapas', kn: 'ಹಿಂದೆ', en: 'Back' },
  online: { hi: 'Internet aa gaya', kn: 'ಇಂಟರ್ನೆಟ್ ಬಂತು', en: 'Back online' },
  privacyShort: { hi: 'Aapki awaaz aur jagah sirf is shikayat ke liye use hogi.', kn: 'ನಿಮ್ಮ ಧ್ವನಿ ಮತ್ತು ಜಾಗ ಈ ದೂರಿಗೆ ಮಾತ್ರ ಬಳಸುತ್ತೇವೆ.', en: 'Your voice and location are used only for this complaint.' },
} satisfies Record<string, Record<Lang, string>>

export type UiKey = keyof typeof UI

export function t(key: UiKey, lang: Lang): { main: string; en: string | null } {
  const entry = UI[key]
  return { main: entry[lang], en: lang === 'en' || entry[lang] === entry.en ? null : entry.en }
}

export const STATUS_LABEL: Record<Status, Record<Lang, string>> = {
  Filed: { hi: 'Darj', kn: 'ದಾಖಲು', en: 'Filed' },
  Assigned: { hi: 'Saunpa gaya', kn: 'ವಹಿಸಲಾಗಿದೆ', en: 'Assigned' },
  'In progress': { hi: 'Kaam chalu', kn: 'ಕೆಲಸ ನಡೆಯುತ್ತಿದೆ', en: 'In progress' },
  Escalated: { hi: 'Upar bheja', kn: 'ಮೇಲಕ್ಕೆ ಕಳುಹಿಸಿದೆ', en: 'Escalated' },
  Fixed: { hi: 'Theek ho gaya', kn: 'ಸರಿಯಾಗಿದೆ', en: 'Fixed' },
}
