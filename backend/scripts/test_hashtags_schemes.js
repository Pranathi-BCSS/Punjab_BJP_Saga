/**
 * test_hashtags_schemes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Covers the two Stage 2 additions — compound-hashtag segmentation and
 * government-scheme entities — with the emphasis on what must NOT change.
 *
 * Both additions are meant to be purely additive: they may turn "no entity
 * found" into "entity found", and nothing else. Most of what follows checks that
 * promise rather than the new capability.
 *
 * Punjab build: expects the roster (config/politicalEntities.js) to provide
 * 'bhagwant-mann', 'aap', 'bjp', 'sad', 'inc', 'state_government' and the
 * scheme-* keys used below (AAP governs alone, so every scheme is the client's).
 *
 *   node scripts/test_hashtags_schemes.js
 */

const { buildPoliticalContext } = require('../src/services/politicalContextService');
const { segmentHashtags, findStanceHashtags, extractHashtags } = require('../src/config/hashtagSignals');
const { POLITICAL_ENTITIES } = require('../src/config/politicalEntities');

let pass = 0;
let fail = 0;
const ok = (name, cond, detail) => {
    if (cond) { pass += 1; console.log(`PASS  ${name}`); }
    else { fail += 1; console.log(`FAIL  ${name}${detail ? `\n        ${detail}` : ''}`); }
};
const keys = (t, opts) => (buildPoliticalContext(t, opts || {}).mentioned_entities || []).map((e) => e.key);
const has = (t, k) => keys(t).includes(k);

console.log('\n── compound hashtags: the gap segmentation exists to close ──');
ok('#PunjabRejectsBJP now resolves BJP', has('#PunjabRejectsBJP', 'bjp'), `got ${keys('#PunjabRejectsBJP')}`);
ok('#BhagwantMann resolves the CM', has('#BhagwantMann', 'bhagwant-mann'), `got ${keys('#BhagwantMann')}`);
ok('#AamAadmiParty resolves AAP', has('#AamAadmiParty', 'aap'), `got ${keys('#AamAadmiParty')}`);
ok('#AkaliDal resolves SAD', has('#AkaliDal', 'sad'), `got ${keys('#AkaliDal')}`);
ok('segmentation splits case boundaries', segmentHashtags('#PunjabRejectsBJP').includes('BJP'),
    `got "${segmentHashtags('#PunjabRejectsBJP')}"`);
ok('segmentation preserves case (lowercasing would make it a no-op)',
    /[A-Z]/.test(segmentHashtags('#PunjabRejectsBJP')));
ok('nothing to split returns empty', segmentHashtags('#aap #bjp') === '');

console.log('\n── segmentation must NOT invent entities ──');
ok('#PunjabPolitics resolves nothing', keys('#PunjabPolitics').length === 0, `got ${keys('#PunjabPolitics')}`);
ok('#AmritsarTourism resolves nothing', keys('#AmritsarTourism').length === 0, `got ${keys('#AmritsarTourism')}`);
ok('a non-political tag resolves nothing', keys('#GoodMorningFriends').length === 0);
ok('plain text with no hashtags is unaffected',
    keys('The weather in Ludhiana is pleasant today').length === 0,
    `got ${keys('The weather in Ludhiana is pleasant today')}`);
ok('"including" does not match the INC alias', !has('including everyone', 'inc'));
ok('#IncredibleIndia does not match INC', !has('#IncredibleIndia', 'inc'),
    `got ${keys('#IncredibleIndia')}`);
ok('"bjpatch" does not match BJP', !has('applied the bjpatch today', 'bjp'));

console.log('\n── body text still outranks hashtags ──');
{
    const t = 'Bhagwant Mann inaugurated the project today #PunjabRejectsBJP';
    const ks = keys(t);
    ok('both resolve, body entity first', ks[0] === 'bhagwant-mann' && ks.includes('bjp'), `got ${ks}`);
    const ctx = buildPoliticalContext(t, {});
    ok('primary_target comes from the body, not the hashtag',
        ctx.primary_target === 'bhagwant-mann', `got ${ctx.primary_target}`);
    const bodyOnly = buildPoliticalContext('Bhagwant Mann inaugurated the project today', {});
    ok('adding a hashtag does not change the body-derived primary_target',
        ctx.primary_target === bodyOnly.primary_target);
}

console.log('\n── hashtag stuffing is capped ──');
{
    const stuffed = Array.from({ length: 40 }, (_, i) => `#Tag${i}`).join(' ');
    ok('extraction stops at the cap', extractHashtags(stuffed).length <= 12,
        `got ${extractHashtags(stuffed).length}`);
    ok('duplicates counted once', extractHashtags('#AAP #aap #Aap').length === 1);
    // Gurmukhi vowel signs (ਿ ੀ ੁ), tippi (ੰ) and addak (ੱ) are combining marks;
    // a \w-only pattern would cut the tag at the first one.
    const pa = extractHashtags('#ਭਗਵੰਤ_ਮਾਨ ਜ਼ਿੰਦਾਬਾਦ');
    ok('a Gurmukhi tag with vowel signs is kept whole', pa.length === 1 && pa[0] === 'ਭਗਵੰਤ_ਮਾਨ', JSON.stringify(pa));
    const zw = extractHashtags('#ਪੰਜਾਬ\u200cਸਰਕਾਰ ਦੀ ਨਾਕਾਮੀ');
    ok('a Gurmukhi tag with a ZWNJ is kept whole', zw.length === 1 && zw[0].length === 11, JSON.stringify(zw));
}

