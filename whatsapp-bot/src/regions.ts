/**
 * Which office handles what, per state. The citizen never picks a department;
 * the bot routes by state and problem, and can explain who does what.
 *
 * Helplines are public numbers as of late 2026; check them before relying on
 * them outside a demo. Portal hand-offs and DigiLocker are mocked.
 */
import type { IssueType } from './shared/types'
import type { ReplyLang } from './messages'

export type StateCode = 'KA' | 'TN' | 'OTHER'
type T = Record<ReplyLang, string>

export interface Department {
  code: string
  /** What the read-back says: "BWSSB ko bhejun?". */
  short: string
  full: string
  icon: string
  /** What they handle, in each language. */
  handles: T
  helpline: string
  /** Where the complaint is handed off (mocked in this prototype). */
  portal: string
}

export interface Region {
  code: StateCode
  name: T
  city: T
  departments: Department[]
  routing: Record<IssueType, string>
}

const KA: Region = {
  code: 'KA',
  name: { hinglish: 'Karnataka', hi: 'कर्नाटक', en: 'Karnataka', kn: 'ಕರ್ನಾಟಕ', ta: 'கர்நாடகா' },
  city: { hinglish: 'Bengaluru', hi: 'बेंगलुरु', en: 'Bengaluru', kn: 'ಬೆಂಗಳೂರು', ta: 'பெங்களூரு' },
  departments: [
    {
      code: 'BWSSB',
      short: 'BWSSB',
      full: 'Bangalore Water Supply and Sewerage Board',
      icon: '💧',
      handles: {
        hinglish: 'paani ki supply, pipeline, sewage aur naaliyan',
        hi: 'पानी की सप्लाई, पाइपलाइन, सीवेज और नालियाँ',
        en: 'water supply, pipelines, sewage and drains',
        kn: 'ನೀರು ಸರಬರಾಜು, ಪೈಪ್‌ಲೈನ್, ಒಳಚರಂಡಿ',
        ta: 'குடிநீர் விநியோகம், குழாய், கழிவுநீர், சாக்கடை',
      },
      helpline: '1916',
      portal: 'BWSSB grievance desk',
    },
    {
      code: 'BESCOM',
      short: 'BESCOM',
      full: 'Bangalore Electricity Supply Company',
      icon: '⚡',
      handles: {
        hinglish: 'bijli, power cut, transformer aur street light',
        hi: 'बिजली, पावर कट, ट्रांसफ़ॉर्मर और स्ट्रीट लाइट',
        en: 'electricity, power cuts, transformers and streetlights',
        kn: 'ವಿದ್ಯುತ್, ಕರೆಂಟ್ ಕಡಿತ, ಟ್ರಾನ್ಸ್‌ಫಾರ್ಮರ್, ಬೀದಿ ದೀಪ',
        ta: 'மின்சாரம், மின்தடை, டிரான்ஸ்ஃபார்மர், தெரு விளக்கு',
      },
      helpline: '1912',
      portal: 'BESCOM complaint desk',
    },
    {
      code: 'BBMP',
      short: 'BBMP',
      full: 'Bruhat Bengaluru Mahanagara Palike, now under the Greater Bengaluru Authority',
      icon: '🏙️',
      handles: {
        hinglish: 'sadak, gaddhe, kachra aur baaki shehar ke kaam',
        hi: 'सड़क, गड्ढे, कचरा और शहर के बाक़ी काम',
        en: 'roads, potholes, garbage and other city works',
        kn: 'ರಸ್ತೆ, ಗುಂಡಿ, ಕಸ ಮತ್ತು ನಗರದ ಇತರ ಕೆಲಸ',
        ta: 'சாலை, குழி, குப்பை மற்றும் நகரின் பிற பணிகள்',
      },
      helpline: '1533',
      portal: 'BBMP Sahaaya',
    },
  ],
  routing: {
    water: 'BWSSB',
    drainage: 'BWSSB',
    power: 'BESCOM',
    streetlight: 'BESCOM',
    garbage: 'BBMP',
    road: 'BBMP',
    other: 'BBMP',
  },
}

