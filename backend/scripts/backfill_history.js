#!/usr/bin/env node
/**
 * backfill_history.js: past Mentions and Alerts for a report (default: the last 61 days).
 *
 * Five parts, run in this order:
 *   mentions  X posts that tag a tracked account (Mentions page accounts), week by week
 *   pages     Facebook posts of the tracked official pages, and matching comments, three days at a time
 *   alerts    X posts by monitored accounts (Settings) that name the BJP, Modi or the ED
 *   keywords  X posts that match an active keyword, two weeks at a time
 *   facebook  Facebook posts that match an active keyword, two weeks at a time
 *
 * Only the most engaged posts of each search are kept, so the shared model can
 * finish. Posts go through the normal save path (already stored = skipped,
 * relevance checks, analysis, location, alert). Safe to stop and run again.
 *
 *   npm run backfill:history -- --dry-run              show the plan, fetch nothing
 *   npm run backfill:history                           all parts
 *   npm run backfill:history -- --only mentions,alerts
 *   npm run backfill:history -- --since 2026-12-20 --limit 2     small test: 2 accounts / keywords
 *   npm run backfill:history -- --fetch-only           save without the model; posts wait, hidden, for hand review
 *   --top 12 (mentions)  --top-alerts 12 (per account)  --top-keywords 3  --fb-pages 1 (3 posts each, per page and period)
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const { ownWords, MIN_OWN_WORDS } = require('../src/utils/ownWords');

const arg = (name, def) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : def;
};
const DRY = process.argv.includes('--dry-run');
const PARTS = ['mentions', 'pages', 'alerts', 'keywords', 'facebook'];
const ONLY = arg('only', 'all') === 'all' ? PARTS : arg('only').split(',').map((s) => s.trim());
const TOP = Number(arg('top', 12));
const TOP_ALERTS = Number(arg('top-alerts', 12));
const TOP_KEYWORDS = Number(arg('top-keywords', 3));
// Read by grievanceService and monitorService, so every save path skips the model.
if (process.argv.includes('--fetch-only')) process.env.FETCH_ONLY = 'true';
const FB_PAGES = Number(arg('fb-pages', 1));
const LIMIT = Number(arg('limit', 0));
const DAY = 24 * 60 * 60 * 1000;
const SINCE = new Date(arg('since', new Date(Date.now() - 61 * DAY).toISOString().slice(0, 10)));
const day = (d) => new Date(d).toISOString().slice(0, 10);
const bare = (h) => String(h || '').trim().replace(/^@+/, '');

/** Consecutive windows from `since` to `until`, no gaps and no shared days. */
const windowsOf = (since, until, days = 14) => {
    const out = [];
    for (let s = +since; s <= +until; s += days * DAY) {
        out.push({ startDate: day(s), endDate: day(Math.min(s + (days - 1) * DAY, +until)) });
    }
    return out;
};

// X search does not return view counts, so the public reactions decide.
const engagement = (t) => ['like', 'retweet', 'reply', 'quote'].reduce((n, k) => n + (Number(t.metrics?.[k]) || 0), 0);

/** Real posts (no reposts, not only tags and links) since `since`, most reactions first, no text twice, two per author. */
const topPosts = (tweets, since, top, matches = () => true, perAuthor = 2) => {
    const texts = new Set();
    const authors = {};
    return tweets
        .filter((t) => !t.is_repost && !/^RT @/.test(t.text || '') && new Date(t.created_at) >= since && ownWords(t.text).length >= MIN_OWN_WORDS && matches(t.text, t))
        .sort((a, b) => engagement(b) - engagement(a))
        .filter((t) => {
            const words = ownWords(t.text).join(' ').slice(0, 120);
            const author = String(t.author_handle || '').toLowerCase();
            if (texts.has(words) || (authors[author] || 0) >= perAuthor) return false;
            texts.add(words);
            authors[author] = (authors[author] || 0) + 1;
            return true;
        })
        .slice(0, top);
};

const NAMES_BJP = /BJP|\bModi\b|Amit ?Shah|\bED\b|ਭਾਜਪਾ|ਬੀਜੇਪੀ|ਮੋਦੀ|ਅਮਿਤ ਸ਼ਾਹ|ਈਡੀ|भाजपा|बीजेपी|मोदी|अमित शाह|ईडी/i;
const BJP_TERMS = '(BJP OR ਭਾਜਪਾ OR भाजपा OR Modi OR ਮੋਦੀ OR मोदी OR ਬੀਜੇਪੀ OR ED OR ਈਡੀ)';

