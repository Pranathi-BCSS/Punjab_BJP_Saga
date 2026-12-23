/**
 * politicalContextService.js
 * ─────────────────────────────────────────────────────────────────────
 * Stage 2 of the target-aware sentiment pipeline.
 *
 * Pure-JS, deterministic, NO LLM call. Given a piece of social-media text this
 * service produces a structured snapshot of which political entities are
 * mentioned, who the primary target is, who is POSTING, and how the content
 * relates to the focus leadership the client (BJP) monitors (Chief Minister
 * Bhagwant Mann / the Aam Aadmi Party, which governs Punjab alone).
 *
 * The downstream `politicalSentimentService` injects this snapshot into its LLM
 * prompt so the model reasons about sentiment RELATIVE TO THE CLIENT rather
 * than performing generic positive/negative classification, and
 * `stanceEngine` consumes it to resolve the final stance deterministically.
 *
 *   buildPoliticalContext(text, { taggedKeyword, authorHandle, platform })
 *     → {
 *         mentioned_entities: [{ key, canonical, alignment, ... }],
 *         primary_target,             // entity key with highest priority
 *         primary_target_alignment,   // 'ally' | 'opposition' | 'neutral' | null
 *         target_relevance,           // 0..1 (deterministic heuristic)
 *         mode,                       // 'about_target' | 'about_opposition'
 *                                     // | 'general_politics' | 'civic_grievance'
 *                                     // | 'irrelevant'
 *         has_target_mention, has_opposition_mention, has_ally_mention,
 *         author_entity_key, author_entity_canonical, author_alignment,
 *         language_hints: { has_gurmukhi, has_punjabi_roman, has_devanagari, has_hindi, has_hinglish, has_urdu, ... },
 *         summary,                    // human-readable one-liner for the prompt
 *       }
 *
 * BACKWARD COMPATIBILITY: the legacy `bsk_*` field names are still emitted as
 * exact mirrors of their `target_*` replacements, because stored records and a
 * few older readers still use them. They are written from the SAME value in the
 * SAME statement, so they can never diverge — do not compute either separately.
 */

const {
    POLITICAL_ENTITIES,
    ALIAS_INDEX,
    TARGET_ALIASES,
    aliasOccursIn,
    resolveAliasCandidates,
    isAlly,
    isOpposition,
    isPrimaryTarget,
} = require('../config/politicalEntities');
const { tokenOccurs } = require('../utils/lexiconMatch');
// Compound-hashtag segmentation + the curated direction-bearing tags.
const { segmentHashtags, findStanceHashtags } = require('../config/hashtagSignals');

/* ─── language / script detection ──────────────────────────────────── */

// Danda/double danda (U+0964/0965) are shared with Gurmukhi, so they do not count.
const DEVANAGARI_RX = /[\u0900-\u0963\u0966-\u097F]/;
const TAMIL_RX = /[\u0B80-\u0BFF]/;
/**
 * Gurmukhi (U+0A00–U+0A7F) is Punjabi's native script in India. It sits right
 * after Devanagari's block and before Gujarati's (U+0A80), so an off-by-one
 * silently files one as the other.
 */
const GURMUKHI_RX = /[\u0A00-\u0A7F]/;
/**
 * Arabic script: Urdu, and Punjabi in Shahmukhi — written almost only in
 * Pakistani Punjab, which is NOT this state. Reported as `has_urdu`.
 */
const URDU_ARABIC_RX = /[\u0600-\u06FF]/;

/**
 * Hindi in Devanagari (the Hindi press — Dainik Bhaskar, Jagran, Punjab
 * Kesari — and national figures). High-frequency function words decide it:
 * reported only with ≥2 whole-token hits; otherwise only `has_devanagari`.
 */
const HINDI_DEVANAGARI_MARKERS = new Set(['है', 'हैं', 'नहीं', 'मैं', 'आप', 'हम', 'और', 'लेकिन', 'क्या', 'क्यों', 'कब', 'चाहिए', 'था', 'थे', 'को', 'में', 'से', 'यह', 'वह', 'भी', 'कुछ', 'बहुत', 'गया', 'रहा', 'हमारा', 'हमारी', 'उनका', 'किया']);

