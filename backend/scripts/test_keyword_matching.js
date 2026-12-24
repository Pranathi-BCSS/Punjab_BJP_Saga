// Keyword search forms, all-words matching, backfill windows, and the seeded lists (offline).
const assert = require('assert');
const { generateKeywordVariants: v, allKeywordTokensMatch: all } = require('../src/services/grievanceService');
const { windowsOf, topPosts } = require('./backfill_history');

assert.deepStrictEqual(v('Punjab extortion'), ['Punjab extortion']);
assert.deepStrictEqual(v('ਨਸ਼ਾ'), ['#ਨਸ਼ਾ', 'ਨਸ਼ਾ']);
assert.deepStrictEqual(v('#CorruptAAP'), ['#CorruptAAP', 'CorruptAAP']);
assert.deepStrictEqual(v('@BJP4Punjab'), ['@BJP4Punjab', 'BJP4Punjab']);

assert.ok(all('Extortion calls are rising across Punjab', 'Punjab extortion'));
assert.ok(!all('Punjab wins the cricket final', 'Punjab extortion'), 'one word of the phrase is not enough');
assert.ok(!all('Punjab', 'Punjab'), 'single words keep the exact match rule');
assert.ok(all('ਕਿਸਾਨਾਂ ਉੱਤੇ ਹੋਇਆ ਲਾਠੀਚਾਰਜ', 'ਕਿਸਾਨ ਲਾਠੀਚਾਰਜ'));

const w = windowsOf(new Date('2026-10-24'), new Date('2026-12-24T10:00:00Z'));
assert.strictEqual(w[0].startDate, '2026-10-24');
assert.strictEqual(w[w.length - 1].endDate, '2026-12-24');
for (let i = 1; i < w.length; i += 1) assert.strictEqual(+new Date(w[i].startDate) - +new Date(w[i - 1].endDate), 864e5, 'no gap, no overlap');

const t = (id, text, at, views) => ({ id, text, created_at: at, metrics: { views } });
const top = topPosts([t(1, 'a', '2026-12-01', '5'), t(2, 'a', '2026-12-02', '50'), t(3, 'RT @x: a', '2026-12-02', '900'), t(4, 'a', '2026-09-01', '900'), t(5, 'b', '2026-12-02', '900')],
    new Date('2026-10-24'), 5, (x) => x === 'a');
assert.deepStrictEqual(top.map((x) => x.id), [2, 1]);

const active = Object.values(require('../src/data/active_keywords.json').groups).flat();
assert.strictEqual(new Set(active.map((k) => k.toLowerCase())).size, active.length, 'no keyword twice');
const sources = require('../src/data/sources_list.json');
for (const s of sources.filter((x) => x.monitor !== false)) {
    assert.ok(s.side !== 'ours' && s.side !== 'neutral', `${s.identifier} is not an opponent`);
    for (const f of ['platform', 'identifier', 'display_name', 'category', 'priority']) assert.ok(s[f], `${s.identifier} has no ${f}`);
}
const seats = new Set(require('../src/data/state_mlas.json').map((m) => m.constituency));
for (const s of sources) if (s.constituency) assert.ok(seats.has(s.constituency), `${s.identifier}: seat ${s.constituency}`);
const tracked = require('../src/data/punjab_tracking_sources.json');
assert.ok(tracked.every((s) => /^BJP|\(client\)/.test(s.designation)), 'Mentions tracks only BJP accounts');
assert.ok(tracked.filter((s) => s.platform === 'x').length <= 35 && tracked.filter((s) => s.platform === 'facebook').length <= 35);
console.log('keyword matching, backfill and lists: all checks passed');
process.exit(0);
