// X search switched off on the BluGate plan: tracked accounts fall back to their own posts (offline, stubbed calls).
const assert = require('assert');
const blugateClient = require('../src/services/blugateClient');

const now = Date.now();
const post = (id, text, ageDays, extra = {}) => ({ entryId: `tweet-${id}`, content: { itemContent: { tweet_results: { result: {
    __typename: 'Tweet', rest_id: id,
    core: { user_results: { result: { rest_id: '9', legacy: { name: 'BJP Punjab', screen_name: 'BJP4Punjab' } } } },
    legacy: { id_str: id, full_text: text, created_at: new Date(now - ageDays * 864e5).toUTCString(), entities: {}, ...extra },
} } } } });

let searchError;
let calls = [];
blugateClient.withRateLimitRetry = (fn) => fn();
blugateClient.call = async (_api, { path, params }) => {
    calls.push(path.replace(/^\//, ''));
    if (/search/.test(path)) throw searchError;
    if (/user-tweets/.test(path)) {
        assert.strictEqual(params.user, '9');
        return { data: { result: { timeline: { instructions: [
            { type: 'TimelineClearCache' },
            { type: 'TimelineAddEntries', entries: [
                post('1', 'Our rally in Ludhiana today', 1),
                post('2', 'RT something', 1, { retweeted_status_result: { result: { rest_id: '7', legacy: { id_str: '7', full_text: 'x' } } } }),
                post('3', 'An old pinned post', 90),
            ] },
        ] } } } };
    }
    return { data: { result: { data: { user: { result: { __typename: 'User', rest_id: '9', core: { name: 'BJP Punjab', screen_name: 'BJP4Punjab' }, legacy: { name: 'BJP Punjab', screen_name: 'BJP4Punjab' } } } } } } };
};
const httpError = (status, error) => Object.assign(new Error(error), { response: { status, data: { error } } });

(async () => {
    const { searchMentions } = require('../src/services/grievanceService');

    searchError = httpError(401, 'This endpoint is disabled for your subscription');
    let out = await searchMentions('@BJP4Punjab', 10);
    assert.deepStrictEqual(out.map((t) => t.tweet_id), ['1'], 'own recent post kept; repost and old post left out');

    calls = [];
    await searchMentions('BJP4Punjab', 10);
    assert.deepStrictEqual(calls, ['user-tweets'], 'the id is looked up once and the disabled search is not called again');

    const realNow = Date.now;
    Date.now = () => realNow() + 2 * 60 * 60 * 1000; // two hours later the search is tried again
    calls = [];
    searchError = httpError(500, 'server error');
    out = await searchMentions('BJP4Punjab', 10);
    assert.strictEqual(out.length, 0);
    assert.ok(!calls.includes('user-tweets'), 'any other failure does not switch to own posts');

    console.log('x search fallback: all checks passed');
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