/**
 * Romanised Punjabi — a large share of Punjab political posts on X,
 * Instagram and YouTube comments. Script detection alone would file it as
 * English. High-frequency Punjabi words as ordinarily romanised, chosen to be
 * unambiguous: words Punjabi shares with Hindi ("sarkar", "nahi", "kisan",
 * "ji") are left to the Hinglish list, and short forms that collide with
 * English ("di", "de", "te", "vi", "hun", "asi") are deliberately excluded.
 */
const PUNJABI_ROMAN_MARKERS = new Set([
    // pronouns / possessives
    'tusi', 'tussi', 'tuhanu', 'tuhannu', 'tuhada', 'tuhadi', 'tuhade', 'assi', 'asin', 'sanu', 'saanu', 'sannu',
    'saada', 'saadi', 'saade', 'sadda', 'saddi', 'sadde', 'ohna', 'ohnu', 'ehna', 'ehnu', 'onha',
    // question words / adverbs
    'kithe', 'kitthe', 'kive', 'kiven', 'kidda', 'kiddan', 'kiddaan', 'hunn', 'hor', 'hoyi', 'vich', 'vicho',
    'changa', 'changi', 'sohna', 'sohni',
    // verb forms
    'hoya', 'hoyea', 'hoeya', 'ditta', 'kitta', 'karda', 'kardi', 'karde', 'janda', 'jandi', 'jande',
    'aunda', 'aundi', 'aunde', 'rehnda', 'painda', 'lagda', 'lagdi', 'milda', 'mildi', 'dasso',
    // nouns / address common in Punjab political talk
    'pind', 'pinda', 'puttar', 'kudiyan', 'munde', 'mundeya', 'bhra', 'veere', 'veerji', 'paaji', 'jatt',
    'lokan', 'lokaan', 'naal', 'nall', 'balle',
]);

/** Hindi written in Roman script (Hinglish). */
const HINGLISH_MARKERS = new Set(['hai', 'hain', 'nahi', 'nahin', 'kya', 'kyun', 'kyon', 'aur', 'lekin', 'bhi', 'yeh', 'ye', 'woh', 'wo', 'hum', 'humara', 'hamara', 'aap', 'sarkar', 'kaha', 'kab', 'kuch', 'bahut', 'gaya', 'raha', 'karo', 'karna', 'chahiye', 'jai', 'bhaiyon', 'behno']);

const countMarkers = (tokens, markers) => tokens.reduce((n, t) => n + (markers.has(t) ? 1 : 0), 0);

/** 'hindi' when the Devanagari text carries ≥2 Hindi function words, else null. */
const detectDevanagariLanguage = (text) => {
    const tokens = String(text).split(/[^\p{L}\p{M}]+/u).filter(Boolean);
    return countMarkers(tokens, HINDI_DEVANAGARI_MARKERS) >= 2 ? 'hindi' : null;
};

const detectLanguageHints = (text) => {
    const hasDevanagari = DEVANAGARI_RX.test(text);
    const deva = hasDevanagari ? detectDevanagariLanguage(text) : null;
    const latinTokens = String(text).toLowerCase().split(/[^a-z]+/).filter(Boolean);
    const hinglish = countMarkers(latinTokens, HINGLISH_MARKERS);
    const paRoman = countMarkers(latinTokens, PUNJABI_ROMAN_MARKERS);
    return {
        has_devanagari: hasDevanagari,
        has_hindi: deva === 'hindi',
        has_hinglish: hinglish >= 2 && hinglish > paRoman,
        has_tamil: TAMIL_RX.test(text),
        has_gurmukhi: GURMUKHI_RX.test(text),
        /** Romanised Punjabi — reported only on ≥2 marker hits, and at least as many as Hindi's. */
        has_punjabi_roman: paRoman >= 2 && paRoman >= hinglish,
        /** Arabic script: Urdu or Shahmukhi Punjabi (mostly Pakistani Punjab — out of scope). */
        has_urdu: URDU_ARABIC_RX.test(text),
        has_latin: /[a-z]/i.test(text),
    };
};

/* ─── civic-grievance lexicon (multilingual, Punjab-tuned) ── */

/**
 * A civic-grievance signal is what lets a service-failure complaint with NO
 * named politician still be scored against the ruling government. Coverage of
 * the local languages and of CURRENT scheme names is what makes that work —
 * a complaint about "Aam Aadmi Clinic" that this list does not recognise
 * silently drops to `irrelevant`.
 *
 * Matching is by SUBSTRING, so every token here must be long or specific
 * enough not to hide inside unrelated words (bare "ration" would match
 * "administration"; bare "road" would match "abroad").
 */
