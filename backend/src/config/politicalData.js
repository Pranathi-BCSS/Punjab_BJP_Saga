/**
 * Political Data — single source of truth for the Punjab political universe.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Client: the Bharatiya Janata Party (BJP) in Punjab — state president Kewal
 * Singh Dhillon — and the BJP-led Union government. The BJP is in OPPOSITION
 * in Punjab, where the Aam Aadmi Party (AAP) of Chief Minister Bhagwant Mann
 * has governed alone since 16 March 2022 (2022: AAP 92 of 117).
 *
 *   OURS ("ours")   : BJP — the client. Its Punjab leaders, MLAs, MPs and
 *                     accounts are the client's own voice; BJP national leaders
 *                     (Narendra Modi, Amit Shah …) are also on our side.
 *   ALLY ("ally")   : the Shiromani Akali Dal (SAD), which re-joined the NDA and
 *                     announced an alliance with the BJP for the 2027 polls
 *                     (24 Nov 2026). A coalition partner is neither the client's
 *                     problem nor its credit (stanceEngine coalition rule).
 *   OPPOSITION      : AAP and the Mann government — the PRIMARY opposition the
 *                     platform monitors — plus the Congress, SAD (Amritsar), the
 *                     BSP, the Left and the Panthic independents.
 *
 * Side is decided per person from their party (sideForParty), NOT from which
 * roster list they sit in: data/state_leaders.json keeps its factual grouping
 * (`cabinet` = the Mann ministry, `national_ally` = AAP national leaders …),
 * and those AAP people land on the opposition side here.
 *
 * ⚠ ALIGNMENT IS STATE-SPECIFIC. The AAP-client build of this codebase had AAP
 *   as ours and the BJP as opposition. Never copy an alignment table between
 *   deployments.
 *
 * MLA SCOPE: the MLAs of AAP (the monitored government), the BJP and the SAD
 * are auto-derived from the roster (TRACKED_MLA_PARTIES). Other legislators
 * appear only when they are curated (Leader of Opposition, party chiefs …).
 *
 * The people live in data/state_leaders.json (researched; edit there).
 * Native-script (Gurmukhi / Devanagari) spellings are in each leader's
 * `native_aliases`, plus hand-curated extras in politicalEntities.js
 * `CURATED_ALIASES`.
 *
 * Used by:
 *   - config/politicalEntities.js   (derives the alias/alignment entity graph)
 *   - config/deployment.js          (prompt phrasing of the two camps)
 *   - services/politicalContextService.js (Stage 2 deterministic entity scan)
 *   - services/politicalSentimentService.js (Stage 3 prompt context)
 *   - services/stanceEngine.js      (Stage 4 ally/opposition decision matrix)
 */

const VOTER_PROFILES = require('../data/state_voter_profiles.json');
const LEADERS = require('../data/state_leaders.json');

const normalizeHandle = (h) => String(h || '').trim().replace(/^@/, '').toLowerCase();

/**
 * Verified X / Instagram / Facebook accounts (data/state_leader_handles.json,
 * with status and evidence per handle). Merged into every leader and party
 * below, so a leader is recognised both when a post tags them and when they
 * author it.
 */
const HANDLE_REGISTRY = require('../data/state_leader_handles.json');
const registryHandles = (entries) => (entries || []).map((e) => `@${e.handle}`);
const mergeHandles = (...lists) => {
    const seen = new Set();
    const out = [];
    for (const h of lists.flat()) {
        const k = normalizeHandle(h);
        if (k && !seen.has(k)) { seen.add(k); out.push(h.startsWith('@') ? h : `@${h}`); }
    }
    return out;
};

/** Assembly-constituency key: strips any "(SC)"/"(ST)" reservation suffix and
 *  punctuation, so "Dhuri" === "DHURI" and "Bhadaur (SC)" === "Bhadaur". */
const acKey = (s) => String(s || '')
    .toLowerCase()
    .replace(/\((?:sc|st)\)/g, '')
    .replace(/[^a-z0-9]/g, '');

const nameKey = (s) => String(s || '')
    .toLowerCase()
    .replace(/\b(?:dr|doctor|sri|smt|shri|capt|captain|adv|engr)\b\.?/g, '')
    .replace(/[^a-z0-9]/g, '');