const toPost = (t, prefix = '') => ({
    tweet_id: `${prefix}${t.id}`,
    text: t.text,
    url: t.url,
    created_at: t.created_at,
    author: {
        handle: t.author_handle, display_name: t.author, profile_image_url: t.author_avatar || '', is_verified: !!t.verified,
        follower_count: Number(t.raw_data?.core?.user_results?.result?.legacy?.followers_count) || 0,
    },
    media: t.media || [],
    ...(t.in_reply_to_id ? {
        context: {
            in_reply_to: {
                tweet_id: String(t.in_reply_to_id),
                tweet_url: `https://x.com/${t.in_reply_to_handle || 'i/web'}/status/${t.in_reply_to_id}`,
                posted_by: { handle: t.in_reply_to_handle || undefined }, content: {}, post_date: null,
            },
        },
    } : {}),
    engagement: {
        likes: Number(t.metrics?.like) || 0, retweets: Number(t.metrics?.retweet) || 0, replies: Number(t.metrics?.reply) || 0,
        views: Number(t.metrics?.views) || 0, quotes: Number(t.metrics?.quote) || 0,
    },
});

/** Four at a time: the number of posts the shared model takes at once (OLLAMA_CONCURRENCY). */
const inParallel = async (items, job, label) => {
    const queue = [...items];
    let done = 0;
    const worker = async () => {
        while (queue.length) {
            const item = queue.shift();
            let line;
            try { line = await job(item); } catch (err) { line = `failed: ${err.message}`; }
            done += 1;
            say(`[${label} ${done}/${items.length}] ${line}`);
        }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
};
const say = (line) => process.stdout.write(`${new Date().toLocaleTimeString('en-IN')}  ${line}\n`);

async function main() {
    const Keyword = require('../src/models/Keyword');
    const Grievance = require('../src/models/Grievance');
    const GrievanceSource = require('../src/models/GrievanceSource');
    const Source = require('../src/models/Source');
    const Content = require('../src/models/Content');
    const Alert = require('../src/models/Alert');
    const grievanceService = require('../src/services/grievanceService');
    const { scanSourceOnce } = require('../src/services/monitorService');
    const xService = require('../src/services/rapidApiXService');
    const { upsertXGrievancesForSource, upsertFacebookGrievancesForSource, isNationalFigure, isAboutState, passesKeywordGate, monitoredAuthorCheck } = grievanceService.__private;

    await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.DB_NAME });
    const few = (list) => (LIMIT ? list.slice(0, LIMIT) : list);
    const now = new Date();
    const keywords = (await Keyword.find({ is_active: true }).lean()).filter((k) => !k.keyword.startsWith('@'));
    const tracked = few(await GrievanceSource.find({ is_active: true, platform: 'x' }).lean());
    const pages = few(await GrievanceSource.find({ is_active: true, platform: 'facebook' }).lean());
    const monitored = few(await Source.find({ is_active: true, platform: 'x' }));
    const cross = (list, windows) => list.flatMap((item) => windows.map((w) => ({ item, w })));
    const weeks = windowsOf(SINCE, now, 7);
    const fortnights = windowsOf(SINCE, now, 14);
    const threeDays = windowsOf(SINCE, now, 3); // the party page posts many times a day

    say(`Database "${mongoose.connection.name}", ${day(SINCE)} to ${day(now)}. Parts: ${ONLY.join(', ')}`);
    say(`mentions: ${tracked.length} accounts x ${weeks.length} weeks, up to ${TOP} posts each`);
    say(`pages:    ${pages.length} Facebook pages x ${threeDays.length} periods, up to ${FB_PAGES * 3} posts each`);
    say(`alerts:   ${monitored.length} accounts x ${fortnights.length} searches, up to ${TOP_ALERTS} posts per account`);
    say(`keywords: ${few(keywords).length} keywords x ${fortnights.length} searches, up to ${TOP_KEYWORDS} posts each`);
    say(`facebook: ${few(keywords).length} keywords x ${fortnights.length} periods`);
    if (DRY) { say('Dry run: nothing fetched, nothing written.'); return; }

    // The services log every search and post; keep the terminal readable.
    if (!process.argv.includes('--verbose')) { console.log = () => {}; console.warn = () => {}; }

    // until: is the first day NOT included
    const search = async (query, w, pages, type = 'Top') => {
        const full = `${query} -filter:retweets until:${day(+new Date(w.endDate) + DAY)}`;
        const opts = { since: w.startDate, type, pages };
        const first = await xService.searchTweetsPaged(full, opts);
        if (first.length) return first;
        await new Promise((r) => setTimeout(r, 2000)); // the search sometimes answers 502/429; one more try
        return xService.searchTweetsPaged(full, opts);
    };
    const count = async () => ({ mentions: await Grievance.countDocuments({ is_active: true }), posts: await Content.countDocuments({}), alerts: await Alert.countDocuments({}) });
    const before = await count();

    // A keyword like "Mann government" also finds praise of the government. Hidden, not deleted.
    const startedAt = mongoose.Types.ObjectId.createFromTime(Math.floor(now / 1000));
    const hideOpponentPraise = async (platform) => (await Grievance.updateMany({
        _id: { $gte: startedAt }, tweet_id: new RegExp(`^${platform}:keyword:`), is_active: true, 'analysis.stance': 'anti_target_indirect',
    }, { $set: { is_active: false } })).modifiedCount;

    if (ONLY.includes('mentions')) {
        // National figures are tagged about everything; keep only what is about Punjab.
        await inParallel(cross(tracked, weeks), async ({ item: a, w }) => {
            const h = bare(a.handle);
            const query = `@${h} -from:${h}`;
            // "Top" alone misses most ordinary people; "Latest" adds them.
            const found = [...await search(query, w, 2), ...await search(query, w, 2, 'Latest')];
            const keep = topPosts(found, SINCE, TOP, (text) => !isNationalFigure(a) || isAboutState(text, keywords, a.vertical));
            const r = await upsertXGrievancesForSource(a, null, null, { searchMentionsFn: async () => keep.map((t) => toPost(t)) });
            return `@${h} ${w.startDate}: found ${found.length}, saved ${r.newCount}`;
        }, 'mentions');
    }

    if (ONLY.includes('pages')) {
        await inParallel(cross(pages, threeDays), async ({ item: p, w }) => {
            const r = await upsertFacebookGrievancesForSource(p, w.startDate, w.endDate, { maxPages: FB_PAGES });
            return `${p.display_name} ${w.startDate}: found ${r.totalFetched}, saved ${r.newCount}`;
        }, 'pages');
    }

    if (ONLY.includes('alerts')) {
        await inParallel(monitored, async (s) => {
            const h = bare(s.identifier);
            const found = new Map();
            for (const w of fortnights) for (const t of await search(`from:${h} ${BJP_TERMS}`, w, 1)) found.set(t.id, t);
            // Search misses some accounts completely; read their own timeline instead.
            if (found.size < 5) {
                const { tweets } = await xService.fetchAllUserTweetsSince(h, SINCE, 120);
                for (const t of tweets) if (!found.has(t.id)) found.set(t.id, t);
            }
            const stored = new Set((await Content.find({ content_id: { $in: [...found.keys()] } }).select('content_id').lean()).map((c) => c.content_id));
            const keep = topPosts([...found.values()], SINCE, TOP_ALERTS, (text, t) => NAMES_BJP.test(text) && !stored.has(t.id)
                && String(t.author_handle).toLowerCase() === h.toLowerCase(), TOP_ALERTS);
            const r = keep.length ? await scanSourceOnce(s, { tweets: keep, days: Math.ceil((now - SINCE) / DAY) + 1 }) : { ingested: 0 };
            return `@${h}: found ${found.size}, saved ${r.ingested}`;
        }, 'alerts');
    }

    if (ONLY.includes('keywords')) {
        const isMonitored = await monitoredAuthorCheck();
        await inParallel(cross(few(keywords), fortnights), async ({ item: k, w }) => {
            const variants = grievanceService.generateKeywordVariants(k.keyword).map((v) => (/\s/.test(v) ? `"${v}"` : v));
            const found = await search(variants.length > 1 ? `(${variants.join(' OR ')})` : variants[0], w, 1);
            const keep = topPosts(found, SINCE, TOP_KEYWORDS, (text, t) => !isMonitored('x', t.author_handle)
                && passesKeywordGate(text, t.author_handle, k.keyword, k.vertical));
            let saved = 0;
            for (const t of keep) if (await grievanceService.createGrievanceFromPost(toPost(t, 'x:keyword:'), 'x', k.keyword, null, { vertical: k.vertical })) saved += 1;
            return `${k.keyword} ${w.startDate}: found ${found.length}, saved ${saved}, hidden ${await hideOpponentPraise('x')}`;
        }, 'keywords');
    }

    if (ONLY.includes('facebook')) {
        await inParallel(cross(few(keywords), fortnights), async ({ item: k, w }) => {
            const r = await grievanceService.fetchKeywordGrievances('facebook', { only: [k.keyword], dateRange: w });
            return `${k.keyword} ${w.startDate}: saved ${r.newGrievances}, hidden ${await hideOpponentPraise('facebook')}`;
        }, 'facebook');
    }

    const after = await count();
    say(`Done. Mentions ${before.mentions} -> ${after.mentions}, monitored posts ${before.posts} -> ${after.posts}, alerts ${before.alerts} -> ${after.alerts}`);
    const waiting = { analysis_error: 'awaiting hand review' };
    say(`Waiting for hand review: ${await Grievance.countDocuments(waiting)} mentions, ${await Content.countDocuments(waiting)} monitored posts`);
}

module.exports = { windowsOf, topPosts };
if (require.main === module) {
    main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
}
