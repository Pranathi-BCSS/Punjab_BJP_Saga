#!/usr/bin/env node
/**
 * Deterministic regression suite for the YouTube Live chat relevance gate
 * (youtubeLiveService.js's isChatRelevant/analyzeFast, with the Punjab
 * English / Hindi / Punjabi (Gurmukhi + romanised) vocabulary — see the
 * "chat relevance gate" comment block in that file).
 *
 * No LLM, no DB, no network — runs in milliseconds and exits non-zero on any
 * failure.
 *
 *   node scripts/test_relevance_filter.js
 *
 * RUN THIS after ANY change to:
 *   src/services/youtubeLiveService.js (the relevance-gate term lists or isChatRelevant)
 *   src/services/politicalContextService.js
 *   src/config/politicalEntities.js
 *
 * Sections:
 *   A — clearly relevant: criticism, government complaint, praise/slogan,
 *       institution mentions, civic issues, questions, demands, comparison
 *   A2 — political but outside the roster (neighbouring states, national)
 *   B — clearly irrelevant: entertainment, sports, chat, fan noise
 *   C — hard negatives: the traps this gate must not fall into
 *   D — regression: sentiment/tone still compute correctly
 */

const { analyzeFast, isChatRelevant } = require('../src/services/youtubeLiveService');

let pass = 0;
let fail = 0;

const relevant = (name, text) => {
    const { fields } = analyzeFast(text);
    const ok = fields.is_political === true;
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  [relevant]  ${name}: ${JSON.stringify(text)}`);
};

const irrelevant = (name, text) => {
    const { fields } = analyzeFast(text);
    const ok = fields.is_political === false;
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  [irrelevant]  ${name}: ${JSON.stringify(text)}`);
};

/* ─── A. clearly relevant ──────────────────────────────────────────── */

relevant('entity + English criticism', 'Sukhbir Badal is a liar and a fraud');
relevant('entity + Hinglish criticism', 'Sukhbir Badal chor hai');
relevant('government complaint, romanised Punjabi (institution term, no entity)', 'sarkar kuch nahi kar rahi pani nahi milda');
relevant('government complaint, Hindi (institution term)', 'सरकार कुछ नहीं कर रही है');
relevant('government complaint, Gurmukhi (institution term)', 'ਸਰਕਾਰ ਕੁਝ ਨਹੀਂ ਕਰ ਰਹੀ');
relevant('praise/slogan (entity + zindabad)', 'Bhagwant Mann zindabad');
relevant('praise/slogan (entity + jai)', 'jai ho Bhagwant Mann');
relevant('institution term alone (election)', 'next election everyone will see');
relevant('Gurmukhi election word', 'ਚੋਣਾਂ ਵਿੱਚ ਸਾਰੇ ਦੇਖ ਲੈਣਗੇ');
relevant('civic + criticism', 'no water for a week in our ward, worst');
relevant('civic + question', "Why hasn't anyone fixed the pothole on our street");
relevant('civic + romanised Punjabi non-delivery marker', 'sade pind ch pani nahi milya');
relevant('civic + Gurmukhi non-delivery marker', 'ਸਾਡੇ ਪਿੰਡ ਵਿੱਚ ਬਿਜਲੀ ਨਹੀਂ ਆਈ');
relevant('topic + question', 'why is the sand mining still going on');
relevant('topic + demand', 'we want jobs for Punjabi youth');
relevant('party comparison (both camps named)', 'AAP and Congress are the same');
relevant('near-unconditional Punjab issue (SYL)', 'not a single drop for the SYL canal');
relevant('drug issue', 'Udta Punjab is still the truth in Majha villages');
relevant('"our cm" is relevant (non-numeric cm)', 'our cm did nothing for us');
relevant('qualified "government scheme" phrase', 'we need a proper government scheme for paddy farmers');
relevant('entity-qualified topic (budget + entity)', 'Harpal Singh Cheema presented the budget');
irrelevant('bare surname is not an entity (millions share it)', 'Sandhu budget');
relevant('"opposition leader" phrase, no roster entity', 'the opposition leader demanded an inquiry into the land scam');
relevant('price statement with institution term', 'the government increased fuel prices again');
relevant('entity + topic combination', 'Congress promised jobs and did nothing');

/* ─── A2. political but outside the roster ─────────────────────────── */

