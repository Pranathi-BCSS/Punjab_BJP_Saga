/**
 * test_leader_popularity.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure-function tests for leaderPopularityController's entity resolution and
 * alignment flip — no DB connection needed. The failure modes these pin were
 * found by running the aggregation against a live database: one leader's
 * numbers split across two rows over an unindexed alias or a punctuation
 * variant, and placeholder strings ranking as "leaders".
 *
 *   node scripts/test_leader_popularity.js
 */

const {
    resolveEntity,
    alignToPerson,
    rawAliasesForKey,
} = require('../src/controllers/leaderPopularityController');
const { POLITICAL_ENTITIES, PRIMARY_TARGET_KEY, SECONDARY_TARGET_KEY } = require('../src/config/politicalEntities');

let pass = 0;
let fail = 0;
const ok = (name, cond, detail) => {
    if (cond) { pass += 1; console.log(`PASS  ${name}`); }
    else { fail += 1; console.log(`FAIL  ${name}${detail ? `\n        ${detail}` : ''}`); }
};

console.log('\n── THE CRITICAL STEP: align client-relative sentiment to the person ──');
ok('opposition + client-positive → negative for them',
    alignToPerson('positive', 'opposition') === 'negative');
ok('opposition + client-negative → positive for them',
    alignToPerson('negative', 'opposition') === 'positive');
ok('ally + client-positive stays positive',
    alignToPerson('positive', 'ally') === 'positive');
ok('ally + client-negative stays negative',
    alignToPerson('negative', 'ally') === 'negative');
ok('neutral entity is never flipped',
    alignToPerson('positive', 'neutral') === 'positive');
ok('unknown (off-roster) entity is never flipped',
    alignToPerson('negative', 'unknown') === 'negative');
ok('neutral passes through regardless of alignment',
    alignToPerson('neutral', 'opposition') === 'neutral');
ok('empty sentiment passes through unchanged',
    alignToPerson('', 'opposition') === '');

console.log('\n── placeholder / junk guard ──');
for (const v of ['none', 'None', 'N/A', 'n/a', 'unknown', 'null', '', '   ', '123', '---']) {
    ok(`${JSON.stringify(v)} resolves to null`, resolveEntity(v) === null, `got ${JSON.stringify(resolveEntity(v))}`);
}
ok('a Devanagari-only name is NOT rejected as "no letters"',
    resolveEntity('प्रताप सिंह बाजवा') !== null, 'Devanagari must not trip the digit/symbol-only guard');
ok('the Devanagari name resolves to the CM',
    resolveEntity('भगवंत मान')?.key === 'bhagwant-mann');
ok('the Gurmukhi name resolves to the CM',
    resolveEntity('ਭਗਵੰਤ ਮਾਨ')?.key === 'bhagwant-mann');

console.log('\n── legacy roster keys resolve to their current entity ──');
ok('"bsk" → bhagwant-mann (PRIMARY_TARGET_KEY), opposition (monitored AAP CM)', (() => {
    const r = resolveEntity('bsk');
    return PRIMARY_TARGET_KEY === 'bhagwant-mann' && r && r.key === 'bhagwant-mann' && r.alignment === 'opposition';
})());
ok(`"bsk_son" → ${SECONDARY_TARGET_KEY} (SECONDARY_TARGET_KEY), opposition`, (() => {
    const r = resolveEntity('bsk_son');
    return r && r.key === SECONDARY_TARGET_KEY && r.alignment === 'opposition';
})());
ok('"bjp_punjab" → bjp (legacy "party machinery" key)', resolveEntity('bjp_punjab')?.key === 'bjp');
ok('"aap_punjab" → aap, opposition (legacy "party machinery" key)', (() => {
    const r = resolveEntity('aap_punjab');
    return r && r.key === 'aap' && r.alignment === 'opposition';
})());

console.log('\n── alias / punctuation variants merge onto ONE roster key ──');
const sameKey = (a, b) => {
    const ra = resolveEntity(a), rb = resolveEntity(b);
    return ra && rb && ra.key === rb.key;
};
ok('"C.M. Mann" and "CM Mann" are the same leader',
    sameKey('C.M. Mann', 'CM Mann'));
ok('"CM Mann" and "Bhagwant Mann" are the same leader', sameKey('CM Mann', 'Bhagwant Mann'));
ok('"Pratap Bajwa" and "Partap Singh Bajwa" are the same leader', sameKey('Pratap Bajwa', 'Partap Singh Bajwa'));
ok('the Leader of Opposition is opposition-aligned', resolveEntity('Partap Singh Bajwa')?.alignment === 'opposition');
ok('the SAD president is ally-aligned (NDA partner)', resolveEntity('Sukhbir Singh Badal')?.alignment === 'ally');
ok('the BJP Punjab president is ally-aligned (client)', resolveEntity('Kewal Singh Dhillon')?.alignment === 'ally');
ok('canonical party name resolves to itself', resolveEntity('Indian National Congress')?.key === 'inc');

console.log('\n── off-roster free text is KEPT (shown), never merged into an unrelated entity ──');
const randoA = resolveEntity('Some Local Sarpanch');
const randoB = resolveEntity('A Totally Different Person');
ok('unresolved text still returns a display entry', randoA !== null && randoA.key === null && randoA.alignment === 'unknown');
ok('two different unresolved names do not collide', randoA.name !== randoB.name);
ok('unresolved priority is 0 — can never outrank a recognised leader', randoA.priority === 0);

console.log('\n── rawAliasesForKey drives the drill-down query ──');
const cmAliases = rawAliasesForKey('bhagwant-mann');
ok('includes the roster key itself', cmAliases.includes('bhagwant-mann'));
ok('includes the canonical name', cmAliases.includes(POLITICAL_ENTITIES['bhagwant-mann'].canonical));
ok('includes the legacy key that maps here ("bsk")', cmAliases.includes('bsk'));
ok('includes a free-text alias variant ("cm mann")', cmAliases.some((a) => a.toLowerCase() === 'cm mann'));

console.log(`\n================  ${pass} passed, ${fail} failed  ================\n`);
process.exit(fail ? 1 : 0);