const CIVIC_GRIEVANCE_TOKENS = [
    // English — services
    'pothole', 'power cut', 'power outage', 'no current', 'electricity', 'water supply',
    'water tanker', 'water shortage', 'no water', 'road repair', 'bad road',
    'street light', 'sanitation', 'garbage', 'drainage', 'sewage',
    'ration card', 'ration shop', 'pension', 'school fee', 'hospital', 'ambulance',
    'farmer', 'crop loss', 'unemployment', 'salary not paid',
    'drinking water', 'irrigation', 'flood', 'stray cattle', 'stray dog',
    'noise pollution', 'drugs', 'narcotic', 'fertiliser shortage', 'fertilizer shortage',
    'paddy procurement', 'paddy not purchased', 'token not issued', 'msp not paid',
    'electricity bill', 'smart meter', 'teacher shortage', 'no teacher',
    // Law and order — the JUDGEMENT phrases only, never bare 'crime' or
    // 'murder': a routine crime report is news, not a complaint about the
    // government. These phrases are how the failure is actually voiced.
    'law and order', 'law & order', 'lawlessness', 'no fear of law', 'crime capital',
    'extortion call', 'ransom call', 'gangster threat',
    // English — Punjab-specific
    'traffic jam', 'waterlogging', 'water logging', 'flooded road', 'garbage crisis', 'price hike',
    'bus fare', 'power tariff', 'electricity tariff', 'drug overdose', 'overdose death', 'chitta',
    'drug menace', 'drug peddling', 'illegal mining', 'sand mafia', 'stubble burning', 'paddy lifting',
    'lifting of paddy', 'mandi', 'dap shortage', 'urea shortage', 'flood relief', 'flood compensation',
    'girdawari', 'canal water', 'tail end', 'land pooling',
    // Scheme names — a complaint is a complaint whoever built the scheme;
    // which side it reflects on is decided downstream, not here.
    // State government (AAP)
    'aam aadmi clinic', 'mohalla clinic', '300 units', 'free electricity', 'free bijli', 'zero bill',
    'sehat bima', 'sehat card', 'schools of eminence', 'school of eminence', 'cm di yogshala',
    'farishtey', 'tirth yatra', 'sadak suraksha force', 'free bus travel', 'free bus for women',
    '1000 per month', '1000 rupees to women', 'rs 1000 for women', 'mawan dheeyan satkar', 'sikhya kranti',
    'ਮਾਵਾਂ ਧੀਆਂ ਸਤਿਕਾਰ', 'ਸਿੱਖਿਆ ਕ੍ਰਾਂਤੀ',
    // Central schemes
    'pm awas', 'pradhan mantri awas', 'ayushman', 'jal jeevan mission', 'mgnrega', 'manrega', 'crop insurance',
    'pm kisan', 'ration', 'grain purchase',
    // Romanised Punjabi — how much of this is actually typed
    'bijli nahi', 'bijli ni aundi', 'paani nahi', 'pani nahi', 'sadak kharab', 'sadkan kharab', 'sadka kharab',
    'pension nahi aayi', 'pension ni aayi', 'tankhah nahi', 'naukri nahi', 'fasal kharab', 'fasal da nuksan',
    'nasha', 'nashe', 'nasheyan',
    // Gurmukhi — bare nouns are the stable part of an inflected complaint
    'ਬਿਜਲੀ', 'ਪਾਣੀ', 'ਪੀਣ ਵਾਲਾ ਪਾਣੀ', 'ਸੜਕ', 'ਸੜਕਾਂ', 'ਟੋਏ', 'ਸੀਵਰੇਜ', 'ਗੰਦਾ ਪਾਣੀ', 'ਕੂੜਾ',
    'ਹਸਪਤਾਲ', 'ਪੈਨਸ਼ਨ', 'ਰਾਸ਼ਨ', 'ਰਾਸ਼ਨ ਕਾਰਡ', 'ਨੌਕਰੀ', 'ਬੇਰੁਜ਼ਗਾਰੀ', 'ਬੇਰੁਜ਼ਗਾਰ', 'ਤਨਖਾਹ', 'ਤਨਖ਼ਾਹ',
    'ਕਿਸਾਨ', 'ਫ਼ਸਲ', 'ਫਸਲ', 'ਮੰਡੀ', 'ਝੋਨਾ', 'ਝੋਨੇ', 'ਕਣਕ ਦੀ ਖਰੀਦ', 'ਪਰਾਲੀ', 'ਯੂਰੀਆ', 'ਡੀਏਪੀ', 'ਖਾਦ',
    'ਨਸ਼ਾ', 'ਨਸ਼ੇ', 'ਨਸ਼ਿਆਂ', 'ਚਿੱਟਾ', 'ਚਿੱਟੇ', 'ਗੈਂਗਸਟਰ', 'ਫਿਰੌਤੀ', 'ਫ਼ਿਰੌਤੀ', 'ਹੜ੍ਹ', 'ਮੁਆਵਜ਼ਾ',
    'ਕਾਨੂੰਨ ਵਿਵਸਥਾ', 'ਅਮਨ ਕਾਨੂੰਨ', 'ਨਾਜਾਇਜ਼ ਮਾਈਨਿੰਗ', 'ਰੇਤ ਮਾਫੀਆ', 'ਮਹਿੰਗਾਈ',
    'ਆਮ ਆਦਮੀ ਕਲੀਨਿਕ', 'ਮੁਫ਼ਤ ਬਿਜਲੀ', 'ਮੁਫਤ ਬਿਜਲੀ', 'ਸਿਹਤ ਬੀਮਾ',
    // Hindi (Devanagari) — the Hindi press and national coverage
    'बिजली', 'पानी', 'खराब सड़क', 'सड़क खराब', 'गड्ढा', 'गड्ढे', 'राशन', 'पेंशन', 'किसान', 'अस्पताल',
    'बेरोजगारी', 'कानून व्यवस्था', 'नशा', 'नशे', 'चिट्टा', 'पराली', 'मंडी', 'बाढ़', 'फिरौती',
];

