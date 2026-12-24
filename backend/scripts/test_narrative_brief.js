#!/usr/bin/env node
/**
 * test_narrative_brief — the Narrative Brief must match the database, for any period.
 *
 * Read-only. Counts are taken again here with plain queries, not with the report's code,
 * then compared. The PDF is rendered and every page is measured for cut or overlapping text.
 *
 *   npm run test:narrative                          the periods below
 *   npm run test:narrative -- 2026-12-01:2026-12-07  your own (also saves the PDF with --save=<folder>)
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env'), quiet: true });
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const puppeteer = require('puppeteer');
const { buildNarrativeBrief, parsePeriod } = require('../src/services/narrativeBriefService');
const { buildNarrativeBriefHtml } = require('../src/utils/narrativeBriefHtml');
const { htmlToPdf } = require('../src/controllers/briefPdfController');
const { embedFonts } = require('../src/utils/pdfFonts');
const { scopedCollection } = require('../src/utils/verticalScope');

let pass = 0; let fail = 0;
const t = (name, ok, detail) => { if (ok) pass += 1; else { fail += 1; console.log(`  FAIL   ${name}${detail === undefined ? '' : ` — ${detail}`}`); } };
const day = (n) => new Date(Date.now() + 5.5 * 3600000 - n * 86400000).toISOString().slice(0, 10);
const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);

/** The same period, counted straight from the collections. */
const recount = async (from, to) => {
    const db = mongoose.connection.db;
    const when = { $gte: new Date(`${from}T00:00:00+05:30`), $lte: new Date(`${to}T23:59:59.999+05:30`) };
    const [g, c, n] = await Promise.all([
        scopedCollection(db, 'grievances').find({ post_date: when, is_active: { $ne: false } }).project({ tweet_url: 1, 'analysis.political_stance': 1, engagement: 1, post_date: 1 }).toArray(),
        scopedCollection(db, 'contents').find({ published_at: when }).project({ id: 1, content_url: 1, engagement: 1, published_at: 1 }).toArray(),
        scopedCollection(db, 'newsarticles').find({ published_date: when }).project({ source_url: 1, political_stance: 1, published_date: 1 }).toArray(),
    ]);
    const an = new Map((await db.collection('analyses').find({ content_id: { $in: c.map((x) => x.id) } }).project({ content_id: 1, 'llm_analysis.political_stance': 1 }).sort({ _id: 1 }).toArray()).map((a) => [a.content_id, a.llm_analysis?.political_stance]));
    const rows = [
        ...g.map((x) => ({ url: x.tweet_url, stance: x.analysis?.political_stance, at: x.post_date, e: x.engagement, news: false })),
        ...c.map((x) => ({ url: x.content_url, stance: an.get(x.id), at: x.published_at, e: x.engagement, news: false })),
        ...n.map((x) => ({ url: x.source_url, stance: x.political_stance, at: x.published_date, news: true })),
    ];
    const byUrl = new Map(); const all = [];
    for (const r of rows) {
        const k = String(r.url || '').toLowerCase().replace(/\/$/, '');
        if (k && byUrl.has(k)) continue; // the same post saved as a mention and from a monitored profile
        if (k) byUrl.set(k, r);
        if (r.stance && r.stance !== 'unrelated') all.push(r);
    }
    const links = new Map(); for (const r of rows) links.set(r.url, [...(links.get(r.url) || []), r]);
    return { all, links };
};

