// Bulk version of force_core18: write the REVIEWED stance + issue into every field any page reads.
// Reads in 3 bulk queries, writes with bulkWrite. Unrelated items are NOT deleted; they are listed for confirmation.
// Usage (cwd = backend): node scripts/review_force.js <dir with labels_NN.json> --apply
require(process.cwd() + '/node_modules/dotenv').config({ path: process.cwd() + '/.env' });
const m = require(process.cwd() + '/node_modules/mongoose');
const fs = require('fs'); const path = require('path');
const DIR = process.argv[2]; const APPLY = process.argv.includes('--apply');
const TONE = { pro_target: 'positive', pro_target_indirect: 'positive', anti_target: 'negative', anti_target_indirect: 'negative', neutral: 'neutral' };
const RISK = { negative: ['high', 75], neutral: ['low', 20], positive: ['low', 15] };
const HATE = new Set(['Hate_Speech', 'Communal_Content', 'Sexual_Violence']);
const get = (o, k) => k.split('.').reduce((x, p) => (x == null ? x : x[p]), o);
const llmSet = (p, st, tone, topic, score) => ({ [p + 'stance']: st, [p + 'political_stance']: st, [p + 'sentiment']: tone, [p + 'target_sentiment']: tone, [p + 'bsk_sentiment']: tone, [p + 'generic_sentiment']: tone, [p + 'grievance_type']: topic, [p + 'score']: score });
const LLM_FIELDS = ['stance', 'political_stance', 'sentiment', 'target_sentiment', 'bsk_sentiment', 'generic_sentiment', 'grievance_type', 'score'];
(async () => {
  const labels = [];
  for (const f of fs.readdirSync(DIR).filter((x) => /^labels_\d+\.json$/.test(x)).sort()) labels.push(...JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
  await m.connect(process.env.MONGODB_URI, { dbName: process.env.DB_NAME });
  const db = m.connection.db;
  const gIds = labels.filter((l) => l.kind === 'grievance').map((l) => l.id);
  const cIds = labels.filter((l) => l.kind === 'content').map((l) => l.id);
  const nIds = labels.filter((l) => l.kind === 'article').map((l) => new m.Types.ObjectId(l.id));
  const gProj = { id: 1, 'analysis.topic': 1, 'analysis.risk_level': 1, 'analysis.risk_score': 1, 'analysis.category': 1, 'analysis.needs_review': 1, 'analysis.validation_status': 1, 'analysis.llm_analysis': 1 };
  for (const f of LLM_FIELDS) gProj['analysis.' + f] = 1;
  const [G, AN, AL, NA] = await Promise.all([
    db.collection('grievances').find({ id: { $in: gIds } }).project(gProj).toArray(),
    db.collection('analyses').find({ content_id: { $in: cIds } }).project({ content_id: 1, llm_analysis: 1, sentiment: 1, risk_level: 1, risk_score: 1, category: 1 }).toArray(),
    db.collection('alerts').find({ content_id: { $in: cIds } }).project({ content_id: 1, llm_analysis: 1, campaign_topic: 1, topic: 1, risk_level: 1, threat_details: 1 }).toArray(),
    db.collection('newsarticles').find({ _id: { $in: nIds } }).toArray(),
  ]);
  const gBy = new Map(G.map((x) => [x.id, x])); const anBy = new Map(); const alBy = new Map();
  for (const a of AN) (anBy.get(a.content_id) || anBy.set(a.content_id, []).get(a.content_id)).push(a);
  for (const a of AL) (alBy.get(a.content_id) || alBy.set(a.content_id, []).get(a.content_id)).push(a);
  const nBy = new Map(NA.map((x) => [String(x._id), x]));
  const ops = { grievances: [], alerts: [], analyses: [], newsarticles: [] }; const backup = { grievances: [], alerts: [], analyses: [], newsarticles: [] };
  const add = (col, doc, set) => {
    const changed = Object.keys(set).filter((k) => JSON.stringify(get(doc, k)) !== JSON.stringify(set[k]));
    if (!changed.length) return;
    backup[col].push({ _id: doc._id, before: Object.fromEntries(changed.map((k) => [k, get(doc, k) ?? null])) });
    ops[col].push({ updateOne: { filter: { _id: doc._id }, update: { $set: Object.fromEntries(changed.map((k) => [k, set[k]])) } } });
  };
  const unrelated = { grievances: [], contents: [] }; let missing = 0; const changedStance = { g: 0, c: 0, n: 0 };
  for (const L of labels) {
    // News: every label is written, unrelated included (an article has no is_active to hide it with).
    if (L.kind === 'article') {
      const n = nBy.get(L.id); if (!n || !n.pipeline_analyzed_at) { missing += 1; continue; }
      if (n.political_stance !== L.stance) changedStance.n += 1;
      const tone = TONE[L.stance] || 'neutral'; const [risk, score] = RISK[tone];
      const side = /^(pro|anti)_target$/.test(L.stance) ? 'ally' : /_indirect$/.test(L.stance) ? 'opposition' : 'neutral';
      add('newsarticles', n, { sentiment: tone, target_sentiment: tone, generic_sentiment: tone, risk_level: risk, risk_score: score, political_stance: L.stance,
        sentiment_target: L.tgt || '', sentiment_target_alignment: side, sentiment_reasoning: L.why, campaign_topic: L.topic, needs_review: false, validation_status: 'passed',
        ...(n.pipeline_analysis ? llmSet('pipeline_analysis.', L.stance, tone, L.topic, score) : {}) });
      continue;
    }
    if (L.stance === 'unrelated') { (L.kind === 'grievance' ? unrelated.grievances : unrelated.contents).push(L.id); continue; }
    const tone = TONE[L.stance]; if (!tone) continue;
    if (L.kind === 'grievance') {
      const g = gBy.get(L.id); if (!g || !g.analysis) { missing += 1; continue; }
      if (g.analysis.political_stance !== L.stance) changedStance.g += 1;
      const [risk, score] = HATE.has(g.analysis.category) ? ['high', 75] : RISK[tone];
      add('grievances', g, { ...llmSet('analysis.', L.stance, tone, L.topic, score), ...(g.analysis.llm_analysis ? llmSet('analysis.llm_analysis.', L.stance, tone, L.topic, score) : {}),
        'analysis.topic': L.topic, 'analysis.risk_level': risk, 'analysis.risk_score': score, 'analysis.needs_review': false, 'analysis.validation_status': 'passed' });
    } else {
      const ans = anBy.get(L.id) || []; const als = alBy.get(L.id) || [];
      if (!ans.length && !als.length) { missing += 1; continue; }
      if ((als[0] || ans[0]).llm_analysis?.political_stance !== L.stance) changedStance.c += 1;
      const cat = ans[0]?.llm_analysis?.category || ans[0]?.category || als[0]?.llm_analysis?.category;
      const [risk, score] = HATE.has(cat) ? ['high', 75] : RISK[tone];
      for (const an of ans) add('analyses', an, { ...llmSet('llm_analysis.', L.stance, tone, L.topic, score), 'llm_analysis.campaign_topic': L.topic, sentiment: tone, risk_level: risk, risk_score: score });
      for (const al of als) add('alerts', al, { ...llmSet('llm_analysis.', L.stance, tone, L.topic, score), campaign_topic: L.topic, topic: L.topic, risk_level: risk, 'threat_details.risk_score': score });
    }
  }
  console.log(`labels ${labels.length} | stance changes: mentions ${changedStance.g}, alert posts ${changedStance.c}, news ${changedStance.n} | record updates g:${ops.grievances.length} al:${ops.alerts.length} an:${ops.analyses.length} news:${ops.newsarticles.length} | missing ${missing} | unrelated held: mentions ${unrelated.grievances.length}, posts ${unrelated.contents.length}`);
  fs.writeFileSync(path.join(DIR, 'unrelated_pending.json'), JSON.stringify(unrelated));
  if (!APPLY) process.exit(0);
  const f = path.join(DIR, `full_review_before_${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(backup)); console.log('backup', f);
  for (const [c, o] of Object.entries(ops)) for (let i = 0; i < o.length; i += 500) {
    const r = await db.collection(c).bulkWrite(o.slice(i, i + 500), { ordered: false }); console.log(`  ${c} modified ${r.modifiedCount}`);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