/**
 * A road / rail accident report mentions roads and hospitals, but it is news,
 * not a service-failure complaint against the government — unless the post
 * blames the administration (negligence, potholes, compensation not paid).
 */
const ACCIDENT_RX = /accident|mishap|collision|\bcrash|ਹਾਦਸਾ|ਹਾਦਸੇ|ਦੁਰਘਟਨਾ|ਟੱਕਰ|हादसा|हादसे|दुर्घटना|टक्कर/i;
const ADMIN_BLAME_RX = /negligen|administration|government|govt|sarkar|sarkaar|pothole|compensation|ਲਾਪਰਵਾਹੀ|ਸਰਕਾਰ|ਪ੍ਰਸ਼ਾਸਨ|ਟੋਏ|ਮੁਆਵਜ਼|ਮੁਆਵਜ|लापरवाही|प्रशासन|सरकार|गड्ढ|खड्ड|जर्जर|बदहाल|मुआवज/i;

const { hasStateSignal } = require('../utils/stateSignal');
const { DEFAULT_VERTICAL } = require('../config/verticals');
const mhEntities = require('../config/mhPoliticalEntities');

const CEREMONIAL_RX = /(ਸ਼ਰਧਾਂਜਲੀ|ਸ਼ਰਧਾਂਜਲੀਆਂ|ਸ਼ਹੀਦੀ ਦਿਹਾੜ|ਜਨਮ ਦਿਹਾੜ|ਬਰਸੀ|ਜਯੰਤੀ|ਪ੍ਰਕਾਸ਼ ਪੁਰਬ|ਗੁਰਪੁਰਬ|ਅਕਾਲ ਚਲਾਣਾ|ਦੁੱਖ ਦਾ ਪ੍ਰਗਟਾਵਾ|ਨਿੱਘੀ ਸ਼ਰਧਾਂਜਲੀ|श्रद्धांजलि|श्रद्धा सुमन|जयंती|पुण्यतिथि|पुण्य तिथि|बलिदान दिवस|शहादत दिवस|शोक संवेदना|निधन|tribute|condolence|birth anniversary|death anniversary|martyrdom day|shaheedi diwas|jayanti|barsi|gurpurab|parkash purab|homage|rest in peace|\brip\b)/i;

/**
 * Departments of the Government of Punjab. AAP governs alone, so EVERY
 * department is the AAP government's (opposition to the client, BJP): an
 * unnamed complaint about one of these lands on
 * the state government (stanceEngine.civicVerdict) with the department named
 * in the rationale. Portfolio holders change with reshuffles, so the owner is
 * the government itself rather than a named minister.
 * Specific phrases only — the same substring rules as the civic list above.
 */
