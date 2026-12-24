#!/usr/bin/env node
/**
 * Deterministic regression suite for the Stage 4 stance engine.
 *
 * No LLM, no DB, no network — runs in milliseconds and exits non-zero on any
 * failure, so "did I break the cases that already worked?" is a one-second
 * question instead of a judgement call.
 *
 *   node scripts/test_stance_engine.js
 *
 * RUN THIS after ANY change to:
 *   src/services/stanceEngine.js
 *   src/services/entityResolver.js
 *   src/config/politicalData.js
 *   src/config/politicalEntities.js
 *
 * Sections:
 *   A — regression: single-side actor logic (pins pre-existing behaviour)
 *   B — attack_target field shape (incl. the praise-of-ally asymmetry)
 *   C — multi-entity posts resolved via sentiment_target
 *   D — author-is-target correction, with safety cases
 *   E — cross-camp prior, with safety cases
 *   F — Punjab roster wiring: alignment inferred from the roster, not passed in
 *   G — client rule: AAP governs alone, so every ally-side entity is the client's
 */

const { compute } = require('../src/services/stanceEngine');
const { POLITICAL_ENTITIES, PRIMARY_TARGET_KEY } = require('../src/config/politicalEntities');

/* ─── helpers ───────────────────────────────────────────────────────── */

const ally = (n = 'Bhagwant Mann') => ({ text: n, canonical: n, affiliation: 'ally', confidence: 0.9 });
const opp = (n = 'Partap Singh Bajwa') => ({ text: n, canonical: n, affiliation: 'opposition', confidence: 0.9 });
const neut = (n = 'Punjab Police') => ({ text: n, canonical: n, affiliation: 'neutral', confidence: 0.9 });

const E = (canonical, alignment) => ({ canonical, alignment });
const ctxWith = (ents = [], mode = 'about_target') => ({ mode, mentioned_entities: ents });
const ctxAuthor = (align, ents = [], mode = 'about_target') => ({
    mode,
    mentioned_entities: ents,
    author_alignment: align,
});

let pass = 0;
let fail = 0;

const t = (name, got, expStance, expBen) => {
    const ok = got.stance === expStance && got.beneficiary === expBen;
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  ${name}`);
    if (!ok) {
        console.log(`        got ${got.stance}/${got.beneficiary}  exp ${expStance}/${expBen}  [${got.rationale}]`);
    }
};

const tField = (name, actual, expected) => {
    const ok = actual === expected;
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  ${name}${ok ? '' : `  (got "${actual}", exp "${expected}")`}`);
};

/* ═══ A. REGRESSION — actor-only logic, no sentiment_target ═══════════ */
console.log('\n=== A. REGRESSION: no sentiment_target → actor-only truth table ===');

t('ally attacked → anti_target',
    compute({ resolvedActors: [ally()], generic_sentiment: 'negative', ctx: ctxWith() }),
    'anti_target', 'opposition');

t('ally praised → pro_target',
    compute({ resolvedActors: [ally()], generic_sentiment: 'positive', ctx: ctxWith() }),
    'pro_target', 'ours');

t('ally, neutral tone → neutral',
    compute({ resolvedActors: [ally()], generic_sentiment: 'neutral', ctx: ctxWith() }),
    'neutral', 'none');

t('opposition attacked → pro_target_indirect',
    compute({ resolvedActors: [opp()], generic_sentiment: 'negative', ctx: ctxWith() }),
    'pro_target_indirect', 'ours');

t('opposition praised → anti_target_indirect',
    compute({ resolvedActors: [opp()], generic_sentiment: 'positive', ctx: ctxWith() }),
    'anti_target_indirect', 'opposition');

t('opposition, neutral tone → neutral',
    compute({ resolvedActors: [opp()], generic_sentiment: 'neutral', ctx: ctxWith() }),
    'neutral', 'none');

t('actor order honoured when no target (ally first)',
    compute({ resolvedActors: [ally(), opp()], generic_sentiment: 'negative', ctx: ctxWith() }),
    'anti_target', 'opposition');

t('ctx fallback: neutral actors, ally in mentioned_entities',
    compute({
        resolvedActors: [neut()],
        generic_sentiment: 'negative',
        ctx: ctxWith([E('Bhagwant Mann', 'ally')]),
    }),
    'anti_target', 'opposition');

