#!/usr/bin/env node
/**
 * review_queue.js — export every post not yet human-reviewed (pending, never
 * analysed, or model-analysed), for a human
 * to read and label (see review_apply.js for the labels format).
 *
 *   node scripts/review_queue.js                 → goasaga/reports/punjab_review/queue_NN.json (100 per file)
 *   node scripts/review_queue.js --batch 150
 *   node scripts/review_queue.js --news          → news articles only
 *
 * Read-only.
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const Source = require('../src/models/Source');

const argv = process.argv.slice(2);
const BATCH = Number((argv[argv.indexOf('--batch') + 1]) || 100) || 100;
const NEWS = argv.includes('--news');
const OUT = path.resolve(__dirname, '../../../reports/punjab_review');
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };

async function main() {
    await connectDB();
    const sides = new Map();
    for (const r of require('../src/data/sources_list.json')) sides.set(String(r.identifier).toLowerCase(), r.side || r.group || '');

    // Raw collections: manual_review is not in the Mongoose schemas, and a
    // strict query would silently drop the filter.
    const items = [];
    const sources = new Map((await Source.find({}).lean()).map((s) => [s.id, s]));
    if (NEWS) {
        for (const a of await mongoose.connection.db.collection('newsarticles').find({ manual_review: { $exists: false } }).sort({ published_date: -1 }).toArray()) {
            items.push({
                kind: 'article', id: String(a._id), platform: 'news', author: a.source_name || a.source_domain || '', date: a.published_date,
                text: clip([a.title, a.summary === a.title ? '' : a.summary, a.content].filter(Boolean).join(' | '), 700),
            });
        }
    }
    if (!NEWS) for (const c of await mongoose.connection.db.collection('contents').find({ manual_review: { $exists: false } }).sort({ published_at: -1 }).toArray()) {
        const src = sources.get(c.source_id) || {};
        items.push({
            kind: 'content', id: c.id, platform: c.platform,
            author: c.author_handle || src.identifier || '', author_side: sides.get(String(src.identifier || '').toLowerCase()) || '',
            date: c.published_at, text: clip(`${c.text || ''} ${c.scraped_content || ''}`, 1200),
            quoted: c.quoted_content && c.quoted_content.text ? clip(c.quoted_content.text, 300) : undefined,
        });
    }
    if (!NEWS) for (const g of await mongoose.connection.db.collection('grievances').find({ is_active: true, manual_review: { $exists: false } }).sort({ post_date: -1 }).toArray()) {
        const reply = g.context && g.context.in_reply_to;
        items.push({
            kind: 'grievance', id: g.id, platform: g.platform,
            author: (g.posted_by && g.posted_by.handle) || '', tagged: g.tagged_account || undefined,
            date: g.post_date, text: clip(g.content && (g.content.full_text || g.content.text), 1200),
            reply_to: reply && reply.content && reply.content.text ? `@${(reply.posted_by && reply.posted_by.handle) || '?'}: ${clip(reply.content.text, 300)}` : undefined,
            location: (g.detected_location && g.detected_location.constituency) || undefined,
        });
    }

    fs.mkdirSync(OUT, { recursive: true });
    for (const f of fs.readdirSync(OUT)) if (/^queue_\d+\.json$/.test(f)) fs.unlinkSync(path.join(OUT, f));
    let n = 0;
    for (let i = 0; i < items.length; i += BATCH) {
        n += 1;
        fs.writeFileSync(path.join(OUT, `queue_${String(n).padStart(2, '0')}.json`), JSON.stringify(items.slice(i, i + BATCH), null, 1));
    }
    const k = items.reduce((o, x) => { o[x.kind] = (o[x.kind] || 0) + 1; return o; }, {});
    console.log(`[review_queue] ${items.length} pending (${JSON.stringify(k)}) → ${n} file(s) in ${OUT}`);
    await mongoose.disconnect();
    process.exit(0);
}

main().catch(async (err) => { console.error(err); try { await mongoose.disconnect(); } catch (_) { /* */ } process.exit(1); });
