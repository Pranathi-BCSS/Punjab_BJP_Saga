/**
 * mlaReferenceService
 * ─────────────────────────────────────────────────────────────────────
 * Read-only reference layer over the Punjab MLA dataset (117 assembly
 * constituencies; 2022 Assembly election and later bypolls, current party per
 * the roster; vacant seats carry `mla: null` and `vacant: true`).
 *
 * This is the backend source of truth for MLA ↔ constituency mapping,
 * mirroring frontend/src/data/stateMLAs.js. It powers the Constituency
 * War Room intelligence endpoints (party-strategist view).
 *
 * Also exposes a lightweight, multilingual civic-issue classifier so we
 * can bucket grievance text into actionable categories (roads, water,
 * power, …) without an LLM call.
 */

const MLA_ROSTER = require('../data/state_mlas.json');
const { tokenOccurs } = require('../utils/lexiconMatch');

/* ─── constituency key normalisation (matches frontend) ───────────── */
const normalizeConstituencyKey = (name) =>
  String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics from press spellings
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]/g, '')
    .trim();

// Alternate spellings of AC names seen in GeoJSON, news and posts —
// Punjabi (Gurmukhi), Hindi (Devanagari) and press spellings mapped to the ECI spelling. One
// shared table: frontend/scripts/gen_state_data.js emits the same file.
const CONSTITUENCY_ALIASES = require('../data/state_constituency_aliases.json').aliases;

const MLA_BY_KEY = MLA_ROSTER.reduce((acc, m) => {
  acc[m.key || normalizeConstituencyKey(m.constituency)] = m;
  return acc;
}, {});

const getMlaByConstituency = (name) => {
  const k = normalizeConstituencyKey(name);
  return MLA_BY_KEY[k] || MLA_BY_KEY[CONSTITUENCY_ALIASES[k]] || null;
};

const getAllMlas = () => MLA_ROSTER;

/* ─── parse "Rs 14,27,05,249 ~ 14 Crore+" → numeric rupees ────────── */
const parseRupees = (raw) => {
  if (!raw) return 0;
  const m = String(raw).match(/Rs\s*([0-9,]+)/i);
  if (!m) return 0;
  return Number(m[1].replace(/,/g, '')) || 0;
};

/* ─── multilingual civic-issue lexicon ────────────────────────────── */
/* Tokens in English, Punjabi (Gurmukhi + romanised) and Hindi (Devanagari),
 * matched by utils/lexiconMatch (whole words for Latin script, substrings for
 * Gurmukhi / Devanagari). Tokens must be specific enough not to hide inside
 * unrelated words (bare "ration" would match "administration"). */
