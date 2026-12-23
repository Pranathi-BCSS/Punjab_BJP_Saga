/**
 * politicalEntities.js
 * ─────────────────────────────────────────────────────────────────────
 * Punjab political entity graph — a DERIVED VIEW over `politicalData.js`,
 * which remains the single source of truth for who exists in the political universe.
 *
 * What this layer adds:
 *   • alignment        — 'ally' | 'opposition' | 'neutral'
 *   • scope            — 'state' | 'national'
 *   • priority         — ranking hint only; NEVER a stance decision
 *   • aliases          — transliterations, nicknames, handles, symbol names,
 *                        and hand-curated NATIVE-SCRIPT spellings
 *   • ALIAS_INDEX      — alias → primary entity (longest alias first)
 *   • ALIAS_CANDIDATES — alias → ALL entities claiming it (ambiguity-aware)
 *
 * IMPORTANT:
 *   This module resolves ENTITY IDENTITY. It does NOT decide political stance.
 *   Stance is decided downstream by services/stanceEngine.js from
 *   (target, target_tone, author) — never from priority or mention order.
 *
 * ⚠ ALIGNMENT IS STATE-SPECIFIC: the client is the BJP in Punjab (state
 *   president Kewal Singh Dhillon) and the BJP-led Union government, with the
 *   Shiromani Akali Dal as NDA coalition partner (re-allied 24 Nov 2026).
 *   'ally' in this file means "our side of the binary stance matrix" = BJP +
 *   SAD. The Aam Aadmi Party and the state government of Chief Minister
 *   Bhagwant Mann — the government the platform monitors — are the opposition,
 *   with the Congress and the smaller parties. Alignment of every person comes
 *   from their party (politicalData.sideForParty), never from the roster list
 *   they are filed under (the opposite of the AAP-client build).
 *
 * ⚠ PUNJABI IS SHARED WITH PAKISTANI PUNJAB, and "ਪੰਜਾਬ"/"Punjab" alone does
 *   not prove an Indian-Punjab story. Gurmukhi aliases here name Indian-Punjab
 *   people and institutions specifically.
 *
 * ⚠ EVERYDAY-WORD COLLISIONS: "aap" (Hindi/Punjabi "you": आप / ਆਪ), "sad"
 *   (English), "mann" (Hindi "mind"; also Simranjit Singh Mann of SAD(A)) and
 *   "jhadu" (broom) are NOT aliases on their own. AAP and SAD only count in
 *   capitals (CASE_SENSITIVE_ALIASES).
 */

const {
    OUR_PARTY,
    ALLY_PARTIES,
    OPPOSITION_PARTIES,
    CABINET_MINISTERS,
    PRESIDING_OFFICERS,
    PARTY_ORG_LEADERS,
    NATIONAL_ALLY_LEADERS,
    NATIONAL_OPPOSITION_LEADERS,
    OTHER_STATE_CURATED,
    ALLY_MLAS,
    ALLY_MPS,
    OPPOSITION_LEADERS,
} = require('./politicalData');
const { STATE_NAME } = require('./deployment');

/* ─── priority ──────────────────────────────────────────────────────── */

/**
 * Priority is ONLY an entity-ranking hint, used to pick a `primary_target`
 * for display when several entities are mentioned.
 *
 * It must NEVER be used as:
 *   priority → target        (that is `sentiment_target`, extracted per-post)
 *   priority → stance        (that is stanceEngine)
 *   priority → client relevance
 */
const PRIORITY = {
    CHIEF_MINISTER: 100,
    DEPUTY_CM: 95,
    PARTY_CHIEF: 94,
    RULING_PARTY: 90,
    OPPOSITION_CHIEF: 88,
    OPPOSITION_PARTY: 86,
    CABINET_MINISTER: 80,
    ALLY_PARTY: 75,
    PRESIDING_OFFICER: 70,
    MP: 60,
    OPPOSITION_SENIOR: 58,
    MLA: 55,
    NATIONAL_LEADER: 50,
    NEUTRAL_INSTITUTION: 30,
};

/* ─── curated aliases ───────────────────────────────────────────────── */

/**
 * Hand-curated aliases keyed by the `id` used in politicalData.js.
 *
 * WHY THIS MATTERS MORE THAN ANYTHING ELSE IN THIS FILE:
 * The Stage 2 deterministic pre-scan reads the ORIGINAL post text.
 * Punjab posts often name a leader only in Gurmukhi (Ajit, Jagbani, Punjabi
 * Tribune, PTC News) or Devanagari (Dainik Bhaskar, Jagran, Punjab Kesari), or
 * by a title ("CM Mann", "Punjab CM"). Without that alias here, Stage 2 cannot
 * see the leader, and Stage 4 has no camp to attach a stance to — the post
 * silently drops to `general_politics`.
 *
 * Also included:
 *   • MACHINE-TRANSLATION spellings — the pipeline pre-translates to English
 *     before the LLM extracts actors, and translators vary the spelling.
 *   • Legacy pipeline keys ('bsk', 'bsk_son') so stored `target_entity` values
 *     keep resolving to the primary/secondary client leaders.
 *
 * Very common given names/surnames ("mann", "singh", "kaur", "badal", "bajwa",
 * "sidhu", "gill", "sandhu") and everyday words ("aap", "sad") are
 * deliberately NOT aliases on their own: they would match unrelated people
 * and text (and anything under 3 characters is dropped anyway).
 */
