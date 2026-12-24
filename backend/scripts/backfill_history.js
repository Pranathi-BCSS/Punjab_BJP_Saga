#!/usr/bin/env node
/**
 * backfill_history.js: past Mentions for a report (default: the last two months).
 *
 *   Facebook  every active keyword is searched once per two-week window, so old
 *             weeks are covered and not only the latest posts.
 *   X         keyword search is off on the BluGate plan, so each tracked X
 *             account's own posts are read back to the start date and the most
 *             viewed ones that match an active keyword are kept.
 *
 * Posts go through the normal save path: skipped if already stored, keyword
 * gate, analysis, location. Safe to stop and run again.
 *
 *   npm run backfill:history -- --dry-run            show the plan, fetch nothing
 *   npm run backfill:history                         Facebook and X, last 61 days
 *   npm run backfill:history -- --since 2026-10-24 --only x --x-top 25
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');

const arg = (name, def) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : def;
};
const DRY = process.argv.includes('--dry-run');
const ONLY = arg('only', 'all');
const X_TOP = Number(arg('x-top', 25));
const DAY = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 14;
const SINCE = new Date(arg('since', new Date(Date.now() - 61 * DAY).toISOString().slice(0, 10)));
const day = (d) => new Date(d).toISOString().slice(0, 10);

/** Consecutive windows from `since` to `until`, no gaps and no shared days. */
const windowsOf = (since, until, days = WINDOW_DAYS) => {
    const out = [];
    for (let s = +since; s <= +until; s += days * DAY) {
        out.push({ startDate: day(s), endDate: day(Math.min(s + (days - 1) * DAY, +until)) });
    }
    return out;
};

/** Their own words (no reposts) inside the period, most viewed first. */
const topPosts = (tweets, since, top, matches) => tweets
    .filter((t) => !t.is_repost && !/^RT @/.test(t.text || '') && new Date(t.created_at) >= since && matches(t.text))
    .sort((a, b) => (Number(b.metrics?.views) || 0) - (Number(a.metrics?.views) || 0))
    .slice(0, top);

const toPost = (t) => ({
    tweet_id: `x:keyword:${t.id}`,
    text: t.text,
    url: t.url,
    created_at: t.created_at,
    author: { handle: t.author_handle, display_name: t.author, profile_image_url: t.author_avatar || '', is_verified: !!t.verified, follower_count: 0 },
    media: t.media || [],
    engagement: {
        likes: Number(t.metrics?.like) || 0, retweets: Number(t.metrics?.retweet) || 0, replies: Number(t.metrics?.reply) || 0,
        views: Number(t.metrics?.views) || 0, quotes: Number(t.metrics?.quote) || 0,
    },
});

/** Two at a time: faster than one by one, and gentle on BluGate and the shared model. */
const inPairs = async (items, job) => {
    const queue = [...items];
    const worker = async () => { while (queue.length) await job(queue.shift()); };
    await Promise.all([worker(), worker()]);
};

async function main() {
    const Keyword = require('../src/models/Keyword');
    const Grievance = require('../src/models/Grievance');
    const GrievanceSource = require('../src/models/GrievanceSource');
    const grievanceService = require('../src/services/grievanceService');
    const rapidApiXService = require('../src/services/rapidApiXService');

    await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.DB_NAME });
    const keywords = await Keyword.find({ is_active: true }).lean();
    // An @handle means nothing in a Facebook search
    const fbKeywords = keywords.filter((k) => !k.keyword.startsWith('@'));
    const accounts = await GrievanceSource.find({ is_active: true, platform: 'x' }).lean();
    const windows = windowsOf(SINCE, new Date());
    const searches = fbKeywords.reduce((n, k) => n + grievanceService.generateKeywordVariants(k.keyword).length, 0) * windows.length;
    console.log(`Database "${process.env.DB_NAME}", from ${day(SINCE)} to ${day(Date.now())}`);
    if (ONLY !== 'x') console.log(`Facebook: ${fbKeywords.length} keywords x ${windows.length} windows = ${searches} searches`);
    if (ONLY !== 'facebook') console.log(`X: ${accounts.length} accounts, up to 600 posts read and ${X_TOP} kept from each`);
    if (DRY) { console.log('Dry run: nothing fetched, nothing written.'); return; }

    const before = await Grievance.countDocuments({});
    if (ONLY !== 'facebook') {
        await inPairs(accounts, async (a) => {
            try {
                const handle = String(a.handle).replace(/^@/, '');
                const { tweets } = await rapidApiXService.fetchAllUserTweetsSince(handle, SINCE, 600);
                const keep = topPosts(tweets, SINCE, X_TOP, (text) => grievanceService.textMatchesAnyKeyword(text, keywords));
                let saved = 0;
                for (const t of keep) if (await grievanceService.createGrievanceFromPost(toPost(t), 'x', a.handle)) saved += 1;
                console.log(`[X] ${a.handle}: read ${tweets.length}, saved ${saved}`);
            } catch (err) {
                console.error(`[X] ${a.handle}: ${err.message}`);
            }
        });
    }
    if (ONLY !== 'x') {
        const only = fbKeywords.map((k) => k.keyword);
        await inPairs(windows, async (dateRange) => {
            const r = await grievanceService.fetchKeywordGrievances('facebook', { only, dateRange });
            console.log(`[Facebook] ${dateRange.startDate} to ${dateRange.endDate}: ${r.newGrievances} new`);
        });
    }
    console.log(`Done. Mentions ${before} -> ${await Grievance.countDocuments({})}`);
}

module.exports = { windowsOf, topPosts };
if (require.main === module) {
    main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
}