const STATE_GOVERNMENT_LABEL = (POLITICAL_ENTITIES.state_government && POLITICAL_ENTITIES.state_government.canonical) || 'State Government';
const CLIENT_DEPARTMENTS = [
    {
        minister: STATE_GOVERNMENT_LABEL,
        department: 'Power (PSPCL)',
        tokens: ['pspcl', 'pseb', 'power cut', 'power outage', 'electricity bill', 'smart meter', 'ਬਿਜਲੀ ਕੱਟ', 'ਬਿਜਲੀ ਦਾ ਬਿੱਲ', 'ਪਾਵਰਕੌਮ'],
    },
    {
        minister: STATE_GOVERNMENT_LABEL,
        department: 'Health & Family Welfare',
        tokens: ['aam aadmi clinic', 'civil hospital', 'government hospital', 'no doctor', 'ਆਮ ਆਦਮੀ ਕਲੀਨਿਕ', 'ਸਿਵਲ ਹਸਪਤਾਲ', 'ਸਰਕਾਰੀ ਹਸਪਤਾਲ'],
    },
    {
        minister: STATE_GOVERNMENT_LABEL,
        department: 'Food, Civil Supplies & Consumer Affairs',
        tokens: ['ration card', 'ration shop', 'ration depot', 'civil supplies', 'paddy procurement', 'paddy lifting', 'lifting of paddy', 'wheat procurement', 'ਰਾਸ਼ਨ ਕਾਰਡ', 'ਰਾਸ਼ਨ ਡਿਪੂ', 'ਝੋਨੇ ਦੀ ਲਿਫਟਿੰਗ', 'ਝੋਨੇ ਦੀ ਖਰੀਦ', 'ਕਣਕ ਦੀ ਖਰੀਦ'],
    },
    {
        minister: STATE_GOVERNMENT_LABEL,
        department: 'Home Affairs (Punjab Police)',
        tokens: ['punjab police', 'law and order', 'law & order', 'extortion call', 'gangster threat', 'drug peddling', 'chitta', 'ਪੰਜਾਬ ਪੁਲਿਸ', 'ਕਾਨੂੰਨ ਵਿਵਸਥਾ', 'ਫਿਰੌਤੀ', 'ਚਿੱਟਾ'],
    },
    {
        minister: STATE_GOVERNMENT_LABEL,
        department: 'Mines & Geology / Water Resources',
        tokens: ['illegal mining', 'sand mafia', 'canal water', 'flood relief', 'flood compensation', 'girdawari', 'ਨਾਜਾਇਜ਼ ਮਾਈਨਿੰਗ', 'ਰੇਤ ਮਾਫੀਆ', 'ਨਹਿਰੀ ਪਾਣੀ', 'ਗਿਰਦਾਵਰੀ'],
    },
    {
        minister: STATE_GOVERNMENT_LABEL,
        department: 'School Education',
        tokens: ['government school', 'schools of eminence', 'school of eminence', 'teacher shortage', 'no teacher', 'ਸਰਕਾਰੀ ਸਕੂਲ', 'ਅਧਿਆਪਕਾਂ ਦੀ ਘਾਟ'],
    },
];

const findClientDepartment = (lowerText) => {
    for (const d of CLIENT_DEPARTMENTS) {
        if (d.tokens.some((t) => tokenOccurs(lowerText, t))) return { minister: d.minister, department: d.department };
    }
    return null;
};

const containsCivicSignal = (lowerText) => {
    if (ACCIDENT_RX.test(lowerText) && !ADMIN_BLAME_RX.test(lowerText)) return false;
    return CIVIC_GRIEVANCE_TOKENS.some((token) => tokenOccurs(lowerText, token));
};

/* ─── entity scan ──────────────────────────────────────────────────── */

/**
 * Walk the sorted alias index once and collect every match. Multiple
 * occurrences of the same entity count once. Returns entity keys in order of
 * first appearance plus a per-entity match metadata bag.
 */
/**
 * Accounts with a verified political SIDE that are not roster entities —
 * party-aligned influencers, meme pages and YouTube channels —
 * from the monitored-source list and the voice registry. Without this, the
 * stance engine treats them as anonymous citizens, so its "a speaker does not
 * attack its own camp" correction never fires on them, and a pro-Modi headline
 * the model misreads as anti-Modi was scored as GOOD for the client.
 * Only ours/opposition are used; news, institutions and independent critics
 * stay unknown (null), exactly as before.
 */
