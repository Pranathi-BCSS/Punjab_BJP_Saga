/**
 * districtLocator
 * ─────────────────────────────────────────────────────────────────────
 * Last, coarsest placement tier: a post that names no assembly seat but does
 * name an in-state district or town ("Bathinda", "ਲੁਧਿਆਣੇ ਜ਼ਿਲ੍ਹੇ", "Phagwara") is
 * placed at DISTRICT level — `district` + `city` set, `constituency` left
 * empty. Guessing a seat for it would put the post on one MLA's dashboard at
 * random (a Ludhiana city post on one of its several seats); leaving it unplaced
 * would drop it off the district map entirely.
 *
 * Built from the state geo file (districts with Punjabi (Gurmukhi) / Hindi names and aliases,
 * towns with aliases). Pure and offline.
 */

const fs = require('fs');
const path = require('path');
const { STATE_NAME, STATE_NAME_NATIVE } = require('../config/deployment');

const GEO = (() => {
    for (const f of ['state_geo.json']) {
        const p = path.join(__dirname, '../data', f);
        if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
    }
    return { districts: [], towns: [] };
})();

// Town names that are also common places in other states, or personal names
// and common words. They only count when the post also names the state itself.
// Every spelling of such a place (its Hindi name included) is ambiguous.
// Neighbouring Haryana, Himachal and Uttar Pradesh share some town names
// (Fatehgarh, Adampur, Sujanpur), Kartarpur Sahib and Jalalabad are also
// across the border / abroad, and several towns are also surnames or everyday
// words (Khanna, Gill, Bassi, Banga, Payal; "lambi" = long, "patti" = strip,
// "tapa", "zira" = cumin). These need the state named too.
const AMBIGUOUS = new Set(['khanna', 'ਖੰਨਾ', 'खन्ना', 'gill', 'ਗਿੱਲ', 'bassi', 'ਬੱਸੀ', 'banga', 'ਬੰਗਾ',
    'payal', 'ਪਾਇਲ', 'lambi', 'ਲੰਬੀ', 'लंबी', 'patti', 'ਪੱਟੀ', 'पट्टी', 'tapa', 'ਤਪਾ', 'zira', 'zeera', 'ਜ਼ੀਰਾ', 'ਜੀਰਾ', 'जीरा',
    'maur', 'ਮੌੜ', 'lehra', 'ਲਹਿਰਾ', 'dakha', 'bhoa', 'fatehgarh', 'adampur', 'sujanpur', 'kartarpur', 'ਕਰਤਾਰਪੁਰ',
    'करतारपुर', 'jalalabad', 'ਜਲਾਲਾਬਾਦ', 'जलालाबाद', 'model town', 'civil lines', 'cantt', 'cantonment', 'atam nagar',
    'gandhi nagar', 'gandhinagar']);
// Ambiguous as a token only — the district is named after a person ("Ajit" is
// also the Punjabi daily, "Bhagat Singh" the martyr), so only the '… district'
// and other alias forms place a post.
const AMBIGUOUS_TOKENS = new Set(['ajit', 'ਅਜੀਤ', 'अजीत', 'ajit singh', 'bhagat singh', 'ਭਗਤ ਸਿੰਘ', 'भगत सिंह',
    'shaheed bhagat singh', 'ਸ਼ਹੀਦ ਭਗਤ ਸਿੰਘ']);

const lc = (s) => String(s || '').toLowerCase().normalize('NFC');

