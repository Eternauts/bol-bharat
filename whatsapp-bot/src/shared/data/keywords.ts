// Copied from the Bol Bharat web app: src/data/keywords.ts
// Do not edit here: change the web app, then run `npm run sync-shared`.

import type { IssueType } from '../types'

/**
 * Multilingual keyword lists. Everything here is compared after
 * transliteration (Devanagari/Kannada to Latin) and phonetic normalisation,
 * so "paani", "pani", "पानी" all land on the same key. Native-script terms
 * are listed where speech engines commonly emit them.
 *
 * strong: an unambiguous mention of the problem.
 * weak:   could be part of an address ("MG Road") so it is not enough alone.
 */
export const ISSUE_KEYWORDS: Record<IssueType, { strong: string[]; weak: string[] }> = {
  water: {
    strong: [
      'paani', 'pani', 'neeru', 'niru', 'neer', 'water', 'nal', 'nall', 'tap',
      'water supply', 'no water', 'paani nahi', 'pipe leak', 'pipeline', 'borewell',
      'kaveri', 'cauvery', 'neellu', 'neelu', 'jol', 'ganda paani', 'dirty water',
      'पानी', 'नल', 'ನೀರು',
    ],
    weak: ['tank', 'tanki', 'motor', 'supply', 'leak', 'jal'],
  },
  power: {
    strong: [
      'bijli', 'bijlee', 'current', 'karant', 'karent', 'light', 'lights', 'lite', 'lait',
      'power', 'pavar', 'power cut', 'electricity', 'belaku', 'vidyut', 'vidyuth',
      'transformer', 'voltage', 'batti', 'load shedding',
      'बिजली', 'करंट', 'लाइट', 'ಕರೆಂಟ್', 'ಬೆಳಕು', 'ವಿದ್ಯುತ್',
    ],
    weak: ['meter', 'roshni', 'wire', 'wires', 'taar'],
  },
  streetlight: {
    strong: [
      'streetlight', 'street light', 'street lights', 'streetlights', 'street lamp',
      'streetlamp', 'khamba', 'khambha', 'khambe', 'pole light', 'road light',
      'beedi deepa', 'beedi dipa', 'deepa', 'lamp post', 'kamba light',
      'स्ट्रीट लाइट', 'खंभा', 'ಬೀದಿ ದೀಪ',
    ],
    weak: ['lamp'],
  },
  garbage: {
    strong: [
      'kachra', 'kachara', 'kasa', 'kasada', 'garbage', 'trash', 'waste', 'kooda',
      'kuda', 'kuuda', 'gandagi', 'moyla', 'chetta', 'rubbish', 'dustbin', 'dump',
      'कचरा', 'कूड़ा', 'ಕಸ',
    ],
    weak: ['bin', 'smell', 'badboo'],
  },
  road: {
    strong: [
      'gaddha', 'gadda', 'khadda', 'pothole', 'potholes', 'pot hole', 'gundi',
      'road kharab', 'kharab road', 'sadak kharab', 'tooti sadak', 'road damaged',
      'damaged road', 'broken road', 'road broken', 'raste haalagide', 'sadak toot',
      'speed breaker', 'footpath',
      'गड्ढा', 'ಗುಂಡಿ',
    ],
    weak: ['road', 'sadak', 'sarak', 'rasta', 'raasta', 'raste', 'rasthe', 'roadu', 'सड़क', 'ರಸ್ತೆ'],
  },
  drainage: {
    strong: [
      'naali', 'nali', 'naala', 'nala', 'drain', 'drainage', 'gutter', 'gatar', 'sewer',
      'sewage', 'manhole', 'charandi', 'chirandi', 'nordoma', 'drain full', 'drain block',
      'नाली', 'नाला', 'गटर', 'ಚರಂಡಿ',
    ],
    weak: ['overflow', 'ole'],
  },
  other: { strong: [], weak: [] },
}

/** Words that only describe danger. Each is a token or token sequence. */
export const EMERGENCY_SINGLE = [
  'fire', 'aag', 'aaga', 'benki', 'agni', 'shock', 'jhatka', 'jhataka', 'spark', 'sparking',
  'chingari', 'gas', 'gaas', 'accident', 'aksident', 'durghatna', 'apaghata', 'apaghat',
  'takkar', 'electrocuted', 'short circuit', 'gas leak', 'dhuan', 'dhuaan', 'smoke',
  'आग', 'ಬೆಂಕಿ',
]

