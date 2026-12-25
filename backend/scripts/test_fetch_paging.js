// Live fetch: account timelines in the new X layout, mention paging, Facebook paging, retry after a gateway error.
// Offline: axios is stubbed, nothing is sent or billed.
Object.assign(process.env, {
    BLUGATE_API_KEY: 'k', BLUGATE_CLIENT_CODE: 'c', BLUGATE_FALLBACK_ENABLED: 'true', RAPIDAPI_KEY: 'r', RAPIDAPI_FACEBOOK_KEY: 'f',
});
const assert = require('assert');
const axios = require('axios');

let reply;
const calls = [];
axios.defaults.adapter = async (config) => {
    const u = new URL(config.url);
    const rec = { direct: !/blugate/.test(u.hostname), path: u.pathname.replace(/^.*?\/(?=(user|search|page|tweet))/, ''), params: { ...(config.params || {}) } };
    calls.push(rec);
    const { status = 200, body = {} } = reply(rec);
    const response = { data: Buffer.from(JSON.stringify(body)), status, headers: { 'content-type': 'application/json' }, config, request: {} };
    if (status >= 400) throw new axios.AxiosError(`status ${status}`, 'ERR', config, {}, response);
    return response;
};
const quiet = ['log', 'warn', 'error'].map((m) => [m, console[m]]);
quiet.forEach(([m]) => { console[m] = () => {}; });
const X = require('../src/services/rapidApiXService');
const FB = require('../src/services/rapidApiFacebookService');
const { __private: { upsertXGrievancesForSource, isNationalFigure }, searchMentions } = require('../src/services/grievanceService');

const Keyword = require('../src/models/Keyword');
const noKeywords = { select: () => noKeywords, sort: () => noKeywords, lean: async () => [], then: (ok) => ok([]) };
Keyword.find = () => noKeywords; // no database

const user = { __typename: 'User', rest_id: '9', core: { name: 'BJP Punjab', screen_name: 'BJP4Punjab' }, legacy: {} };
const person = { ...user, rest_id: '10', core: { name: 'A voter', screen_name: 'a_voter' } };
const tweet = (id, text = 'Our rally in Ludhiana', author = user) => ({ entry_id: `tweet-${id}`, content: { __typename: 'TimelineTimelineItem', content: { __typename: 'TimelineTweet',
    tweet_results: { result: { __typename: 'Tweet', rest_id: id, core: { user_results: { result: author } }, counts: {}, legacy: {}, details: { full_text: text, created_at_ms: Date.now() } } } } } });
const timeline = (entries) => ({ result: { timeline: { instructions: [{ __typename: 'TimelineClearCache' }, { __typename: 'TimelinePinEntry', entry: tweet('1') }, { __typename: 'TimelineAddEntries', entries }] } } });