/** Results data spells parties out in full; the roster uses short codes. */
const normalizeParty = (p) => {
    const v = String(p || '').trim();
    if (/^aam\s*aadmi/i.test(v) || /^aap$/i.test(v)) return 'AAP';
    if (/^shiromani\s*akali\s*dal\s*\(\s*amritsar\s*\)/i.test(v) || /^sad\s*\(\s*(a|amritsar)\s*\)$/i.test(v)) return 'SAD(A)';
    if (/waris\s*punjab\s*de/i.test(v) || /^(ad|sad)\s*\(\s*wpd\s*\)$/i.test(v)) return 'SAD(WPD)';
    if (/punar\s*surjit/i.test(v) || /^sad\s*\(\s*ps\s*\)$/i.test(v)) return 'SAD(PS)';
    if (/^shiromani\s*akali\s*dal/i.test(v) || /^akali\s*dal/i.test(v) || /^sad(\s*\(\s*badal\s*\))?$/i.test(v)) return 'SAD';
    if (/^bharatiya\s*janata/i.test(v) || /^bjp$/i.test(v)) return 'BJP';
    if (/^indian\s*national\s*congress/i.test(v) || /^congress$/i.test(v) || /^inc$/i.test(v)) return 'INC';
    if (/^communist\s*party\s*of\s*india\s*\(\s*marxist\s*\)/i.test(v) || /^(cpi\s*\(\s*m\s*\)|cpm|cpim)$/i.test(v)) return 'CPI(M)';
    if (/^communist\s*party\s*of\s*india$/i.test(v)) return 'CPI';
    if (/^bahujan\s*samaj/i.test(v)) return 'BSP';
    if (/^independent$/i.test(v)) return 'IND';
    return v.toUpperCase();
};

/** The client's own party, and its coalition partner (SAD re-joined the NDA, 24 Nov 2026). */
const OUR_PARTY_CODES = ['BJP'];
const ALLY_PARTY_CODES = ['SAD'];

/**
 * 'ours' (BJP) | 'ally' (SAD) | 'opposition' (AAP, INC and everyone else).
 * Independents have no party alignment of their own, so their side comes from
 * the roster's `alliance` field (BJP = ours, NDA/SAD = ally).
 */
const sideForParty = (party, alliance) => {
    const code = normalizeParty(party);
    if (OUR_PARTY_CODES.includes(code)) return 'ours';
    if (ALLY_PARTY_CODES.includes(code)) return 'ally';
    if (code === 'IND') {
        const a = String(alliance || '').trim();
        if (/^bjp/i.test(a)) return 'ours';
        if (/^(nda|sad)/i.test(a)) return 'ally';
        return 'opposition';
    }
    return 'opposition';
};

/** Current district of an AC, from the roster (23 districts). */
const DISTRICT_BY_AC = new Map(
    VOTER_PROFILES.map((row) => [acKey(row.constituency), row.district || '']),
);
const districtFor = (constituency, fallback = '') =>
    DISTRICT_BY_AC.get(acKey(constituency)) || fallback;

const tagLeaders = (leaders, party, side) =>
    leaders.map((l) => {
        const handles = mergeHandles(l.handles || [], registryHandles((HANDLE_REGISTRY.people || {})[l.id]),
            ...(l.registry_ids || []).map((rid) => registryHandles((HANDLE_REGISTRY.people || {})[rid])));
        const primary_handle = handles[0] || '';
        const p = l.party || party;
        return {
            ...l,
            district: l.house === 'parliament' ? (l.district || '')
                : (l.constituency ? districtFor(l.constituency, l.district || '') : (l.district || '')),
            party: p,
            side: l.side || side || sideForParty(p),
            handles,
            primary_handle,
            primary_handle_normalized: normalizeHandle(primary_handle),
            handles_normalized: handles.map(normalizeHandle).filter(Boolean),
        };
    });

// ─────────────────────────────────────────────────────────
// PARTIES
// ─────────────────────────────────────────────────────────