const CURATED_ALIASES = {
    // ── opposition (the monitored government): Chief Minister and AAP ──
    "bhagwant-mann": ["bhagwant mann", "bhagwant maan", "bhagwant singh mann", "bhagwant singh maan", "cm mann", "cm maan", "cm bhagwant mann", "cm bhagwant maan", "punjab cm", "punjab chief minister", "chief minister of punjab", "chief minister bhagwant mann", "cm punjab", "@bhagwantmann", "#bhagwantmann", "#cmmann", "dhuri mla", "bsk", "ਭਗਵੰਤ ਮਾਨ", "ਭਗਵੰਤ ਸਿੰਘ ਮਾਨ", "ਮੁੱਖ ਮੰਤਰੀ ਭਗਵੰਤ ਮਾਨ", "ਮੁੱਖ ਮੰਤਰੀ ਮਾਨ", "ਸੀਐਮ ਮਾਨ", "ਸੀਐੱਮ ਮਾਨ", "ਸੀਐਮ ਭਗਵੰਤ ਮਾਨ", "ਪੰਜਾਬ ਦੇ ਮੁੱਖ ਮੰਤਰੀ", "ਧੂਰੀ ਵਿਧਾਇਕ", "भगवंत मान", "भगवंत सिंह मान", "सीएम मान", "सीएम भगवंत मान", "मुख्यमंत्री भगवंत मान", "मुख्यमंत्री मान", "पंजाब के मुख्यमंत्री", "पंजाब सीएम"],
    "arvind-kejriwal": ["arvind kejriwal", "kejriwal", "aap convener kejriwal", "@arvindkejriwal", "#kejriwal", "ਅਰਵਿੰਦ ਕੇਜਰੀਵਾਲ", "ਕੇਜਰੀਵਾਲ", "अरविंद केजरीवाल", "केजरीवाल"],
    "manish-sisodia": ["manish sisodia", "sisodia", "@msisodia", "ਮਨੀਸ਼ ਸਿਸੋਦੀਆ", "मनीष सिसोदिया"],
    "aman-arora": ["aman arora", "minister aman arora", "@aroraaman", "ਅਮਨ ਅਰੋੜਾ", "अमन अरोड़ा", "sunam mla"],
    "harpal-singh-cheema": ["harpal singh cheema", "harpal cheema", "finance minister cheema", "ਹਰਪਾਲ ਸਿੰਘ ਚੀਮਾ", "ਹਰਪਾਲ ਚੀਮਾ", "हरपाल सिंह चीमा", "dirba mla"],
    "kultar-singh-sandhwan": ["kultar singh sandhwan", "speaker sandhwan", "punjab speaker", "ਕੁਲਤਾਰ ਸਿੰਘ ਸੰਧਵਾਂ", "ਸਪੀਕਰ ਸੰਧਵਾਂ", "कुलतार सिंह संधवां"],
    // ── opposition: Congress ──
    "partap-singh-bajwa": ["partap singh bajwa", "pratap singh bajwa", "partap bajwa", "pratap bajwa", "lop bajwa", "lop partap singh bajwa", "ਪ੍ਰਤਾਪ ਸਿੰਘ ਬਾਜਵਾ", "ਪ੍ਰਤਾਪ ਬਾਜਵਾ", "प्रताप सिंह बाजवा", "प्रताप बाजवा"],
    "amarinder-singh-raja-warring": ["amarinder singh raja warring", "raja warring", "raja waring", "amrinder singh raja warring", "ਰਾਜਾ ਵੜਿੰਗ", "ਅਮਰਿੰਦਰ ਸਿੰਘ ਰਾਜਾ ਵੜਿੰਗ", "राजा वड़िंग", "राजा वडिंग"],
    "charanjit-singh-channi": ["charanjit singh channi", "charanjit channi", "former cm channi", "ਚਰਨਜੀਤ ਸਿੰਘ ਚੰਨੀ", "ਚਰਨਜੀਤ ਚੰਨੀ", "चरणजीत सिंह चन्नी", "चरणजीत चन्नी"],
    "navjot-singh-sidhu": ["navjot singh sidhu", "navjot sidhu", "ਨਵਜੋਤ ਸਿੰਘ ਸਿੱਧੂ", "नवजोत सिंह सिद्धू"],
    "sukhjinder-singh-randhawa": ["sukhjinder singh randhawa", "sukhjinder randhawa", "ਸੁਖਜਿੰਦਰ ਸਿੰਘ ਰੰਧਾਵਾ", "सुखजिंदर सिंह रंधावा"],
    // ── ally (NDA partner): Shiromani Akali Dal ──
    "sukhbir-singh-badal": ["sukhbir singh badal", "sukhbir badal", "sad chief sukhbir", "ਸੁਖਬੀਰ ਸਿੰਘ ਬਾਦਲ", "ਸੁਖਬੀਰ ਬਾਦਲ", "सुखबीर सिंह बादल", "सुखबीर बादल"],
    "harsimrat-kaur-badal": ["harsimrat kaur badal", "harsimrat badal", "ਹਰਸਿਮਰਤ ਕੌਰ ਬਾਦਲ", "ਹਰਸਿਮਰਤ ਬਾਦਲ", "हरसिमरत कौर बादल"],
    "bikram-singh-majithia": ["bikram singh majithia", "bikram majithia", "ਬਿਕਰਮ ਸਿੰਘ ਮਜੀਠੀਆ", "ਬਿਕਰਮ ਮਜੀਠੀਆ", "बिक्रम सिंह मजीठिया", "बिक्रम मजीठिया"],
    "simranjit-singh-mann": ["simranjit singh mann", "simranjit mann", "ਸਿਮਰਨਜੀਤ ਸਿੰਘ ਮਾਨ", "सिमरनजीत सिंह मान"],
    // ── the client: BJP ──
    "sunil-jakhar": ["sunil jakhar", "ਸੁਨੀਲ ਜਾਖੜ", "सुनील जाखड़"],
    "ravneet-singh-bittu": ["ravneet singh bittu", "ravneet bittu", "ਰਵਨੀਤ ਸਿੰਘ ਬਿੱਟੂ", "ਰਵਨੀਤ ਬਿੱਟੂ", "रवनीत सिंह बिट्टू"],
    "amarinder-singh": ["captain amarinder singh", "capt amarinder singh", "capt amarinder", "captain amarinder", "ਕੈਪਟਨ ਅਮਰਿੰਦਰ ਸਿੰਘ", "ਕੈਪਟਨ ਅਮਰਿੰਦਰ", "कैप्टन अमरिंदर सिंह"],
    // ── independents / Panthic ──
    "amritpal-singh": ["amritpal singh", "bhai amritpal singh", "ਅੰਮ੍ਰਿਤਪਾਲ ਸਿੰਘ", "ਭਾਈ ਅੰਮ੍ਰਿਤਪਾਲ ਸਿੰਘ", "अमृतपाल सिंह"],
    "mp-faridkot": ["sarabjeet singh khalsa", "sarabjit singh khalsa", "ਸਰਬਜੀਤ ਸਿੰਘ ਖ਼ਾਲਸਾ", "ਸਰਬਜੀਤ ਸਿੰਘ ਖਾਲਸਾ"],
    // ── national ──
    "narendra-modi": ["ਨਰਿੰਦਰ ਮੋਦੀ", "ਮੋਦੀ", "ਪ੍ਰਧਾਨ ਮੰਤਰੀ ਮੋਦੀ", "नरेंद्र मोदी", "मोदी", "प्रधानमंत्री मोदी"],
    "amit-shah": ["ਅਮਿਤ ਸ਼ਾਹ", "अमित शाह"],
    "rahul-gandhi": ["rahul gandhi", "ਰਾਹੁਲ ਗਾਂਧੀ", "राहुल गांधी"],
    "mallikarjun-kharge": ["mallikarjun kharge", "aicc president kharge", "@kharge", "ਮਲਿਕਾਰਜੁਨ ਖੜਗੇ", "मल्लिकार्जुन खड़गे"],
    "priyanka-gandhi": ["priyanka gandhi", "ਪ੍ਰਿਅੰਕਾ ਗਾਂਧੀ", "प्रियंका गांधी"],
};