t('ctx fallback: neutral actors, opposition in mentioned_entities',
    compute({
        resolvedActors: [neut()],
        generic_sentiment: 'negative',
        ctx: ctxWith([E('Partap Singh Bajwa', 'opposition')]),
    }),
    'pro_target_indirect', 'ours');

// Client rule: AAP governs Punjab alone, so an unnamed complaint lands on the
// state government — the client's own government.
t('civic grievance, nobody named, negative → pro_target_indirect (the AAP government — the opposition — is implicated)',
    compute({ resolvedActors: [], candidateSubjects: [{ text: 'farmers' }], generic_sentiment: 'negative', ctx: ctxWith([], 'civic_grievance') }),
    'pro_target_indirect', 'ours');

t('civic improvement, nobody named, positive → anti_target_indirect (credits the AAP government)',
    compute({ resolvedActors: [], candidateSubjects: [{ text: 'farmers' }], generic_sentiment: 'positive', ctx: ctxWith([], 'civic_grievance') }),
    'anti_target_indirect', 'opposition');

t('NO TONE MIRRORING: general_politics, nothing resolvable, negative → neutral',
    compute({ resolvedActors: [neut()], generic_sentiment: 'negative', ctx: ctxWith([], 'general_politics') }),
    'neutral', 'none');

t('NO TONE MIRRORING: general_politics, nothing resolvable, positive → neutral',
    compute({ resolvedActors: [neut()], generic_sentiment: 'positive', ctx: ctxWith([], 'general_politics') }),
    'neutral', 'none');

t('mode=irrelevant, nothing resolves to a side → unrelated',
    compute({ resolvedActors: [neut()], generic_sentiment: 'negative', ctx: ctxWith([], 'irrelevant') }),
    'unrelated', 'none');

// Stage 2 had no alias for the name (e.g. a Devanagari spelling), but the
// resolver matched it on the translation: the resolved side wins.
t('mode=irrelevant but resolver found an ally → scored, not discarded',
    compute({ resolvedActors: [ally()], generic_sentiment: 'negative', ctx: ctxWith([], 'irrelevant') }),
    'anti_target', 'opposition');

// Raw-sentiment fallback: the model gave no clear tone toward the target.
t('ally named, target tone neutral, raw positive → pro_target',
    compute({ resolvedActors: [ally()], generic_sentiment: 'neutral', raw_sentiment: 'positive', ctx: ctxWith() }),
    'pro_target', 'ours');

t('civic grievance about a state department (PSPCL power cuts), target tone neutral, raw negative → pro_target_indirect (AAP government is the opposition)',
    compute({ resolvedActors: [], candidateSubjects: ['residents'], generic_sentiment: 'neutral', raw_sentiment: 'negative',
        ctx: { ...ctxWith([], 'civic_grievance'), client_department: { minister: 'Government of Punjab', department: 'Power (PSPCL)' } } }),
    'pro_target_indirect', 'ours');

// A clear target tone always wins over the raw mood (mixed posts).
t('explicit negative target tone beats positive raw mood',
    compute({ resolvedActors: [ally()], generic_sentiment: 'negative', raw_sentiment: 'positive', ctx: ctxWith() }),
    'anti_target', 'opposition');

t('civic grievance naming nobody, negative → pro_target_indirect ("no water in Sangrur for 4 days" — the AAP government failed)',
    compute({ resolvedActors: [], candidateSubjects: [], generic_sentiment: 'negative', ctx: ctxWith([], 'civic_grievance') }),
    'pro_target_indirect', 'ours');

tField('…and the attack lands on the state government',
    compute({ resolvedActors: [], candidateSubjects: [], generic_sentiment: 'negative', ctx: ctxWith([], 'civic_grievance') }).attack_target,
    POLITICAL_ENTITIES.state_government.canonical);

t('paddy-lifting complaint naming nobody → pro_target_indirect, attack on the state government (Food & Civil Supplies)',
    compute({ resolvedActors: [], candidateSubjects: [], generic_sentiment: 'negative',
        ctx: { ...ctxWith([], 'civic_grievance'), client_department: { minister: 'Government of Punjab', department: 'Food, Civil Supplies & Consumer Affairs' } } }),
    'pro_target_indirect', 'ours');

t('civic improvement naming nobody, positive → anti_target_indirect (credit to the AAP government)',
    compute({ resolvedActors: [], candidateSubjects: [], generic_sentiment: 'positive', ctx: ctxWith([], 'civic_grievance') }),
    'anti_target_indirect', 'opposition');

