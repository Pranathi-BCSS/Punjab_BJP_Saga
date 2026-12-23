/**
 * test_event_collection.js — event collection rules (no database, no API calls).
 *
 *   node scripts/test_event_collection.js
 *
 * Events only collect posts. Checked here: the all-words rules
 * (Event.analysis.match_all) that decide what a scan keeps. (The Punjab event
 * seeds in scripts/seed_punjab_events.js connect to MongoDB when loaded, so
 * they are not checked here.)
 */
const { matchAllRules, matchesAllWords } = require('../src/services/eventMonitorService');

let failures = 0;
let passes = 0;
const check = (label, cond, detail) => {
    if (cond) { passes += 1; console.log(`  ok   ${label}`); } else { failures += 1; console.log(`  FAIL ${label}${detail !== undefined ? ` — got ${JSON.stringify(detail)}` : ''}`); }
};
const eq = (label, got, want) => check(label, JSON.stringify(got) === JSON.stringify(want), got);

console.log('\nAll-words rules');
const rules = matchAllRules({ analysis: { match_all: ['mining scam', ' Khanauri  Dallewal '] } });
eq('rules parsed to lower-case words', rules, [['mining', 'scam'], ['khanauri', 'dallewal']]);
check('all words, any order, any case', matchesAllWords('SCAM HOYA ROPAR ILLEGAL MINING VICH', rules));
check('second rule', matchesAllWords('Khanauri border te Jagjit Singh Dallewal ji da maran varat', rules));
check('one word missing → no match', !matchesAllWords('Mining minister di press conference', rules));
check('Gurmukhi words', matchesAllWords('ਸੰਗਰੂਰ ਵਿੱਚ ਨਸ਼ਾ ਤਸਕਰਾਂ ਦੀ ਜਾਇਦਾਦ ਢਾਹੀ', matchAllRules({ analysis: { match_all: ['ਨਸ਼ਾ ਜਾਇਦਾਦ'] } })));
eq('no analysis block → no rules', matchAllRules({}), []);
check('no rules → no match', !matchesAllWords('rukmini scam', []));

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