const ISSUE_LEXICON = {
  roads: [
    'road', 'pothole', 'highway', 'flyover', 'bridge', 'national highway',
    'sadak', 'sadkan', 'tooti sadak',
    'ਸੜਕ', 'ਸੜਕਾਂ', 'ਟੋਏ', 'ਪੁਲ', 'ਹਾਈਵੇ',
    'सड़क', 'सडक', 'गड्ढा', 'गड्ढे', 'पुल', 'पुलिया',
  ],
  water: [
    'water', 'drinking water', 'tap water', 'borewell', 'hand pump', 'pipeline', 'tanker', 'canal water',
    'groundwater', 'paani', 'pani',
    'ਪੀਣ ਵਾਲਾ ਪਾਣੀ', 'ਪਾਣੀ', 'ਨਹਿਰੀ ਪਾਣੀ', 'ਟਿਊਬਵੈੱਲ',
    'पानी', 'पेयजल', 'हैंडपंप', 'नहरी पानी',
  ],
  electricity: [
    'electricity', 'power supply', 'power cut', 'power outage', 'no current', 'transformer', 'voltage', 'smart meter',
    'pspcl', 'bijli', 'bijli bill', 'zero bill',
    'ਬਿਜਲੀ', 'ਬਿਜਲੀ ਕੱਟ', 'ਟ੍ਰਾਂਸਫਾਰਮਰ', 'ਬਿਜਲੀ ਬਿੱਲ',
    'बिजली', 'करंट', 'ट्रांसफार्मर', 'बिजली बिल',
  ],
  drainage: [
    'drainage', 'sewage', 'sewer', 'gutter', 'manhole', 'flooding', 'waterlogging',
    'nali', 'seevrage',
    'ਸੀਵਰੇਜ', 'ਨਾਲੀ', 'ਗੰਦਾ ਪਾਣੀ', 'ਪਾਣੀ ਭਰ',
    'नाली', 'सीवर', 'जल निकासी', 'जलभराव',
  ],
  sanitation: [
    'garbage', 'sanitation', 'toilet', 'solid waste', 'waste management', 'garbage dump',
    'kooda', 'kachra',
    'ਕੂੜਾ', 'ਸਫ਼ਾਈ', 'ਸਫਾਈ', 'ਪਖਾਨ',
    'कचरा', 'कूड़ा', 'स्वच्छता', 'सफाई', 'शौचालय',
  ],
  health: [
    'hospital', 'phc', 'chc', 'ambulance', 'doctor', 'medicine', 'clinic', 'health', 'pgi', 'aiims', 'aam aadmi clinic',
    'sehat card', 'haspatal',
    'ਹਸਪਤਾਲ', 'ਡਾਕਟਰ', 'ਦਵਾਈ', 'ਸਿਹਤ', 'ਆਮ ਆਦਮੀ ਕਲੀਨਿਕ', 'ਐਂਬੂਲੈਂਸ',
    'अस्पताल', 'डॉक्टर', 'दवा', 'स्वास्थ्य', 'एम्बुलेंस',
  ],
  education: [
    'school', 'college', 'teacher', 'education', 'student', 'scholarship', 'fees', 'schools of eminence',
    'ett', 'master cadre', 'adhyapak',
    'ਸਕੂਲ', 'ਕਾਲਜ', 'ਅਧਿਆਪਕ', 'ਸਿੱਖਿਆ', 'ਵਜ਼ੀਫ਼ਾ', 'ਵਜੀਫਾ', 'ਫੀਸ',
    'स्कूल', 'कॉलेज', 'शिक्षा', 'शिक्षक', 'फीस', 'छात्रवृत्ति',
  ],
  employment: [
    'job', 'jobs', 'employment', 'unemployment', 'salary', 'wages', 'vacancy', 'recruitment', 'ppsc', 'psssb',
    'naukri', 'naukriyan', 'berozgari', 'bharti', 'kacche mulazam', 'regularisation',
    'ਨੌਕਰੀ', 'ਨੌਕਰੀਆਂ', 'ਰੁਜ਼ਗਾਰ', 'ਬੇਰੁਜ਼ਗਾਰੀ', 'ਤਨਖ਼ਾਹ', 'ਤਨਖਾਹ', 'ਭਰਤੀ', 'ਕੱਚੇ ਮੁਲਾਜ਼ਮ',
    'नौकरी', 'रोजगार', 'बेरोजगारी', 'वेतन', 'भर्ती',
  ],
  agriculture: [
    'farmer', 'crop', 'fertilizer', 'fertiliser', 'dap', 'urea', 'irrigation', 'paddy', 'wheat', 'msp',
    'paddy procurement', 'wheat procurement', 'mandi', 'stubble', 'parali', 'girdawari', 'kisan',
    'ਕਿਸਾਨ', 'ਫ਼ਸਲ', 'ਫਸਲ', 'ਖਾਦ', 'ਡੀਏਪੀ', 'ਸਿੰਚਾਈ', 'ਝੋਨਾ', 'ਝੋਨੇ', 'ਕਣਕ', 'ਮੰਡੀ', 'ਪਰਾਲੀ', 'ਗਿਰਦਾਵਰੀ',
    'किसान', 'फसल', 'खाद', 'सिंचाई', 'धान', 'गेहूं', 'मंडी', 'पराली', 'समर्थन मूल्य',
  ],
  welfare: [
    'pension', 'ration card', 'ration shop', 'blue card', 'atta dal', 'subsidy', 'scheme', 'beneficiary',
    'shagun', 'ashirwad scheme', 'pm awas', 'mgnrega', 'yojana',
    'ਪੈਨਸ਼ਨ', 'ਰਾਸ਼ਨ', 'ਨੀਲਾ ਕਾਰਡ', 'ਆਟਾ ਦਾਲ', 'ਸਬਸਿਡੀ', 'ਯੋਜਨਾ', 'ਸਕੀਮ', 'ਮਨਰੇਗਾ',
    'पेंशन', 'राशन', 'सब्सिडी', 'योजना', 'आवास', 'मनरेगा',
  ],
  law_and_order: [
    'police', 'crime', 'theft', 'snatching', 'assault', 'safety', 'illegal', 'goonda', 'gangster', 'extortion',
    'drugs', 'narcotic', 'chitta', 'heroin', 'overdose', 'sand mafia', 'illegal mining', 'liquor',
    'ਪੁਲਿਸ', 'ਪੁਲੀਸ', 'ਅਪਰਾਧ', 'ਚੋਰੀ', 'ਲੁੱਟ', 'ਗੈਂਗਸਟਰ', 'ਫਿਰੌਤੀ', 'ਨਸ਼ਾ', 'ਨਸ਼ੇ', 'ਚਿੱਟਾ', 'ਰੇਤ ਮਾਫੀਆ', 'ਸ਼ਰਾਬ',
    'पुलिस', 'अपराध', 'सुरक्षा', 'चोरी', 'नशा', 'गैंगस्टर', 'रेत माफिया', 'शराब',
  ],
};

const ISSUE_CATEGORIES = Object.keys(ISSUE_LEXICON);

/**
 * Classify a piece of grievance text into civic-issue categories.
 * Returns an array of matched category keys (may be empty).
 */
const classifyIssues = (text) => {
  const lower = String(text || '').toLowerCase();
  if (!lower) return [];
  const hits = [];
  for (const [category, tokens] of Object.entries(ISSUE_LEXICON)) {
    if (tokens.some((t) => tokenOccurs(lower, t))) hits.push(category);
  }
  return hits;
};

/** Roster key for any spelling of an AC name (alias-aware), or null. */
const resolveConstituencyKey = (name) => {
  const m = getMlaByConstituency(name);
  return m ? (m.key || normalizeConstituencyKey(m.constituency)) : null;
};

module.exports = {
  MLA_ROSTER,
  resolveConstituencyKey,
  ISSUE_CATEGORIES,
  normalizeConstituencyKey,
  getMlaByConstituency,
  getAllMlas,
  parseRupees,
  classifyIssues,
  ISSUE_LEXICON,
};