t('completely empty input → unrelated',
    compute({ resolvedActors: [], candidateSubjects: [], generic_sentiment: 'negative', ctx: ctxWith() }),
    'unrelated', 'none');

/* ═══ B. attack_target field shape ═══════════════════════════════════ */
console.log('\n=== B. attack_target field preserved exactly ===');

tField('praise-of-ally leaves attack_target EMPTY (deliberate asymmetry)',
    compute({ resolvedActors: [ally()], generic_sentiment: 'positive', ctx: ctxWith() }).attack_target,
    '');

tField('attack-on-ally names the ally',
    compute({ resolvedActors: [ally()], generic_sentiment: 'negative', ctx: ctxWith() }).attack_target,
    'Bhagwant Mann');

tField('attack-on-opposition names the opposition',
    compute({ resolvedActors: [opp()], generic_sentiment: 'negative', ctx: ctxWith() }).attack_target,
    'Partap Singh Bajwa');

tField('praise-of-opposition leaves attack_target EMPTY (praise is not an attack)',
    compute({ resolvedActors: [opp()], generic_sentiment: 'positive', ctx: ctxWith() }).attack_target,
    '');

/* ═══ C. multi-entity posts — sentiment_target breaks the tie ════════ */
console.log('\n=== C. NEW: multi-entity posts resolved via sentiment_target ===');

t('THE FAILING SHAPE: opposition speaker, our government is the target, negative → anti_target',
    compute({
        resolvedActors: [opp('Shiromani Akali Dal'), ally('Bhagwant Mann'), neut()],
        resolvedTarget: ally('Bhagwant Mann'),
        generic_sentiment: 'negative',
        ctx: ctxWith([E('Shiromani Akali Dal', 'opposition'), E('Bhagwant Mann', 'ally')]),
    }),
    'anti_target', 'opposition');

t('opposition figure praising our CM (both named) → pro_target',
    compute({
        resolvedActors: [opp(), ally()],
        resolvedTarget: ally(),
        generic_sentiment: 'positive',
        ctx: ctxWith([E('Partap Singh Bajwa', 'opposition'), E('Bhagwant Mann', 'ally')]),
    }),
    'pro_target', 'ours');

t('MUST NOT REGRESS: attack on opposition with a passing ally mention → pro_target_indirect',
    compute({
        resolvedActors: [ally(), opp()],
        resolvedTarget: opp(),
        generic_sentiment: 'negative',
        ctx: ctxWith([E('Bhagwant Mann', 'ally'), E('Partap Singh Bajwa', 'opposition')]),
    }),
    'pro_target_indirect', 'ours');

t('neutral-aligned target falls back to actor logic',
    compute({
        resolvedActors: [opp()],
        resolvedTarget: neut(),
        generic_sentiment: 'negative',
        ctx: ctxWith(),
    }),
    'pro_target_indirect', 'ours');

t('unresolvable target (affiliation null) falls back to actor logic',
    compute({
        resolvedActors: [ally()],
        resolvedTarget: { text: 'farmers', canonical: null, affiliation: null },
        generic_sentiment: 'negative',
        ctx: ctxWith(),
    }),
    'anti_target', 'opposition');

t('target resolves with NO actors at all → still scored',
    compute({
        resolvedActors: [],
        resolvedTarget: ally(),
        generic_sentiment: 'negative',
        ctx: ctxWith(),
    }),
    'anti_target', 'opposition');

t('target=opposition, neutral tone → neutral',
    compute({
        resolvedActors: [ally(), opp()],
        resolvedTarget: opp(),
        generic_sentiment: 'neutral',
        ctx: ctxWith(),
    }),
    'neutral', 'none');

/* ═══ D. author-is-target correction ═════════════════════════════════ */
console.log('\n=== D. author-is-target correction (speaker mistaken for target) ===');

t('opposition author, target mis-extracted as itself, ally present → re-pointed to anti_target',
    compute({
        resolvedActors: [opp()],
        resolvedTarget: opp(),
        generic_sentiment: 'negative',
        ctx: ctxAuthor('opposition', [E('Partap Singh Bajwa', 'opposition'), E('Bhagwant Mann', 'ally')]),
    }),
    'anti_target', 'opposition');