/**
 * Party-level aliases, keyed by the party id in politicalData.js.
 * Symbol names ("broom", "scales", "lotus", "hand") are how ordinary posts
 * often refer to a party without naming it.
 */
const PARTY_ALIASES = {
    aap: ["aam aadmi party", "aam admi party", "aap punjab", "punjab aap", "aap party", "broom party", "jhadu party", "jhaadu party", "@aamaadmiparty", "@aappunjab", "#aap", "#aappunjab", "ਆਮ ਆਦਮੀ ਪਾਰਟੀ", "ਆਪ ਪਾਰਟੀ", "ਝਾੜੂ ਪਾਰਟੀ", "आम आदमी पार्टी", "आप पार्टी"],
    inc: ["congress", "indian national congress", "punjab congress", "ppcc", "punjab pradesh congress", "punjab pradesh congress committee", "hand symbol party", "@incpunjab", "@incindia", "#congress", "ਕਾਂਗਰਸ", "ਪੰਜਾਬ ਕਾਂਗਰਸ", "ਕਾਂਗਰਸ ਪਾਰਟੀ", "कांग्रेस", "पंजाब कांग्रेस"],
    sad: ["shiromani akali dal", "akali dal", "akali dal badal", "sad badal", "sad (badal)", "akalis", "scales party", "@akali_dal_", "#akalidal", "ਸ਼੍ਰੋਮਣੀ ਅਕਾਲੀ ਦਲ", "ਅਕਾਲੀ ਦਲ", "ਅਕਾਲੀ", "ਸ਼੍ਰੋਮਣੀ ਅਕਾਲੀ ਦਲ ਬਾਦਲ", "शिरोमणि अकाली दल", "अकाली दल"],
    sad_a: ["sad (amritsar)", "sad(a)", "sad (a)", "akali dal (amritsar)", "shiromani akali dal (amritsar)", "akali dal amritsar", "ਸ਼੍ਰੋਮਣੀ ਅਕਾਲੀ ਦਲ (ਅੰਮ੍ਰਿਤਸਰ)", "ਅਕਾਲੀ ਦਲ (ਅੰਮ੍ਰਿਤਸਰ)"],
    sad_wpd: ["akali dal (waris punjab de)", "shiromani akali dal (waris punjab de)", "akali dal waris punjab de", "ਅਕਾਲੀ ਦਲ (ਵਾਰਿਸ ਪੰਜਾਬ ਦੇ)"],
    bjp: ["bjp", "bjp punjab", "punjab bjp", "bharatiya janata party", "bharatiya janta party", "lotus party", "@bjp4punjab", "@bjp4india", "#bjp", "ਭਾਜਪਾ", "ਬੀਜੇਪੀ", "ਭਾਰਤੀ ਜਨਤਾ ਪਾਰਟੀ", "भाजपा", "बीजेपी"],
    bsp: ["bsp", "bahujan samaj party", "bsp punjab", "elephant party", "ਬਸਪਾ", "ਬਹੁਜਨ ਸਮਾਜ ਪਾਰਟੀ", "बसपा"],
    cpi: ["cpi", "communist party of india", "ਸੀਪੀਆਈ"],
    cpm: ["cpi(m)", "cpim", "cpm", "communist party of india (marxist)", "ਸੀਪੀਆਈ (ਐਮ)"],
};

/**
 * Institutions that must resolve to a NAME but must never be scored as a
 * political camp. Complaints about the police are civic grievances, not
 * attacks on the opposition.
 */
