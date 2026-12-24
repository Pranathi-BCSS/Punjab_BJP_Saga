/**
 * narrativeSpeakers — who is speaking, for the Narrative Brief: bjp | ally | opp | media | public.
 *
 * The app-wide voice test (politicalReportService.voiceOf) comes first. It has one
 * bucket for media and the Akali Dal, and leaves district leaders and most news pages
 * in "public", so this adds: the checked account list (data/speaker_accounts.json), name
 * tests, and the post's own explanation ("BJP worker shares …").
 */
const { voiceOf } = require('./politicalReportService');
const HANDLE_REGISTRY = require('../data/state_leader_handles.json');
const ACCOUNTS = require('../data/speaker_accounts.json');

const key = (s) => String(s || '').replace(/^@+/, '').trim().toLowerCase();
const KNOWN = new Map();
for (const e of HANDLE_REGISTRY.parties?.sad || []) if (e?.handle) KNOWN.set(key(e.handle), 'ally');
for (const side of ['bjp', 'ally', 'opp', 'media', 'public']) for (const a of ACCOUNTS[side] || []) KNOWN.set(key(a), side);

const RIVAL_PANTHIC = /amritsar|waris|varis|punar|ਵਾਰਿਸ|ਅੰਮ੍ਰਿਤਸਰ/i;
const ALLY = /\bakali|ਅਕਾਲੀ|अकाली|majithia|harsimrat|sukhbir|ssbadal|daljitcheema|(^|\W|_)sad(\W|_|$)/i;
const BJP = /bjp|bharatiya janata|ਭਾਜਪਾ|भाजपा|jakhar|ਜਾਖੜ|kewal ?singh ?dhillon|kewaldhillon|ravneet ?(singh ?)?bittu|satnam ?(singh ?)?sandhu|tarun ?chugh|manoranjan kalia|raghav.?chadha|vikram.?(jit)? ?(singh ?)?sahney|sandeep.?pathak|nayab ?(singh ?)?saini|amit ?shah|narendra ?modi|dinesh ?dhall/i;
const OPP = /\baap\b|^aap|aap$|aam ?aadmi|ਆਮ ਆਦਮੀ|आम आदमी|congress|ਕਾਂਗਰਸ|कांग्रेस|(^|_|\W)inc(_|\W|$)|iyc|nsui|seva ?dal|surjewala|pargat|bajwa|warring|channi|kejriwal|sisodia|bhagwant ?mann|harpal ?(singh ?)?cheema|khaira|waris|ਵਾਰਿਸ/i;
const MEDIA = /news|tribune|\bpti\b|\bani\b|ndtv|times|express|\btv|tv\b|jagran|kesari|\bajit\b|spokesman|theprint|khabar|ਖ਼?ਬਰ|ख़?बर|media|chronicle|\blive\b|samachar|yespunjab|journal|quint|\bwire\b|patrika|bhaskar|bulletin|today|statesman|\bpost\b|channel|radio|ਨਿਊਜ਼|न्यूज़/i;
const BY = {
    bjp: /^(an? |the )?(new |former |state |senior )?((BJP|bjp)(['’]s)?|union minister)( [\w'’.-]+){0,4} (leaders?|workers?|members?|spokesperson|office[- ]bearers?|aspirant|cell|wing|chief|president|morcha|mp|mla|publicity|publicises|page|in-charge|unit)\b|^BJP (publicises|publicity|Punjab)/i,
    opp: /^(an? |the )?(aap|congress|youth congress)(['’]s)?( [\w'’.-]+){0,3} (leaders?|workers?|members?|ministers?|spokesperson|mla|mp|speaker|page|account|unit|handle)\b/i,
    ally: /^(an? |the )?(akali|youth akali|sad)( dal)?(['’]s)?( [\w'’.-]+){0,3} (leaders?|workers?|members?|page|mla|mp)\b/i,
};

/** @param item { kind: 'post'|'news', handle, name, why, stance } */
const speakerOf = ({ kind, handle, name, why, stance }) => {
    if (kind === 'news') return 'media';
    const known = KNOWN.get(key(handle)) || KNOWN.get(key(name));
    if (known) return known;
    const both = `${handle || ''} ${name || ''}`;
    if (ALLY.test(both) && !RIVAL_PANTHIC.test(both)) return 'ally';
    const v = voiceOf({ posted_by: { handle, display_name: name } });
    if (v === 'owned') return 'bjp';
    // "BJP worker thanks …" says more than a shared surname (Bajwa, Cheema) does.
    // Not for criticism, where "BJP leaders …" is who the post is about.
    if (stance !== 'anti_target' && BY.bjp.test(String(why || ''))) return 'bjp';
    if (v === 'opposition') return 'opp';
    if (v === 'news') return 'media';
    if (BJP.test(both)) return 'bjp';
    if (OPP.test(both)) return 'opp';
    if (MEDIA.test(both)) return 'media';
    for (const side of ['opp', 'ally']) if (BY[side].test(String(why || ''))) return side;
    return 'public';
};

module.exports = { speakerOf };