t('ally author, target mis-extracted as itself, opposition present → re-pointed to pro_target_indirect',
    compute({
        resolvedActors: [ally()],
        resolvedTarget: ally(),
        generic_sentiment: 'negative',
        ctx: ctxAuthor('ally', [E('Bhagwant Mann', 'ally'), E('Partap Singh Bajwa', 'opposition')]),
    }),
    'pro_target_indirect', 'ours');

t('SAFETY: opposition author attacking another opposition party, NO ally present → untouched',
    compute({
        resolvedActors: [opp()],
        resolvedTarget: opp(),
        generic_sentiment: 'negative',
        ctx: ctxAuthor('opposition', [E('Partap Singh Bajwa', 'opposition')]),
    }),
    'pro_target_indirect', 'ours');

t('own party as target, negative, no other camp named → neutral (speaker attacks an unplaced party, e.g. the EC)',
    compute({
        resolvedActors: [{ text: 'SAD', key: 'sad', canonical: 'Shiromani Akali Dal', affiliation: 'opposition', confidence: 0.9 }],
        resolvedTarget: { text: 'SAD', key: 'sad', canonical: 'Shiromani Akali Dal', affiliation: 'opposition', confidence: 0.9 },
        generic_sentiment: 'negative',
        ctx: { ...ctxAuthor('opposition', [E('Shiromani Akali Dal', 'opposition')]), author_party: 'sad' },
    }),
    'neutral', 'none');

t('own party as the only actor (target unplaced), negative → neutral',
    compute({
        resolvedActors: [{ text: 'SAD', key: 'sad', canonical: 'Shiromani Akali Dal', affiliation: 'opposition', confidence: 0.9 }],
        resolvedTarget: { text: 'Chief Election Commissioner', key: null, canonical: null, affiliation: null, confidence: 0.25 },
        generic_sentiment: 'negative',
        ctx: { ...ctxAuthor('opposition', [E('Shiromani Akali Dal', 'opposition')]), author_party: 'sad' },
    }),
    'neutral', 'none');

t('citizen attacking SAD (no author party) is still pro client',
    compute({
        resolvedActors: [{ text: 'SAD', key: 'sad', canonical: 'Shiromani Akali Dal', affiliation: 'opposition', confidence: 0.9 }],
        generic_sentiment: 'negative',
        ctx: ctxAuthor(null, [E('Shiromani Akali Dal', 'opposition')]),
    }),
    'pro_target_indirect', 'ours');

t('SAFETY: target already correct (cross-camp) → correction does not fire',
    compute({
        resolvedActors: [opp(), ally()],
        resolvedTarget: ally(),
        generic_sentiment: 'negative',
        ctx: ctxAuthor('opposition', [E('Partap Singh Bajwa', 'opposition'), E('Bhagwant Mann', 'ally')]),
    }),
    'anti_target', 'opposition');

t('SAFETY: positive tone is never re-pointed',
    compute({
        resolvedActors: [opp()],
        resolvedTarget: opp(),
        generic_sentiment: 'positive',
        ctx: ctxAuthor('opposition', [E('Partap Singh Bajwa', 'opposition'), E('Bhagwant Mann', 'ally')]),
    }),
    // cross-camp prior does NOT apply (author and target are the same camp),
    // so this stays a plain praise-of-opposition.
    'anti_target_indirect', 'opposition');

t('SAFETY: unknown author (null alignment) → correction never fires',
    compute({
        resolvedActors: [opp()],
        resolvedTarget: opp(),
        generic_sentiment: 'negative',
        ctx: ctxAuthor(null, [E('Partap Singh Bajwa', 'opposition'), E('Bhagwant Mann', 'ally')]),
    }),
    'pro_target_indirect', 'ours');

/* ═══ E. cross-camp prior ════════════════════════════════════════════ */
console.log('\n=== E. cross-camp prior (an opponent addressing our side is not endorsing it) ===');

t('opposition author + ally target + mislabelled positive → downgraded to neutral + review',
    compute({
        resolvedActors: [opp(), ally()],
        resolvedTarget: ally(),
        generic_sentiment: 'positive',
        ctx: ctxAuthor('opposition', [E('Partap Singh Bajwa', 'opposition'), E('Bhagwant Mann', 'ally')]),
    }),
    'neutral', 'none');

