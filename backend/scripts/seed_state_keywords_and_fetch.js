/**
 * seed_state_keywords_and_fetch.js
 * ─────────────────────────────────────────────────────────────────────
 * One-shot bootstrap of the Keyword collection for the Punjab deployment,
 * "Punjab Political Watch" (client: the BJP in Punjab, in opposition to the AAP
 * government of Chief Minister Bhagwant Mann): the active set in
 * src/data/active_keywords.json — the AAP government by name, its failures and
 * scandals, hot public issues, AAP schemes and promises, the BJP client's own
 * names and attack lines against the BJP / Centre — in English, romanised
 * Punjabi, Gurmukhi and Hindi. Other terms are in the reserve
 * (active_keywords.json `reserve` and src/data/tracking_keywords.json), not seeded.
 * Idempotent — re-running is safe.
 *
 * Monitored ACCOUNTS are seeded separately: `npm run seed:sources`.
 *
 * With --fetch, runs grievanceService.fetchKeywordGrievances for an
 * immediate pull instead of waiting for the scheduler.
 *
 *   node backend/scripts/seed_state_keywords_and_fetch.js
 *   node backend/scripts/seed_state_keywords_and_fetch.js --fetch
 *   node backend/scripts/seed_state_keywords_and_fetch.js --fetch --platform x
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');

const Keyword = require('../src/models/Keyword');

const RUN_FETCH = process.argv.includes('--fetch');
const platformArgIdx = process.argv.indexOf('--platform');
const PLATFORM = platformArgIdx >= 0 ? process.argv[platformArgIdx + 1] : null;

// The ONLY keywords that get seeded: the lean active set in
// src/data/active_keywords.json (its `groups`). Every active keyword is a paid
// search on every fetch cycle. Its `reserve` and
// src/data/tracking_keywords.json are the RESERVE — not seeded; move a term
// into active_keywords.json, or add it in the UI, to switch it on.
const ACTIVE_KEYWORDS = Object.values(require('../src/data/active_keywords.json').groups).flat();

const languageOf = (kw) => {
    if (kw.startsWith('@') || kw.startsWith('#')) return 'all';
    if (/[\u0A00-\u0A7F]/.test(kw)) return 'pa'; // Gurmukhi → Punjabi
    return /[\u0900-\u097F]/.test(kw) ? 'hi' : 'en';
};

async function upsertKeywords() {
    let added = 0, reactivated = 0, kept = 0;
    for (const raw of ACTIVE_KEYWORDS) {
        const kw = String(raw).trim();
        if (!kw) continue;
        let kind = 'keyword';
        if (kw.startsWith('@')) kind = 'handle';
        else if (kw.startsWith('#')) kind = 'hashtag';

        const existing = await Keyword.findOne({
            keyword: { $regex: new RegExp(`^${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
            kind,
            constituency: null,
        });
        if (existing) {
            if (!existing.is_active) {
                existing.is_active = true;
                await existing.save();
                reactivated += 1;
            } else {
                kept += 1;
            }
            continue;
        }
        await Keyword.create({
            keyword: kw,
            kind,
            category: 'other',
            language: languageOf(kw),
            is_party_wide: true,
            constituency: null,
            is_active: true,
            owner_user_id: 'system_seed',
            weight: 75,
        });
        added += 1;
    }
    return { added, reactivated, kept };
}

async function main() {
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI missing');
    const dbName = process.env.DB_NAME ? String(process.env.DB_NAME).trim() : undefined;
    await mongoose.connect(process.env.MONGODB_URI, dbName ? { dbName } : undefined);
    console.log(`[seed-pb] connected (db=${dbName || 'default'})`);

    const summary = await upsertKeywords();
    console.log('[seed-pb] keywords:', summary);

    if (RUN_FETCH) {
        const grievanceService = require('../src/services/grievanceService');
        console.log(`[seed-pb] running fetchKeywordGrievances(${PLATFORM ? `'${PLATFORM}'` : 'null /* ALL platforms */'})`);
        const t0 = Date.now();
        try {
            const result = await grievanceService.fetchKeywordGrievances(PLATFORM);
            console.log('[seed-pb] fetch result:', result, 'ms:', Date.now() - t0);
        } catch (err) {
            console.error('[seed-pb] fetch failed:', err.message);
        }
    } else {
        console.log('[seed-pb] (skip fetch — re-run with --fetch to pull content immediately)');
    }

    await mongoose.disconnect();
    console.log('[seed-pb] done');
}

main().catch((err) => { console.error('[seed-pb] failed:', err); process.exit(1); });
