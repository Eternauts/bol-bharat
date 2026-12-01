/**
 * Tamil understanding, without changing the shared extractor's word lists:
 * Tamil script is transliterated (the forked translit.ts reads it), then the
 * Tamil and Tanglish words people use for civic problems are mapped to the
 * Hinglish words the extractor already knows. "அடையாறில் 3 நாளா தண்ணி வரல"
 * becomes "ataiyaaril 3 din paani nahi", which the extractor reads as water,
 * Adyar, 3 days.
 */
import { transliterate } from '../shared/lib/translit'

const TAMIL_SCRIPT = /[஀-௿]/

/** Words that only Tamil / Tanglish speakers use, to tell Tanglish apart. */
const TANGLISH = new Set([
  'thanni', 'tanni', 'thanneer', 'tanneer', 'kuppai', 'varala', 'varla', 'varalai', 'illai', 'minsaaram',
  'minsaram', 'saakkadai', 'sakkadai', 'naala', 'naalaa', 'naal', 'aama', 'aamaa', 'vendaam', 'vendam',
  'theriyala', 'theriyaadhu', 'romba', 'inga', 'enga', 'veedu', 'veetla', 'theru', 'pallam', 'kuzhi',
  'enna', 'aachu', 'achu', 'pakkathula', 'kitta', 'kambi', 'kampi', 'vizhundhirukku', 'vizhunthirukku',
  'vilunthirukku', 'vizhundhuchu', 'neruppu', 'eriyala', 'eriyalai', 'vilakku', 'naalaa', 'moonu', 'rendu',
])

/** [pattern, Hinglish replacement], applied to lower-case transliterated text. */
const RULES: [RegExp, string][] = [
  // Places that clash with Hindi stop words once transliterated ("thi").
  [/\b(?:ti|thi)\s*\.?\s*(?:nakar|nagar)\w*/g, 't nagar'],
  // "Anna Nagarla", "அண்ணா நகரில்": drop the "in" ending from two-word names.
  [/\b(\w*(?:nakar|nagar))(?:la|le|il|ile|ula|ule)\b/g, '$1'],
  // Near / opposite (landmarks): "Kovil pakkathula" -> "temple ke paas".
  [/\b(?:pakkathula|pakkattula|pakkattil|pakkathil|arukil|arugil|arukile|kitta)\b/g, 'ke paas'],
  [/\b(?:etiril|ethiril|ethire|edhire|etire)\b/g, 'ke saamne'],
  [/\b(?:kovil|koil|kovilu)\b/g, 'temple'],
  // Problems.
  [/\b(?:tanneer|thanneer|tanni|thanni|kutineer|kudineer|kudi neer|kuti neer)\b/g, 'paani'],
  [/\b(?:minchaaram|minsaaram|minsaram|minsaram|min tatai|min thadai|mintatai|minthadai)\b/g, 'bijli'],
  [/\b(?:teru vilakku|theru vilakku|teruvilakku|theruvilakku)\b/g, 'street light'],
  [/\b(?:kuppai|kuppa)\b/g, 'kachra'],
  [/\b(?:kuli|kuzhi|pallam|pallamaa)\b/g, 'gaddha'],
  [/\b(?:chaakkatai|saakkadai|sakkadai|saakadai|chaakkadai|vatikaal|vadikaal|kalivuneer|kazhivuneer|kalivu neer|kazhivu neer)\b/g, 'naali'],
  [/\b(?:chaalai|saalai|rotu|rodu)\b/g, 'road'],
  // Danger.
  [/\b(?:neruppu|teeppiti\w*|theeppidi\w*)\b/g, 'aag'],
  [/\b(?:vipattu|vibathu|vipathu|vibattu)\b/g, 'accident'],
  [/\b(?:kachivu|kasivu)\b/g, 'leak'],
  [/\b(?:kampi|kambi)\b/g, 'wire'],
  [/\b(?:vilun|vizhun|vilu|vizhu)\w*/g, 'gira'],
  // Not / not coming.
  [/\b(?:varala|varla|varalai|varavillai|varavilla|illai|illa)\b/g, 'nahi'],
  // Since when.
  [/\b(?:naal|naala|naalaa|naalaaka|naalaaga|naalaga|naatkal|naatkalaaka|naatkalaaga|naatkala)\b/g, 'din'],
  [/\b(?:vaaram|vaarama|vaaramaa|vaaramaaka|vaaramaaga|varam)\b/g, 'hafta'],
  [/\b(?:maasam|maasama|maatam|maatamaaka|maadham)\b/g, 'mahina'],
  [/\b(?:nerru|netru|nethu|nettu)\w*/g, 'kal se'],
  [/\b(?:inru|indru|innaik|inniki)\w*/g, 'aaj se'],
  [/\b(?:onnu|onru|ondru|oru)\b/g, '1'],
  [/\b(?:rendu|rentu|irantu|irandu)\b/g, '2'],
  [/\b(?:moonu|moonnu|moonru|munu|moondru)\b/g, '3'],
  [/\b(?:naalu|nalu|naanku|naangu)\b/g, '4'],
  [/\b(?:anju|anchu|aintu|ainthu)\b/g, '5'],
  [/\b(?:ezhu|elu)\b/g, '7'],
  [/\b(?:pattu|pathu)\b/g, '10'],
  // House or street.
  [/\b(?:mulu|muzhu) (?:teru|theru)\w*|\b(?:teru|theru) (?:muluk|muzhuk|muluvat|muzhuvadh)\w*|\b(?:ellarukkum|ellarukum|ellaarukkum)\b/g, 'poori gali'],
  [/\b(?:en |enga )?(?:veet\w*|veedu)/g, 'mera ghar'],
  // Yes, no, don't know.
  [/\b(?:aamaa|aama|aam|chari|seri|anuppu|anuppunga|anuppungal)\b/g, 'haan'],
  [/\b(?:ventaam|vendaam|vendam)\b/g, 'nahi'],
  [/\b(?:tappu|thappu|tavaru|thavaru)\b/g, 'galat'],
  [/\b(?:teriyaatu|theriyaadhu|theriyadhu|teriyala|theriyala|teriyavillai|theriyavillai)\b/g, 'pata nahi'],
  // Status and fields.
  [/\b(?:enna aachchu|enna aachu|enna achu|enna aachi)\b/g, 'kya hua'],
  [/\b(?:itam|idam)\b/g, 'jagah'],
  [/\b(?:pirachchanai|prachanai|pirachanai|prachchanai|pukaar|pugar)\b/g, 'problem'],
]

export function hasTamilScript(text: string): boolean {
  return TAMIL_SCRIPT.test(text)
}

/** True for Roman-script Tamil ("Adyar la thanni varala"). */
export function isTanglish(text: string): boolean {
  const words = text.toLowerCase().split(/[^a-z]+/).filter(Boolean)
  return words.filter((w) => TANGLISH.has(w)).length >= 2
}

/**
 * Tamil or Tanglish text in the words the shared extractor knows. Anything
 * else is returned unchanged, so Hindi and Kannada are never touched.
 */
export function normaliseTamil(text: string): string {
  if (!hasTamilScript(text) && !isTanglish(text)) return text
  let s = transliterate(text).toLowerCase()
  for (const [pattern, replacement] of RULES) s = s.replace(pattern, replacement)
  return s
}
