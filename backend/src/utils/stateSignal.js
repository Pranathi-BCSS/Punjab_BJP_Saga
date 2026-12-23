/**
 * stateSignal — is a post about THIS state at all?
 *
 * True when the text names the state, a district / town (districtLocator), an
 * assembly seat, or any in-state roster entity (leader, party, department,
 * institution). National figures alone (Modi, Rahul Gandhi) do not count.
 *
 * Used twice:
 *   • ingestion — a post fetched by a generic grievance keyword ("fertilizer
 *     shortage", "electricity bill") must be about this state to be kept;
 *   • stance — a post with no state context is `unrelated`, never supportive
 *     or opposing (a Ghana or Uttar Pradesh post is not about the client).
 */

const { STATE_NAME, STATE_NAME_NATIVE } = require('../config/deployment');
const { locateDistrict } = require('../services/districtLocator');
const { DEFAULT_VERTICAL } = require('../config/verticals');

// Common spellings / abbreviations of the state name in posts.
const EXTRA_SPELLINGS = {
    // Bare "pb" is too ambiguous; only political compounds count. Pakistani
    // Punjab is excluded below (PAKISTAN_RX) before this test is trusted.
    Punjab: ['panjab', 'punjab govt', 'punjab government', 'punjab police', 'punjab cm', 'punjab assembly', 'punjab vidhan sabha',
        'rangla punjab', 'ਪੰਜਾਬ', 'ਪੰਜਾਬ ਸਰਕਾਰ', 'पंजाब', 'पंजाब सरकार'],
}[STATE_NAME] || [];

// "Punjab" alone is also Pakistan's province: a post that is about a Pakistani
// place is not about this state just because it says "Punjab".
const { PAKISTAN_EXCLUSION_TERMS } = require('../config/stateLocations');
const PAKISTAN_RX = new RegExp(PAKISTAN_EXCLUSION_TERMS.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');

const STATE_WORD_RX = new RegExp(
    `(^|[^a-z0-9])#?(${[STATE_NAME.toLowerCase(), ...EXTRA_SPELLINGS].join('|')})([^a-z0-9]|$)`,
    'i',
);
// Devanagari spellings vary in the nukta (छत्तीसगढ़ / छत्तीसगढ), so compare without it.
const stripNukta = (s) => String(s || '').normalize('NFD').replace(/़/g, '');
const NATIVE_STEM = stripNukta(STATE_NAME_NATIVE || '');

let _seatLookup = null;
const namesSeat = (text) => {
    // Lazy: locationClassifierService pulls in the constituency master.
    if (!_seatLookup) _seatLookup = require('../services/locationClassifierService').heuristicLookup;
    return !!_seatLookup(text);
};

let _entities = null;
const isInStateEntity = (key) => {
    if (!_entities) _entities = require('../config/politicalEntities').POLITICAL_ENTITIES;
    const e = _entities[key];
    return !!e && e.scope !== 'national';
};

/* ── the second vertical (dormant in this deployment) ─────────────────
 *
 * The shared code can score a second client's posts under `vertical: 'mh'`
 * with that client's own matcher. Punjab Political Watch has one client, the
 * `mh` vertical is not configured (config/verticals.js) and its data files are
 * empty skeletons, so hasMhSignal is never reached.
 *
 * ⚠ THE TWO SETS MUST NEVER BE OR-ED TOGETHER. The vertical selects ONE
 * matcher; it never widens the other.
 */
const MH = require('../data/mh_leaders.json');
// The mh vertical is dormant in this deployment (empty skeleton data). An empty
// alternation "()" would match EVERY string, so an empty list becomes "(?!)".
const altOrNever = (parts) => (parts.length ? parts.join('|') : '(?!)');

const MH_WORD_RX = new RegExp(
    `(^|[^a-z0-9])#?(${altOrNever([...new Set(MH.state_aliases)])})([^a-z0-9]|$)`,
    'i',
);
const MH_NATIVE_STEM = stripNukta(MH.state_native || '');
const MH_DISTRICT_RX = new RegExp(
    `(^|[^a-z0-9])(${altOrNever(MH.districts.map((d) => d.toLowerCase().replace(/[^a-z0-9]+/g, '[^a-z0-9]+')))})([^a-z0-9]|$)`,
    'i',
);
const MH_LEADER_KEYS = new Set(MH.leaders.map((l) => l.key));
/** Every alias of every listed leader, Latin and Devanagari alike. */
const MH_NAME_RX = new RegExp(
    altOrNever(MH.leaders.flatMap((l) => l.aliases).map((a) => a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '[^\\p{L}\\p{N}]+'))),
    'iu',
);

/** Any entity from the second vertical's roster is in-state context for it. */
let _mhRoster = null;
const mhRosterHas = (text) => {
    if (!_mhRoster) _mhRoster = require('../config/mhPoliticalEntities');
    return _mhRoster.mhFindMentionedEntities(text).length > 0;
};

const hasMhSignal = (text, entities = []) => {
    const t = String(text || '');
    if ((entities || []).some((e) => e && MH_LEADER_KEYS.has(e.key))) return true;
    if (t && mhRosterHas(t)) return true;
    if (MH_WORD_RX.test(t)) return true;
    if (MH_NATIVE_STEM && stripNukta(t).includes(MH_NATIVE_STEM)) return true;
    if (MH_NAME_RX.test(t)) return true;
    return MH_DISTRICT_RX.test(t);
};

/**
 * @param {string} text        post text (plus anything else worth scanning)
 * @param {Array}  entities    roster entities already found in the text
 *                             ({ key }), e.g. ctx.mentioned_entities
 * @param {string} vertical    which client's rules to apply. Defaults to the
 *                             host client, so every existing call site keeps
 *                             its exact present behaviour.
 */
const hasStateSignal = (text, entities = [], vertical = DEFAULT_VERTICAL) => {
    const t = String(text || '');
    if (!t.trim() && !entities.length) return false;
    if (vertical === 'mh') return hasMhSignal(t, entities);
    if ((entities || []).some((e) => e && isInStateEntity(e.key))) return true;
    const pakistani = PAKISTAN_RX.test(t);
    if (!pakistani && STATE_WORD_RX.test(t)) return true;
    if (!pakistani && NATIVE_STEM && stripNukta(t).includes(NATIVE_STEM)) return true;
    if (locateDistrict(t)) return true;
    return namesSeat(t);
};

module.exports = { hasStateSignal, hasMhSignal };