const checkData = (label, d, real) => {
    const n = (st) => real.all.filter((r) => r.stance === st).length;
    const T = d.totals;
    t(`${label} posts`, T.posts === real.all.filter((r) => !r.news).length, `${T.posts} vs ${real.all.filter((r) => !r.news).length}`);
    t(`${label} headlines`, T.headlines === real.all.filter((r) => r.news).length, `${T.headlines} vs ${real.all.filter((r) => r.news).length}`);
    t(`${label} supporting = pro_target`, T.supporting === n('pro_target'), `${T.supporting} vs ${n('pro_target')}`);
    t(`${label} criticising = anti_target`, T.criticising === n('anti_target'), `${T.criticising} vs ${n('anti_target')}`);
    t(`${label} speakers add up`, sum(d.voices, (v) => v.pos) === T.supporting && sum(d.voices, (v) => v.neg) === T.criticising);
    t(`${label} platforms add up`, sum(d.platforms, (v) => v.pos + v.neg) === T.supporting + T.criticising);
    t(`${label} chart adds up`, sum(d.trend.rows, (v) => v.pos) === T.supporting && sum(d.trend.rows, (v) => v.neg) === T.criticising);
    t(`${label} at least one instance`, d.positive.length + d.negative.length > 0);
    const s = T.support_share; t(`${label} shares make 100%`, !d.positive.length || Math.abs(s.party + s.public + s.media - 100) <= 1, JSON.stringify(s));
    const quoted = new Set();
    for (const i of [...d.positive, ...d.negative]) {
        const id = `${label} ${i.code} ${i.title}`; const want = i.side === 'pos' ? 'pro_target' : 'anti_target';
        t(`${id}: posts + headlines = items`, i.posts + i.headlines === i.items);
        t(`${id}: speakers = items`, sum(Object.values(i.speakers), (v) => v) === i.items);
        t(`${id}: no more items than its side has`, i.items <= (i.side === 'pos' ? T.supporting : T.criticising));
        t(`${id}: accounts <= items`, i.accounts > 0 && i.accounts <= i.items);
        t(`${id}: has text and an example`, i.about.length > 20 && i.examples.length > 0, `${i.about.length} chars, ${i.examples.length} examples`);
        for (const e of i.examples) {
            const saved = real.links.get(e.url) || [];
            t(`${id}: example is a real post of the period`, saved.length > 0, e.url);
            if (!saved.length) continue;
            t(`${id}: example has the right stance`, saved.some((r) => r.stance === want), `${e.text} (${saved[0].stance})`);
            t(`${id}: example date`, saved.some((r) => new Date(new Date(r.at).getTime() + 5.5 * 3600000).toISOString().slice(0, 10) === e.day));
            if (!saved[0].news) t(`${id}: example interactions`, saved.some((r) => e.eng === likes(r.e)), `${e.eng} vs ${saved.map((r) => likes(r.e))}`);
            t(`${id}: example quoted once`, !quoted.has(e.url), e.url); quoted.add(e.url);
        }
    }
    checkAdvice(label, d, real);
};

const likes = (x = {}) => (x.likes || 0) + (x.retweets || 0) + (x.replies || x.comments || 0);
const indiaDay = (at) => new Date(new Date(at).getTime() + 5.5 * 3600000).toISOString().slice(0, 10);
/** Titles, messages, replies and next steps: all there, and all from posts of this period. */
const checkAdvice = (label, d, real) => {
    const fromPeriod = (id, src) => {
        const saved = real.links.get(src.url) || [];
        t(`${id}: comes from a supporting post of the period`, saved.some((r) => r.stance === 'pro_target' && indiaDay(r.at) === src.day), `${src.url} ${saved.map((r) => r.stance)}`);
    };
    const said = new Set(); const top = Math.max(0, ...real.all.filter((r) => r.stance === 'anti_target').map((r) => likes(r.e)));
    for (const i of [...d.positive, ...d.negative]) {
        const id = `${label} ${i.code} ${i.title}`; const pos = i.side === 'pos';
        for (const k of pos ? ['title', 'short', 'message', 'how'] : ['title', 'short', 'turn', 'reply', 'avoid']) t(`${id}: has "${k}"`, typeof i[k] === 'string' && i[k].trim().length > 1, i[k]);
        const line = pos ? i.message : i.turn;
        t(`${id}: "${line}" used once`, !said.has(line)); said.add(line);
        t(`${id}: the line is not about a rival`, i.message_kind === 'post' || !/\bAAP\b|congress|\bmann\b|kejriwal/i.test(line), line);
        if (pos || i.source) fromPeriod(id, i.source);
        for (const [, n] of (pos ? i.how : i.reply).matchAll(/(?:of|all) (?:the )?(\d+) (?:items|posts)/gi)) t(`${id}: counts in the advice`, [i.items, i.posts].includes(Number(n)), `${n} vs ${i.items}/${i.posts}`);
        const seen = i.avoid?.match(/already has ([\d,]+) interactions/);
        if (seen) { const n = Number(seen[1].replace(/,/g, '')); t(`${id}: "Avoid" names a real critical post`, n <= top && real.all.some((r) => r.stance === 'anti_target' && likes(r.e) === n), n); }
    }
    for (const r of d.districts?.table || []) {
        t(`${label} ${r.name}: has a next step`, r.step?.verb && r.step.text?.length > 5);
        if (r.step.day) fromPeriod(`${label} ${r.name} next step`, r.step);
    }
};