const NEUTRAL_ENTITIES = {
    punjab_police: {
        canonical: 'Punjab Police',
        type: 'institution',
        alignment: 'neutral',
        scope: 'state',
        priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: ['punjab police', 'dgp punjab', 'punjab dgp', 'agtf punjab', 'anti-gangster task force', 'antf punjab', 'ludhiana police', 'amritsar police', 'jalandhar police', 'mohali police', 'patiala police', 'bathinda police', 'sangrur police', 'ferozepur police', '@punjabpoliceind', 'ਪੰਜਾਬ ਪੁਲਿਸ', 'ਪੰਜਾਬ ਪੁਲੀਸ', 'ਡੀਜੀਪੀ ਪੰਜਾਬ', 'पंजाब पुलिस', 'पंजाब डीजीपी'],
    },
    election_commission: {
        canonical: 'Election Commission',
        type: 'institution',
        alignment: 'neutral',
        scope: 'national',
        priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: [
            'election commission', 'eci', 'ceo punjab', 'chief electoral officer punjab',
            'punjab state election commission', 'state election commission', 'ਚੋਣ ਕਮਿਸ਼ਨ', 'ਰਾਜ ਚੋਣ ਕਮਿਸ਼ਨ', 'चुनाव आयोग',
        ],
    },
    ph_high_court: {
        canonical: 'Punjab and Haryana High Court',
        type: 'institution',
        alignment: 'neutral',
        scope: 'state',
        priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: [
            'punjab and haryana high court', 'punjab & haryana high court', 'p&h high court', 'p&h hc', 'punjab haryana high court',
            'ਪੰਜਾਬ ਅਤੇ ਹਰਿਆਣਾ ਹਾਈ ਕੋਰਟ', 'ਪੰਜਾਬ ਤੇ ਹਰਿਆਣਾ ਹਾਈ ਕੋਰਟ', 'पंजाब एवं हरियाणा हाईकोर्ट', 'पंजाब-हरियाणा हाईकोर्ट',
        ],
    },
    punjab_governor: {
        canonical: 'Governor of Punjab',
        type: 'institution',
        alignment: 'neutral',
        scope: 'state',
        priority: PRIORITY.NEUTRAL_INSTITUTION,
        // The Governor of Punjab is also Administrator of Chandigarh (UT).
        aliases: ['governor of punjab', 'punjab governor', 'punjab raj bhavan', 'punjab lok bhavan', 'administrator of chandigarh', 'ਪੰਜਾਬ ਦੇ ਰਾਜਪਾਲ', 'ਪੰਜਾਬ ਰਾਜਪਾਲ', 'पंजाब के राज्यपाल'],
    },
    punjab_vigilance: {
        canonical: 'Punjab Vigilance Bureau',
        type: 'institution',
        alignment: 'neutral',
        scope: 'state',
        priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: ['punjab vigilance bureau', 'vigilance bureau punjab', 'punjab vigilance', 'punjab lokpal', 'ਵਿਜੀਲੈਂਸ ਬਿਊਰੋ', 'ਪੰਜਾਬ ਵਿਜੀਲੈਂਸ'],
    },
    // State recruitment bodies: complaints about exams are civic grievances,
    // not attacks by or on a political camp.
    punjab_psc: {
        canonical: 'Punjab Public Service Commission',
        type: 'institution',
        alignment: 'neutral',
        scope: 'state',
        priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: ['ppsc', 'punjab public service commission', 'psssb', 'punjab subordinate services selection board', 'ਪੰਜਾਬ ਲੋਕ ਸੇਵਾ ਕਮਿਸ਼ਨ'],
    },
    pspcl: {
        canonical: 'Punjab State Power Corporation (PSPCL)',
        type: 'institution',
        alignment: 'neutral',
        scope: 'state',
        priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: ['pspcl', 'punjab state power corporation', 'powercom punjab', 'ਪਾਵਰਕਾਮ', 'ਪੀਐਸਪੀਸੀਐਲ'],
    },
    bbmb: {
        canonical: 'Bhakra Beas Management Board',
        type: 'institution',
        alignment: 'neutral',
        scope: 'national',
        priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: ['bbmb', 'bhakra beas management board', 'ਬੀਬੀਐਮਬੀ', 'ਭਾਖੜਾ ਬਿਆਸ ਪ੍ਰਬੰਧ ਬੋਰਡ'],
    },
    // Sikh religious institutions: central to Punjab discourse, never a camp.
    sgpc: {
        canonical: 'Shiromani Gurdwara Parbandhak Committee (SGPC)',
        type: 'institution',
        alignment: 'neutral',
        scope: 'state',
        priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: ['sgpc', 'shiromani gurdwara parbandhak committee', 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ', 'ਐਸਜੀਪੀਸੀ', 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ', 'एसजीपीसी'],
    },
    akal_takht: {
        canonical: 'Sri Akal Takht Sahib',
        type: 'institution',
        alignment: 'neutral',
        scope: 'state',
        priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: ['akal takht', 'sri akal takht sahib', 'akal takht jathedar', 'ਅਕਾਲ ਤਖ਼ਤ', 'ਸ੍ਰੀ ਅਕਾਲ ਤਖ਼ਤ ਸਾਹਿਬ', 'ਅਕਾਲ ਤਖ਼ਤ ਦੇ ਜਥੇਦਾਰ', 'अकाल तख्त'],
    },
    // Farmer, labour and employee groups that campaign against the government.
    // Named so their posts are recognised as Punjab content; NOT a political
    // camp — stance comes from what is said about the government.
    punjab_farmer_unions: {
        canonical: 'Farmer Unions (SKM / KMM)', type: 'organisation', alignment: 'neutral', scope: 'state', priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: ['samyukt kisan morcha', 'skm (non-political)', 'kisan mazdoor morcha', 'kisan mazdoor sangharsh committee', 'bku ugrahan', 'bku (ugrahan)', 'bku ekta ugrahan', 'bku sidhupur', 'jagjit singh dallewal', 'sarwan singh pandher', 'ਸੰਯੁਕਤ ਕਿਸਾਨ ਮੋਰਚਾ', 'ਕਿਸਾਨ ਮਜ਼ਦੂਰ ਮੋਰਚਾ', 'ਕਿਸਾਨ ਯੂਨੀਅਨ', 'ਜਗਜੀਤ ਸਿੰਘ ਡੱਲੇਵਾਲ', 'ਸਰਵਣ ਸਿੰਘ ਪੰਧੇਰ', 'संयुक्त किसान मोर्चा'],
    },
    punjab_employees_unions: {
        canonical: 'Punjab Employees and Teachers Unions', type: 'organisation', alignment: 'neutral', scope: 'state', priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: ['punjab employees union', 'contractual employees union', 'kachche mulazam', 'ett teachers union', 'punjab teachers union', 'ਕੱਚੇ ਮੁਲਾਜ਼ਮ', 'ਮੁਲਾਜ਼ਮ ਜਥੇਬੰਦੀਆਂ', 'ਅਧਿਆਪਕ ਯੂਨੀਅਨ'],
    },
    punjab_asha_union: {
        canonical: 'ASHA and Anganwadi Workers Unions (Punjab)', type: 'organisation', alignment: 'neutral', scope: 'state', priority: PRIORITY.NEUTRAL_INSTITUTION,
        aliases: ['asha workers union', 'anganwadi workers union', 'anganwadi union', 'ਆਸ਼ਾ ਵਰਕਰ', 'ਆਂਗਣਵਾੜੀ ਵਰਕਰ', 'ਆਂਗਣਵਾੜੀ ਯੂਨੀਅਨ'],
    },
};

/**
 * The STATE GOVERNMENT as an entity — the AAP government of CM Bhagwant Mann,
 * which the client (BJP) opposes. Departments, the public-relations department
 * and the government's own name all mean "the government" in a post; without
 * this they matched nothing, so a post crediting or blaming "the government" of
 * a department had no target. Blame on it is pro-client; credit to it is not.
 */
const STATE_GOVERNMENT_ENTITY = {
    canonical: `Government of ${STATE_NAME}`,
    type: 'government',
    party: 'aap',
    alignment: 'opposition',
    scope: 'state',
    priority: PRIORITY.RULING_PARTY,
    aliases: [
        'government of punjab', 'punjab government', 'govt of punjab', 'punjab govt', 'punjab state government', 'punjab sarkar',
        'mann government', 'mann govt', 'mann sarkar', 'bhagwant mann government', 'aap government', 'aap govt', 'aap sarkar',
        'aap government in punjab', 'punjab cabinet', 'dpr punjab', 'department of public relations punjab', 'rangla punjab',
        'ਪੰਜਾਬ ਸਰਕਾਰ', 'ਮਾਨ ਸਰਕਾਰ', 'ਭਗਵੰਤ ਮਾਨ ਸਰਕਾਰ', 'ਆਪ ਸਰਕਾਰ', 'ਪੰਜਾਬ ਮੰਤਰੀ ਮੰਡਲ', 'ਰੰਗਲਾ ਪੰਜਾਬ',
        'पंजाब सरकार', 'मान सरकार', 'भगवंत मान सरकार', 'आप सरकार',
    ],
};