(async () => {
    // 1. An account's own timeline, new layout (no `type` on the instructions).
    reply = ({ path }) => ({ body: /user-tweets/.test(path) ? timeline([tweet('2'), tweet('3')]) : { result: { data: { user: { result: user } } } } });
    const own = await X.fetchUserTweets('BJP4Punjab', 20);
    assert.deepStrictEqual(own.tweets.map((t) => t.id), ['2', '3']);

    // 2. One 502 from the provider itself is tried again; a second one is an error.
    calls.length = 0;
    let bad = 1;
    reply = ({ direct }) => (direct && bad-- <= 0 ? { body: timeline([tweet('4', '@BJP4Punjab hello', person)]) } : { status: 502 });
    assert.strictEqual((await searchMentions('@BJP4Punjab', 20)).length, 1);
    assert.strictEqual(calls.filter((c) => c.direct).length, 2);

    // 3. Unwanted posts are dropped before their context is looked up.
    reply = () => ({ body: timeline([tweet('5', '@BJP4Punjab my parcel is late', person)]) });
    assert.strictEqual((await searchMentions('@BJP4Punjab', 20, null, null, { keep: () => false })).length, 0);

    // 4. Facebook: 3 posts a page, so pages are followed up to the limit, and days are passed on.
    const fbPage = (n) => ({ results: [1, 2, 3].map((i) => ({ post_id: `${n}${i}`, message: 'x', timestamp: 1798000000 })), cursor: `c${n + 1}` });
    calls.length = 0;
    reply = ({ params }) => ({ body: fbPage(params.cursor ? Number(params.cursor.slice(1)) : 1) });
    assert.strictEqual((await FB.fetchPagePosts('100', 10)).length, 10);
    assert.strictEqual(calls.length, 4);
    calls.length = 0;
    const days = await FB.fetchPagePosts('100', 40, null, { startDate: '2026-11-01', endDate: '2026-11-07', maxPages: 2 });
    assert.strictEqual(days.length, 6);
    assert.strictEqual(calls[0].params.start_date, '2026-11-01');
    assert.strictEqual(calls[0].params.end_date, '2026-11-08');
    calls.length = 0;
    await FB.fetchPagePosts('100', 40, null, { isStored: async () => true });
    assert.strictEqual(calls.length, 1, 'a page that is already stored ends the paging');
    reply = ({ params }) => (params.cursor ? { status: 500 } : { body: fbPage(1) });
    assert.strictEqual((await FB.fetchPagePosts('100', 40)).length, 3, 'a later page failing keeps the first ones');

    // 5. Mention paging: follows the cursor while posts are new, stops at a page that is stored.
    const run = async (storedFrom, designation = 'BJP') => {
        const asked = [];
        const stored = (ids) => ids.filter((id) => /^\d+$/.test(id) && Number(id) >= storedFrom).length;
        const Model = { countDocuments: async (q) => stored(q.tweet_id.$in), findOne: async () => ({ id: 'x' }) };
        const searchMentionsFn = async (h, l, s, e, opts) => {
            asked.push(opts);
            const n = asked.length * 10;
            return Object.assign([{ tweet_id: `${n}`, text: h }, { tweet_id: `${n + 1}`, text: h }], { nextCursor: `n${n}` });
        };
        await upsertXGrievancesForSource({ handle: '@BJP4Punjab', id: 's', designation }, null, null, { searchMentionsFn, GrievanceModel: Model });
        return asked;
    };
    assert.deepStrictEqual((await run(20)).map((o) => o.cursor), [undefined, 'n10']);
    assert.strictEqual((await run(1000)).length, 3, 'never more than three pages');

    // 6. Posts with only tags are dropped for everyone; national figures also need a post about this state.
    const parcel = '@raghav_chadha @BJP4Punjab my parcel is late again today';
    const state = (await run(1))[0].keep;
    const national = (await run(1, 'BJP; Rajya Sabha MP'))[0].keep;
    assert.strictEqual(state('@BJP4Punjab @x 🙏 https://t.co/a'), false);
    assert.strictEqual(state(parcel), true);
    assert.strictEqual(national(parcel), false);
    assert.strictEqual(national('@raghav_chadha Punjab’s mounting debt was raised in Parliament'), true);
    assert.strictEqual(national('@raghav_chadha why did you join #BJP after all that?'), true);
    assert.strictEqual(isNationalFigure({ designation: 'BJP; former Union MoS' }), false);

    // 7. Facebook media: a reel's file and picture (never its web page), a single photo, an album; and the schema accepts them.
    const cdn = (n) => `https://scontent.x.fna.fbcdn.net/${n}.jpg?oe=1`;
    const reel = 'https://www.facebook.com/reel/1/';
    reply = () => ({ body: { results: [
        { post_id: 'r1', message: 'x', timestamp: 1798000000, video: reel, video_files: { video_sd_file: 'https://video.x.fna.fbcdn.net/f?oe=1' }, video_thumbnail: cdn('t') },
        { post_id: 'r2', message: 'x', timestamp: 1798000000, video: reel },
        { post_id: 'p1', message: 'x', timestamp: 1798000000, image: { uri: cdn('a'), height: 1, width: 1 } },
        { post_id: 'p2', message: 'x', timestamp: 1798000000, image: { uri: cdn('a') }, album_preview: [{ image_file_uri: cdn('a') }, { image_file_uri: cdn('b'), url: 'https://www.facebook.com/photo/1/' }] },
    ] } });
    const Content = require('../src/models/Content');
    for (const posts of [await FB.fetchPagePosts('200', 4), await FB.searchPosts('media test', 4)]) {
        const [r1, r2, p1, p2] = posts.map((p) => p.media);
        assert.deepStrictEqual([r1[0].type, r1[0].url, r1[0].preview_url], ['video', 'https://video.x.fna.fbcdn.net/f?oe=1', cdn('t')]);
        assert.strictEqual(r2.length, 0, 'a reel page is not an image');
        assert.deepStrictEqual(p1.map((m) => [m.type, m.url]), [['photo', cdn('a')]]);
        assert.deepStrictEqual(p2.map((m) => m.url), [cdn('a'), cdn('b')]);
        assert.strictEqual(new Content({ media: [...r1, ...p2] }).validateSync('media'), undefined);
    }

    quiet.forEach(([m, f]) => { console[m] = f; });
    console.log('fetch paging: all checks passed');
    process.exit(0);
})().catch((e) => { quiet.forEach(([m, f]) => { console[m] = f; }); console.error(e); process.exit(1); });