/** Things that are dangerous when they fall or break. */
export const EMERGENCY_OBJECTS = ['wire', 'wires', 'vair', 'vayar', 'taar', 'tar', 'khamba', 'kamba', 'pole', 'transformer']
export const EMERGENCY_OBJECT_STATES = [
  'gira', 'giri', 'gire', 'gir', 'giraa', 'toota', 'tuta', 'tooti', 'tuti', 'toot', 'biddide',
  'biddu', 'bidde', 'fell', 'fallen', 'down', 'latak', 'latka', 'latakta', 'khula', 'open',
  'hanging', 'blast', 'phata', 'phat', 'pada', 'padi', 'cut', 'loose', 'naked', 'live', 'bare',
  'jal', 'jala', 'burning', 'smoke',
]
/** "current aa raha" (live current) as opposed to "current nahi aa raha" (outage). */
export const LIVE_CURRENT_HEADS = ['current', 'karant', 'karent']
export const LIVE_CURRENT_STATES = ['aa', 'a', 'lag', 'laga', 'lagta', 'lagti', 'maar', 'maara', 'marta', 'hodi', 'hodiyuttide', 'hodeyuttide', 'bartide', 'barta', 'flowing', 'leaking']
export const NEGATIONS = ['nahi', 'nahin', 'nai', 'na', 'illa', 'ledu', 'not', 'no', 'nathi']

export const HINDI_MARKERS = [
  'hai', 'hain', 'nahi', 'nahin', 'nai', 'mein', 'men', 'se', 'ka', 'ki', 'ke', 'ko', 'aa',
  'raha', 'rahi', 'rahe', 'mera', 'mere', 'meri', 'hamara', 'hamare', 'humare', 'hamari',
  'paani', 'pani', 'bijli', 'kachra', 'din', 'kal', 'gali', 'ghar', 'kya', 'kaunsa', 'kaun',
  'theek', 'thik', 'haan', 'han', 'ji', 'sadak', 'naali', 'hafta', 'hafte', 'pada', 'padi',
  'band', 'aur', 'bhi', 'abhi', 'kuch', 'hum', 'yeh', 'ye', 'woh', 'wo', 'tha', 'thi', 'hua',
  'hui', 'gaya', 'gayi', 'gira', 'dadi', 'nani', 'liye', 'pe', 'bahut', 'bohot', 'koi',
  'jagah', 'kab', 'kitne', 'sirf', 'poori', 'puri', 'bhejo', 'batao', 'boliye', 'karo',
  'kijiye', 'pata', 'maloom', 'sab', 'wala', 'wali', 'hoga', 'hogi', 'raat', 'subah',
  'galat', 'badlo', 'pehla', 'doosra', 'dusra', 'teen', 'chaar', 'paanch', 'me',
]
export const KANNADA_MARKERS = [
  'namma', 'nanna', 'nimma', 'mane', 'illa', 'ide', 'aagide', 'agide', 'neeru', 'niru',
  'belaku', 'kasa', 'beedi', 'beedhi', 'raste', 'rasthe', 'alli', 'nalli', 'inda', 'dina',
  'dinadinda', 'eshtu', 'houdu', 'howdu', 'haudu', 'gottilla', 'gothilla', 'banthu', 'bantu',
  'hogide', 'barta', 'bartilla', 'barthilla', 'bandilla', 'ilva', 'swalpa', 'maadi', 'madi',
  'aaytu', 'aithu', 'charandi', 'kelsa', 'kelasa', 'yaava', 'yavudu', 'enu', 'yenu', 'beku',
  'beda', 'tumba', 'jaasti', 'ninne', 'monne', 'ivattu', 'vaara', 'kalisi', 'heli', 'helri',
  'helirri', 'biddide', 'haalagide', 'hodide', 'kettide', 'avaru', 'avara', 'ajji', 'modalu',
  'eradu', 'mooru', 'ondu', 'alla',
  // Telugu words heard in Kannada-Telugu code-mixing
  'neellu', 'ledu', 'intlo', 'veedhi', 'rojulu', 'roju', 'chetta', 'nunchi', 'undi', 'ledhu', 'avunu',
]
export const ENGLISH_MARKERS = [
  'the', 'is', 'are', 'not', 'no', 'my', 'our', 'there', 'since', 'for', 'days', 'day',
  'from', 'has', 'have', 'been', 'coming', 'please', 'yes', 'street', 'house', 'home',
  'whole', 'what', 'happened', 'complaint', 'water', 'light', 'power', 'garbage', 'road',
  'drain', 'week', 'weeks', 'broken', 'working', 'near', 'and', 'in', 'at', 'of', 'it',
  'this', 'that', 'i', 'we', 'they', 'yesterday', 'today', 'help', 'fixed', 'problem',
  'first', 'second', 'okay', 'wrong', 'place',
]

