/**
 * narrativeBriefService — data for the Narrative Brief: "positive and negative instances"
 * of the client party for any period, from the posts and headlines in the app.
 *
 *   positive  = stance pro_target   (direct support or praise for the party)
 *   negative  = stance anti_target  (direct criticism of the party)
 * Criticism of a rival is neither; it is not counted here.
 *
 * Every number is a count of rows in the period, so it can be checked in the app.
 * How a subject is recognised: config/narrativeTopics.js. Titles, messages, replies and next
 * steps are all built from the posts of the period (adviseAll below), never from fixed text. Page layout:
 * utils/narrativeBriefHtml.js.
 */
const mongoose = require('mongoose');
const { scopedCollection } = require('../utils/verticalScope');
const { stateDistrictMap } = require('../utils/geoPaths');
const { locateDistricts } = require('./districtLocator');
const { speakerOf } = require('./narrativeSpeakers');
const translationService = require('./translationService');
const { claimOf, isClean, isStatement } = require('./narrativeClaims');
const { POSITIVE, NEGATIVE } = require('../config/narrativeTopics');

const MAX_POS = 10; const MAX_NEG = 8;
const MAX_DAYS = 400;
const DAY = 86400000;
const PLATFORM = { x: 'X', twitter: 'X', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube' };

const num = (v) => Number(v) || 0;
const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const istDay = (d) => new Date(new Date(d).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const countBy = (list, f) => { const m = new Map(); for (const x of list) { const k = f(x); if (k != null) m.set(k, (m.get(k) || 0) + 1); } return m; };
const top = (map) => [...map.entries()].sort((a, b) => b[1] - a[1] || (String(a[0]) < String(b[0]) ? -1 : 1));
const badRequest = (message) => Object.assign(new Error(message), { status: 400 });

const parsePeriod = (from, to) => {
    const rx = /^\d{4}-\d{2}-\d{2}$/;
    if (!rx.test(String(from)) || !rx.test(String(to))) throw badRequest('Choose a start date and an end date.');
    // Report days are India days.
    const start = new Date(`${from}T00:00:00.000+05:30`); const end = new Date(`${to}T23:59:59.999+05:30`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || istDay(start) !== from || istDay(end) !== to) throw badRequest('That date does not exist.');
    if (end < start) throw badRequest('The end date must be on or after the start date.');
    const days = Math.round((end - start) / DAY);
    if (days > MAX_DAYS) throw badRequest(`Choose a period of up to ${MAX_DAYS} days.`);
    return { start, end, days };
};

/* ── the English line that describes a post ───────────────────────────── */
const INDIC = /[\u0900-\u0DFF]/;
/** The moderation note the model writes: about safety, not about the post. */
const BOILERPLATE = /harmful|hate speech|\bthreats?\b.*\b(or|and)\b|misinformation|no clear target|no specific target|neutral (statement|announcement|discussion|activit)/i;
/** "The text criticizes X …" → "Criticizes X …" */
const plainReading = (s) => {
    const t = squash(s).replace(/^(the|this) (text|post|article|message|content|tweet|headline)( is)? /i, '').split(/(?<=[.!?]) /)[0];
    return t ? t[0].toUpperCase() + t.slice(1) : '';
};
const cleanPost = (s) => squash(String(s || '').replace(/https?:\/\/\S+/g, '').replace(/Media Count: \d+/g, '').replace(/(^|\s)RT @\w+:/g, ' ').replace(/[@#][\p{L}\p{M}\p{N}_]+/gu, ' ').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ' ')).replace(/^[\s.,:;|–-]+/, '');
const firstSentence = (s, max = 150) => {
    const t = cleanPost(s); const one = t.split(/(?<=[.!?।])\s/)[0];
    const c = one.length >= 25 ? one : t;
    return c.length <= max ? c : `${c.slice(0, max).replace(/\s+\S*$/, '')}…`;
};
/** Remarks a reviewer adds for the label ("positive party publicity") do not belong in a report. */
const REMARK = /(publicity|\bpositive\b|favourabl|good news|bad news|\bblow\b|warm support|open support|direct (support|praise|publicity)|clear (praise|support|show)|praise (for|of)|a (gain|loss) for|credits? the union|personal (dig|attack)|prais(es|ing) (a |the )?(bjp|leader|party)|direct (insult|attack)|(attacks?|attacking|hits?|hitting|criticis(es|ing|m of)) (the |on )?(bjp|alliance|party|both)|(so|which) (it|bjp|supports|is|credits|praises|promotes|directly|reads|hurts)|accusing the party|ridiculing|implying|showing the party|party promotion|our side|an accusation|criticism of|aimed at|mild|both parties)/i;
const tidy = (s) => {
    let t = squash(s);
    for (let i = 0; i < 2; i += 1) {
        const m = t.match(/^(.{24,})[;,] ([^;,]+)\.?$/);
        if (!m || !REMARK.test(m[2])) break;
        t = m[1];
    }
    return /[.!?…”"]$/.test(t) ? t : `${t}.`;
};

/* ── load ─────────────────────────────────────────────────────────────── */
const load = async ({ start, end }) => {
    const db = mongoose.connection.db;
    const [mentions, posts, news, tracked] = await Promise.all([
        scopedCollection(db, 'grievances').find(
            { post_date: { $gte: start, $lte: end }, is_active: { $ne: false } },
            { projection: {
                id: 1, post_date: 1, platform: 1, tweet_url: 1, engagement: 1, tagged_account: 1, posted_by: 1, 'content.text': 1, 'content.full_text': 1, manual_review: 1,
                'analysis.topic': 1, 'analysis.political_stance': 1, 'analysis.explanation': 1, 'analysis.political_reasoning': 1, 'analysis.llm_analysis.target_entity': 1,
            } },
        ).toArray(),
        scopedCollection(db, 'contents').find(
            { published_at: { $gte: start, $lte: end } },
            { projection: { id: 1, published_at: 1, platform: 1, content_url: 1, engagement: 1, author: 1, author_handle: 1, text: 1, manual_review: 1 } },
        ).toArray(),
        scopedCollection(db, 'newsarticles').find(
            { published_date: { $gte: start, $lte: end } },
            { projection: { published_date: 1, source_name: 1, source_url: 1, title: 1, title_english: 1, political_stance: 1, campaign_topic: 1, sentiment_reasoning: 1, sentiment_target: 1, manual_review: 1 } },
        ).toArray(),
        scopedCollection(db, 'grievancesources').find({ is_active: { $ne: false } }, { projection: { handle: 1, display_name: 1 } }).toArray(),
    ]);
    const analyses = new Map();
    const ids = posts.map((p) => p.id);
    for (let i = 0; i < ids.length; i += 5000) {
        // eslint-disable-next-line no-await-in-loop
        const rows = await db.collection('analyses').find(
            { content_id: { $in: ids.slice(i, i + 5000) } },
            { projection: { content_id: 1, topic: 1, 'llm_analysis.topic': 1, explanation: 1, 'llm_analysis.political_stance': 1, 'llm_analysis.political_reasoning': 1, 'llm_analysis.target_entity': 1 } },
        ).sort({ _id: 1 }).toArray();
        for (const a of rows) analyses.set(a.content_id, a);
    }
    return { mentions, posts, news, tracked, analyses };
};

const cleanUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');
const outletName = (s) => {
    const t = squash(s).replace(/^www\./i, '').replace(/ Hindi Punjab$/, ' Hindi');
    const known = { cityairnews: 'City Air News', yespunjab: 'Yes Punjab' }[t.toLowerCase()];
    return known || t || 'News site';
};

const normalise = ({ mentions, posts, news, analyses }) => {
    const items = []; const seen = new Set();
    const add = (x) => {
        // The same post can arrive both as a mention and from a monitored profile.
        const u = x.url.replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.|m\.)?(twitter|x)\.com/i, 'x').toLowerCase();
        const k = u && !/watch$|permalink\.php$|story\.php$/.test(u) ? u : x.id;
        if (seen.has(k)) return;
        seen.add(k);
        const reviewedLine = x.reviewed && !/does not (contain|include|express)|no (clear|specific) target/i.test(x.explanation) ? squash(x.explanation) : '';
        const reading = BOILERPLATE.test(x.reading || '') ? '' : plainReading(x.reading);
        x.line = reviewedLine || reading;
        x.speaker = speakerOf({ kind: x.kind, handle: x.handle, name: x.name, why: x.line, stance: x.stance });
        items.push(x);
    };
    for (const g of mentions) {
        const a = g.analysis || {}; const e = g.engagement || {};
        add({ id: g.id, kind: 'post', day: istDay(g.post_date), platform: PLATFORM[g.platform] || 'Social', url: cleanUrl(g.tweet_url), handle: g.posted_by?.handle || '', name: g.posted_by?.display_name || '',
            tagged: String(g.tagged_account || '').replace(/^@/, '').toLowerCase(), text: squash(g.content?.full_text || g.content?.text), stance: a.political_stance, topic: a.topic || '', explanation: a.explanation || '', reading: a.political_reasoning || '', target: a.llm_analysis?.target_entity || '',
            eng: num(e.likes) + num(e.retweets) + num(e.replies), reviewed: !!g.manual_review });
    }
    for (const c of posts) {
        const a = analyses.get(c.id) || {}; const e = c.engagement || {};
        add({ id: c.id, kind: 'post', day: istDay(c.published_at), platform: PLATFORM[c.platform] || 'Social', url: cleanUrl(c.content_url), handle: c.author_handle || '', name: c.author || '', tagged: '',
            text: squash(c.text), stance: a.llm_analysis?.political_stance, topic: a.topic || a.llm_analysis?.topic || '', explanation: a.explanation || '', reading: a.llm_analysis?.political_reasoning || '', target: a.llm_analysis?.target_entity || '',
            eng: num(e.likes) + num(e.retweets) + num(e.comments), reviewed: !!c.manual_review });
    }
    for (const n of news) {
        const title = squash(n.title_english || n.title); const outlet = outletName(n.source_name);
        add({ id: String(n._id), kind: 'news', day: istDay(n.published_date), platform: 'News', url: cleanUrl(n.source_url), handle: outlet, name: outlet, tagged: '', text: squash(n.title), title: INDIC.test(title) ? '' : title,
            stance: n.political_stance, topic: n.campaign_topic || '', explanation: n.sentiment_reasoning || '', reading: n.sentiment_reasoning || '', target: n.sentiment_target || '', eng: 0, reviewed: !!n.manual_review });
    }
    // Rows with no stance yet are still waiting for analysis; "unrelated" is not about Punjab politics.
    return { items: items.filter((x) => x.stance && x.stance !== 'unrelated'), waiting: items.filter((x) => !x.stance).length };
};

/** English wording for sided posts that have no usable line yet (free translation, cached; a failure is skipped). */
const fillLines = async (items) => {
    const need = items.filter((x) => !x.line || (!x.reviewed && !x.english));
    const indic = need.filter((x) => INDIC.test(x.text)).sort((a, b) => b.eng - a.eng).slice(0, 80);
    // Google sometimes stops answering; the report must not wait for it.
    const until = Date.now() + 15000;
    const inTime = (p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('timeout')), 5000); })]).finally(() => clearTimeout(t)); };
    const queue = [...indic];
    await Promise.all(Array.from({ length: 6 }, async () => {
        while (queue.length && Date.now() < until) {
            const x = queue.shift();
            // eslint-disable-next-line no-await-in-loop
            try { x.english = cleanPost(await inTime(translationService.translate(cleanPost(x.text).slice(0, 400), 'en'))); } catch { /* keep the reading */ }
        }
    }));
    for (const x of need) {
        if (!INDIC.test(x.text)) x.english = cleanPost(x.text);
        if (!x.line) x.line = x.english ? firstSentence(x.english) : '';
    }
};