/**
 * The UNION (Central) government — BJP-led NDA, the client's own government.
 * AAP attacks on "the Centre" over BBMB, RDF, flood relief, Chandigarh or the
 * delimitation bill are ANTI-client; posts thanking the Centre are credit to
 * the client.
 * Aliases are deliberately specific — bare "centre" also means a place.
 */
const UNION_GOVERNMENT_ENTITY = {
    canonical: 'Union Government (Centre)',
    type: 'government',
    party: 'bjp',
    alignment: 'ally',
    scope: 'national',
    priority: PRIORITY.CABINET_MINISTER,
    aliases: [
        'union government', 'union govt', 'central government', 'central govt', 'centre government', 'centre govt',
        'the centre', "centre's", 'modi government', 'modi govt', 'modi sarkar', 'government of india',
        'ਕੇਂਦਰ ਸਰਕਾਰ', 'ਮੋਦੀ ਸਰਕਾਰ', 'मोदी सरकार', 'केंद्र सरकार',
    ],
};

/* ─── helpers ───────────────────────────────────────────────────────── */

const clean = (v) => String(v || '').trim();

/** Aliases contributed automatically by a politicalData.js roster entry. */
const deriveRosterAliases = (leader) => {
    const out = [
        clean(leader.name),
        clean(leader.shortName),
        ...(leader.aliases || []).map(clean),
    ];

    for (const handle of leader.handles || []) {
        const bare = clean(handle).replace(/^@/, '');
        if (!bare) continue;
        out.push(`@${bare}`);
        out.push(bare.toLowerCase());
    }

    return out.filter(Boolean);
};

const buildLeaderEntity = (leader, { alignment, priority, scope = leader.scope || 'state' }) => ({
    canonical: leader.name,
    type: 'person',
    party: (leader.party || '').toLowerCase() || null,
    role: leader.role || null,
    constituency: leader.constituency || null,
    district: leader.district || null,
    scope,
    alignment,
    priority,
    derived: !!leader.derived,
    aliases: [
        ...new Set([
            ...deriveRosterAliases(leader),
            ...(leader.native_aliases || []),
            ...(CURATED_ALIASES[leader.id] || []),
        ]),
    ],
});

const ministerPriority = (leader) => {
    const role = (leader.role || '').toLowerCase();
    if (role.includes('chief minister') && !role.includes('deputy')) return PRIORITY.CHIEF_MINISTER;
    if (role.includes('deputy chief minister')) return PRIORITY.DEPUTY_CM;
    return PRIORITY.CABINET_MINISTER;
};

const oppositionPriority = (leader) => {
    const role = (leader.role || '').toLowerCase();
    if (role.includes('leader of opposition') || (role.includes('president') && !role.includes('working'))) {
        return PRIORITY.OPPOSITION_CHIEF;
    }
    if (role === 'mp' || role.startsWith('mp,')) return PRIORITY.MP;
    if (role === 'mla') return PRIORITY.MLA;
    return PRIORITY.OPPOSITION_SENIOR;
};

/* ─── build the entity graph ────────────────────────────────────────── */

const POLITICAL_ENTITIES = {};

const addLeaders = (leaders, opts) => {
    for (const leader of leaders) {
        if (POLITICAL_ENTITIES[leader.id]) continue;
        POLITICAL_ENTITIES[leader.id] = buildLeaderEntity(leader, {
            alignment: typeof opts.alignment === 'function' ? opts.alignment(leader) : opts.alignment,
            priority: typeof opts.priority === 'function' ? opts.priority(leader) : opts.priority,
            ...(opts.scope ? { scope: opts.scope } : {}),
        });
    }
};

// Alignment comes from each person's side (party), never from the list:
// the Mann ministry is AAP, so it lands on the opposition side.
const alignmentForSide = (l) => (l.side === 'opposition' ? 'opposition' : 'ally');

addLeaders(CABINET_MINISTERS, { alignment: alignmentForSide, priority: ministerPriority });
addLeaders(PARTY_ORG_LEADERS, {
    alignment: alignmentForSide,
    priority: (l) => (/president|chairman|political affairs committee/i.test(l.role || '') ? PRIORITY.PARTY_CHIEF : PRIORITY.OPPOSITION_SENIOR),
});
addLeaders(PRESIDING_OFFICERS, { alignment: alignmentForSide, priority: PRIORITY.PRESIDING_OFFICER });
addLeaders(NATIONAL_ALLY_LEADERS, { alignment: alignmentForSide, priority: PRIORITY.NATIONAL_LEADER, scope: 'national' });
addLeaders(NATIONAL_OPPOSITION_LEADERS, { alignment: alignmentForSide, priority: PRIORITY.NATIONAL_LEADER, scope: 'national' });
addLeaders(OTHER_STATE_CURATED, { alignment: alignmentForSide, priority: oppositionPriority });
addLeaders([...ALLY_MLAS, ...ALLY_MPS], {
    alignment: alignmentForSide,
    priority: (l) => (/^mp/i.test(l.role || '') ? PRIORITY.MP : PRIORITY.MLA),
});
addLeaders(OPPOSITION_LEADERS.filter((l) => l.scope !== 'national'), { alignment: alignmentForSide, priority: oppositionPriority });

/* ── parties ── */

const buildPartyEntity = (party, alignment, priority) => ({
    canonical: party.full_name || party.name,
    type: 'party',
    party: party.id,
    role: null,
    constituency: null,
    district: null,
    scope: 'state',
    alignment,
    priority,
    derived: false,
    aliases: [
        ...new Set([
            clean(party.name),
            clean(party.full_name),
            ...(party.aliases || []).map(clean),
            ...(PARTY_ALIASES[party.id] || []),
            // The party's own accounts (politicalData merges the verified registry).
            ...(party.handles || []).flatMap((h) => {
                const bare = clean(h).replace(/^@/, '');
                return bare ? [`@${bare}`, bare] : [];
            }),
        ].filter(Boolean)),
    ],
});

// The client party (BJP) is in opposition in Punjab; the governing AAP keeps
// the ruling-party priority below. Priority is a display-ranking hint only.
POLITICAL_ENTITIES[OUR_PARTY.id] = buildPartyEntity(OUR_PARTY, 'ally', PRIORITY.OPPOSITION_PARTY);

for (const party of ALLY_PARTIES) {
    POLITICAL_ENTITIES[party.id] = buildPartyEntity(party, 'ally', PRIORITY.ALLY_PARTY);
}

for (const party of OPPOSITION_PARTIES) {
    POLITICAL_ENTITIES[party.id] = buildPartyEntity(
        party,
        'opposition',
        party.id === 'aap' ? PRIORITY.RULING_PARTY : (party.id === 'inc' ? PRIORITY.OPPOSITION_PARTY : PRIORITY.OPPOSITION_SENIOR),
    );
}