const checkPages = async (label, html, pdf, browser) => {
    t(`${label} is a PDF`, pdf.subarray(0, 4).toString() === '%PDF' && pdf.length > 100000);
    const text = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/data:image[^"]+/g, '').replace(/<[^>]+>/g, ' ');
    const bad = text.match(/undefined|\bNaN\b|\bnull\b|\[object|\{[PN]:|\b[Nn]o data|not available|not checked|data is not/);
    t(`${label} no leftovers in the text`, !bad, bad && bad[0]);
    const codes = new Set([...text.matchAll(/\b([PN]\d+) /g)].map((m) => m[1])); const refs = [...text.matchAll(/\(([PN]\d+)\)/g)].map((m) => m[1]);
    t(`${label} every (P1)-style reference exists`, refs.every((r) => codes.has(r)), refs.filter((r) => !codes.has(r)).join());
    const page = await browser.newPage();
    await page.setContent(embedFonts(html), { waitUntil: 'load' });
    const found = await page.evaluate(() => [...document.querySelectorAll('section')].map((s, k) => {
        const foot = s.querySelector('footer').getBoundingClientRect(); const box = s.querySelector('.fit').getBoundingClientRect();
        const cut = [...s.querySelectorAll('.bx,.bc,.br,.card,.bt h3,.who,.wt,td,.pt b,.tl')].filter((e) => e.clientWidth && (e.scrollWidth > e.clientWidth + 1 || (getComputedStyle(e).overflow === 'hidden' && e.scrollHeight > e.clientHeight + 2)));
        return { page: k + 1, scale: (foot.top - box.top - 6) / box.height, cut: cut.map((e) => e.textContent.slice(0, 50)) };
    }));
    await page.close();
    // The renderer shrinks a long page by up to a fifth; more than a tenth would look different.
    for (const f of found) { t(`${label} page ${f.page} fits`, f.scale > 0.9, `needs ${Math.round(f.scale * 100)}%`); t(`${label} page ${f.page} no cut text`, !f.cut.length, f.cut.join(' | ')); }
    return found.length;
};

(async () => {
    const args = process.argv.slice(2); const save = args.find((a) => a.startsWith('--save='))?.slice(7);
    const own = args.filter((a) => /^\d{4}-\d\d-\d\d:\d{4}-\d\d-\d\d$/.test(a)).map((a) => a.split(':'));
    for (const [f, to] of [['2026-02-30', '2026-03-01'], ['2026-12-10', '2026-12-01'], ['', ''], ['2020-01-01', '2026-01-01'], ['2026-12-1', '2026-12-05']]) {
        let err = null; try { parsePeriod(f, to); } catch (e) { err = e; }
        t(`refuses ${f || '(empty)'} to ${to || '(empty)'}`, err?.status === 400);
    }
    t('one day is one day', parsePeriod('2026-12-24', '2026-12-24').days === 1);
    t('days are India days', parsePeriod('2026-12-24', '2026-12-24').start.toISOString() === '2026-12-23T18:30:00.000Z');

    await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.DB_NAME });
    const periods = own.length ? own : [[day(1), day(1)], [day(6), day(0)], [day(29), day(0)], [day(61), day(0)]];
    const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'], ...(process.env.BRIEF_PDF_CHROME_PATH ? { executablePath: process.env.BRIEF_PDF_CHROME_PATH } : {}) });
    for (const [f, to] of periods) {
        const label = `${f}..${to}`; const t0 = Date.now(); const before = fail;
        // eslint-disable-next-line no-await-in-loop
        const [d, real] = await Promise.all([buildNarrativeBrief({ from: f, to }), recount(f, to)]);
        const t1 = Date.now(); const html = buildNarrativeBriefHtml(d);
        // eslint-disable-next-line no-await-in-loop
        const pdf = await htmlToPdf(html, { layout: 'brief', fit: true }); const t2 = Date.now();
        checkData(label, d, real);
        // eslint-disable-next-line no-await-in-loop
        const pages = await checkPages(label, html, pdf, browser);
        if (save) fs.writeFileSync(path.join(save, `Narrative-Brief_${f}_${to}.pdf`), pdf);
        console.log(`${fail === before ? 'ok  ' : 'FAIL'} ${label}: ${d.totals.posts} posts, ${d.totals.headlines} headlines, ${d.totals.supporting} for, ${d.totals.criticising} against, P${d.positive.length} N${d.negative.length}, ${pages} pages (data ${t1 - t0} ms, PDF ${t2 - t1} ms)`);
    }
    await browser.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
