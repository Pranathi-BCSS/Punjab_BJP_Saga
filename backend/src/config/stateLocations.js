/**
 * PUNJAB LOCATION DATABASE — geo detection layer.
 *
 * Built from data/state_geo.json (the 23 districts — incl. Malerkotla, 2021 —
 * with their official / legacy spellings (SAS Nagar / Mohali, Sri Muktsar
 * Sahib / Muktsar, Shaheed Bhagat Singh Nagar / Nawanshahr, Rupnagar / Ropar,
 * Ferozepur / Firozpur) and Gurmukhi / Hindi names; the tehsils; towns with
 * Gurmukhi aliases; and salient places), data/state_mlas.json (the 117 assembly
 * constituencies) and the hand-built lists in config/punjabLocations.js (kept
 * from the original Punjab deployment — every place there still counts).
 *
 * ⚠ "Punjab" is also a province of Pakistan. A label that names a Pakistani
 * place (Lahore, Faisalabad, "Pak Punjab" …) is never an in-state location —
 * that exclusion is checked before anything else.
 */

const GEO = require('../data/state_geo.json');
const MLAS = require('../data/state_mlas.json');
const LEGACY = require('./punjabLocations');

const STATE_NAME = 'Punjab';

const lower = (s) => String(s || '').toLowerCase().trim();
const stripReserved = (s) => String(s || '').replace(/\s*\((?:sc|st)\)\s*/i, '').trim();

// Gurmukhi block (U+0A00–U+0A7F).
const GURMUKHI_RX = /[\u0A00-\u0A7F]/;
// The district's native-script (Gurmukhi) name: `punjabi` in state_geo.json.
const nativeName = (d) => d.punjabi;

/**
 * Every spelling of every district → its canonical name. Posts and geo-tags
 * use official long forms ("Sahibzada Ajit Singh Nagar", "Sri Muktsar Sahib",
 * "Shaheed Bhagat Singh Nagar"), older spellings ("Ropar", "Nawanshahr",
 * "Firozpur"), "<name> district", or the Gurmukhi / Hindi name.
 */
const DISTRICT_VARIANTS = (() => {
    const map = {};
    for (const d of GEO.districts) {
        const names = [d.name, nativeName(d), d.hindi, ...(d.aliases || [])].filter(Boolean);
        for (const n of names) {
            map[lower(n)] = d.name;
            if (/[a-z]/i.test(n)) map[`${lower(n)} district`] = d.name;
            else if (GURMUKHI_RX.test(n)) map[`${lower(n)} ਜ਼ਿਲ੍ਹਾ`] = d.name;
            else map[`${lower(n)} जिला`] = d.name;
        }
    }
    return map;
})();

const DISTRICTS = Object.keys(DISTRICT_VARIANTS);