/* ── neutral institutions ── */

for (const [key, ent] of Object.entries(NEUTRAL_ENTITIES)) {
    POLITICAL_ENTITIES[key] = { ...ent, derived: false };
}

/* ── the state government ── */
POLITICAL_ENTITIES.state_government = { ...STATE_GOVERNMENT_ENTITY, role: null, constituency: null, district: null, derived: false };
POLITICAL_ENTITIES.union_government = { ...UNION_GOVERNMENT_ENTITY, role: null, constituency: null, district: null, derived: false };

/* ── government schemes and flagship projects ───────────────────────
 *
 * WHY THESE ARE ENTITIES
 * A post can be squarely about this government without naming a single person
 * ("Aam Aadmi Clinic has no doctor"). Without these entries Stage 2 finds ZERO
 * entities, the stance engine has no camp to attach anything to, and the post
 * scores `unrelated` — invisible to every dashboard.
 *
 * ALIGNMENT IS `opposition` AND PRIORITY IS DELIBERATELY LOW (55).
 * A scheme belongs to the government that runs it — here the AAP government
 * the client (BJP) opposes — so criticism of the scheme ("Aam Aadmi Clinic has
 * no doctor", "where is the 1,000 for women?") is criticism of AAP, i.e.
 * pro-client. But a scheme must never outrank a named leader when deciding
 * `primary_target`.
 *
 * ONLY SCHEMES THIS GOVERNMENT OWNS belong here. Contested ISSUES (SYL canal,
 * river waters / BBMB, Chandigarh, MSP, the withdrawn land-pooling policy) are not
 * schemes: filing them under one camp
 * would score every protest about them as an attack on that camp. They are handled by the civic/topic lexicons instead. Earlier
 * governments' schemes are not listed.
 *
 * The canonical names are also keys in politicalReportService (SCHEME_OWNER,
 * NOT_A_SCHEME) — rename both together.
 */
const GOVERNMENT_SCHEMES = {
    'scheme-free-electricity': {
        canonical: '300 units free electricity (domestic)',
        aliases: ['300 units free electricity', '300 units free power', '300 unit free bijli', 'free bijli punjab', 'zero bill', 'zero electricity bill', 'muft bijli', 'ਮੁਫ਼ਤ ਬਿਜਲੀ', 'ਮੁਫਤ ਬਿਜਲੀ', '300 ਯੂਨਿਟ', 'ਜ਼ੀਰੋ ਬਿੱਲ', 'मुफ्त बिजली', '300 यूनिट'],
    },
    'scheme-aam-aadmi-clinic': {
        canonical: 'Aam Aadmi Clinics',
        aliases: ['aam aadmi clinic', 'aam aadmi clinics', 'aam admi clinic', 'mohalla clinic punjab', '#aamaadmiclinic', 'ਆਮ ਆਦਮੀ ਕਲੀਨਿਕ', 'ਆਮ ਆਦਮੀ ਕਲੀਨਿਕਾਂ', 'आम आदमी क्लीनिक'],
    },
    'scheme-sehat-yojana': {
        canonical: 'Mukh Mantri Sehat Bima Yojana (health cover)',
        aliases: ['mukh mantri sehat bima yojana', 'mukh mantri sehat yojana', 'cm sehat bima', 'sehat bima yojana', 'sehat card', '10 lakh health cover', '10 lakh health insurance', 'ਮੁੱਖ ਮੰਤਰੀ ਸਿਹਤ ਬੀਮਾ ਯੋਜਨਾ', 'ਸਿਹਤ ਬੀਮਾ', 'ਸਿਹਤ ਕਾਰਡ', 'मुख्यमंत्री सेहत बीमा योजना'],
    },
    'scheme-yudh-nashian-virudh': {
        canonical: 'Yudh Nashian Virudh (anti-drug campaign)',
        aliases: ['yudh nashian virudh', 'yudh nashean virudh', 'yudh nasheyan virudh', 'war against drugs punjab', '#yudhnashianvirudh', 'ਯੁੱਧ ਨਸ਼ਿਆਂ ਵਿਰੁੱਧ', 'ਯੁੱਧ ਨਸ਼ਿਆਂ ਵਿਰੁੱਧ ਮੁਹਿੰਮ', 'युद्ध नशे विरुद्ध', 'युद्ध नशियां विरुद्ध'],
    },
    'scheme-schools-of-eminence': {
        canonical: 'Schools of Eminence',
        aliases: ['schools of eminence', 'school of eminence', 'ਸਕੂਲ ਆਫ਼ ਐਮੀਨੈਂਸ', 'ਸਕੂਲ ਆਫ ਐਮੀਨੈਂਸ', 'स्कूल ऑफ एमिनेंस'],
    },
    'scheme-cm-di-yogshala': {
        canonical: 'CM di Yogshala',
        aliases: ['cm di yogshala', 'cm di yogashala', 'ਸੀਐਮ ਦੀ ਯੋਗਸ਼ਾਲਾ', 'ਸੀਐੱਮ ਦੀ ਯੋਗਸ਼ਾਲਾ'],
    },
    'scheme-farishtey': {
        canonical: 'Farishtey (free treatment for road-accident victims)',
        aliases: ['farishtey scheme', 'farishte scheme', 'farishtey yojana', 'ਫ਼ਰਿਸ਼ਤੇ ਸਕੀਮ', 'ਫਰਿਸ਼ਤੇ ਸਕੀਮ', 'फरिश्ते योजना'],
    },
    'scheme-tirth-yatra': {
        canonical: 'Mukh Mantri Tirth Yatra Yojana',
        aliases: ['mukh mantri tirth yatra', 'cm tirth yatra', 'tirth yatra yojana punjab', 'ਮੁੱਖ ਮੰਤਰੀ ਤੀਰਥ ਯਾਤਰਾ', 'ਤੀਰਥ ਯਾਤਰਾ ਯੋਜਨਾ', 'मुख्यमंत्री तीर्थ यात्रा'],
    },
    'scheme-sadak-suraksha-force': {
        canonical: 'Sadak Suraksha Force (road-safety police)',
        aliases: ['sadak suraksha force', 'road safety force punjab', 'ssf punjab', 'ਸੜਕ ਸੁਰੱਖਿਆ ਫੋਰਸ', 'सड़क सुरक्षा फोर्स'],
    },
    'scheme-mawan-dheeyan-satkar': {
        canonical: 'Mawan Dheeyan Satkar Yojana (₹1,000 a month to women)',
        aliases: ['mawan dheeyan satkar', 'mawan dheeyan satkar yojana', 'mavan dhiyan satkar', 'maavan dheeyan satkar', '#1000gift4punjabwomen', 'ਮਾਵਾਂ ਧੀਆਂ ਸਤਿਕਾਰ', 'ਮਾਵਾਂ ਧੀਆਂ ਸਤਿਕਾਰ ਯੋਜਨਾ'],
    },
    'scheme-sikhya-kranti': {
        canonical: 'Punjab Sikhya Kranti (government-school upgrade drive)',
        aliases: ['punjab sikhya kranti', 'sikhya kranti', '#punjabsikhyakranti', 'ਪੰਜਾਬ ਸਿੱਖਿਆ ਕ੍ਰਾਂਤੀ', 'ਸਿੱਖਿਆ ਕ੍ਰਾਂਤੀ'],
    },
};