const OUR_PARTY = {
    id: 'bjp',
    name: 'BJP',
    full_name: 'Bharatiya Janata Party',
    aliases: ['BJP', 'BJP Punjab', 'Punjab BJP', 'Bharatiya Janata Party', 'Bharatiya Janta Party', 'Lotus party', 'ਭਾਜਪਾ', 'भाजपा'],
    alliance: 'NDA',
    role: 'opposition party in Punjab; leads the Union (NDA) government',
    in_power: false,
    state: 'Punjab',
    chief: 'Kewal Singh Dhillon',
    chief_role: 'President, BJP Punjab',
    state_president: 'Kewal Singh Dhillon',
    symbol: 'Lotus (Kamal)',
    handles: ['@BJP4Punjab'],
};

// ─────────────────────────────────────────────────────────
// CURATED PEOPLE — data/state_leaders.json
// Handles come from the verified registry (state_leader_handles.json).
// Empty is better than guessed — a wrong handle silently mis-attributes
// every post from it. The JSON keeps its factual grouping; the side of each
// person comes from their party.
// ─────────────────────────────────────────────────────────
const _CABINET_RAW = LEADERS.cabinet;                       // Mann ministry (AAP) — the monitored government
const _PRESIDING_OFFICERS_RAW = LEADERS.presiding_officers; // Speaker, Deputy Speaker (AAP)
const _PARTY_ORG_RAW = LEADERS.party_org;                   // AAP Punjab organisation, AAP MPs, senior AAP MLAs
const _OTHER_STATE_RAW = LEADERS.opposition;                // BJP (client), SAD (ally), Congress, SAD(A), others
const _NATIONAL_RAW = [...LEADERS.national_ally, ...LEADERS.national_opposition]; // AAP, BJP and INC national leaders
// MPs not already curated above. `house: 'parliament'` keeps an MP from
// shadowing an MLA whose AC shares the seat's name (Amritsar, Patiala, Bathinda…).
const _MPS_RAW = LEADERS.mps;

// ─────────────────────────────────────────────────────────
// AUTO-DERIVED MLA ROSTER — sitting MLAs not curated above.
// Source: data/state_voter_profiles.json. The monitored government's MLAs
// (AAP) and the client camp's MLAs (BJP, SAD) are tracked; vacant seats
// (mla null) are skipped. A curated entry (defections) always wins.
// ─────────────────────────────────────────────────────────
const TRACKED_MLA_PARTIES = new Set(['AAP', 'BJP', 'SAD']);

const ALL_CURATED_RAW = [
    ..._CABINET_RAW, ..._PRESIDING_OFFICERS_RAW, ..._PARTY_ORG_RAW, ..._OTHER_STATE_RAW,
];

const CURATED_AC_KEYS = new Set(ALL_CURATED_RAW.filter((l) => l.house !== 'parliament').map((l) => acKey(l.constituency)).filter(Boolean));
const CURATED_NAME_KEYS = new Set(
    ALL_CURATED_RAW
        .flatMap((l) => [l.name, l.shortName, ...(l.aliases || [])])
        .map(nameKey)
        .filter(Boolean),
);

const reversedName = (name) => {
    const parts = String(name || '').trim().split(/\s+/);
    if (parts.length !== 2) return null;
    return `${parts[1]} ${parts[0]}`;
};

const tidyName = (raw) => {
    const s = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!s || /[a-z]/.test(s)) return s;
    return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
};

const buildDerivedMlas = () => {
    const out = [];
    const seenNameKeys = new Set();

    for (const row of VOTER_PROFILES) {
        const mla = row && row.mla;
        if (!mla || !mla.name) continue;
        const party = normalizeParty(mla.party);
        if (!TRACKED_MLA_PARTIES.has(party)) continue;

        const ac = acKey(row.constituency);
        const nk = nameKey(mla.name);

        if (CURATED_AC_KEYS.has(ac) || CURATED_NAME_KEYS.has(nk)) continue;
        if (seenNameKeys.has(`${nk}|${party}`)) continue;
        seenNameKeys.add(`${nk}|${party}`);

        const cleanName = tidyName(String(mla.name).replace(/^(?:Dr\.?|Doctor|Adv\.?|Capt\.?)\s*/i, '').trim());
        const rev = reversedName(cleanName);

        out.push({
            id: `mla-${row.ac_number || 'x'}-${ac}`,
            name: cleanName,
            shortName: cleanName,
            aliases: rev ? [rev] : [],
            role: 'MLA',
            constituency: String(row.constituency || '').replace(/\s*\((?:SC|ST)\)\s*/i, '').trim(),
            district: row.district || '',
            ac_number: row.ac_number || null,
            party,
            side: sideForParty(party, mla.alliance),
            derived: true,
            handles: registryHandles((HANDLE_REGISTRY.people || {})[`ac:${ac}`]),
        });
    }

    return out;
};