t('ally author + opposition target + positive → downgraded to neutral (symmetric)',
    compute({
        resolvedActors: [ally(), opp()],
        resolvedTarget: opp(),
        generic_sentiment: 'positive',
        ctx: ctxAuthor('ally', [E('Bhagwant Mann', 'ally'), E('Partap Singh Bajwa', 'opposition')]),
    }),
    'neutral', 'none');

t('SAFETY: ally author praising ally → genuine praise NOT downgraded',
    compute({
        resolvedActors: [ally()],
        resolvedTarget: ally(),
        generic_sentiment: 'positive',
        ctx: ctxAuthor('ally', [E('Bhagwant Mann', 'ally')]),
    }),
    'pro_target', 'ours');

t('SAFETY: opposition author praising own side → NOT downgraded',
    compute({
        resolvedActors: [opp()],
        resolvedTarget: opp(),
        generic_sentiment: 'positive',
        ctx: ctxAuthor('opposition', [E('Partap Singh Bajwa', 'opposition')]),
    }),
    'anti_target_indirect', 'opposition');

t('SAFETY: unknown author + positive about ally → stays pro_target',
    compute({
        resolvedActors: [ally()],
        resolvedTarget: ally(),
        generic_sentiment: 'positive',
        ctx: ctxAuthor(null, [E('Bhagwant Mann', 'ally')]),
    }),
    'pro_target', 'ours');

t('SAFETY: cross-camp prior does not fire on negative tone (author correction owns that)',
    compute({
        resolvedActors: [opp(), ally()],
        resolvedTarget: ally(),
        generic_sentiment: 'negative',
        ctx: ctxAuthor('opposition', [E('Partap Singh Bajwa', 'opposition'), E('Bhagwant Mann', 'ally')]),
    }),
    'anti_target', 'opposition');

/* ═══ F. Punjab roster wiring ════════════════════════════════════════ */
console.log('\n=== F. Punjab roster wiring: alignment inferred from the roster ===');

