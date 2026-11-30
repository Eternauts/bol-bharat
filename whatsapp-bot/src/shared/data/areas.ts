// Copied from the Bol Bharat web app: src/data/areas.ts
// Do not edit here: change the web app, then run `npm run sync-shared`.

/**
 * Bengaluru localities. `aliases` cover common spellings and short forms;
 * `kn` and `hi` are the names in Kannada and Devanagari script, used both for
 * matching speech-engine output and for speaking the name back.
 * Misspellings such as "Vaitfeeld" are handled by fuzzy matching, not aliases.
 */
export interface Area {
  name: string
  aliases: string[]
  kn: string
  hi: string
}

export const AREAS: Area[] = [
  { name: 'Whitefield', aliases: ['white field', 'itpl'], kn: 'ವೈಟ್‌ಫೀಲ್ಡ್', hi: 'व्हाइटफील्ड' },
  { name: 'Malleshwaram', aliases: ['malleswaram', 'malleshwaram', 'malleshwara'], kn: 'ಮಲ್ಲೇಶ್ವರಂ', hi: 'मल्लेश्वरम' },
  { name: 'Koramangala', aliases: ['koramangla', 'kormangala'], kn: 'ಕೋರಮಂಗಲ', hi: 'कोरमंगला' },
  { name: 'Jayanagar', aliases: ['jaya nagar', 'jayanagara'], kn: 'ಜಯನಗರ', hi: 'जयनगर' },
  { name: 'Indiranagar', aliases: ['indira nagar', 'hal 2nd stage'], kn: 'ಇಂದಿರಾನಗರ', hi: 'इंदिरानगर' },
  { name: 'HSR Layout', aliases: ['hsr', 'h s r layout'], kn: 'ಎಚ್‌ಎಸ್‌ಆರ್ ಲೇಔಟ್', hi: 'एचएसआर लेआउट' },
  { name: 'BTM Layout', aliases: ['btm', 'b t m layout'], kn: 'ಬಿಟಿಎಂ ಲೇಔಟ್', hi: 'बीटीएम लेआउट' },
  { name: 'Marathahalli', aliases: ['marathalli', 'marthahalli', 'marathahali'], kn: 'ಮಾರತಹಳ್ಳಿ', hi: 'मराठाहल्ली' },
  { name: 'Yelahanka', aliases: ['yelhanka', 'elahanka'], kn: 'ಯಲಹಂಕ', hi: 'येलहंका' },
  { name: 'Hebbal', aliases: ['hebbala'], kn: 'ಹೆಬ್ಬಾಳ', hi: 'हेब्बाल' },
  { name: 'Rajajinagar', aliases: ['rajaji nagar'], kn: 'ರಾಜಾಜಿನಗರ', hi: 'राजाजीनगर' },
  { name: 'Basavanagudi', aliases: ['basavangudi', 'basavana gudi'], kn: 'ಬಸವನಗುಡಿ', hi: 'बसवनगुडी' },
  { name: 'Electronic City', aliases: ['electronics city', 'e city', 'ecity'], kn: 'ಎಲೆಕ್ಟ್ರಾನಿಕ್ ಸಿಟಿ', hi: 'इलेक्ट्रॉनिक सिटी' },
  { name: 'KR Puram', aliases: ['k r puram', 'krishnarajapuram', 'kr pura'], kn: 'ಕೆ.ಆರ್. ಪುರಂ', hi: 'के आर पुरम' },
  { name: 'Banashankari', aliases: ['bsk', 'banashankri'], kn: 'ಬನಶಂಕರಿ', hi: 'बनशंकरी' },
  { name: 'JP Nagar', aliases: ['j p nagar', 'jayaprakash nagar'], kn: 'ಜೆ.ಪಿ. ನಗರ', hi: 'जेपी नगर' },
  { name: 'Bellandur', aliases: ['bellanduru', 'belandur'], kn: 'ಬೆಳ್ಳಂದೂರು', hi: 'बेलंदूर' },
  { name: 'Sarjapur Road', aliases: ['sarjapur', 'sarjapura'], kn: 'ಸರ್ಜಾಪುರ ರಸ್ತೆ', hi: 'सरजापुर रोड' },
  { name: 'Hennur', aliases: ['hennuru'], kn: 'ಹೆಣ್ಣೂರು', hi: 'हेन्नूर' },
  { name: 'RT Nagar', aliases: ['r t nagar', 'rt nagara'], kn: 'ಆರ್.ಟಿ. ನಗರ', hi: 'आरटी नगर' },
  { name: 'Yeshwanthpur', aliases: ['yeshwantpur', 'yesvantpur', 'yeshvanthpur'], kn: 'ಯಶವಂತಪುರ', hi: 'यशवंतपुर' },
  { name: 'Vijayanagar', aliases: ['vijaya nagar'], kn: 'ವಿಜಯನಗರ', hi: 'विजयनगर' },
  { name: 'Basaveshwaranagar', aliases: ['basaveshwara nagar', 'basaveswaranagar'], kn: 'ಬಸವೇಶ್ವರನಗರ', hi: 'बसवेश्वरनगर' },
  { name: 'Shivajinagar', aliases: ['shivaji nagar'], kn: 'ಶಿವಾಜಿನಗರ', hi: 'शिवाजीनगर' },
  { name: 'Frazer Town', aliases: ['fraser town', 'pulikeshi nagar'], kn: 'ಫ್ರೇಜರ್ ಟೌನ್', hi: 'फ्रेज़र टाउन' },
  { name: 'Ulsoor', aliases: ['halasuru', 'ulsur'], kn: 'ಹಲಸೂರು', hi: 'उल्सूर' },
  { name: 'Domlur', aliases: ['dommaluru', 'domlur layout'], kn: 'ದೊಮ್ಮಲೂರು', hi: 'डोमलूर' },
  { name: 'Banaswadi', aliases: ['banasawadi'], kn: 'ಬಾಣಸವಾಡಿ', hi: 'बाणसवाड़ी' },
  { name: 'Kammanahalli', aliases: ['kammanhalli'], kn: 'ಕಮ್ಮನಹಳ್ಳಿ', hi: 'कम्मनहल्ली' },
  { name: 'Hoodi', aliases: ['hudi'], kn: 'ಹೂಡಿ', hi: 'हूडी' },
  { name: 'Mahadevapura', aliases: ['mahadevpura'], kn: 'ಮಹದೇವಪುರ', hi: 'महादेवपुरा' },
  { name: 'Bommanahalli', aliases: ['bommanhalli'], kn: 'ಬೊಮ್ಮನಹಳ್ಳಿ', hi: 'बोम्मनहल्ली' },
  { name: 'Kengeri', aliases: ['kengeri satellite town'], kn: 'ಕೆಂಗೇರಿ', hi: 'केंगेरी' },
  { name: 'Peenya', aliases: ['peenya industrial area'], kn: 'ಪೀಣ್ಯ', hi: 'पीन्या' },
  { name: 'Jalahalli', aliases: ['jalahali'], kn: 'ಜಾಲಹಳ್ಳಿ', hi: 'जालाहल्ली' },
  { name: 'Vidyaranyapura', aliases: ['vidyaranyapur'], kn: 'ವಿದ್ಯಾರಣ್ಯಪುರ', hi: 'विद्यारण्यपुरा' },
  { name: 'Sahakaranagar', aliases: ['sahakara nagar', 'sahakar nagar'], kn: 'ಸಹಕಾರನಗರ', hi: 'सहकारनगर' },
  { name: 'Nagarbhavi', aliases: ['nagarabhavi'], kn: 'ನಾಗರಭಾವಿ', hi: 'नागरभावी' },
  { name: 'Uttarahalli', aliases: ['uttarhalli'], kn: 'ಉತ್ತರಹಳ್ಳಿ', hi: 'उत्तरहल्ली' },
  { name: 'Chandra Layout', aliases: ['chandra lay out'], kn: 'ಚಂದ್ರಾ ಲೇಔಟ್', hi: 'चंद्रा लेआउट' },
  { name: 'Wilson Garden', aliases: ['wilson gardens'], kn: 'ವಿಲ್ಸನ್ ಗಾರ್ಡನ್', hi: 'विल्सन गार्डन' },
  { name: 'Shanthinagar', aliases: ['shantinagar', 'shanthi nagar'], kn: 'ಶಾಂತಿನಗರ', hi: 'शांतिनगर' },
  { name: 'Seshadripuram', aliases: ['sheshadripuram'], kn: 'ಶೇಷಾದ್ರಿಪುರಂ', hi: 'शेषाद्रिपुरम' },
  { name: 'Sadashivanagar', aliases: ['sadashiva nagar'], kn: 'ಸದಾಶಿವನಗರ', hi: 'सदाशिवनगर' },
  { name: 'Majestic', aliases: ['gandhinagar', 'kempegowda bus station'], kn: 'ಮೆಜೆಸ್ಟಿಕ್', hi: 'मैजेस्टिक' },
  { name: 'Bannerghatta Road', aliases: ['bannerghatta', 'bannerugatta'], kn: 'ಬನ್ನೇರುಘಟ್ಟ ರಸ್ತೆ', hi: 'बन्नेरघट्टा रोड' },
  { name: 'Kaggadasapura', aliases: ['kaggadaspura'], kn: 'ಕಗ್ಗದಾಸಪುರ', hi: 'कग्गदासपुरा' },
  { name: 'Brookefield', aliases: ['brook field', 'brookfield'], kn: 'ಬ್ರೂಕ್‌ಫೀಲ್ಡ್', hi: 'ब्रुकफील्ड' },
  { name: 'Thanisandra', aliases: ['thanisandra main road'], kn: 'ಥಣಿಸಂದ್ರ', hi: 'थनीसंद्रा' },
  { name: 'Ramamurthy Nagar', aliases: ['ramamurthynagar', 'rm nagar'], kn: 'ರಾಮಮೂರ್ತಿ ನಗರ', hi: 'राममूर्ति नगर' },
  { name: 'CV Raman Nagar', aliases: ['c v raman nagar', 'cv ramannagar'], kn: 'ಸಿ.ವಿ. ರಾಮನ್ ನಗರ', hi: 'सीवी रमन नगर' },
  { name: 'Begur', aliases: ['beguru'], kn: 'ಬೇಗೂರು', hi: 'बेगूर' },
  { name: 'Horamavu', aliases: ['horamavu agara'], kn: 'ಹೊರಮಾವು', hi: 'होरामावु' },
]

export function areaByName(name: string | null | undefined): Area | undefined {
  if (!name) return undefined
  return AREAS.find((a) => a.name === name)
}

/** Mock GPS for "pata nahi": a fixed, plausible location. */
export const MOCK_GPS = { area: 'Rajajinagar', street: '2nd Block', lat: 12.9915, lng: 77.5542 }