const DERIVED_MLAS = buildDerivedMlas();

// ─────────────────────────────────────────────────────────
// TAGGED COLLECTIONS
// `side` per person comes from their party: BJP 'ours', SAD 'ally',
// AAP and everyone else 'opposition'.
// ─────────────────────────────────────────────────────────

const bySide = (list) => list.map((l) => ({ ...l, side: l.side || sideForParty(l.party) }));
const isOpp = (l) => l.side === 'opposition';
const notOpp = (l) => l.side !== 'opposition';

/** The Mann ministry, Speaker/Deputy Speaker and AAP organisation (all AAP: opposition side). */
const CABINET_MINISTERS = tagLeaders(bySide(_CABINET_RAW));
const PRESIDING_OFFICERS = tagLeaders(bySide(_PRESIDING_OFFICERS_RAW));
const PARTY_ORG_LEADERS = tagLeaders(bySide(_PARTY_ORG_RAW));

/** Curated state figures outside the government: BJP (ours), SAD (ally), INC and others (opposition). */
const OTHER_STATE_CURATED = tagLeaders(bySide(_OTHER_STATE_RAW));

const _NATIONAL = tagLeaders(bySide(_NATIONAL_RAW));
/** National leaders of the client camp (Modi, Shah, the BJP national president). */
const NATIONAL_ALLY_LEADERS = _NATIONAL.filter(notOpp);
/** National leaders of the opposition (AAP: Kejriwal, Sisodia …; INC: Rahul Gandhi, Kharge). */
const NATIONAL_OPPOSITION_LEADERS = _NATIONAL.filter(isOpp);

const ALLY_MLAS = tagLeaders(DERIVED_MLAS.filter(notOpp));
const OPPOSITION_MLAS = tagLeaders(DERIVED_MLAS.filter(isOpp));

const MPS = tagLeaders(bySide(_MPS_RAW));
const ALLY_MPS = MPS.filter(notOpp);
const OPPOSITION_MPS = MPS.filter(isOpp);

const byParty = (code) => (l) => normalizeParty(l.party) === code;

/** Every rostered person, once. */
const _EVERYONE = [
    ...CABINET_MINISTERS, ...PRESIDING_OFFICERS, ...PARTY_ORG_LEADERS, ...OTHER_STATE_CURATED,
    ..._NATIONAL, ...ALLY_MLAS, ...OPPOSITION_MLAS, ...MPS,
];

/** The client's own people — BJP only (state and national). */
const CLIENT_LEADERS = _EVERYONE.filter((l) => l.side === 'ours');
const AAP_LEADERS = _EVERYONE.filter(byParty('AAP'));
const INC_LEADERS = _EVERYONE.filter(byParty('INC'));
const SAD_LEADERS = _EVERYONE.filter(byParty('SAD'));
const BJP_LEADERS = _EVERYONE.filter(byParty('BJP'));

/** Everyone on our side of the matrix: the client (BJP) and its NDA partner (SAD). */
const OUR_LEADERS = _EVERYONE.filter(notOpp);

/** Coalition partner — the SAD (NDA, alliance for the 2027 polls announced 24 Nov 2026). */
const ALLY_PARTIES = [
    {
        id: 'sad',
        name: 'SAD',
        full_name: 'Shiromani Akali Dal',
        aliases: ['SAD', 'Shiromani Akali Dal', 'Akali Dal', 'SAD (Badal)', 'Akalis', 'Scales party', 'ਸ਼੍ਰੋਮਣੀ ਅਕਾਲੀ ਦਲ', 'ਅਕਾਲੀ ਦਲ', 'अकाली दल'],
        alliance: 'NDA', // rejoined NDA 24 Nov 2026
        handles: ['@Akali_Dal_'],
        leaders: SAD_LEADERS,
    },
];