{
    const { ALLY_PARTIES, OUR_PARTY } = require('../src/config/politicalData');
    const PE = require('../src/config/politicalEntities');
    const bm = POLITICAL_ENTITIES[PRIMARY_TARGET_KEY];
    const al = (k) => POLITICAL_ENTITIES[k] && POLITICAL_ENTITIES[k].alignment;
    tField('primary target resolves to Bhagwant Mann', bm && bm.canonical, 'Bhagwant Mann');
    tField('primary (focus) target is OPPOSITION-aligned — the monitored AAP CM', bm && bm.alignment, 'opposition');
    tField('client party is BJP', OUR_PARTY.id, 'bjp');
    tField('client is not in power in Punjab', OUR_PARTY.in_power, false);
    tField('BJP is ALLY (client party)', al('bjp'), 'ally');
    tField('coalition partner is the SAD (NDA, 24 Nov 2026)', ALLY_PARTIES.map((p) => p.id).sort().join(','), 'sad');
    tField('Shiromani Akali Dal is ALLY (NDA partner)', al('sad'), 'ally');
    tField('AAP is OPPOSITION (governs Punjab)', al('aap'), 'opposition');
    tField('Congress is OPPOSITION', al('inc'), 'opposition');
    tField('SAD (Amritsar) is OPPOSITION', al('sad_a'), 'opposition');
    tField('state government is OPPOSITION (AAP runs it)', al('state_government'), 'opposition');
    tField('Union government is ALLY (BJP-led Centre)', al('union_government'), 'ally');
    tField('Arvind Kejriwal (AAP national convener) is OPPOSITION', al('arvind-kejriwal'), 'opposition');
    tField('Finance Minister Harpal Singh Cheema is OPPOSITION', al('harpal-singh-cheema'), 'opposition');
    tField('LoP Partap Singh Bajwa is OPPOSITION', al('partap-singh-bajwa'), 'opposition');
    tField('Sukhbir Singh Badal is ALLY (SAD)', al('sukhbir-singh-badal'), 'ally');
    tField('BJP Punjab president Kewal Singh Dhillon is ALLY', al('kewal-singh-dhillon'), 'ally');
    tField('AAP→BJP defector Raghav Chadha is ALLY', al('raghav-chadha'), 'ally');
    tField('secondary target is an AAP leader', POLITICAL_ENTITIES[PE.SECONDARY_TARGET_KEY]
        && POLITICAL_ENTITIES[PE.SECONDARY_TARGET_KEY].party, 'aap');
    tField('secondary target is OPPOSITION', al(PE.SECONDARY_TARGET_KEY), 'opposition');
    tField('PM Modi is ALLY', al('narendra-modi'), 'ally');
    tField('Rahul Gandhi is OPPOSITION', al('rahul-gandhi'), 'opposition');
    tField('Aam Aadmi Clinic scheme is OPPOSITION (AAP government scheme)', al('scheme-aam-aadmi-clinic'), 'opposition');
    tField('Yudh Nashian Virudh drive is OPPOSITION (AAP government drive)', al('scheme-yudh-nashian-virudh'), 'opposition');
    tField('Governor is NEUTRAL', al('punjab_governor'), 'neutral');
    tField('SGPC is NEUTRAL', al('sgpc'), 'neutral');
    const m = (txt) => PE.findAliasMatches(txt).map((x) => x.entityKeys[0]);
    const all = (txt) => PE.findAliasMatches(txt).flatMap((x) => x.entityKeys);
    tField('Gurmukhi: ਭਗਵੰਤ ਮਾਨ → Bhagwant Mann', m('ਮੁੱਖ ਮੰਤਰੀ ਭਗਵੰਤ ਮਾਨ ਦਾ ਦੌਰਾ')[0], 'bhagwant-mann');
    tField('Gurmukhi postposition: ਭਗਵੰਤ ਮਾਨ ਨੇ → Bhagwant Mann', m('ਭਗਵੰਤ ਮਾਨ ਨੇ ਕਿਹਾ')[0], 'bhagwant-mann');
    tField('Gurmukhi: ਮਾਨ ਸਰਕਾਰ → state government', all('ਮਾਨ ਸਰਕਾਰ ਦੀ ਨਾਕਾਮੀ').includes('state_government'), true);
    tField('Gurmukhi: ਸੁਖਬੀਰ ਬਾਦਲ → Sukhbir Badal', m('ਸੁਖਬੀਰ ਬਾਦਲ ਦਾ ਬਿਆਨ')[0], 'sukhbir-singh-badal');
    tField('Gurmukhi: ਪ੍ਰਤਾਪ ਸਿੰਘ ਬਾਜਵਾ → LoP Bajwa', m('ਪ੍ਰਤਾਪ ਸਿੰਘ ਬਾਜਵਾ ਨੇ')[0], 'partap-singh-bajwa');
    tField('Gurmukhi: ਆਮ ਆਦਮੀ ਕਲੀਨਿਕ → scheme', m('ਆਮ ਆਦਮੀ ਕਲੀਨਿਕ ਵਿੱਚ ਦਵਾਈ ਨਹੀਂ')[0], 'scheme-aam-aadmi-clinic');
    tField('Gurmukhi: ਕਾਂਗਰਸ → INC', m('ਕਾਂਗਰਸ ਪਾਰਟੀ ਦੀ ਮੀਟਿੰਗ').includes('inc'), true);
    tField('Devanagari: भगवंत मान सरकार → Bhagwant Mann', all('भगवंत मान सरकार').includes('bhagwant-mann'), true);
    tField('"Simranjit Singh Mann" is not Bhagwant Mann', all('Simranjit Singh Mann rally').includes('bhagwant-mann'), false);
    tField('"Simranjit Singh Mann" resolves to the SAD(A) chief', all('Simranjit Singh Mann rally').includes('simranjit-singh-mann'), true);
    tField('"Akali Dal (Amritsar)" is SAD(A), not SAD', all('Akali Dal (Amritsar) leaders protest').includes('sad'), false);
    tField('"incident" does not match INC', m('police incident report').includes('inc'), false);
    tField('"Mann ki Baat" is not Bhagwant Mann', m('Mann ki Baat episode today').includes('bhagwant-mann'), false);
}

t('actor carrying only a roster KEY (no affiliation) still resolves — CM Mann → opposition',
    compute({
        resolvedActors: [{ text: 'CM Mann', key: PRIMARY_TARGET_KEY, canonical: 'Bhagwant Mann', affiliation: null }],
        generic_sentiment: 'negative',
        ctx: ctxWith(),
    }),
    'pro_target_indirect', 'ours');