// Every scheme above is run by the AAP state government — the opposition's
// record, not the client's. None is client-owned.
const CLIENT_OWNED_SCHEMES = new Set();

for (const [key, scheme] of Object.entries(GOVERNMENT_SCHEMES)) {
    POLITICAL_ENTITIES[key] = {
        canonical: scheme.canonical,
        type: 'scheme',
        party: 'aap',
        role: null,
        constituency: null,
        district: null,
        scope: 'state',
        alignment: 'opposition',
        priority: 55,
        derived: false,
        // Run by the client's own government? Only those count as the client's
        // own record in the stance engine (these are AAP's: none of them).
        client_owned: CLIENT_OWNED_SCHEMES.has(key),
        aliases: [...new Set(scheme.aliases.map((a) => String(a).toLowerCase().trim()).filter(Boolean))],
    };
}

/* ─── alias indexes ─────────────────────────────────────────────────── */

/**
 * Minimum alias length. Anything shorter is dropped entirely — a 1-2 character
 * alias matches inside half the words in the language and would poison every
 * downstream resolution.
 */
const MIN_ALIAS_LEN = 3;

/**
 * Build alias → [entityKey, ...]. Unlike a first-writer-wins map this keeps
 * EVERY entity claiming an alias, so the resolver can tell a unique match from
 * an ambiguous one (surnames like "naik" are shared by many entities) and lower
 * its confidence accordingly.
 */
const buildAliasCandidates = () => {
    const candidates = {};

    for (const [key, ent] of Object.entries(POLITICAL_ENTITIES)) {
        for (const alias of ent.aliases || []) {
            const normalized = String(alias).toLowerCase().trim();
            if (normalized.length < MIN_ALIAS_LEN) continue;
            if (!candidates[normalized]) candidates[normalized] = [];
            if (!candidates[normalized].includes(key)) candidates[normalized].push(key);
        }
    }

    // Higher-priority entities first, so ALIAS_INDEX's "primary" answer for an
    // ambiguous alias is the most salient claimant.
    for (const keys of Object.values(candidates)) {
        keys.sort((a, b) => (POLITICAL_ENTITIES[b]?.priority || 0) - (POLITICAL_ENTITIES[a]?.priority || 0));
    }

    return candidates;
};

const ALIAS_CANDIDATES = buildAliasCandidates();

/**
 * Backward-compatible primary alias index: `[{ alias, entityKey, candidates,
 * ambiguous }]`, sorted longest-alias-first so multi-word matches win over
 * shorter substrings.
 */
const buildAliasIndex = () => {
    const entries = [];

    for (const [alias, entityKeys] of Object.entries(ALIAS_CANDIDATES)) {
        const primaryEntity = entityKeys[0];
        if (!primaryEntity) continue;
        entries.push({
            alias,
            entityKey: primaryEntity,
            candidates: [...entityKeys],
            ambiguous: entityKeys.length > 1,
        });
    }

    entries.sort((a, b) => b.alias.length - a.alias.length);
    return entries;
};

const ALIAS_INDEX = buildAliasIndex();

const resolveAliasCandidates = (alias) => {
    const normalized = String(alias || '').toLowerCase().trim();
    if (!normalized) return [];
    return (ALIAS_CANDIDATES[normalized] || []).map((key) => ({
        entityKey: key,
        entity: POLITICAL_ENTITIES[key] || null,
    }));
};

/**
 * Short ASCII aliases need a word boundary, otherwise 'bjp' matches inside
 * 'bjpsupporter' and — worse — 'inc' matches inside 'incident', 'increase',
 * 'including', and 'aap' inside 'aapka'. Non-ASCII aliases (Devanagari) are
 * exempt: those scripts do not use ASCII word characters.
 */
const SHORT_ALIAS_MAX_LEN = 4;
const isShortAsciiAlias = (alias) => alias.length <= SHORT_ALIAS_MAX_LEN && /^[a-z0-9]+$/.test(alias);

/**
 * Phrases in which an alias is NOT the politician/party. They are blanked out
 * before the alias is looked for, so the alias can still match elsewhere in
 * the same text.
 *   inc   — the company suffix ("Apple Inc.")
 *   aap   — Hindi "aap" = "you" (aap ka, aap log …)
 *   modi  — other well-known Modis
 *   raman singh — namesakes are common; kept, but only as the full name
 */
const ALIAS_BLOCKED_CONTEXTS = {
    // "Apple Inc.", "Acme, Inc", "Foo Inc Ltd": the company suffix, not the party.
    inc: /\binc\.|, ?inc\b|\binc\.? ?(ltd|limited|corp|corporation)\b/g,
    // "Akali Dal (Amritsar)" / "(Waris Punjab De)" are separate parties, not SAD (Badal).
    'akali dal': /akali dal ?\(?(amritsar|waris punjab de)\)?|akali dal amritsar/g,
    'shiromani akali dal': /shiromani akali dal ?\((amritsar|waris punjab de)\)/g,
    aap: /\baap (ka|ki|ke|kaise|kaisa|log|logon|bhi|se|ko|hi|sab|sabhi|kya|jaise|jaisa|apne|par|toh|to|bolo|batao|dekho|suno|sahi)\b/g,
    modi: /\b(lalit|nirav|mehul|sushil|sameer|nilesh) modi\b/g,
    'मोदी': /(ललित|नीरव|मेहुल) मोदी/g,
};

/**
 * Aliases that are also everyday words and only mean the party when written
 * in capitals: "aap" is Hindi/Hinglish for "you" ("aap doobe rahiye"), while
 * the party is written "AAP". Checked against the ORIGINAL-case text.
 */