const OPPOSITION_PARTIES = [
    {
        // The monitored government — the primary opposition for the client.
        id: 'aap',
        name: 'AAP',
        full_name: 'Aam Aadmi Party',
        aliases: ['AAP', 'Aam Aadmi Party', 'Aam Admi Party', 'AAP Punjab', 'Broom party', 'Jhadu party', 'ਆਮ ਆਦਮੀ ਪਾਰਟੀ', 'आम आदमी पार्टी'],
        alliance: 'None',
        role: 'ruling party of Punjab (governs alone) — primary opposition for the client',
        in_power: true,
        chief: 'Bhagwant Mann',
        symbol: 'Broom (Jhadu)',
        handles: ['@AAPPunjab'],
        leaders: AAP_LEADERS,
    },
    {
        id: 'inc',
        name: 'INC',
        full_name: 'Indian National Congress',
        aliases: ['INC', 'Congress', 'Punjab Congress', 'PPCC', 'Punjab Pradesh Congress Committee', 'Indian National Congress', 'Hand party', 'ਕਾਂਗਰਸ', 'कांग्रेस'],
        alliance: 'INDIA',
        handles: ['@INCPunjab'],
        leaders: INC_LEADERS,
    },
    {
        id: 'sad_a',
        name: 'SAD(A)',
        full_name: 'Shiromani Akali Dal (Amritsar)',
        aliases: ['SAD(A)', 'SAD (Amritsar)', 'Akali Dal (Amritsar)', 'Shiromani Akali Dal (Amritsar)'],
        alliance: 'None',
        handles: [],
        leaders: _EVERYONE.filter(byParty('SAD(A)')),
    },
    {
        id: 'bsp',
        name: 'BSP',
        full_name: 'Bahujan Samaj Party',
        aliases: ['BSP', 'Bahujan Samaj Party', 'ਬਸਪਾ'],
        alliance: 'None',
        handles: [],
        leaders: _EVERYONE.filter(byParty('BSP')),
    },
    {
        id: 'cpi',
        name: 'CPI',
        full_name: 'Communist Party of India',
        aliases: ['CPI', 'Communist Party of India'],
        alliance: 'INDIA',
        handles: [],
        leaders: [],
    },
    {
        id: 'cpm',
        name: 'CPI(M)',
        full_name: 'Communist Party of India (Marxist)',
        aliases: ['CPI(M)', 'CPM', 'CPIM', 'Communist Party of India (Marxist)'],
        alliance: 'INDIA',
        handles: [],
        leaders: [],
    },
];

/** Opposition people without a party entity (e.g. SAD (Waris Punjab De), SAD (Punar Surjit), independents) still need a camp. */
const KNOWN_OPP_CODES = new Set(OPPOSITION_PARTIES.map((p) => p.name));
const OTHER_OPPOSITION_LEADERS = _EVERYONE.filter((l) => isOpp(l) && !KNOWN_OPP_CODES.has(normalizeParty(l.party)));

const OPPOSITION_LEADERS = [
    ...OPPOSITION_PARTIES.flatMap((p) => p.leaders),
    ...OTHER_OPPOSITION_LEADERS,
];

const ALL_LEADERS = [...OUR_LEADERS, ...OPPOSITION_LEADERS];

// Party accounts from the verified registry (parties without an entry keep theirs).
for (const party of [OUR_PARTY, ...ALLY_PARTIES, ...OPPOSITION_PARTIES]) {
    party.handles = mergeHandles(party.handles || [], registryHandles((HANDLE_REGISTRY.parties || {})[party.id]));
}

module.exports = {
    // Meta
    OUR_PARTY,
    ALLY_PARTIES,
    OPPOSITION_PARTIES,
    // Tagged collections
    CABINET_MINISTERS,
    PRESIDING_OFFICERS,
    PARTY_ORG_LEADERS,
    OTHER_STATE_CURATED,
    NATIONAL_ALLY_LEADERS,
    NATIONAL_OPPOSITION_LEADERS,
    ALLY_MLAS,
    OPPOSITION_MLAS,
    ALLY_MPS,
    OPPOSITION_MPS,
    CLIENT_LEADERS,
    AAP_LEADERS,
    INC_LEADERS,
    SAD_LEADERS,
    BJP_LEADERS,
    OUR_LEADERS,
    OPPOSITION_LEADERS,
    ALL_LEADERS,
    // Helpers
    normalizeHandle,
    normalizeParty,
    sideForParty,
    acKey,
    nameKey,
    TRACKED_MLA_PARTIES,
};