const NEEDLES = (() => {
    const out = [];
    const add = (token, district, city, ambiguous, town = false, locality = false) => {
        const t = lc(token).trim();
        if (!t || (/^[a-z .'-]+$/.test(t) && t.replace(/[^a-z]/g, '').length < 4)) return;
        const amb = ambiguous || AMBIGUOUS.has(t) || AMBIGUOUS_TOKENS.has(t);
        out.push({ token: t, district, city, ambiguous: amb, town, locality });
        // Gurmukhi writes most postpositions as separate words (ਲੁਧਿਆਣਾ ਵਿੱਚ),
        // but the oblique form changes the final vowel sign and can take an
        // attached ending (ਲੁਧਿਆਣਾ → ਲੁਧਿਆਣੇ, ਲੁਧਿਆਣਿਓਂ; ਪਟਿਆਲਾ → ਪਟਿਆਲੇ). So a
        // Gurmukhi name ending in a vowel sign also matches as its stem (the
        // vowel sign dropped) with any ending after it. Stems shorter than 4
        // code points keep the whole-word rule, or they would match inside
        // unrelated words.
        if (/^[\u0A00-\u0A7F\s]+$/.test(t)) {
          const stem = t.replace(/[\u0A3E-\u0A4C]$/, '');
          if ([...stem].length >= 4) out.push({ token: stem, district, city, ambiguous: amb, town, locality, suffixOk: true });
        }
    };
    for (const d of GEO.districts || []) {
        const amb = AMBIGUOUS.has(lc(d.name));
        for (const n of [d.name, d.punjabi, d.hindi, ...(d.aliases || [])]) add(n, d.name, d.hq || d.name, amb);
    }
    for (const t of GEO.towns || []) {
        if (!t.district) continue;
        const amb = AMBIGUOUS.has(lc(t.name));
        for (const n of [t.name, t.punjabi, t.hindi, ...(t.aliases || [])]) add(n, t.district, t.name, amb, true);
    }
    // Named localities (Ranjit Avenue, Sarabha Nagar, Golden Temple …) place a post in their district too.
    for (const v of GEO.villages_and_localities || []) {
        if (!v.district) continue;
        const amb = AMBIGUOUS.has(lc(v.name));
        for (const n of [v.name, ...(v.aliases || [])]) add(n, v.district, v.name, amb, true, true);
    }
    return out.sort((a, b) => b.token.length - a.token.length);
})();

// A letter or combining mark (Gurmukhi / Devanagari vowel signs included)
// continues a word: 'Tuni' must not match inside 'Tunisia'.
const WORD_CH = /[\p{L}\p{M}\p{N}]/u;
const VILLAGE_PREFIX_RX = /(ਪਿੰਡ|ग्राम|गांव|गाँव|village|gram|pind)\s*$/i;
const STATE_RX = new RegExp([STATE_NAME, STATE_NAME_NATIVE].filter(Boolean).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');

/**
 * → { district, city, matched_token } or null.
 */
const locateDistrict = (text) => {
    const hay = lc(text);
    if (!hay.trim()) return null;
    const namesState = STATE_RX.test(String(text));
    for (const n of NEEDLES) {
        if (n.ambiguous && !namesState) continue;
        let i = hay.indexOf(n.token);
        while (i >= 0) {
            const before = hay[i - 1];
            const after = hay[i + n.token.length];
            // "ਪਿੰਡ ਖੰਨਾ" / "ਪਿੰਡ ਬਾਦਲ" is a village that shares a town's or family's name, not the town.
            const village = n.town && VILLAGE_PREFIX_RX.test(hay.slice(Math.max(0, i - 12), i));
            if (!village && (before === undefined || !WORD_CH.test(before)) && (n.suffixOk || after === undefined || !WORD_CH.test(after))) {
                return { district: n.district, city: n.city, matched_token: n.token };
            }
            i = hay.indexOf(n.token, i + 1);
        }
    }
    return null;
};

// Towns whose name is nearly always something else in a post: a family (Badal, Cheema,
// Gill), the congregation ("sangat"), the state of Haryana, a person (Raman, Ramdas).
const NOT_A_PLACE = new Set(['badal', 'ਬਾਦਲ', 'बादल', 'cheema', 'ਚੀਮਾ', 'चीमा', 'gill', 'ਗਿੱਲ', 'sangat', 'ਸੰਗਤ', 'संगत', 'hariana', 'ਹਰਿਆਣਾ', 'हरिआना',
    // word stems that also start Majithia, Haryana's other forms and "manas"; Chamkaur (the 1704 battle), Kartarpur (across the border)
    'ਮਜੀਠ', 'ਹਰਿਆਣ', 'ਮਾਨਸ', 'ਚਮਕੌਰ', 'chamkaur', 'kartarpur', 'ਕਰਤਾਰਪੁਰ', 'करतारपुर',
    'raman', 'ramdas', 'ramdass', 'ਰਾਮਦਾਸ', 'रामदास', 'banga', 'ਬੰਗਾ', 'guru ki nagri'].map(lc));

/** Every district a post names (locateDistrict stops at the first): "Moga, Barnala and Mansa" counts for all three. */
const locateDistricts = (text) => {
    let hay = lc(text);
    const found = new Set();
    if (!hay.trim()) return [];
    const namesState = STATE_RX.test(String(text));
    for (const n of NEEDLES) {
        // Villages are left out: many share a surname (Aulakh, Sidhu).
        if (n.locality || (n.ambiguous && !namesState) || NOT_A_PLACE.has(n.token)) continue;
        for (let i = hay.indexOf(n.token); i >= 0; i = hay.indexOf(n.token, i + n.token.length)) {
            const before = hay[i - 1]; const after = hay[i + n.token.length];
            if ((before !== undefined && WORD_CH.test(before)) || (!n.suffixOk && after !== undefined && WORD_CH.test(after))) continue;
            found.add(n.district);
            // A longer name is used up: "Fatehgarh Sahib" must not also match a shorter name inside it.
            hay = hay.slice(0, i) + ' '.repeat(n.token.length) + hay.slice(i + n.token.length);
        }
    }
    return [...found];
};

module.exports = { locateDistrict, locateDistricts };
