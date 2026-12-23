#!/usr/bin/env node
/**
 * seed_grievance_tracking.js
 * ─────────────────────────────────────────────────────────────────────
 * Seeds Mentions (grievance) tracking for the Punjab deployment, "Punjab
 * Political Watch" (client: the BJP in Punjab, in opposition to the AAP
 * government of Chief Minister Bhagwant Mann — complaints about any state
 * department or the AAP government are material for the client):
 *
 *   1. Tracked accounts (Grievances → Sources) — posts that TAG or MENTION
 *      these are fetched. 15 per platform (the app's cap). Added the same way
 *      the UI adds them: X handles are looked up through BluGate for the user
 *      id / name / avatar; Facebook pages are resolved to their numeric page id.
 *   2. Tracking keywords (Grievances → Tracking Keywords, also listed on the
 *      Settings page — both read the same `keywords` collection). Same shape the
 *      UI writes: category 'other', weight 75, party-wide, active; language
 *      'pa' for Gurmukhi script, 'hi' for Devanagari, 'en' for Latin text,
 *      'all' for @handles/#hashtags;
 *      `kind` handle / hashtag / keyword.
 *
 * Idempotent: existing accounts and keywords are left as they are (an inactive
 * keyword is re-activated). Nothing is deleted.
 *
 *   node scripts/seed_grievance_tracking.js --dry-run   show the plan, write nothing
 *   node scripts/seed_grievance_tracking.js             seed accounts + keywords
 *   node scripts/seed_grievance_tracking.js --keywords-only
 *   node scripts/seed_grievance_tracking.js --sources-only
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');

const Keyword = require('../src/models/Keyword');
const GrievanceSource = require('../src/models/GrievanceSource');

const DRY = process.argv.includes('--dry-run');
const ONLY_KW = process.argv.includes('--keywords-only');
const ONLY_SRC = process.argv.includes('--sources-only');
const MAX_SOURCES_PER_PLATFORM = 15; // mirrors grievanceController

/* ─── 1. Tracked accounts ───────────────────────────────────────────
 * Read from src/data/punjab_tracking_sources.json — an array of
 * { platform: 'x' | 'facebook', handle, display_name, designation } rows
 * (designation 'Party' ⇒ department 'Party', anything else ⇒ 'Government').
 * People tag these accounts when they praise, attack or complain to the AAP
 * Chief Minister, AAP Punjab, the state government's departments and Punjab
 * Police, and to the BJP / SAD / Congress Punjab leadership.
 * Each handle there is researched and documented by the data owner; edit that
 * file, not this script, to change the tracked set. At most
 * MAX_SOURCES_PER_PLATFORM per platform are added. Facebook rows may carry a
 * numeric page id instead of a slug; BluGate resolves slugs to the numeric id
 * and a page that does not resolve is skipped, never guessed. */
const SOURCES = require('../src/data/punjab_tracking_sources.json')
    .filter((s) => s && (s.platform === 'x' || s.platform === 'facebook') && s.handle);

/* ─── 2. Tracking keywords ──────────────────────────────────────────
 * The RESERVE list (not seeded) is src/data/tracking_keywords.json —
 * researched Punjab terms in English, romanised Punjabi, Gurmukhi and Hindi,
 * each with a direction and evidence. */
// The ONLY keywords that get seeded: the lean active set in
// src/data/active_keywords.json (its `groups`; `reserve` is not seeded). Every active keyword is a paid
// search on every fetch cycle. active_keywords.json's `reserve` and
// src/data/tracking_keywords.json are the RESERVE — not seeded; move a term
// into active_keywords.json, or add it in the UI, to switch it on.
const ACTIVE_KEYWORDS = Object.values(require('../src/data/active_keywords.json').groups).flat();

const kindOf = (kw) => (kw.startsWith('@') ? 'handle' : kw.startsWith('#') ? 'hashtag' : 'keyword');
const languageOf = (kw) => {
    if (kw.startsWith('@') || kw.startsWith('#')) return 'all';
    if (/[\u0A00-\u0A7F]/.test(kw)) return 'pa'; // Gurmukhi → Punjabi
    return /[ऀ-ॿ]/.test(kw) ? 'hi' : 'en';
};

const escapeRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function seedKeywords() {
    const out = { added: 0, reactivated: 0, kept: 0 };
    const seen = new Set();
    for (const raw of ACTIVE_KEYWORDS) {
        const keyword = String(raw).trim();
        const kind = kindOf(keyword);
        const dedupe = `${kind}:${keyword.toLowerCase()}`;
        if (!keyword || seen.has(dedupe)) continue;
        seen.add(dedupe);

        const existing = await Keyword.findOne({
            keyword: { $regex: new RegExp(`^${escapeRx(keyword)}$`, 'i') },
            kind,
            constituency: null,
        });
        if (existing) {
            if (!existing.is_active) {
                out.reactivated += 1;
                if (!DRY) { existing.is_active = true; await existing.save(); }
                console.log(`  REACTIVATE ${kind.padEnd(8)} ${keyword}`);
            } else {
                out.kept += 1;
            }
            continue;
        }
        out.added += 1;
        console.log(`  ADD        ${kind.padEnd(8)} ${languageOf(keyword).padEnd(3)} ${keyword}`);
        if (!DRY) {
            await Keyword.create({
                keyword,
                kind,
                category: 'other',
                language: languageOf(keyword),
                weight: 75,
                is_party_wide: true,
                constituency: null,
                is_active: true,
                owner_user_id: 'system_seed',
            });
        }
    }
    return out;
}

async function seedSources() {
    // Loaded lazily: they reach BluGate, which the keyword-only path never needs.
    const grievanceService = require('../src/services/grievanceService');
    const rapidApiFacebookService = require('../src/services/rapidApiFacebookService');
    const out = { added: 0, kept: 0, skipped_cap: 0, lookup_failed: 0 };

    for (const s of SOURCES) {
        const clean = s.handle.replace(/^@/, '').trim();
        const existing = await GrievanceSource.findOne({
            platform: s.platform,
            $or: [
                { handle: { $regex: new RegExp(`^@?${escapeRx(clean)}$`, 'i') } },
                { display_name: s.display_name },
            ],
        });
        if (existing) { out.kept += 1; console.log(`  KEEP   ${s.platform.padEnd(8)} ${s.handle}`); continue; }

        const count = await GrievanceSource.countDocuments({ platform: s.platform });
        if (count >= MAX_SOURCES_PER_PLATFORM) {
            out.skipped_cap += 1;
            console.log(`  SKIP   ${s.platform.padEnd(8)} ${s.handle} — ${MAX_SOURCES_PER_PLATFORM} ${s.platform} accounts already tracked`);
            continue;
        }

        let profile = null;
        let finalHandle = s.platform === 'x' ? `@${clean}` : clean;
        if (!DRY) {
            try {
                if (s.platform === 'x') {
                    profile = await grievanceService.fetchUserProfile(clean);
                } else {
                    profile = await rapidApiFacebookService.fetchPageDetails(clean);
                    if (profile?.id) finalHandle = String(profile.id);
                }
            } catch (err) {
                console.warn(`    lookup failed for ${s.handle}: ${err.message}`);
            }
            if (!profile) {
                out.lookup_failed += 1;
                console.log(`  SKIP   ${s.platform.padEnd(8)} ${s.handle} — profile lookup failed; not saved (check the handle, or add it from the UI)`);
                continue;
            }
        }

        out.added += 1;
        console.log(`  ADD    ${s.platform.padEnd(8)} ${s.handle}${finalHandle !== s.handle && finalHandle !== `@${clean}` ? ` → ${finalHandle}` : ''}${DRY ? '' : ' (profile found)'}`);
        if (!DRY) {
            await GrievanceSource.create({
                handle: finalHandle,
                display_name: s.display_name || profile?.name || clean,
                profile_image_url: profile?.profileImageUrl || profile?.image,
                x_user_id: s.platform === 'x' ? profile?.id : undefined,
                is_verified: profile?.isVerified || profile?.is_verified || false,
                department: s.designation === 'Party' ? 'Party' : 'Government',
                designation: s.designation,
                platform: s.platform,
                created_by: 'system_seed',
            });
        }
    }
    return out;
}

(async () => {
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI missing in backend/.env');
    await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.DB_NAME });
    console.log(`${DRY ? '[DRY RUN] ' : ''}Seeding Mentions tracking into db "${process.env.DB_NAME}"\n`);

    if (!ONLY_KW) {
        console.log('Tracked accounts:');
        const s = await seedSources();
        console.log(`  → added ${s.added}, already there ${s.kept}, skipped (cap) ${s.skipped_cap}${DRY ? '' : `, profile lookups failed ${s.lookup_failed}`}\n`);
    }
    if (!ONLY_SRC) {
        console.log('Tracking keywords:');
        const k = await seedKeywords();
        console.log(`  → added ${k.added}, re-activated ${k.reactivated}, already there ${k.kept}\n`);
    }
    console.log(DRY ? 'Dry run — nothing written.' : 'Done. The Mentions auto-fetch picks these up on its next run (every 10–30 min).');
    await mongoose.disconnect();
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