const SIDE_ACCOUNTS = (() => {
    const out = new Map();
    const rows = [
        ...require('../data/sources_list.json'),
        ...((require('../data/voice_registry.json') || {}).accounts || []),
    ];
    for (const r of rows) {
        const side = String(r.side || '').toLowerCase();
        if (side !== 'ours' && side !== 'opposition') continue;
        const id = String(r.identifier || '').trim().replace(/\/+$/, '');
        const key = id.split('/').pop().replace(/^@+/, '').toLowerCase();
        if (key) out.set(key, { alignment: side === 'ours' ? 'ally' : 'opposition', canonical: r.display_name || key });
    }
    return out;
})();

const resolveSideAccount = (bare) => {
    const hit = SIDE_ACCOUNTS.get(bare);
    if (!hit) return null;
    return {
        key: null, canonical: hit.canonical, alignment: hit.alignment, party: null,
        type: 'account', role: null, priority: 0, matched_alias: `@${bare}`, source: 'side_registry',
    };
};

/** The roster entity whose handle is exactly `handle`, or null. */
const resolveAuthorEntity = (handle, vertical = DEFAULT_VERTICAL) => {
    if (vertical === 'mh') return mhEntities.mhResolveAuthorEntity(handle);
    const bare = String(handle || '').trim().replace(/^@+/, '').toLowerCase();
    if (!bare) return null;
    const keys = [...new Set(
        [...resolveAliasCandidates(`@${bare}`), ...resolveAliasCandidates(bare)].map((c) => c.entityKey),
    )];
    if (keys.length !== 1) return resolveSideAccount(bare);
    const ent = POLITICAL_ENTITIES[keys[0]];
    if (!ent) return resolveSideAccount(bare);
    return {
        key: keys[0],
        canonical: ent.canonical,
        alignment: ent.alignment,
        party: ent.party,
        type: ent.type,
        role: ent.role || null,
        priority: ent.priority,
        matched_alias: `@${bare}`,
    };
};

/**
 * Which roster to scan with.
 *
 * Entity resolution is the first step of the whole pipeline: no entities
 * means no target, which means `unrelated`, which means no stance. Running
 * the host roster against another vertical's text resolved nothing at all —
 * the secondary (mh) vertical sat at 8% stance coverage against the host's 53%
 * for exactly this reason.
 */
const findMentionedEntities = (text, vertical = DEFAULT_VERTICAL) => {
    if (vertical === 'mh') return mhEntities.mhFindMentionedEntities(text);
    const raw = String(text || '');
    const lower = ` ${raw.toLowerCase()} `; // pad for boundary detection
    const seen = new Map();

    for (const { alias, entityKey } of ALIAS_INDEX) {
        if (seen.has(entityKey)) continue;
        // Shared with entityResolver: word boundaries for short ASCII aliases
        // ('bjp' not inside 'bjpsupporter') and blocked contexts ("aap ka",
        // "Lalit Modi", "Rajdeep Sardesai").
        if (!aliasOccursIn(lower, alias, raw)) continue;

        const ent = POLITICAL_ENTITIES[entityKey];
        if (!ent) continue;

        seen.set(entityKey, {
            key: entityKey,
            canonical: ent.canonical,
            alignment: ent.alignment,
            party: ent.party,
            type: ent.type,
            role: ent.role || null,
            priority: ent.priority,
            matched_alias: alias,
        });
    }

    return [...seen.values()];
};

/**
 * Alignment checks read the MENTION, not the roster.
 *
 * `isAlly(key)` and friends look the key up in the host deployment's roster,
 * so every mh-vertical key returned false: no target, relevance zero, mode
 * `irrelevant`, and the post never reached scoring — entities resolved
 * correctly and still produced nothing.
 *
 * Each mention already carries the `alignment` and `priority` its own roster
 * gave it, so using those works for any vertical and cannot fall out of step
 * with the roster that produced them.
 */
const mAlly = (m) => m && m.alignment === 'ally';
const mOpposition = (m) => m && m.alignment === 'opposition';
/** The principal: top-priority ally in this vertical's own ladder. */
const mPrimaryTarget = (m) => !!m && m.alignment === 'ally' && (m.priority || 0) >= 94;

/* ─── relevance score & mode ───────────────────────────────────────── */