const TN: Region = {
  code: 'TN',
  name: { hinglish: 'Tamil Nadu', hi: 'तमिलनाडु', en: 'Tamil Nadu', kn: 'ತಮಿಳುನಾಡು', ta: 'தமிழ்நாடு' },
  city: { hinglish: 'Chennai', hi: 'चेन्नई', en: 'Chennai', kn: 'ಚೆನ್ನೈ', ta: 'சென்னை' },
  departments: [
    {
      code: 'CMWSSB',
      short: 'Chennai Metrowater',
      full: 'Chennai Metropolitan Water Supply and Sewerage Board',
      icon: '💧',
      handles: {
        hinglish: 'paani ki supply, pipeline aur sewage',
        hi: 'पानी की सप्लाई, पाइपलाइन और सीवेज',
        en: 'water supply, pipelines and sewage',
        kn: 'ನೀರು ಸರಬರಾಜು, ಪೈಪ್‌ಲೈನ್, ಒಳಚರಂಡಿ',
        ta: 'குடிநீர் விநியோகம், குழாய், கழிவுநீர்',
      },
      helpline: '1916 / 044-4567 4567',
      portal: 'Metrowater complaint cell',
    },
    {
      code: 'TNPDCL',
      short: 'TNPDCL',
      full: 'Tamil Nadu Power Distribution Corporation (formerly TANGEDCO)',
      icon: '⚡',
      handles: {
        hinglish: 'bijli, power cut, transformer aur meter',
        hi: 'बिजली, पावर कट, ट्रांसफ़ॉर्मर और मीटर',
        en: 'electricity, power cuts, transformers and meters',
        kn: 'ವಿದ್ಯುತ್, ಕರೆಂಟ್ ಕಡಿತ, ಟ್ರಾನ್ಸ್‌ಫಾರ್ಮರ್, ಮೀಟರ್',
        ta: 'மின்சாரம், மின்தடை, டிரான்ஸ்ஃபார்மர், மீட்டர்',
      },
      helpline: 'Minnagam 94987 94987',
      portal: 'Minnagam',
    },
    {
      code: 'GCC',
      short: 'Chennai Corporation',
      full: 'Greater Chennai Corporation',
      icon: '🏙️',
      handles: {
        hinglish: 'sadak, kachra, street light aur baarish ke naale',
        hi: 'सड़क, कचरा, स्ट्रीट लाइट और बारिश के नाले',
        en: 'roads, garbage, streetlights and storm-water drains',
        kn: 'ರಸ್ತೆ, ಕಸ, ಬೀದಿ ದೀಪ, ಮಳೆ ನೀರಿನ ಚರಂಡಿ',
        ta: 'சாலை, குப்பை, தெரு விளக்கு, மழைநீர் வடிகால்',
      },
      helpline: '1913',
      portal: 'Namma Chennai (GCC)',
    },
  ],
  routing: {
    water: 'CMWSSB',
    drainage: 'CMWSSB',
    power: 'TNPDCL',
    streetlight: 'GCC',
    garbage: 'GCC',
    road: 'GCC',
    other: 'GCC',
  },
}

const OTHER: Region = {
  code: 'OTHER',
  name: { hinglish: 'Doosra rajya', hi: 'दूसरा राज्य', en: 'Another state', kn: 'ಬೇರೆ ರಾಜ್ಯ', ta: 'வேறு மாநிலம்' },
  city: { hinglish: 'aapka shehar', hi: 'आपका शहर', en: 'your city', kn: 'ನಿಮ್ಮ ನಗರ', ta: 'உங்கள் நகரம்' },
  departments: [
    {
      code: 'CPGRAMS',
      short: 'CPGRAMS',
      full: 'CPGRAMS, the national public grievance portal (pgportal.gov.in)',
      icon: '🇮🇳',
      handles: {
        hinglish: 'kisi bhi sarkari vibhag ki shikayat, sahi daftar tak',
        hi: 'किसी भी सरकारी विभाग की शिकायत, सही दफ़्तर तक',
        en: 'complaints about any government department, routed to the right office',
        kn: 'ಯಾವುದೇ ಸರ್ಕಾರಿ ಇಲಾಖೆಯ ದೂರು, ಸರಿಯಾದ ಕಚೇರಿಗೆ',
        ta: 'எந்த அரசுத் துறை பற்றிய புகாரும், சரியான அலுவலகத்திற்கு',
      },
      helpline: 'pgportal.gov.in',
      portal: 'CPGRAMS',
    },
  ],
  routing: {
    water: 'CPGRAMS',
    drainage: 'CPGRAMS',
    power: 'CPGRAMS',
    streetlight: 'CPGRAMS',
    garbage: 'CPGRAMS',
    road: 'CPGRAMS',
    other: 'CPGRAMS',
  },
}

export const REGIONS: Record<StateCode, Region> = { KA, TN, OTHER }

const ALL_DEPARTMENTS = new Map(Object.values(REGIONS).flatMap((r) => r.departments.map((d) => [d.code, d] as const)))

export function departmentInfo(code: string): Department {
  return ALL_DEPARTMENTS.get(code) ?? KA.departments[2]
}

/** The department for a problem in a state. "Yeh BBMP ka hai" overrides only within Karnataka. */
export function routeIn(state: StateCode, issue: IssueType | null, override?: string | null): string {
  const region = REGIONS[state]
  if (override && region.departments.some((d) => d.code === override)) return override
  return region.routing[issue ?? 'other']
}

/** The area list the matcher should use for a state. */
export const areaScopeOf = (state: StateCode): 'KA' | 'TN' => (state === 'TN' ? 'TN' : 'KA')