/* ── subjects ─────────────────────────────────────────────────────────── */
const evidenceText = (x) => `${x.line} ${x.target} ${x.title || ''}`;
const matches = (t, x) => {
    if (t.speakers && !t.speakers.includes(x.speaker)) return false;
    const w = evidenceText(x);
    if (t.not && t.not.test(w)) return false;
    return (!!t.why && t.why.test(w)) || (!!t.text && t.text.test(x.text)) || (!x.reviewed && !!t.why && t.why.test(x.english || ''));
};
const sortTopics = (topics, pool) => {
    const taken = new Map();
    return topics.map((t) => {
        const list = pool.filter((x) => matches(t, x) && !(t.exclude || []).some((k) => taken.get(k)?.has(x.id)));
        taken.set(t.key, new Set(list.map((x) => x.id)));
        return { topic: t, list };
    });
};

/** Likes, shares and comments; a repost carries the original's figures, so the same wording counts once per platform. */
const interactionsOf = (list) => {
    const m = new Map();
    for (const x of list) {
        if (x.kind === 'news' || !x.eng) continue;
        const k = `${x.platform}|${cleanPost(x.text).toLowerCase().slice(0, 80) || x.id}`;
        m.set(k, Math.max(m.get(k) || 0, x.eng));
    }
    return [...m.values()].reduce((a, b) => a + b, 0);
};