const computeTargetRelevance = (mentions, taggedKeyword) => {
    const tagged = String(taggedKeyword || '').toLowerCase();

    const hasTarget = mentions.some(mPrimaryTarget);
    const hasAlly = mentions.some(mAlly);
    const hasOpposition = mentions.some(mOpposition);

    // Direct mention of the CM / party state president → maximum relevance.
    if (hasTarget) return 1.0;

    // Tagged-keyword bootstrap: the fetcher saved the keyword that pulled this
    // post; if the keyword itself was a target alias, treat as high.
    if (tagged && TARGET_ALIASES.some((a) => tagged.includes(a))) return 0.9;

    if (hasOpposition && hasAlly) return 0.8;
    if (hasOpposition) return 0.55; // opposition-only — often relevant indirectly
    if (hasAlly) return 0.5;
    return 0.1;
};

const decideMode = ({ mentions, targetRelevance, hasCivic }) => {
    const hasTarget = mentions.some(mPrimaryTarget);
    const hasAlly = mentions.some(mAlly);
    const hasOpposition = mentions.some(mOpposition);

    if (hasTarget && hasCivic) return 'civic_grievance';
    if (hasTarget) return 'about_target';
    if (hasOpposition && hasAlly) return 'about_target';   // comparative
    if (hasOpposition) return 'about_opposition';
    if (hasAlly) return 'about_target';                    // an ally reflects on this government
    if (hasCivic) return 'civic_grievance';
    if (targetRelevance < 0.2) return 'irrelevant';
    return 'general_politics';
};

/* ─── primary target selection ─────────────────────────────────────── */

const pickPrimaryTarget = (mentions) => {
    if (mentions.length === 0) return null;

    // 1. The CM / party state president always wins if present.
    const targetHit = mentions.find(mPrimaryTarget);
    if (targetHit) return targetHit;

    // 2. Otherwise pick the highest-priority entity.
    return mentions.slice().sort((a, b) => b.priority - a.priority)[0];
};

/* ─── public API ───────────────────────────────────────────────────── */