relevant('neighbouring-state leader + institution term', 'Nayab Saini government raised the river waters dispute');
relevant('Rajasthan politics + institution term', 'Bhajan Lal Sharma government in Rajasthan');
relevant('national opposition entity (Modi) + institution term', 'Modi cabinet reshuffle happened today');
relevant('national opposition entity (Rahul Gandhi) + institution phrase', 'rahul gandhi criticized the central government policy');
relevant('no entity: generic institution phrase', 'the opposition party has no real agenda for elections');
relevant('no entity: "lok sabha elections"', 'lok sabha elections next year, all parties preparing');
irrelevant('out-of-roster entity + generic praise only', 'Hemant Soren is doing well');

/* ─── B. clearly irrelevant ─────────────────────────────────────────── */

irrelevant('entertainment', 'watch the new movie tonight, great songs');
irrelevant('sports', 'Mohali team played a super game today');
irrelevant('ordinary conversation', 'hi how are you doing today');
irrelevant('fan message (bare party token)', 'BJP');
irrelevant('fan message (bare entity + filler)', 'hi Sukhbir');
irrelevant('emoji-only message', '😂😂😂');
irrelevant('punctuation-only message', '...!!!');
irrelevant('personal chat mentioning a civic word, no complaint', 'my mother came home from the hospital today');

/* ─── C. hard negatives ─────────────────────────────────────────────── */

irrelevant('"5 cm long" (measurement, digit-guarded)', '5 cm long');
irrelevant('party name + heart emoji', 'BJP ❤️');
irrelevant('"incident" must not match INC', 'there was an incident near the beach');
irrelevant('generic topic word alone, no second signal', 'prices are high today');
irrelevant('shop price talk ("increased" + "price")', 'this shop increased the price of the item again');
irrelevant('"reduced" + "price"', 'the hotel reduced the price this week for the offer');
irrelevant('generic "correct" with no entity', 'yes that is correct');
irrelevant('ambiguous short fragment', 'kk');
irrelevant('ambiguous short fragment', 'hi');
irrelevant('"budget" without an entity', 'what is the budget for our trip');

/* ─── D. regression: sentiment/tone unaffected by the relevance gate ── */

(() => {
    // Client is the BJP: praise of the AAP CM is ANTI-client.
    const { fields } = analyzeFast('jai ho Bhagwant Mann');
    const ok = fields.sentiment === 'negative' && fields.tone === 'positive';
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  [regression]  praise of the AAP CM is client-negative (got sentiment=${fields.sentiment}, tone=${fields.tone})`);
})();

(() => {
    const { fields } = analyzeFast('Partap Singh Bajwa is a liar');
    const ok = fields.sentiment === 'positive' && fields.tone === 'negative';
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  [regression]  attack on the opposition (Congress) flips to client-positive (got sentiment=${fields.sentiment}, tone=${fields.tone})`);
})();

(() => {
    const { fields } = analyzeFast('worst waste useless government');
    const ok = fields.is_political === true && fields.tone === 'negative';
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  [regression]  tone negative + is_political both fire (got is_political=${fields.is_political}, tone=${fields.tone})`);
})();

(() => {
    const { fields } = analyzeFast('ਸਾਡੇ ਪਿੰਡ ਵਿੱਚ ਪਾਣੀ ਨਹੀਂ ਹੈ, ਸਰਕਾਰ ਕਿਉਂ ਕੁਝ ਨਹੀਂ ਕਰਦੀ');
    const ok = fields.language === 'punjabi';
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  [regression]  Gurmukhi detected as punjabi (got ${fields.language})`);
})();

(() => {
    const { fields } = analyzeFast('मुख्यमंत्री आज लुधियाना में हैं और बैठक हुई है');
    const ok = fields.language === 'hindi';
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  [regression]  Hindi detected as hindi (got ${fields.language})`);
})();

(() => {
    let threw = false;
    try {
        isChatRelevant('', [], { mentioned_entities: [] });
    } catch (e) {
        threw = true;
    }
    const ok = !threw;
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  [regression]  isChatRelevant handles empty text without throwing`);
})();

/* ─── report ────────────────────────────────────────────────────────── */
console.log(`\n================  ${pass} passed, ${fail} failed  ================\n`);
process.exit(fail ? 1 : 0);
