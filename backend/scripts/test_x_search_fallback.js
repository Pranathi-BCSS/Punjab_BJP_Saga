// X search refused by the BluGate plan (offline, stubbed calls): the page must never be filled
// with the account's own posts, and real mentions are still read when search answers.
const assert = require('assert');
const blugateClient = require('../src/services/blugateClient');

const post = (id, author, text) => ({ entryId: `tweet-${id}`, content: { itemContent: { tweet_results: { result: {
    __typename: 'Tweet', rest_id: id,
    core: { user_results: { result: { rest_id: '9', legacy: { name: author, screen_name: author } } } },
    legacy: { id_str: id, full_text: text, created_at: new Date().toUTCString(), entities: {} },
} } } } });

let searchError;
let calls = [];
blugateClient.withRateLimitRetry = (fn) => fn();
blugateClient.call = async (_api, { path }) => {
    calls.push(path.replace(/^\//, ''));
    if (searchError) throw searchError;
    return { data: { result: { timeline: { instructions: [{ type: 'TimelineAddEntries', entries: [
        post('1', 'someone', 'Hello @BJP4Punjab, please help'),
        post('2', 'BJP4Punjab', 'Our rally today @BJP4Punjab'),
        post('3', 'other', 'Nothing to do with it'),
    ] }] } } } };
};
const httpError = (status, error) => Object.assign(new Error(error), { response: { status, data: { error } } });

(async () => {
    const { searchMentions } = require('../src/services/grievanceService');

    let out = await searchMentions('@BJP4Punjab', 10);
    assert.deepStrictEqual(out.map((t) => t.tweet_id), ['1'], 'a real mention is kept; the own post and the unrelated post are not');

    searchError = httpError(401, 'This endpoint is disabled for your subscription');
    calls = [];
    out = await searchMentions('BJP4Punjab', 10);
    assert.strictEqual(out.length, 0);
    assert.deepStrictEqual(calls, ['search'], 'the account timeline is not read instead');

    calls = [];
    await searchMentions('sunilkjakhar', 10);
    assert.deepStrictEqual(calls, [], 'a search known to be off is not called again for an hour');

    const realNow = Date.now;
    Date.now = () => realNow() + 2 * 60 * 60 * 1000;
    searchError = null;
    out = await searchMentions('BJP4Punjab', 10);
    assert.deepStrictEqual(out.map((t) => t.tweet_id), ['1'], 'mentions come back by themselves once search answers again');

    console.log('x search fallback: all checks passed');
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