console.log('\n── curated stance hashtags ──');
{
    const s = findStanceHashtags('ਮਾਨ ਸਰਕਾਰ ਨਸ਼ਾ ਰੋਕਣ ਵਿੱਚ ਨਾਕਾਮ #UdtaPunjab');
    ok('#UdtaPunjab is an attack on the state government (the client)',
        s.length === 1 && s[0].direction === 'attack' && s[0].target === 'state_government', JSON.stringify(s));
    const sup = findStanceHashtags('ਪਿੰਡਾਂ ਵਿੱਚ ਨਸ਼ਾ ਤਸਕਰਾਂ ਤੇ ਕਾਰਵਾਈ #YudhNashianVirudh');
    ok('Yudh Nashian Virudh campaign tag found as support for the government scheme',
        sup.length === 1 && sup[0].direction === 'support' && sup[0].target === 'scheme-yudh-nashian-virudh', JSON.stringify(sup));
    const im = findStanceHashtags('#IkMaukaKejriwalNu');
    ok('#IkMaukaKejriwalNu (AAP 2022 slogan) supports AAP', im.length === 1 && im[0].direction === 'support' && im[0].target === 'aap', JSON.stringify(im));
    const two = findStanceHashtags('#UdtaPunjab #AamAadmiClinic');
    ok('attack and support tags in one post are both reported, each with its own direction',
        two.length === 2 && two.some((x) => x.direction === 'attack') && two.some((x) => x.direction === 'support'), JSON.stringify(two));
    const zw = findStanceHashtags('#Yudh\u200cNashianVirudh');
    ok('a stray ZWNJ inside a Latin tag does not defeat the lookup', zw.length === 1, JSON.stringify(zw));
    ok('targets resolve to real roster keys',
        [...s, ...sup, ...im, ...two].every((x) => !!POLITICAL_ENTITIES[x.target]), JSON.stringify(s));
    ok('an uncurated tag yields no direction', findStanceHashtags('#RandomTag').length === 0);
    ok('a contested tag argued by every side is not curated', findStanceHashtags('#FarmersProtest #SYL').length === 0);
    ok('lookup is case-insensitive', findStanceHashtags('#YUDHNASHIANVIRUDH').length === 1);
    const all = require('../src/config/hashtagSignals').STANCE_HASHTAGS;
    const bad = Object.entries(all).filter(([, v]) => !POLITICAL_ENTITIES[v.target]);
    ok('every curated target exists in the roster', bad.length === 0,
        bad.map(([k, v]) => `${k}→${v.target}`).join(', '));
    ok('every curated direction is attack|support',
        Object.values(all).every((v) => ['attack', 'support'].includes(v.direction)));
}

console.log('\n── government schemes ──');
ok('English scheme name resolves', has('Aam Aadmi Clinic has no doctor for a week', 'scheme-aam-aadmi-clinic'),
    `got ${keys('Aam Aadmi Clinic has no doctor for a week')}`);
ok('free-power scheme resolves', has('300 units free electricity but the bill still came', 'scheme-free-electricity'),
    `got ${keys('300 units free electricity but the bill still came')}`);
ok('Gurmukhi scheme name resolves', has('ਆਮ ਆਦਮੀ ਕਲੀਨਿਕ ਵਿੱਚ ਡਾਕਟਰ ਨਹੀਂ', 'scheme-aam-aadmi-clinic'),
    `got ${keys('ਆਮ ਆਦਮੀ ਕਲੀਨਿਕ ਵਿੱਚ ਡਾਕਟਰ ਨਹੀਂ')}`);
ok('Sehat Bima Yojana resolves', has('Mukh Mantri Sehat Bima Yojana card not accepted in Bathinda', 'scheme-sehat-yojana'));
ok('Schools of Eminence resolves', has('Schools of Eminence admission list delayed in Sangrur', 'scheme-schools-of-eminence'));
ok('scheme post is no longer "irrelevant"',
    buildPoliticalContext('Farishtey scheme paid for the accident victim treatment', {}).mode !== 'irrelevant');

console.log('\n── a scheme must never outrank a named leader ──');
{
    const ctx = buildPoliticalContext('Bhagwant Mann defended the Aam Aadmi Clinic scheme today', {});
    ok('primary_target is the person, not the scheme',
        ctx.primary_target === 'bhagwant-mann', `got ${ctx.primary_target}`);
    const sch = POLITICAL_ENTITIES['scheme-aam-aadmi-clinic'];
    const bm = POLITICAL_ENTITIES['bhagwant-mann'];
    ok('scheme priority sits below every person/party', !!sch && !!bm && sch.priority < bm.priority);
    ok('AAP government schemes are opposition-aligned (client is BJP)', !!sch && sch.alignment === 'opposition' && sch.party === 'aap');
    ok('schemes are typed distinctly', !!sch && sch.type === 'scheme');
}

console.log('\n── no alias collisions introduced ──');
{
    const schemeKeys = Object.keys(POLITICAL_ENTITIES).filter((k) => POLITICAL_ENTITIES[k].type === 'scheme');
    ok(`${schemeKeys.length} scheme entities registered`, schemeKeys.length >= 8);
    const nonScheme = Object.entries(POLITICAL_ENTITIES).filter(([, e]) => e.type !== 'scheme');
    const clashes = [];
    for (const k of schemeKeys) {
        for (const a of POLITICAL_ENTITIES[k].aliases) {
            for (const [ok2, e] of nonScheme) {
                if ((e.aliases || []).some((x) => String(x).toLowerCase() === a)) clashes.push(`${a}: ${k} vs ${ok2}`);
            }
        }
    }
    ok('no scheme alias collides with a person or party', clashes.length === 0, clashes.join(' | '));
    ok('no scheme alias is dangerously short',
        schemeKeys.every((k) => POLITICAL_ENTITIES[k].aliases.every((a) => a.length >= 4)));
}

console.log(`\n================  ${pass} passed, ${fail} failed  ================\n`);
process.exit(fail ? 1 : 0);