/** Normalised key (lower-case alphanumerics, Gurmukhi / Devanagari kept) of a district spelling. */
const districtKey = (v) => String(v || '').toLowerCase().replace(/[\s.\-',/()]/g, '');

/** Variant key → canonical key, e.g. "ropar" → "rupnagar", "sasnagar" → "mohali". */
const DISTRICT_KEY_ALIASES = Object.fromEntries(
    Object.entries(DISTRICT_VARIANTS)
        .map(([variant, canonical]) => [districtKey(variant), districtKey(canonical)])
        .filter(([from, to]) => from !== to),
);

/** Canonical key → display name. */
const DISTRICT_DISPLAY = Object.fromEntries(GEO.districts.map((d) => [districtKey(d.name), d.name]));

/** Any district spelling → its canonical display name ('' when unknown). */
const canonicalDistrict = (v) => DISTRICT_VARIANTS[lower(v)] || DISTRICT_DISPLAY[districtKey(v)] || '';

// Tehsils / sub-divisions: current name, Census 2011 spelling, Gurmukhi name.
const TALUKAS = [...new Set(GEO.talukas
    .flatMap((t) => [t.name, t.census_2011_name, t.punjabi])
    .filter(Boolean)
    .map(lower))];

const CONSTITUENCIES = [...new Set([
    ...MLAS.map((m) => lower(stripReserved(m.constituency))),
    ...LEGACY.PUNJAB_CONSTITUENCIES.map(lower),
])];

const CITIES_AND_VILLAGES = [
    ...GEO.towns.flatMap((t) => [t.name, ...(t.aliases || [])]).map(lower),
    ...GEO.villages_and_localities.flatMap((v) => [v.name, ...(v.aliases || [])]).map(lower),
    ...LEGACY.PUNJAB_CITIES_AND_VILLAGES.map(lower),
    ...LEGACY.PUNJAB_DISTRICTS.map(lower),
    // State references
    'punjab', 'state of punjab', 'govt of punjab', 'government of punjab', 'punjab government', 'punjab govt',
    'punjab india', 'punjab state', 'indian punjab', 'east punjab', 'rangla punjab',
    'ਪੰਜਾਬ', 'ਪੰਜਾਬ ਸਰਕਾਰ', 'ਪੰਜਾਬ ਰਾਜ',
    'पंजाब', 'पंजाब सरकार',
];

const ALL_LOCATIONS = new Set();

const addToSet = (arr) => {
    for (const item of arr) {
        const l = lower(item);
        if (l) ALL_LOCATIONS.add(l);
        const clean = l.replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
        if (clean) ALL_LOCATIONS.add(clean);
    }
};

addToSet(DISTRICTS);
addToSet(TALUKAS);
addToSet(CONSTITUENCIES);
addToSet(CITIES_AND_VILLAGES);

/** Words that identify a Punjab location even inside a longer label.
 * Latin anchors must be whole words. Only names that are unambiguous across
 * India are anchors: bare "punjab" is not (Pakistan's province, "Punjab
 * National Bank", "Punjabi Bagh" in Delhi), nor is Chandigarh alone a Punjab
 * proof in every label (it is also Haryana's capital) — it is still a known
 * location via the lists above. */
const ANCHORS = ['punjab government', 'government of punjab', 'punjab govt', 'punjab police', 'amritsar', 'ludhiana', 'jalandhar',
    'patiala', 'bathinda', 'bhatinda', 'mohali', 'sas nagar', 'sahibzada ajit singh nagar', 'ferozepur', 'firozpur', 'gurdaspur',
    'sangrur', 'hoshiarpur', 'pathankot', 'kapurthala', 'moga', 'barnala', 'mansa', 'faridkot', 'fazilka', 'muktsar',
    'sri muktsar sahib', 'malerkotla', 'nawanshahr', 'shaheed bhagat singh nagar', 'rupnagar', 'ropar', 'tarn taran',
    'fatehgarh sahib', 'anandpur sahib', 'talwandi sabo', 'khatkar kalan', 'dhuri', 'sunam', 'rajpura', 'khanna', 'phagwara',
    'batala', 'abohar', 'zirakpur', 'kharar', 'majha', 'doaba', 'malwa region',
    'ਪੰਜਾਬ ਸਰਕਾਰ', 'ਅੰਮ੍ਰਿਤਸਰ', 'ਲੁਧਿਆਣਾ', 'ਜਲੰਧਰ', 'ਪਟਿਆਲਾ', 'ਬਠਿੰਡਾ', 'ਮੋਹਾਲੀ', 'ਫ਼ਿਰੋਜ਼ਪੁਰ', 'ਫਿਰੋਜ਼ਪੁਰ', 'ਗੁਰਦਾਸਪੁਰ',
    'ਸੰਗਰੂਰ', 'ਹੁਸ਼ਿਆਰਪੁਰ', 'ਪਠਾਨਕੋਟ', 'ਕਪੂਰਥਲਾ', 'ਮੋਗਾ', 'ਬਰਨਾਲਾ', 'ਮਾਨਸਾ', 'ਫ਼ਰੀਦਕੋਟ', 'ਫਰੀਦਕੋਟ', 'ਫ਼ਾਜ਼ਿਲਕਾ', 'ਮੁਕਤਸਰ',
    'ਮਾਲੇਰਕੋਟਲਾ', 'ਨਵਾਂਸ਼ਹਿਰ', 'ਰੂਪਨਗਰ', 'ਰੋਪੜ', 'ਤਰਨ ਤਾਰਨ', 'ਫ਼ਤਹਿਗੜ੍ਹ ਸਾਹਿਬ', 'ਸ੍ਰੀ ਆਨੰਦਪੁਰ ਸਾਹਿਬ', 'ਤਲਵੰਡੀ ਸਾਬੋ', 'ਧੂਰੀ',
    'पंजाब सरकार', 'अमृतसर', 'लुधियाना', 'जालंधर', 'पटियाला', 'बठिंडा', 'मोहाली', 'फिरोजपुर', 'गुरदासपुर', 'संगरूर',
    'होशियारपुर', 'पठानकोट', 'कपूरथला', 'मोगा', 'बरनाला', 'मानसा', 'फरीदकोट', 'फाजिल्का', 'मुक्तसर', 'मलेरकोटला',
    'नवांशहर', 'रूपनगर', 'रोपड़', 'तरनतारन'];
const ANCHOR_RX = new RegExp(
    `(?<![a-z])(${ANCHORS.filter((a) => /[a-z]/.test(a)).join('|')})(?![a-z])`,
);
const NATIVE_ANCHORS = ANCHORS.filter((a) => !/[a-z]/.test(a));
// A Gurmukhi / Devanagari anchor must not run on into a longer word: a
// following letter or combining mark (vowel sign, virama) continues it.
const NATIVE_WORD_CH = /[\p{L}\p{M}]/u;

/** Punjab place names that are also common words, surnames or generic
 * locality names elsewhere in India ("Model Town", "Civil Lines", "Cantt" exist
 * in every big city; Gill and Payal are personal names; Banga is a word in
 * Bengali). They count only when the label also names Punjab. Chandigarh, the
 * shared capital, is NOT ambiguous here: the original Punjab deployment always
 * counted it, and the government sits there. */
const AMBIGUOUS_NAMES = new Set(['banga', 'payal', 'gill', 'model town', 'civil lines', 'cantt', 'cantonment', 'atam nagar']);

// Punjabi postpositions are separate words (ਅੰਮ੍ਰਿਤਸਰ ਵਿੱਚ, ਲੁਧਿਆਣਾ ਦੇ), but
// oblique forms change the final vowel sign (ਲੁਧਿਆਣੇ). So a Gurmukhi anchor also
// matches as its stem without a final vowel sign; stems under 4 code points
// keep the whole-word rule.
const nativeStem = (a) => (GURMUKHI_RX.test(a) ? a.replace(/[\u0A3E-\u0A4D]$/, '') : null);
const hasNativeAnchor = (l) => NATIVE_ANCHORS.some((a) => {
    const stem = nativeStem(a);
    const suffixOk = Boolean(stem) && [...stem].length >= 4;
    const needle = suffixOk ? stem : a;
    let i = l.indexOf(needle);
    while (i >= 0) {
        const before = l[i - 1];
        const after = l[i + needle.length];
        const startOk = before === undefined || !NATIVE_WORD_CH.test(before);
        if (startOk && (suffixOk || after === undefined || !NATIVE_WORD_CH.test(after))) return true;
        i = l.indexOf(needle, i + 1);
    }
    return false;
});

/** Pakistani places / phrases: "Punjab" there is Pakistan's province. Kept from
 * the original Punjab deployment (config/punjabLocations.js), plus Shahmukhi. */
const PAKISTAN_EXCLUSION_TERMS = [
    'pakistan', 'lahore', 'faisalabad', 'rawalpindi', 'islamabad', 'gujranwala', 'multan', 'peshawar', 'karachi',
    'quetta', 'sialkot', 'sargodha', 'bahawalpur', 'sheikhupura', 'pak punjab', 'punjab pakistan', 'punjab, pakistan',
    'pakistani punjab', 'west punjab', 'kasur', 'okara', 'sahiwal', 'nankana', 'kartarpur corridor pakistan',
    'پاکستان', 'لاہور', 'ਪਾਕਿਸਤਾਨ', 'ਲਾਹੌਰ', 'पाकिस्तान', 'लाहौर',
];
const isPakistanLabel = (l) => PAKISTAN_EXCLUSION_TERMS.some((t) => l.includes(t));

/**
 * True when a location name belongs to Punjab (India). Used to keep dashboards
 * and filters to in-state places when geo-tagging also picks up other states.
 */
const isStateLocation = (name) => {
    if (!name || typeof name !== 'string') return false;
    const l = lower(name);
    if (isPakistanLabel(l)) return false;
    const clean = l.replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!AMBIGUOUS_NAMES.has(clean) && (ALL_LOCATIONS.has(l) || ALL_LOCATIONS.has(clean))) return true;
    return ANCHOR_RX.test(l) || hasNativeAnchor(l);
};

/**
 * isStateLocation, plus any exact canonical seat or district name. For values
 * the pipeline itself resolved (detected_location.constituency / district):
 * those are in-state by construction, so an ambiguous-but-real name such as
 * DHURI, MANSA, BANGA or NABHA must still count. Free text (search
 * queries, raw geo-tags) keeps the strict isStateLocation.
 */
const CANONICAL_SEATS = new Set(CONSTITUENCIES);
const isKnownStateLocation = (name) => {
    if (!name || typeof name !== 'string') return false;
    return isStateLocation(name)
        || CANONICAL_SEATS.has(lower(stripReserved(name)))
        || Boolean(DISTRICT_DISPLAY[districtKey(name)]);
};

const STATE_CENTROID = { lat: GEO.centroid.lat, lng: GEO.centroid.lng };
const STATE_BBOX = GEO.bbox;

module.exports = {
    STATE_NAME,
    DISTRICTS,
    DISTRICT_VARIANTS,
    DISTRICT_KEY_ALIASES,
    DISTRICT_DISPLAY,
    districtKey,
    canonicalDistrict,
    TALUKAS,
    CONSTITUENCIES,
    CITIES_AND_VILLAGES,
    ALL_LOCATIONS,
    STATE_CENTROID,
    STATE_BBOX,
    isStateLocation,
    isKnownStateLocation,
    PAKISTAN_EXCLUSION_TERMS,
    /** Legacy name from the original Punjab deployment. */
    isPunjabLocation: isStateLocation,
};
