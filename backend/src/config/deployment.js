/**
 * Deployment profile — the state-specific facts every LLM prompt and log line
 * needs, in one place. Who is in which camp lives in politicalData.js; this file
 * only phrases it. Re-deploying for another state means editing politicalData.js,
 * the location/data files, and the constants at the top of this file.
 *
 * The client is the Bharatiya Janata Party (BJP) in Punjab — state president
 * Kewal Singh Dhillon — with the Shiromani Akali Dal as its NDA partner. The
 * BJP is in OPPOSITION in Punjab: the state is governed by Chief Minister
 * Bhagwant Mann of the Aam Aadmi Party (AAP), which governs alone. The platform
 * monitors that government — its failures, controversies and public mood — for
 * the client. CLIENT_LEADER is the client's state leader; CHIEF_MINISTER is the
 * (opposition) head of the monitored government.
 */

const { OUR_PARTY, ALLY_PARTIES, OPPOSITION_PARTIES, CABINET_MINISTERS, CLIENT_LEADERS } = require('./politicalData');

const APP_NAME = 'Punjab Political Watch';
const STATE_NAME = 'Punjab';
const COUNTRY = 'India';
/** The state's name in Gurmukhi script, as local posts write it. */
const STATE_NAME_NATIVE = 'ਪੰਜਾਬ';

/** How posts in this state are written — fed to prompts that read raw text. */
const LANGUAGES_DESCRIPTION =
    'Punjabi in Gurmukhi script (U+0A00–0A7F), very often romanised Punjabi ' +
    '(e.g. "sarkar", "Mann sahib", "CM saab", "kisan", "nasha", "pind", "veer ji", "ki haal"), ' +
    'Hindi in Devanagari (Dainik Bhaskar, Jagran, Punjab Kesari and national figures), ' +
    'English from officials and national media, and occasionally Shahmukhi/Urdu from Pakistani Punjab ' +
    '(which is NOT this state — Lahore, Faisalabad and other Pakistani places are out of scope)';

/** Head of the monitored (AAP) state government — opposition to the client. */
const CHIEF_MINISTER = CABINET_MINISTERS.find((l) => /chief minister/i.test(l.role || '') && !/deputy/i.test(l.role || ''));

/** The client's state leader: the BJP Punjab president. */
const CLIENT_LEADER = CLIENT_LEADERS.find((l) => l.id === 'kewal-singh-dhillon')
    || CLIENT_LEADERS.find((l) => /president,\s*bjp punjab/i.test(l.role || ''))
    || null;

const CLIENT_DESCRIPTION =
    `the ${OUR_PARTY.full_name} (${OUR_PARTY.name}) in ${STATE_NAME}` +
    (CLIENT_LEADER ? ` (state president ${CLIENT_LEADER.name})` : '') +
    (ALLY_PARTIES.length ? `, with its NDA partner the ${ALLY_PARTIES.map((p) => p.full_name).join(' and ')},` : '') +
    ` which is in opposition in ${STATE_NAME} to the ${OPPOSITION_PARTIES[0].full_name} (${OPPOSITION_PARTIES[0].name}) government` +
    (CHIEF_MINISTER ? ` of Chief Minister ${CHIEF_MINISTER.name}` : '');

const partyLabel = (p) => {
    const aka = (p.aliases || []).filter((a) => a !== p.name && a !== p.full_name).slice(0, 2).join('/');
    return `${p.name}${aka ? ` (${aka})` : ''}`;
};

const namedLeaders = (leaders, n) => (leaders || [])
    .filter((l) => !l.derived)
    .map((l) => l.shortName || l.name)
    .slice(0, n);

/** "BJP (BJP Punjab/Punjab BJP), SAD (...) [coalition partner]" — the client camp in one line. */
const OUR_CAMP_SUMMARY = [
    `${partyLabel(OUR_PARTY)} [the client; in opposition in ${STATE_NAME}, leads the Union government]`,
    ...ALLY_PARTIES.map((p) => `${partyLabel(p)} [coalition partner]`),
].join(', ');

/** Leaders of the client camp most often named in posts — the state president first. */
const OUR_CAMP_LEADERS = [...new Set([
    ...(CLIENT_LEADER ? [CLIENT_LEADER.shortName || CLIENT_LEADER.name] : []),
    ...namedLeaders(CLIENT_LEADERS.filter((l) => l.scope !== 'national' && l.id !== (CLIENT_LEADER && CLIENT_LEADER.id)), 4),
    ...namedLeaders(CLIENT_LEADERS.filter((l) => ['narendra-modi', 'amit-shah'].includes(l.id)), 2),
])];

/** "AAP (...) [governs the state] — Bhagwant Mann, ...; INC (...) — ..." */
const OPPOSITION_SUMMARY = OPPOSITION_PARTIES
    .map((p) => {
        const leaders = namedLeaders(p.leaders, 3).join(', ');
        return `${partyLabel(p)}${p.in_power ? ' [governs the state]' : ''}${leaders ? ` — ${leaders}` : ''}`;
    })
    .join('; ');

module.exports = {
    APP_NAME,
    STATE_NAME,
    STATE_NAME_NATIVE,
    COUNTRY,
    LANGUAGES_DESCRIPTION,
    CHIEF_MINISTER,
    CLIENT_LEADER,
    CLIENT_DESCRIPTION,
    OUR_CAMP_SUMMARY,
    OUR_CAMP_LEADERS,
    OPPOSITION_SUMMARY,
};