const CASE_SENSITIVE_ALIASES = {
    aap: /(^|[^A-Za-z0-9_])AAP([^A-Za-z0-9_]|$)/,
    // English "sad"; the party is written "SAD" (and never "SAD(A)" / "SAD (Amritsar)").
    sad: /(^|[^A-Za-z0-9_])SAD(?!\s?\((A|a|Amritsar)\))([^A-Za-z0-9_]|$)/,
};

const aliasOccursIn = (haystackLower, alias, rawText = null) => {
    if (!haystackLower.includes(alias)) return false;
    if (CASE_SENSITIVE_ALIASES[alias] && rawText != null) return CASE_SENSITIVE_ALIASES[alias].test(rawText);
    const blocker = ALIAS_BLOCKED_CONTEXTS[alias];
    if (blocker) {
        haystackLower = haystackLower.replace(blocker, ' ');
        if (!haystackLower.includes(alias)) return false;
    }
    if (/[^ -]/.test(alias)) {
        // Indic aliases must START a word, or a short name matches inside a
        // longer word. The END is left open on purpose — Punjabi and Hindi
        // attach postpositions to names (ਮਾਨ ਨੇ, ਮਾਨ ਸਰਕਾਰ ਦੀ, मान ने).
        const LETTER = /[\p{L}\p{M}\p{N}]/u;
        for (let i = haystackLower.indexOf(alias); i >= 0; i = haystackLower.indexOf(alias, i + 1)) {
            if (i === 0 || !LETTER.test(haystackLower[i - 1])) return true;
        }
        return false;
    }
    if (!isShortAsciiAlias(alias)) return true;
    return new RegExp(`(?:^|[^a-z0-9_])${alias}(?:[^a-z0-9_]|$)`, 'i').test(haystackLower);
};

/**
 * Find every roster alias occurring in `text`, longest first.
 *
 * Used as a candidate generator by entityResolver — notably to resolve the
 * LLM's own (already translated) actor/target text against the FULL roster.
 *
 * This function does NOT decide the final actor or stance.
 */
const findAliasMatches = (text) => {
    const source = String(text || '').toLowerCase();
    if (!source) return [];

    const matches = [];
    for (const [alias, entityKeys] of Object.entries(ALIAS_CANDIDATES)) {
        if (!aliasOccursIn(source, alias, String(text || ''))) continue;
        matches.push({
            alias,
            entityKeys: [...entityKeys],
            ambiguous: entityKeys.length > 1,
            length: alias.length,
        });
    }

    matches.sort((a, b) => b.length - a.length);
    return matches;
};

/* ─── target universe ───────────────────────────────────────────────── */

/**
 * The "target" is the FOCUS leadership the platform watches — the AAP
 * government the client (BJP) campaigns against: Chief Minister Bhagwant Mann,
 * and as the secondary target the head of the AAP Punjab unit (read from the
 * roster: the AAP leader whose role names the Punjab unit presidency), falling
 * back to the AAP national convener. Both are on the OPPOSITION side of the
 * matrix: the Mentions feed and relevance gate collect posts about them, and
 * the stance engine scores attacks on them as pro-client.
 *
 * Watching is not being the client: stance (pro_target / anti_target) is
 * always relative to the CLIENT (BJP), decided by alignment in stanceEngine.
 */
const PRIMARY_TARGET_KEY = 'bhagwant-mann';
const SECONDARY_TARGET_KEY = (() => {
    const isAapUnitHead = (l) => /^aap$/i.test(String(l.party || ''))
        && /(state|punjab)[^;]*president|president[^;]*(aap punjab|punjab unit|state unit)|state convener/i.test(String(l.role || ''))
        && !/working/i.test(String(l.role || ''));
    // The AAP Punjab president may also hold a cabinet post (he does in 2026).
    const head = [...PARTY_ORG_LEADERS, ...CABINET_MINISTERS].find((l) => isAapUnitHead(l) && l.id !== PRIMARY_TARGET_KEY);
    if (head) return head.id;
    return POLITICAL_ENTITIES['arvind-kejriwal'] ? 'arvind-kejriwal' : PRIMARY_TARGET_KEY;
})();

const TARGET_KEYS = new Set([
    PRIMARY_TARGET_KEY,
    SECONDARY_TARGET_KEY,
]);

const isAlly = (key) => POLITICAL_ENTITIES[key]?.alignment === 'ally';
const isOpposition = (key) => POLITICAL_ENTITIES[key]?.alignment === 'opposition';
const isNeutral = (key) => POLITICAL_ENTITIES[key]?.alignment === 'neutral';
const isPrimaryTarget = (key) => TARGET_KEYS.has(key);

const TARGET_ALIASES = [...TARGET_KEYS]
    .flatMap((key) => POLITICAL_ENTITIES[key]?.aliases || [])
    .map((alias) => alias.toLowerCase());

const isNational = (key) => POLITICAL_ENTITIES[key]?.scope === 'national';
const isState = (key) => POLITICAL_ENTITIES[key]?.scope === 'state';
const getEntity = (key) => (key ? POLITICAL_ENTITIES[key] || null : null);

/**
 * Legacy entity keys used by records and UI filters written before the roster
 * used entity ids. Map them forward instead of losing the row.
 */
const LEGACY_ENTITY_KEYS = {
    bsk: PRIMARY_TARGET_KEY,
    bsk_son: SECONDARY_TARGET_KEY,
    aap_punjab: 'aap', aam_aadmi_party: 'aap', // the monitored government's party machinery
    modi: 'narendra-modi',
    bjp_national: 'bjp', bjp_punjab: 'bjp',
    mann: PRIMARY_TARGET_KEY, bhagwant_mann: PRIMARY_TARGET_KEY, kejriwal: 'arvind-kejriwal',
    akali_dal: 'sad', congress: 'inc',
};

/** Map a possibly-legacy entity key onto its current key. */
const resolveEntityKey = (key) => {
    const k = String(key || '').trim();
    if (!k) return null;
    if (POLITICAL_ENTITIES[k]) return k;
    return LEGACY_ENTITY_KEYS[k] || null;
};

module.exports = {
    POLITICAL_ENTITIES,

    // Alias lookup
    ALIAS_INDEX,
    ALIAS_CANDIDATES,
    resolveAliasCandidates,
    findAliasMatches,
    aliasOccursIn,

    PRIORITY,

    PRIMARY_TARGET_KEY,
    SECONDARY_TARGET_KEY,
    TARGET_KEYS,
    TARGET_ALIASES,

    isAlly,
    isOpposition,
    isNeutral,
    isPrimaryTarget,

    isNational,
    isState,
    getEntity,

    LEGACY_ENTITY_KEYS,
    resolveEntityKey,

    /** Legacy name for the same test, kept so older imports keep working. */
    isBskTarget: isPrimaryTarget,
};