const buildPoliticalContext = (text, { taggedKeyword = '', authorHandle = '', platform = '', vertical = DEFAULT_VERTICAL } = {}) => {
    const raw = String(text || '');
    const lower = raw.toLowerCase();

    /**
     * Entity scan over the post body, then a SECOND pass over compound hashtags
     * split on their case boundaries.
     *
     * The plain scan is a substring match, so most hashtags already resolve
     * (`#PunjabCongress` contains "congress"). What it misses is a SHORT alias glued to
     * a preceding word: aliases of ≤4 characters require a non-word boundary, so
     * the "bjp" in `#PunjabRejectsBJP` is preceded by "s" and never matches. Segmenting
     * to "Punjab Rejects BJP" restores the boundary.
     *
     * ADDITIVE BY CONSTRUCTION — `seen` is keyed on entity key, so the second
     * pass can only introduce entities the first pass missed. It can never
     * change or displace what the body text already resolved, which is what
     * keeps hashtags weaker evidence than the sentence.
     */
    const mentions = findMentionedEntities(raw, vertical);
    const segmented = segmentHashtags(raw);
    if (segmented) {
        const known = new Set(mentions.map((m) => m.key));
        for (const extra of findMentionedEntities(segmented, vertical)) {
            if (known.has(extra.key)) continue;
            known.add(extra.key);
            mentions.push({ ...extra, from_hashtag: true });
        }
    }

    /**
     * Curated hashtags that carry a DIRECTION rather than just a name
     * (`#UdtaPunjab` is an attack on the government; the roster alone only knows
     * he is mentioned).
     *
     * ADVISORY ONLY. Recorded on the context and surfaced in the Stage 3 prompt,
     * never fed into the stance matrix — a hashtag must not overrule the
     * sentence. Treat it as a hint the model may use, and as a signal a reviewer
     * can see.
     */
    const stanceHashtags = findStanceHashtags(raw);

    /**
     * Who is POSTING, resolved against the same roster as the post body.
     *
     * This is a DIFFERENT question from "who is mentioned": it lets the stance
     * engine tell a speaker apart from the entity they are talking about. A
     * Congress handle posting a critical demand is criticising someone else, not
     * itself — without this signal the engine can mistake the loudest mentioned
     * party for the thing being criticised.
     *
     * Resolves only for accounts actually in the roster (party handles, leaders,
     * official accounts). Ordinary citizen and parody accounts return null,
     * which every consumer MUST treat as "unknown" — never as "neutral".
     */
    // Exact handle match only: a substring scan would make @bhagwantmann_fan_club
    // the CM himself, and @sardesairajdeep a politician named Sardesai.
    const authorEntity = resolveAuthorEntity(authorHandle, vertical);

    const clientDepartment = findClientDepartment(lower);
    const hasCivic = containsCivicSignal(lower) || !!clientDepartment;
    // Tributes, condolences, anniversaries: praise there is courtesy, not a
    // political position (see the ceremonial guard in politicalSentimentService).
    const ceremonial = CEREMONIAL_RX.test(raw);
    // The vertical picks WHICH client's state rules apply. Omitted ⇒ the host
    // client, so every existing caller behaves exactly as before.
    const hasStateContext = hasStateSignal(`${raw} ${taggedKeyword || ''}`, mentions, vertical);
    const targetRelevance = computeTargetRelevance(mentions, taggedKeyword);
    const primary = pickPrimaryTarget(mentions);
    const mode = decideMode({ mentions, targetRelevance, hasCivic });
    const languageHints = detectLanguageHints(raw);

    const hasTarget = mentions.some(mPrimaryTarget);
    const hasAlly = mentions.some(mAlly);
    const hasOpposition = mentions.some(mOpposition);

    const summaryParts = [];
    if (hasTarget) summaryParts.push('mentions Bhagwant Mann / the AAP leadership directly');
    if (hasAlly && !hasTarget) summaryParts.push('mentions a client-camp (BJP / NDA) leader, party or scheme');
    if (hasOpposition) summaryParts.push('mentions opposition');
    if (hasCivic) summaryParts.push('contains civic grievance signal');
    if (summaryParts.length === 0) summaryParts.push('no clear political target detected');

    return {
        mentioned_entities: mentions,
        primary_target: primary?.key || null,
        primary_target_canonical: primary?.canonical || null,
        primary_target_alignment: primary?.alignment || null,

        has_target_mention: hasTarget,
        has_ally_mention: hasAlly,
        has_opposition_mention: hasOpposition,
        has_civic_signal: hasCivic,
        // { minister, department } when the post is about a state-government department
        // (`minister` holds the owner label — the Government of Punjab).
        client_department: clientDepartment,
        ceremonial,
        // false ⇒ the post is not about this state at all (no state name,
        // place or in-state roster entity) and can only be `unrelated`.
        has_state_signal: hasStateContext
            // A post BY a Punjab political account (a state-level roster
            // leader, or a verified ours/opposition source such as an
            // AAP- or Akali-aligned influencer) is Punjab political content even
            // when it names only national figures.
            || !!(authorEntity && (authorEntity.source === 'side_registry'
                || (authorEntity.key && POLITICAL_ENTITIES[authorEntity.key] && POLITICAL_ENTITIES[authorEntity.key].scope !== 'national')))
            // ⚠ Writing in Punjabi is NOT by itself in-state: Pakistani Punjab
            // shares the language, and Gurmukhi is also the script of diaspora
            // and Sikh religious content, so script/language is deliberately
            // not a state signal here.
            || false,
        target_relevance: targetRelevance,

        // ── Legacy mirrors. Same value, same statement — never computed
        //    separately, so they cannot drift from the fields above.
        has_bsk_mention: hasTarget,
        bsk_relevance: targetRelevance,

        mode,
        language_hints: languageHints,
        tagged_keyword: taggedKeyword || null,

        author_handle: authorHandle || null,
        // null for any account not in the roster — consumers must treat that as
        // "unknown", never as "neutral".
        author_entity_key: authorEntity?.key || null,
        author_entity_canonical: authorEntity?.canonical || null,
        author_alignment: authorEntity?.alignment || null,
        author_party: authorEntity?.party ? String(authorEntity.party).toLowerCase() : null,

        platform: platform || null,
        /**
         * Curated direction-bearing hashtags found in the post, e.g.
         * `[{ tag: 'UdtaPunjab', target: 'state_government', direction: 'attack' }]`.
         *
         * Advisory. Consumers may use it as a hint; nothing may treat it as
         * outranking the body text, and the stance matrix does not read it.
         */
        stance_hashtags: stanceHashtags,
        summary: summaryParts.join('; '),
    };
};

module.exports = {
    buildPoliticalContext,
    findMentionedEntities,
    detectLanguageHints,
    containsCivicSignal,
    computeTargetRelevance,
    CIVIC_GRIEVANCE_TOKENS,
};