t('target carrying only a roster KEY (no affiliation) still resolves — AAP → opposition',
    compute({
        resolvedActors: [],
        resolvedTarget: { text: 'AAP', key: 'aap', canonical: 'Aam Aadmi Party', affiliation: null },
        generic_sentiment: 'negative',
        ctx: ctxWith(),
    }),
    'pro_target_indirect', 'ours');

t('target carrying only a roster KEY — SAD (coalition partner) → neutral',
    compute({
        resolvedActors: [],
        resolvedTarget: { text: 'SAD', key: 'sad', canonical: 'Shiromani Akali Dal', affiliation: null },
        generic_sentiment: 'negative',
        ctx: ctxWith(),
    }),
    'neutral', 'none');

t('legacy stored key "bsk" still resolves to the primary target',
    compute({
        resolvedActors: [{ text: 'bsk', key: 'bsk', canonical: null, affiliation: null }],
        generic_sentiment: 'negative',
        ctx: ctxWith(),
    }),
    'pro_target_indirect', 'ours');

/* ═══ G. client rule: BJP is the client, the AAP government the opposition ═══ */
console.log('\n=== G. client rule: BJP client, SAD partner, AAP government opposition ===');
const sg = { key: 'state_government', canonical: POLITICAL_ENTITIES.state_government.canonical, affiliation: null };
const aap = { text: 'AAP', key: 'aap', canonical: POLITICAL_ENTITIES.aap.canonical, affiliation: null };
const ak = { text: 'Kejriwal', key: 'arvind-kejriwal', canonical: 'Arvind Kejriwal', affiliation: null };
const bm = { text: 'Mann', key: 'bhagwant-mann', canonical: 'Bhagwant Mann', affiliation: null };
const ug = { key: 'union_government', canonical: POLITICAL_ENTITIES.union_government.canonical, affiliation: null };
const kd = { text: 'Kewal Dhillon', key: 'kewal-singh-dhillon', canonical: 'Kewal Singh Dhillon', affiliation: null };
const sb = { text: 'Sukhbir Badal', key: 'sukhbir-singh-badal', canonical: 'Sukhbir Singh Badal', affiliation: null };
const { isCoalitionPartner, isClientEntity } = require('../src/services/stanceEngine');

t('attack on the state government → pro_target_indirect', compute({ resolvedActors: [], resolvedTarget: sg, generic_sentiment: 'negative', ctx: ctxWith() }), 'pro_target_indirect', 'ours');
t('praise of the state government → anti_target_indirect', compute({ resolvedActors: [], resolvedTarget: sg, generic_sentiment: 'positive', ctx: ctxWith() }), 'anti_target_indirect', 'opposition');
t('attack on AAP via actor fallback → pro_target_indirect', compute({ resolvedActors: [aap], generic_sentiment: 'negative', ctx: ctxWith() }), 'pro_target_indirect', 'ours');
t('attack on Kejriwal ("Delhi remote control") → pro_target_indirect', compute({ resolvedActors: [ak], resolvedTarget: ak, generic_sentiment: 'negative', ctx: ctxWith() }), 'pro_target_indirect', 'ours');
t('Aam Aadmi Clinic complaint (context rule) → pro_target_indirect',
    compute({ generic_sentiment: 'negative', ctx: ctxWith([{ key: 'scheme-aam-aadmi-clinic', canonical: POLITICAL_ENTITIES['scheme-aam-aadmi-clinic'].canonical, alignment: 'opposition' }], 'about_target') }),
    'pro_target_indirect', 'ours');
t('Yudh Nashian Virudh praise (context rule) → anti_target_indirect',
    compute({ generic_sentiment: 'positive', ctx: ctxWith([{ key: 'scheme-yudh-nashian-virudh', canonical: POLITICAL_ENTITIES['scheme-yudh-nashian-virudh'].canonical, alignment: 'opposition' }], 'about_target') }),
    'anti_target_indirect', 'opposition');
t('Mann and Kejriwal both named, no target, negative → pro_target_indirect',
    compute({ resolvedActors: [ak, bm], generic_sentiment: 'negative', ctx: ctxWith() }), 'pro_target_indirect', 'ours');
t('attack on the Union government (e.g. over BBMB waters) → anti_target',
    compute({ resolvedActors: [], resolvedTarget: ug, generic_sentiment: 'negative', ctx: ctxWith() }), 'anti_target', 'opposition');