export const SCOPE_STREET = [
  'poori gali', 'puri gali', 'poora gali', 'saari gali', 'sari gali', 'whole street',
  'entire street', 'full street', 'whole area', 'whole colony', 'beedi', 'beedhi', 'veedhi',
  'mohalla', 'colony', 'sab ghar', 'sabka', 'everyone', 'neighbours', 'neighbors',
  'mere area', 'mera area', 'hamare area', 'our area', 'my area', 'namma area', 'namma beedi',
  'ella mane', 'ella manege', 'idee beedi', 'poora beedi', 'poora area', 'poori colony',
  'पूरी गली', 'ಬೀದಿ',
]
export const SCOPE_HOUSE = [
  'ghar', 'mera ghar', 'sirf ghar', 'mane', 'manege', 'maneli', 'maneyalli', 'house', 'home',
  'my house', 'flat', 'intlo', 'sirf mera', 'only my', 'only mine', 'घर', 'ಮನೆ',
]

export const YES_WORDS = [
  'haan', 'han', 'ha', 'haa', 'hanji', 'haanji', 'ji', 'yes', 'yeah', 'yep', 'ok', 'okay',
  'theek', 'thik', 'sahi', 'bhejo', 'bhej do', 'houdu', 'howdu', 'haudu', 'sari', 'avunu',
  'send', 'confirm', 'kalisi', 'kalisu', 'correct', 'right', 'हाँ', 'हां', 'ಹೌದು',
]
export const NO_WORDS = [
  'nahi', 'nahin', 'nai', 'na', 'no', 'nope', 'galat', 'badlo', 'illa', 'alla', 'beda',
  'kaadu', 'ledu', 'wrong', 'change', 'mat', 'नहीं', 'ಇಲ್ಲ',
]
export const DONT_KNOW = [
  'pata nahi', 'pta nahi', 'nahi pata', 'maloom nahi', 'malum nahi', 'nahi maloom',
  'gottilla', 'gothilla', 'gotilla', 'dont know', 'do not know', 'no idea', 'not sure',
  'teliyadu', 'jani na', 'पता नहीं', 'ಗೊತ್ತಿಲ್ಲ',
]
export const FIRST_WORDS = ['pehla', 'pahla', 'pehle', 'pehli', 'first', '1', 'ek', 'one', 'modalu', 'modalaneyadu', 'modaladu', 'modalnedu', 'ondu']
export const SECOND_WORDS = ['doosra', 'dusra', 'doosri', 'dusri', 'second', '2', 'do', 'two', 'eradu', 'eradaneyadu', 'erdu', 'rendu']
export const OTHER_WORDS = ['kuch aur', 'kuchh aur', 'aur kuch', 'something else', 'other', 'bere', 'bere samasye', 'doosri problem']

export const TRACK_PHRASES = [
  'kya hua', 'kya huwa', 'status', 'track', 'kahan tak', 'kab tak', 'update', 'enaaytu',
  'enaytu', 'enaithu', 'enaitu', 'what happened', 'whats happening', 'any update',
  'meri complaint', 'meri shikayat', 'my complaint', 'nanna dooru', 'क्या हुआ', 'ಏನಾಯ್ತು',
]

export const FIELD_LOCATION = ['jagah', 'jaga', 'jaaga', 'place', 'location', 'area', 'gali', 'address', 'ilaka', 'sthala', 'jagah galat']
export const FIELD_ISSUE = ['problem', 'samasya', 'samasye', 'issue', 'dikkat', 'pareshani', 'shikayat', 'complaint']
export const FIELD_DURATION = ['din', 'dina', 'days', 'day', 'time', 'samay', 'kab', 'kitne', 'hafta', 'date', 'samaya']

/** Number words in Hindi, Kannada, Telugu, Bengali and English. */
export const NUMBER_WORDS: Record<string, number> = {
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6,
  saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, pandrah: 15, bees: 20,
  ondu: 1, eradu: 2, erdu: 2, mooru: 3, muru: 3, naalku: 4, nalku: 4, aidu: 5, aaru: 6,
  elu: 7, entu: 8, ombattu: 9, hattu: 10,
  okati: 1, rendu: 2, moodu: 3, naalugu: 4,
  dui: 2, pach: 5,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  a: 1, an: 1,
}