/* The name that comes up most: a place, a person or an event. */
const NOT_A_FOCUS = new Set(['modi-led', 'akalis', 'bjp', 'aap', 'punjab', 'punjabi', 'punjabis', 'congress', 'union', 'centre', 'central', 'akali', 'dal', 'sad', 'nda', 'india', 'indian', 'sikh', 'sikhs', 'hindu', 'government', 'minister', 'chief', 'prime', 'pm', 'cm', 'mla', 'mlas', 'mp', 'mps', 'party', 'leader', 'leaders', 'aam', 'aadmi', 'bharatiya', 'janata', 'shiromani', 'national', 'state', 'president', 'deputy', 'general', 'secretary', 'ed', 'cbi', 'msp', 'user', 'post', 'facebook', 'instagram', 'x', 'us', 'rs', 'lok', 'sabha', 'rajya', 'vidhan', 'assembly', 'parliament', 'bill', 'women', 'reservation', 'delimitation', 'high', 'court', 'new', 'former', 'youth', 'wing', 'mahila', 'morcha', 'yuva', 'english', 'sri', 'sahib', 'guru', 'singh', 'the', 'he', 'she', 'dr', 'sardar', 'viksit', 'nawa', 'with', 'narendra', 'modi', 'shah', 'amit', 'speaker', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'house', 'sc', 'obc', 'dal-bjp', 'akali-bjp', 'bjp-akali', 'sad-bjp', 'bjp-sad', 'bjp-run', 'bjp-ruled', 'pro-bjp', 'anti-punjab', 'office', 'hindi', 'journalist', 'reel', 'video', 'news', 'jathedar', 'district', 'commission', 'election', 'ministry', 'act', 'supporter', 'public', 'department', 'kisan', 'yatra', 'rally', 'bhagwant', 'mann', 'badal', 'badals', 'kejriwal', 'sukhbir', 'arvind']);
const focusOf = (list, title) => {
    const names = new Map();
    for (const x of list) {
        const line = `${x.line} ${x.title || ''}`; const here = new Map();
        // A capital that only starts a sentence proves nothing, so the first word is skipped.
        for (const m of line.matchAll(/(?<=[a-z,;:’'”")] )[A-Z][a-zA-Z’'-]{2,}(?: [A-Z][a-zA-Z’'-]{2,}){0,2}/g)) {
            const words = m[0].replace(/['’]s?$/, '').split(' ').map((w) => w.replace(/['’]s?$/, ''));
            while (words.length && NOT_A_FOCUS.has(words[words.length - 1].toLowerCase())) words.pop();
            while (words.length && NOT_A_FOCUS.has(words[0].toLowerCase())) words.shift();
            if (words.length) here.set(words[words.length - 1], words.join(' '));
        }
        for (const [last, full] of here) { if (!names.has(last)) names.set(last, new Map()); const v = names.get(last); v.set(full, (v.get(full) || 0) + 1); }
    }
    let best = null;
    for (const [last, forms] of names) {
        if (title.toLowerCase().includes(last.toLowerCase())) continue;
        const rx = new RegExp(`\\b${last.replace(/[^\w-]/g, '')}\\b`);
        const n = list.filter((x) => rx.test(`${x.line} ${x.title || ''}`)).length;
        const usual = top(forms); const full = usual.find(([f, c]) => f.includes(' ') && c >= 2)?.[0] || usual[0][0];
        if (!best || n > best.n) best = { name: full, key: last, n };
    }
    return best && best.n >= 3 && best.n / list.length >= 0.15 ? best : null;
};

const whoLabel = (x) => {
    if (x.kind === 'news') return x.name;
    // Private people are not named; their post is linked.
    if (x.speaker === 'public') return `${x.platform} post`;
    const nm = squash(x.name) || squash(x.handle);
    const plain = /^\d+$|^UC[\w-]{20}/.test(nm) || !nm ? '' : nm.replace(/\s*\|.*$/, '').replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').trim();
    if (!plain) return `${x.platform} page`;
    return INDIC.test(plain) ? `${x.platform} page` : `${x.platform}, ${plain.length > 30 ? `${plain.slice(0, 29).trim()}…` : plain}`;
};
/** The description under an example, without repeating who is speaking. */
const exampleText = (x) => {
    let t = tidy(x.kind === 'news' && x.title && x.title.length <= 95 ? x.title : x.line).replace(/\.$/, '');
    t = t.replace(/^(an? )?(public )?(user|supporter|poster|reply|commenter|writer|page|fan page|news page)( account| page)? (?=[a-z]+s\b)/i, '');
    const name = squash(x.name).split(' ').filter((w) => w.length >= 3);
    const m = t.match(/^((?:(?:[A-Z][\w.’'-]*|president|chief|leader|minister|spokesperson) ){1,6})(?:page |office )?(?=[a-z]{3,}s\b)/);
    if (x.kind !== 'news' && x.speaker !== 'public' && m && name.some((w) => m[1].toLowerCase().includes(w.toLowerCase()))) t = t.slice(m[0].length);
    t = t ? t[0].toUpperCase() + t.slice(1) : t;
    return t.length <= 100 ? t : `${t.slice(0, 97).replace(/\s+\S*$/, '')}…`;
};
const words = (s) => new Set(squash(s).toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter((w) => w.length > 3));
const overlap = (a, b) => { const A = words(a); const B = words(b); let n = 0; for (const w of A) if (B.has(w)) n += 1; return n / Math.max(1, Math.min(A.size, B.size)); };

/** Words a client report should not carry, even as a rival's quote. */
const COARSE = /insult|abus|slur|crude|joker|clown|poison|swamp|traitor|slave|\bdogs?\b|thug|idiot|shameless|\brape|sexual|obscene|uneducated|\bsins?\b|separatist|killers?\b/i;

/** True for posts that mock a rival: they count as support, but are not for the party to repeat. */
const MOCKING = /defection|\bmock|taunt|laugh|teas(es|ing)|foolish|\bliar|game over|takedown/i;

const pickExamples = (list, focus, used, topic) => {
    const score = (x) => Math.log10(1 + x.eng) + (x.kind === 'news' ? 1.6 : 0) + (x.speaker === 'media' ? 0.4 : 0) + (x.reviewed ? 0.8 : 0) + (focus && evidenceText(x).includes(focus.key) ? 0.5 : 0) - (exampleText(x).length > 85 ? 0.8 : 0) - (exampleText(x).endsWith('…') ? 1.2 : 0) - (COARSE.test(x.line) ? 4 : 0) - (/^\w+ly |destroy/i.test(x.line) ? 2 : 0) - (topic.side === 'pos' && MOCKING.test(x.line) ? 2 : 0) + (!topic.why || topic.why.test(x.line) ? 1 : 0);
    const out = []; const by = new Set();
    for (const strict of [true, false]) {
        for (const x of [...list].filter((y) => y.line && y.url && !used.has(y.id)).sort((a, b) => score(b) - score(a))) {
            if (out.length >= 3) break;
            const acc = x.speaker === 'public' ? x.id : (x.name || x.handle).toLowerCase();
            if (out.includes(x) || by.has(acc) || out.some((o) => overlap(o.line, x.line) > 0.55)) continue;
            const person = topic.vary && x.line.match(topic.vary)?.[0].toLowerCase();
            if (strict && person && out.some((o) => o.line.toLowerCase().includes(person))) continue;
            if (strict && out.length && out.filter((o) => o.kind === x.kind && o.speaker === x.speaker).length >= 2) continue;
            out.push(x); by.add(acc); used.add(x.id);
        }
    }
    // The card holds about nine lines of examples.
    const lines = (x) => Math.ceil((whoLabel(x).length + 9 + exampleText(x).length) / (topic.side === 'pos' ? 47 : 39));
    while (out.length > 1 && out.reduce((s, x) => s + lines(x), 0) > 9) {
        const long = out.reduce((a, x) => (lines(x) > lines(a) ? x : a)); used.delete(long.id); out.splice(out.indexOf(long), 1);
    }
    return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
};

const VERB_FIRST = /^(Says|Said|Praises|Reports|Credits|Calls|Claims|Asks|Thanks|Shares|Shows|Accuses|Blames|Mocks|Attacks|Defends|Promotes|Welcomes|Warns|Tells|Criticises|Criticizes|Carries|Publicises|Questions|Supports|Backs|Hails|Alleges|Demands|Links|Lists|Presents|Congratulates|Celebrates|Quotes|Declares|Announces|Urges|Predicts|Condemns|Promises|Describes|Highlights|Applauds|Challenges|Argues|Notes|Enjoys|Salutes|Taunts|Laughs|Hopes|Wants|Agrees|Recalls|Compares|Invites|Points|Suggests|Posts|Repeats|Rejects|Wishes|Admires|Appreciates|Expresses|Celebrates|Backs|Urges|Cites|Raises|Accepts|Expects|Appeals|Seeks|Pledges|Honours|Thanked|Lauds|Adds|Uses|Objects|Complains|Doubts)\b/;
/** Two or three posts that speak for the group, in their own plain sentences. */
const describe = (list, examples, topic) => {
    const usable = list.filter((x) => x.line && (!topic.why || topic.why.test(x.line)) && !examples.includes(x) && x.line.length <= 130 && x.line.length >= 35 && !COARSE.test(x.line) && !/…$/.test(x.line) && !/^(User|Reply|Page|News that|Birthday)/.test(x.line));
    const freq = countBy(list.flatMap((x) => [...words(x.line)]), (w) => w);
    const typical = (x) => { const w = [...words(x.line)]; return w.length ? w.reduce((s, y) => s + (freq.get(y) || 0), 0) / w.length / list.length : 0; };
    const score = (x) => typical(x) * 4 + Math.log10(1 + x.eng) * 0.25 + (x.reviewed ? 0.6 : 0) + (VERB_FIRST.test(x.line) ? -0.3 : 0) + (x.speaker !== 'public' ? 0.3 : 0);
    const out = []; let len = 0;
    for (const x of usable.map((y) => [score(y), y]).sort((a, b) => b[0] - a[0]).map((y) => y[1])) {
        if (out.length >= 3) break;
        const person = topic.vary && x.line.match(topic.vary)?.[0].toLowerCase();
        if ((person && out.some((o) => o.toLowerCase().includes(person))) || /^\w+ly |^(An? )?([\w-]+ ){0,3}(slogan|poster|reel|video|clip|caption|graphic)\b.*ing\b/i.test(x.line) || (topic.side === 'pos' && MOCKING.test(x.line))) continue;
        let s = tidy(x.line);
        if (VERB_FIRST.test(s)) {
            const who = x.speaker === 'public' ? (out.some((o) => /^One post/.test(o)) ? 'Another' : 'One post') : x.kind === 'news' ? x.name : whoLabel(x).replace(/^[^,]+, /, '');
            if (/ (post|page)$/.test(who) && who !== 'One post') continue;
            if (who === 'Another' && out.some((o) => /^Another/.test(o))) continue;
            s = `${who} ${s[0].toLowerCase()}${s.slice(1)}`;
        }
        if (len + s.length > (topic.side === 'pos' ? 215 : 190) || out.some((o) => overlap(o, s) > 0.4) || examples.some((e) => overlap(e.line, s) > 0.5)) continue;
        out.push(s); len += s.length + 1;
    }
    if (out.length) return out.join(' ');
    // Few posts: say who raises it instead.
    const [side, n] = top(countBy(list, (x) => x.speaker))[0];
    const who = { bjp: 'the party', ally: 'the Akali Dal', opp: 'rival parties', media: 'news accounts', public: 'the public' }[side];
    const lead = examples.map(whoLabel).find((w) => /, /.test(w))?.replace(/^[^,]+, /, '');
    return `${n === list.length ? 'All' : `${n} of the ${list.length}`} items come from ${who}${lead ? `. The most seen one is from ${lead}` : ''}.`;
};

const spanOf = (list) => { const d = list.map((x) => x.day).sort(); return { from: d[0], to: d[d.length - 1] }; };

const DISTRICT_LABEL = { 'SAS Nagar': 'Mohali', 'Sahibzada Ajit Singh Nagar': 'Mohali' };
const lowerFirst = (s) => (/^[A-Z][a-z’]/.test(s) && /^(The|A|An|Praise|Remarks|Charges|Promises|Support|Action|Public|Law|Farm)\b/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const joinAnd = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const upperFirst = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The title names what the posts of the period are about, most common first. */
const titleOf = (topic, list) => {
    if (topic.place) {
        const [d, n] = top(countBy(list.flatMap((x) => locateDistricts(`${x.text} ${x.line}`)), (x) => x))[0] || [];
        if (n >= 3 && n / list.length >= 0.4) return { title: topic.place.replace('{}', DISTRICT_LABEL[d] || d), short: topic.short };
    }
    const least = Math.max(2, list.length * 0.12);
    const parts = (topic.parts || []).map(([label, rx]) => ({ label, n: list.filter((x) => rx.test(evidenceText(x))).length }))
        .filter((p) => p.n >= Math.min(least, list.length)).sort((a, b) => b.n - a.n).slice(0, topic.most || 3).map((p) => p.label);
    const make = (a) => upperFirst((topic.wrap || '{}').replace('{}', joinAnd(a)));
    while (parts.length > 1 && make(parts).length > 46) parts.pop();
    if (!parts.length) return { title: topic.title, short: topic.short };
    const one = lowerFirst((topic.wrap || '{}').replace('{}', parts[0]));
    return { title: make(parts), short: topic.wrap || one.length > 28 ? topic.short : one };
};

/** Subjects the catalogue does not know: posts left over, grouped by their stored topic, then by the name most of them share. */
const otherSubjects = (left, floor, side) => {
    const out = []; const base = { side, icon: side === 'pos' ? 'msg' : 'alert' };
    const byTopic = new Map();
    for (const x of left) { const k = squash(x.topic); if (k && !/elections? ?(&|and) ?politics|^other|^general|^politic/i.test(k)) byTopic.set(k, [...(byTopic.get(k) || []), x]); }
    for (const [k, list] of byTopic) {
        if (list.length < floor) continue;
        const words2 = k.replace(/\s*&\s*/g, ' and '); const title = words2[0] + words2.slice(1).toLowerCase();
        out.push({ topic: { ...base, key: `topic:${k}`, title, short: title.toLowerCase() }, list });
    }
    let rest = left.filter((x) => !out.some((g) => g.list.includes(x)));
    for (let k = 0; k < 3; k += 1) {
        const f = focusOf(rest, '');
        if (!f) break;
        const rx = new RegExp(`\\b${f.key.replace(/[^\w-]/g, '')}\\b`); const list = rest.filter((x) => rx.test(`${x.line} ${x.title || ''}`));
        if (list.length >= floor) out.push({ topic: { ...base, key: `name:${f.key}`, title: `Posts that name ${f.name}`, short: f.name }, list });
        rest = rest.filter((x) => !list.includes(x));
    }
    return out;
};

const buildInstance = ({ topic, list }, side, used) => {
    const { title, short } = titleOf(topic, list);
    const focus = focusOf(list, title);
    const examples = pickExamples(list, focus, used, topic);
    const days = top(countBy(list, (x) => x.day));
    const speakers = Object.fromEntries(countBy(list, (x) => x.speaker));
    const peak = days.length > 2 && days[0][1] >= 3 ? { day: days[0][0], n: days[0][1] } : null;
    return {
        key: topic.key, side, icon: topic.icon, short, title,
        items: list.length, posts: list.filter((x) => x.kind === 'post').length, headlines: list.filter((x) => x.kind === 'news').length,
        accounts: new Set(list.map((x) => (x.handle || x.name).toLowerCase())).size, interactions: interactionsOf(list),
        speakers, span: spanOf(list), peak, focus: focus ? { name: focus.name, n: focus.n } : null, public_n: speakers.public || 0,
        about: describe(list, examples, topic),
        examples: examples.map((x) => ({ day: x.day, who: whoLabel(x), text: exampleText(x), url: x.url, eng: x.eng })),
        ids: list.map((x) => x.id), topic, list,
    };
};

/* ── advice, from the posts of the period ─────────────────────────────── */
const shortDay = (d) => `${Number(d.slice(8, 10))} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(d.slice(5, 7)) - 1]}`;
const commas = (n) => Number(n).toLocaleString('en-IN');
const nameOf = (x) => { const w = whoLabel(x); return x.kind === 'news' ? w : /, /.test(w) ? w.replace(/^[^,]+, /, '') : ''; };
const onPlatform = (x) => (x.platform === 'Social' ? '' : ` on ${x.platform}`);
/** Who said it, where and when. */
const sourceLine = (x) => {
    const seen = x.eng >= 5 ? ` (${commas(x.eng)} interactions)` : '';
    if (x.kind === 'news') return `From ${nameOf(x)}, ${shortDay(x.day)}.`;
    return nameOf(x) ? `From ${nameOf(x)}${onPlatform(x)}, ${shortDay(x.day)}${seen}.` : `From a public ${x.platform} post, ${shortDay(x.day)}${seen}.`;
};
const mainPlatform = (list) => { const posts = list.filter((x) => x.kind === 'post'); const [p, n] = top(countBy(posts, (x) => x.platform))[0] || []; return p ? { p, n, of: posts.length } : null; };

/** The clearest thing the party's side said: its own voices first, then what people saw most. */
const bestClaim = (list, taken, about = null) => {
    const rank = { bjp: 3, ally: 2, media: 1.5, public: 1 };
    const freq = countBy(list.flatMap((x) => [...words(x.line)]), (w) => w);
    let best = null;
    for (const x of list) {
        const text = x.url && x.line && !COARSE.test(x.line) && !MOCKING.test(x.line) && claimOf(tidy(x.line));
        if (!text || (about && !about.test(text)) || [...taken].some((o) => overlap(o, text) > 0.6)) continue;
        const w = [...words(text)]; const typical = w.reduce((s, y) => s + (freq.get(y) || 0), 0) / Math.max(1, w.length) / list.length;
        const score = (rank[x.speaker] || 0) + typical * 4 + Math.log10(1 + x.eng) * 0.4 + (x.reviewed ? 0.5 : 0) + (isStatement(text) ? 1.5 : text.length > 60 ? -2 : 0) - (text.length > 66 ? 0.7 : 0);
        if (!best || score > best.score) best = { x, text, score };
    }
    if (best) taken.add(best.text);
    return best;
};

/** Supporting items worth passing on, best first. */
const shareable = (list, minus = () => 0) => {
    const score = (x) => Math.log10(1 + x.eng) + (x.reviewed ? 1 : 0) + (x.speaker === 'bjp' ? 1 : 0) - (exampleText(x).length > 85 ? 1 : 0) - (MOCKING.test(x.line) ? 2 : 0) - (isClean(x.line) ? 0 : 3) - minus(x);
    return list.filter((x) => x.url && x.line && !COARSE.test(x.line)).map((x) => [score(x), x]).sort((a, b) => b[0] - a[0]).map((p) => p[1]);
};

const adviseAll = (positive, negative, sup) => {
    const taken = new Set(); const passed = new Set();
    const pairOf = (i, others) => others.find((o) => o.key === i.topic.pair);
    for (const i of positive) {
        const c = bestClaim(i.list, taken); const m = mainPlatform(i.list);
        // No clear statement in the period: name the post itself as the thing to share.
        const shownHere = new Set(i.examples.map((e) => e.url));
        const lead = c?.x || shareable(i.list, (x) => (shownHere.has(x.url) ? 1 : 0) + (passed.has(x.id) ? 5 : 0))[0] || i.list[0];
        passed.add(lead.id);
        i.message = c ? c.text : exampleText(lead).replace(/\.$/, '');
        i.message_kind = c ? 'message' : 'post';
        const [d, n] = top(countBy(i.list.flatMap((x) => locateDistricts(`${x.text} ${x.line}`)), (x) => x))[0] || [];
        const critic = pairOf(i, negative);
        i.how = [
            sourceLine(lead),
            n >= 3 && n / i.items >= 0.15 ? `Start in ${DISTRICT_LABEL[d] || d}, named in ${n} of the ${i.items} items.` : m && m.of >= 3 ? `Start on ${m.p}, where ${m.n === m.of ? `all ${m.of}` : `${m.n} of the ${m.of}`} posts were made.` : '',
            critic ? `Critics raise it in ${critic.items} items (${critic.code}).` : '',
        ].filter(Boolean).join(' ');
        i.source = { url: lead.url, day: lead.day };
    }
    const lent = new Set();
    for (const i of negative) {
        const rx = i.topic.answers || i.topic.why;
        const own = rx ? sup.filter((x) => rx.test(x.line) && !(i.topic.not && i.topic.not.test(x.line))) : [];
        const c = own.length ? bestClaim(own, taken, i.topic.serious ? rx : null) : null; const m = mainPlatform(i.list);
        const opp = i.speakers.opp || 0; const pub = i.speakers.public || 0;
        const where = m && m.of >= 2 ? `${m.n === m.of ? `All ${m.of}` : `${m.n} of the ${m.of}`} critical posts are on ${m.p}` : `${i.items} items raise it`;
        const by = opp >= pub ? (opp ? `rivals wrote ${opp}` : '') : `the public wrote ${pub}`;
        const facts = `${where}${by ? `; ${by} of the ${i.items} items` : ''}.`;
        if (c) {
            i.turn = c.text; i.reply = `${sourceLine(c.x)} ${facts}`; i.source = { url: c.x.url, day: c.x.day };
        } else {
            // Work and pledges can answer a charge; party meetings and lists of new members cannot.
            const strong = positive.filter((o) => !o.topic.filler && !/^(leaders|joining|name:)/.test(o.key));
            const p = pairOf(i, positive) || (i.topic.serious ? null : strong.find((o) => !lent.has(o.code)) || strong[0]);
            if (p) { lent.add(p.code); i.turn = `Talk about ${p.short} (${p.code})`; i.reply = `It has ${p.items} supporting items. ${facts}`; } else { i.turn = `One reply on ${i.short}${m ? `, posted on ${m.p}` : ''}`; i.reply = facts; }
        }
        const loud = [...i.list].sort((a, b) => b.eng - a.eng)[0];
        i.avoid = loud?.eng >= 5
            ? `Do not share ${nameOf(loud) ? `${nameOf(loud)}’s ${loud.platform} post` : `the most seen ${loud.platform} post`} of ${shortDay(loud.day)}. It already has ${commas(loud.eng)} interactions.`
            : `Do not answer the ${i.items} items one by one. They come from ${i.accounts} accounts.`;
    }
};

/* ── the other panels ─────────────────────────────────────────────────── */
const bucketsOf = (from, to, days, sup, crit) => {
    const size = days <= 10 ? 1 : days <= 77 ? 7 : days <= 154 ? 14 : Math.ceil(days / 11);
    const t0 = Date.parse(`${from}T00:00:00Z`); const n = Math.ceil(days / size);
    const rows = Array.from({ length: n }, (_, i) => ({ from: new Date(t0 + i * size * DAY).toISOString().slice(0, 10), pos: 0, neg: 0 }));
    const at = (d) => Math.min(n - 1, Math.max(0, Math.floor((Date.parse(`${d}T00:00:00Z`) - t0) / DAY / size)));
    for (const x of sup) rows[at(x.day)].pos += 1;
    for (const x of crit) rows[at(x.day)].neg += 1;
    return { size, rows, to };
};

const leaderTable = (tracked, items) => {
    const byName = new Map(); const alias = new Map();
    for (const s of tracked) {
        const h = String(s.handle || '').replace(/^@/, '').toLowerCase(); const full = squash(s.display_name);
        if (!h || !full) continue;
        const k = full.split(' ').filter((w) => !/^(singh|kumar|kaur)$/i.test(w)).join(' ').toLowerCase();
        if (!byName.has(k)) byName.set(k, { name: full, pos: 0, neg: 0 });
        alias.set(h, k);
    }
    for (const x of items) {
        const row = x.speaker === 'public' && byName.get(alias.get(x.tagged));
        if (!row) continue;
        if (x.stance === 'pro_target' || x.stance === 'pro_target_indirect') row.pos += 1; else if (x.stance === 'anti_target') row.neg += 1;
    }
    return [...byName.values()].filter((r) => r.pos + r.neg > 0).sort((a, b) => (b.pos + b.neg) - (a.pos + a.neg)).slice(0, 8)
        .map((r) => ({ ...r, name: /^BJP Punjab$/i.test(r.name) ? 'BJP Punjab (party page)' : r.name }));
};

const outletTable = (items) => {
    const news = items.some((x) => x.kind === 'news');
    const src = items.filter((x) => (news ? x.kind === 'news' : x.speaker === 'media' && x.name && !INDIC.test(x.name)));
    const rows = new Map();
    for (const x of src) {
        const k = x.name.toLowerCase(); if (!rows.has(k)) rows.set(k, { name: x.name, all: 0, pos: 0, neg: 0 });
        const r = rows.get(k); r.all += 1; if (x.stance === 'pro_target') r.pos += 1; if (x.stance === 'anti_target') r.neg += 1;
    }
    return { kind: news ? 'headlines' : 'posts', rows: [...rows.values()].filter((r) => r.pos + r.neg > 0 && r.name.toLowerCase() !== 'facebook').sort((a, b) => (b.pos + b.neg) - (a.pos + a.neg) || b.all - a.all).slice(0, 8) };
};

const platformTable = (sup, crit) => {
    const rows = new Map();
    for (const [list, f] of [[sup, 'pos'], [crit, 'neg']]) for (const x of list) { if (!rows.has(x.platform)) rows.set(x.platform, { name: x.platform, pos: 0, neg: 0 }); rows.get(x.platform)[f] += 1; }
    return [...rows.values()].sort((a, b) => (b.pos + b.neg) - (a.pos + a.neg));
};

const districtPanel = (sup, crit, instances) => {
    const map = stateDistrictMap(300);
    if (!map) return null;
    const valid = new Map(map.districts.map((d) => [d.name.toLowerCase().replace(/[^a-z]/g, ''), d.name]));
    const same = (d) => valid.get(String(d || '').toLowerCase().replace(/[^a-z]/g, '')) || null;
    const rows = new Map();
    const where = new Map();
    for (const [list, f] of [[sup, 'pos'], [crit, 'neg']]) {
        for (const x of list) {
            const names = locateDistricts(`${x.text} ${x.title || ''}`);
            for (const d of new Set((names.length ? names : locateDistricts(x.line)).map(same).filter(Boolean))) {
                if (!where.has(x.id)) where.set(x.id, new Set());
                where.get(x.id).add(d);
                if (!rows.has(d)) rows.set(d, { name: d, pos: 0, neg: 0 });
                rows.get(d)[f] += 1;
            }
        }
    }
    const perDistrict = (d, side) => instances.filter((i) => i.side === side)
        .map((i) => ({ i, n: i.ids.filter((id) => where.get(id)?.has(d)).length })).filter((r) => r.n > 0)
        .sort((a, b) => b.n - a.n || b.n / b.i.items - a.n / a.i.items);
    const list = [...rows.values()].sort((a, b) => (b.pos + b.neg) - (a.pos + a.neg) || (a.name < b.name ? -1 : 1));
    const used = new Set(); const shown = new Set();
    /** The next step is a supporting post from that district to share; with none, the reply to use there. */
    const stepOf = (d, i) => {
        const near = shareable(sup.filter((x) => where.get(x.id)?.has(d)),
            (x) => (shown.has(x.id) ? 5 : 0) - (locateDistricts(x.line).includes(d) ? 1.5 : 0));
        const x = near.find((y) => isClean(y.line));
        if (x) { shown.add(x.id); return { verb: 'Share', text: exampleText(x), url: x.url, day: x.day }; }
        return i.side === 'neg' ? { verb: `Answer ${i.code} with`, text: i.turn, url: i.source?.url || '' } : { verb: 'Share', text: `posts on ${i.short} (${i.code})`, url: '' };
    };
    const table = list.filter((r) => perDistrict(r.name, 'pos').length + perDistrict(r.name, 'neg').length).slice(0, 8).map((r) => {
        const p = perDistrict(r.name, 'pos'); const n = perDistrict(r.name, 'neg');
        const order = r.neg > r.pos ? [...n, ...p] : [...p, ...n];
        const lead = order.find((o) => !used.has(o.i.key + o.i.side)) || order[0];
        if (lead) used.add(lead.i.key + lead.i.side);
        const codes = [p[0], n[0]].filter(Boolean).map((o) => o.i.code);
        if (lead && !codes.includes(lead.i.code)) codes.push(lead.i.code);
        return { name: DISTRICT_LABEL[r.name] || r.name, pos: r.pos, neg: r.neg, codes: codes.sort((a, b) => (a[0] === b[0] ? a.localeCompare(b, 'en', { numeric: true }) : a[0] === 'P' ? -1 : 1)), step: stepOf(r.name, lead.i) };
    });
    return { map: { width: map.width, height: map.height, districts: map.districts.map((d) => ({ ...d, label: DISTRICT_LABEL[d.name] || d.name, n: (rows.get(d.name)?.pos || 0) + (rows.get(d.name)?.neg || 0) })) }, table, named: where.size };
};

/** Amounts and numbers that supporters quote, always shown with their source. */
const FIGURE = /(?:₹|Rs\.? ?)\d[\d,.]*(?: (?:lakh crore|crore|lakh))?|\b\d[\d,.]* (?:lakh crore|crore|lakh)\b|\b\d+(?:\.\d+)?(?: ?%| per ?cent\b)|\b\d[\d,]*(?= (?:free |new |more |former |sitting |local )?(?:units|districts|vans|buses|camps|hospitals|stations|schemes|families|youth|seats|crops|villages|leaders|representatives|projects)\b)/i;
const figuresOf = (sup) => {
    const out = [];
    const good = sup.filter((x) => x.speaker !== 'public' && FIGURE.test(x.line) && (x.reviewed || x.text.includes(x.line.match(FIGURE)[0].replace(/[^\d.,]/g, '').replace(/[.,]$/, ''))) && x.line.length <= 125 && !/survey|poll|criticis|attack|blame|against AAP/i.test(x.line))
        .sort((a, b) => (/₹|Rs|crore|%|per ?cent/i.test(b.line) - /₹|Rs|crore|%|per ?cent/i.test(a.line)) || (b.kind === 'news') - (a.kind === 'news') || b.eng - a.eng);
    for (const x of good) {
        const figure = x.line.match(FIGURE)[0].replace(/[.,]$/, '').replace(/^Rs\.? ?/i, '₹').replace(/ crore/i, ' cr').replace(/ per ?cent/i, '%').trim();
        const n = figure.replace(/[^\d.]/g, '');
        if (out.length >= 4) break;
        if (out.some((o) => o.n === n || overlap(o.text, x.line) > 0.5)) continue;
        out.push({ n, figure, text: tidy(x.line), who: whoLabel(x).replace(/^[^,]+, /, ''), day: x.day, url: x.url });
    }
    return out.length >= 2 ? out.map(({ n, ...r }) => r) : [];
};

/* ── the report ───────────────────────────────────────────────────────── */
const buildNarrativeBrief = async ({ from, to }) => {
    const period = parsePeriod(from, to);
    const raw = await load(period);
    const { items, waiting } = normalise(raw);
    const sup = items.filter((x) => x.stance === 'pro_target'); const crit = items.filter((x) => x.stance === 'anti_target');
    if (sup.length + crit.length < 5) throw badRequest('There are too few posts about the party in this period. Choose a longer period.');
    await fillLines([...sup, ...crit]);

    const floor = sup.length + crit.length >= 600 ? 5 : sup.length + crit.length >= 120 ? 3 : 2;
    const used = new Set(); // one post is quoted once in the report
    const strongest = (topics, pool, max, side) => {
        const known = sortTopics(topics.map((t) => ({ ...t, side })), pool);
        const placed = new Set(known.flatMap((g) => g.list.map((x) => x.id)));
        const found = [...known, ...otherSubjects(pool.filter((x) => !placed.has(x.id)), floor, side)]
            .filter((g) => g.list.length >= floor && new Set(g.list.map((x) => (x.handle || x.name).toLowerCase())).size >= 2)
            .sort((a, b) => b.list.length - a.list.length);
        // Party meetings and the like fill the page on a quiet day; they do not push a real subject out.
        return [...found.filter((g) => !g.topic.filler), ...found.filter((g) => g.topic.filler)].slice(0, max).sort((a, b) => b.list.length - a.list.length)
            .map((g, i) => ({ ...buildInstance(g, side, used), code: `${side === 'pos' ? 'P' : 'N'}${i + 1}` }));
    };
    const positive = strongest(POSITIVE, sup, MAX_POS, 'pos');
    const negative = strongest(NEGATIVE, crit, MAX_NEG, 'neg');
    adviseAll(positive, negative, sup);

    const byId = new Map(items.map((x) => [x.id, x]));
    const union = (list) => [...new Set(list.flatMap((i) => i.ids))].map((id) => byId.get(id));
    const allP = union(positive); const allN = union(negative);
    const share = (list, ...sp) => (list.length ? Math.round((100 * list.filter((x) => sp.includes(x.speaker)).length) / list.length) : 0);
    const districts = districtPanel(sup, crit, [...positive, ...negative]);
    const text = (rx) => items.some((x) => rx.test(x.text));
    const strip = ({ ids, topic, list, ...i }) => i;
    const voices = ['media', 'public', 'bjp', 'ally', 'opp'].map((k) => ({ key: k, pos: sup.filter((x) => x.speaker === k).length, neg: crit.filter((x) => x.speaker === k).length })).filter((v) => v.pos + v.neg);

    return {
        period: { from, to, days: period.days },
        generated_at: new Date().toISOString(),
        totals: {
            posts: items.filter((x) => x.kind === 'post').length, headlines: items.filter((x) => x.kind === 'news').length,
            languages: [text(/[\u0A00-\u0A7F]/) && 'Punjabi', text(/[\u0900-\u097F]/) && 'Hindi', text(/[a-z]{4}/i) && 'English'].filter(Boolean),
            supporting: sup.length, criticising: crit.length,
            positive_items: allP.length, positive_accounts: new Set(allP.map((x) => (x.handle || x.name).toLowerCase())).size, positive_interactions: interactionsOf(allP),
            negative_items: allN.length, negative_rival_share: share(allN, 'opp'),
            support_share: { party: share(allP, 'bjp', 'ally'), public: share(allP, 'public'), media: Math.max(0, 100 - share(allP, 'bjp', 'ally') - share(allP, 'public') - share(allP, 'opp')) },
        },
        positive: positive.map(strip), negative: negative.map(strip),
        voices, trend: bucketsOf(from, to, period.days, sup, crit), platforms: platformTable(sup, crit), leaders: leaderTable(raw.tracked, items), outlets: outletTable(items), districts, figures: figuresOf(sup),
        // For the person who exports it; not printed in the report.
        review: { checked: items.filter((x) => x.reviewed).length, unchecked: items.filter((x) => !x.reviewed).length, unchecked_sided: [...sup, ...crit].filter((x) => !x.reviewed).length, waiting },
    };
};

module.exports = { buildNarrativeBrief, parsePeriod };