t('attack on the BJP Punjab president → anti_target',
    compute({ resolvedActors: [kd], resolvedTarget: kd, generic_sentiment: 'negative', ctx: ctxWith() }), 'anti_target', 'opposition');
t('praise of the BJP Punjab president → pro_target',
    compute({ resolvedActors: [kd], resolvedTarget: kd, generic_sentiment: 'positive', ctx: ctxWith() }), 'pro_target', 'ours');
t('attack on the SAD (coalition partner) alone → neutral',
    compute({ resolvedActors: [sb], resolvedTarget: sb, generic_sentiment: 'negative', ctx: ctxWith() }), 'neutral', 'none');
t('BJP and SAD both named, negative → scored on the client (BJP), not the partner',
    compute({ resolvedActors: [sb, kd], generic_sentiment: 'negative', ctx: ctxWith() }), 'anti_target', 'opposition');
t('attack on Congress (Bajwa) is still pro_target_indirect',
    compute({ resolvedActors: [opp()], resolvedTarget: opp(), generic_sentiment: 'negative', ctx: ctxWith() }), 'pro_target_indirect', 'ours');
{
    const partners = Object.keys(POLITICAL_ENTITIES).filter((k) => POLITICAL_ENTITIES[k].alignment === 'ally' && isCoalitionPartner(k));
    tField('every coalition-partner entity is SAD', [...new Set(partners.map((k) => POLITICAL_ENTITIES[k].party))].join(','), 'sad');
    tField('the Union government is a client entity, not a partner', isClientEntity('union_government'), true);
}

/* ─── who each account speaks for (voice_registry.json + sources_list.json) ─── */
{
    const { classifyVoice } = require('../src/controllers/cmDashboardController');
    const { buildPoliticalContext } = require('../src/services/politicalContextService');
    for (const [handle, name, voice] of [
        ['BhagwantMann', 'Bhagwant Mann', 'opposition'], ['PbGovtIndia', 'Government of Punjab', 'opposition'],
        ['AAPPunjab', 'AAP Punjab', 'opposition'], ['AroraAmanSunam', 'Aman Arora', 'opposition'],
        ['INCPunjab', 'Punjab Congress', 'opposition'], ['BJP4Punjab', 'BJP Punjab', 'owned'],
        ['sunilkjakhar', 'Sunil Jakhar', 'owned'], ['RavneetBittu', 'Ravneet Singh Bittu', 'owned'],
        ['bsmajithia', 'Bikram Singh Majithia', 'news'], ['Akali_Dal_', 'Shiromani Akali Dal', 'news'],
    ]) tField(`voice of @${handle}`, classifyVoice(handle, name), voice);
    const VOICE_OF = { ours: 'owned', ally: 'news', opposition: 'opposition' };
    const misheard = require('../src/config/politicalData').ALL_LEADERS.flatMap((l) => (l.handles || [])
        .filter((h) => VOICE_OF[l.side] && classifyVoice(h, l.name) !== VOICE_OF[l.side]).map((h) => `${l.name} ${h}`));
    tField('every rostered leader speaks for their own side', misheard.join(','), '');
    // The dashboard and the PDF share this rule; Facebook pages come with a numeric id and a titled name.
    const { voiceOf } = require('../src/services/politicalReportService');
    for (const [handle, name, voice] of [
        ['100044', 'MLA Harpal Singh Cheema', 'opposition'], ['KewalDhillonPB', 'Kewal Singh Dhillon', 'owned'],
        ['100069090734735', 'BJP Punjab', 'owned'], ['100055', 'Gurpreet Singh', 'organic'],
    ]) tField(`report voice of ${name}`, voiceOf({ posted_by: { handle, display_name: name } }), voice);
    // No account may carry a side that contradicts its own roster entity.
    const { accounts } = require('../src/data/voice_registry.json');
    const wrong = accounts.filter((a) => a.side !== 'neutral' && a.platform === 'x').filter((a) => {
        const al = buildPoliticalContext('identity check', { authorHandle: a.identifier.replace(/^@/, '') }).author_alignment;
        return al && (al === 'ally') !== (a.side === 'ours');
    }).map((a) => a.identifier);
    tField('no registry side contradicts the roster', wrong.join(','), '');
}

/* ─── report ────────────────────────────────────────────────────────── */
console.log(`\n================  ${pass} passed, ${fail} failed  ================\n`);
process.exit(fail ? 1 : 0);