export const DURATION_UNITS: Record<string, number> = {
  // days
  din: 1, dino: 1, dinon: 1, dinse: 1, dina: 1, dinagalu: 1, dinagalinda: 1, dinadinda: 1,
  dinadhinda: 1, day: 1, days: 1, roju: 1, rojulu: 1, rojula: 1,
  // weeks
  hafta: 7, hafte: 7, hafton: 7, haftey: 7, week: 7, weeks: 7, vaara: 7, vara: 7,
  vaaradinda: 7, varam: 7,
  // months
  mahina: 30, mahine: 30, mahino: 30, mahinon: 30, month: 30, months: 30, tingalu: 30,
  tingalinda: 30, nela: 30,
  // hours (counted as "today")
  ghanta: 0, ghante: 0, ghanton: 0, hour: 0, hours: 0, hr: 0, hrs: 0, gante: 0, gantegalinda: 0,
}

export const RELATIVE_DURATION: { phrase: string; days: number }[] = [
  { phrase: 'kal se', days: 1 }, { phrase: 'kal raat se', days: 1 }, { phrase: 'kal subah se', days: 1 },
  { phrase: 'kalse', days: 1 }, { phrase: 'since yesterday', days: 1 }, { phrase: 'yesterday', days: 1 },
  { phrase: 'ninne', days: 1 }, { phrase: 'ninneyinda', days: 1 }, { phrase: 'ninnenda', days: 1 },
  { phrase: 'parso', days: 2 }, { phrase: 'parson', days: 2 }, { phrase: 'monne', days: 2 },
  { phrase: 'aaj se', days: 0 }, { phrase: 'aaj subah', days: 0 }, { phrase: 'subah se', days: 0 },
  { phrase: 'since morning', days: 0 }, { phrase: 'this morning', days: 0 }, { phrase: 'today', days: 0 },
  { phrase: 'ivattu', days: 0 }, { phrase: 'ivattininda', days: 0 }, { phrase: 'beligge', days: 0 },
  { phrase: 'hafte bhar', days: 7 }, { phrase: 'ek hafta', days: 7 }, { phrase: 'a week', days: 7 },
  { phrase: 'कल से', days: 1 }, { phrase: 'आज से', days: 0 },
]

/** Mentions of an agency, for "Yeh BBMP ka hai" re-routing. */
export const DEPT_MENTIONS: { dept: 'BBMP' | 'BESCOM' | 'BWSSB'; terms: string[] }[] = [
  { dept: 'BBMP', terms: ['bbmp', 'palike', 'corporation', 'nagar nigam', 'mahanagara palike', 'gba'] },
  { dept: 'BESCOM', terms: ['bescom', 'beskom', 'keb', 'electricity board', 'bijli board', 'bijli vibhag'] },
  { dept: 'BWSSB', terms: ['bwssb', 'water board', 'jal board', 'jala mandali', 'jalamandali'] },
]

/** Filler words that should never be mistaken for a place name. */
export const AREA_STOPWORDS = [
  'me', 'mein', 'men', 'se', 'ka', 'ki', 'ke', 'ko', 'hai', 'he', 'nahi', 'nai', 'na', 'aa', 'a',
  'raha', 'rahi', 'rahe', 'ho', 'tha', 'thi', 'mera', 'mere', 'meri', 'hamara', 'hamare', 'area',
  'gali', 'ghar', 'paas', 'near', 'in', 'at', 'on', 'of', 'to', 'is', 'are', 'and', 'aur', 'ya',
  'or', 'my', 'our', 'the', 'an', 'alli', 'nalli', 'inda', 'ide', 'illa', 'namma', 'nanna',
  'mane', 'beedi', 'cross', 'main', 'street', 'block', 'stage', 'phase', 'sector', 'lane',
  'number', 'no', 'yes', 'haan', 'band', 'pada', 'full', 'aagide', 'kharab', 'since', 'din',
  'dina', 'days', 'day', 'hafta', 'hafte', 'week', 'kal', 'aaj', 'there', 'not', 'house',
  'whole', 'poori', 'puri', 'gira', 'hua', 'yeh', 'ye', 'wala', 'wali', 'bhi', 'problem',
  'complaint', 'shikayat', 'pe', 'par', 'side', 'opposite', 'behind', 'road',
]
