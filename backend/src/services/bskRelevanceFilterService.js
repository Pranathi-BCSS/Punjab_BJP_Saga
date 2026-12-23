/**
 * bskRelevanceFilterService
 *
 * Fast single-pass relevance gate that decides whether a tweet is about the
 * FOCUS leadership the client (BJP) monitors — Chief Minister Bhagwant Mann,
 * the secondary target (the head of the AAP Punjab unit, read from the roster)
 * and the Aam Aadmi Party / Punjab government around them. Heuristic first; ambiguous text falls
 * through to the configured LLM provider.
 *
 * NOTE: the output key `is_bsk` and the `target` values 'bsk' | 'bsk_son' are
 * LEGACY identifiers kept unchanged for backward compatibility with the
 * Grievance model and downstream services. Their meaning in this deployment:
 *   bsk           → primary focus leader (Bhagwant Mann, Chief Minister — opposition to the client)
 *   bsk_son       → secondary focus leader (SECONDARY_TARGET_KEY)
 *   client_party  → the monitored party (AAP) and the state government it runs
 *                   (renamed from the previous deployment's party-machinery
 *                   key; nothing reads the old value)
 *
 * Input  : raw tweet text (string)
 * Output : {
 *            is_bsk:           boolean,
 *            confidence:       number 0..1,
 *            stance:           'positive' | 'negative' | 'neutral' | 'unknown',
 *            topic:            short string  (e.g. "paddy procurement", "welfare scheme"),
 *            reason:           one-line natural-language explanation,
 *            target:           'bsk' | 'bsk_son' | 'client_party' | 'unrelated',
 *          }
 *
 * Heuristic fast-path: any tweet text containing an unambiguous leader token
 * (full name, official handle) returns true without hitting the LLM.
 *
 * If the LLM is unreachable or returns garbage we fall back to the heuristic —
 * so the pipeline keeps producing data even if the LLM is down.
 */
const { chatJson } = require('./llmProvider');
const { POLITICAL_ENTITIES, PRIMARY_TARGET_KEY, SECONDARY_TARGET_KEY } = require('../config/politicalEntities');
const { STATE_NAME, CLIENT_DESCRIPTION, OUR_CAMP_SUMMARY, OPPOSITION_SUMMARY, LANGUAGES_DESCRIPTION } = require('../config/deployment');

const LLM_TIMEOUT = parseInt(process.env.BSK_FILTER_TIMEOUT_MS || '45000', 10);

const PRIMARY_NAME = POLITICAL_ENTITIES[PRIMARY_TARGET_KEY]?.canonical || 'the Chief Minister';
const SECONDARY_NAME = POLITICAL_ENTITIES[SECONDARY_TARGET_KEY]?.canonical || "the party's state unit head";

/** The client party's target value (see the header note). */
const CLIENT_PARTY_TARGET = 'client_party';

// ─── Heuristic tokens — case-insensitive substring match ───────────
// Full names, titles that only ever mean him, and handles. A bare name
// ("mann", "bhagwant", "aap") is shared by millions — "mann" is Hindi for
// "mind", "aap" is "you" — and would pull unrelated posts into the Mentions
// feed, which also filters on this list.
const PRIMARY_TOKENS = [
  'bhagwant mann', 'bhagwantmann', 'bhagwant singh mann', 'cm bhagwant', 'cm mann', 'chief minister mann',
  'punjab cm mann', '@bhagwantmann', '#bhagwantmann',
  'ਭਗਵੰਤ ਮਾਨ', 'ਭਗਵੰਤ ਸਿੰਘ ਮਾਨ', 'ਮੁੱਖ ਮੰਤਰੀ ਮਾਨ', 'ਸੀਐਮ ਮਾਨ', 'ਸੀਐੱਮ ਮਾਨ',
  'भगवंत मान', 'सीएम मान', 'मुख्यमंत्री मान',
];

/**
 * The secondary target is computed from the roster (it changes when the party
 * reorganises), so its tokens are too: the full canonical name, its handles,
 * and multi-word or native-script aliases — never a single Latin word, which
 * would be a bare given name or surname.
 */
const SECONDARY_TOKENS = (() => {
  if (SECONDARY_TARGET_KEY === PRIMARY_TARGET_KEY) return [];
  const ent = POLITICAL_ENTITIES[SECONDARY_TARGET_KEY];
  if (!ent) return [];
  const toks = [ent.canonical, ...(ent.aliases || [])]
    .map((a) => String(a || '').toLowerCase().trim())
    .filter((a) => a.length >= 5 && (a.startsWith('@') || /\s/.test(a) || !/[a-z]/.test(a)));
  return [...new Set(toks)].filter((t) => !PRIMARY_TOKENS.includes(t));
})();

const HARD_BSK_TOKENS = [
  ...PRIMARY_TOKENS,
  ...SECONDARY_TOKENS,
  'aam aadmi party', 'aam admi party', 'aappunjab', '@aappunjab', '@aamaadmiparty', '#aappunjab',
  'ਆਮ ਆਦਮੀ ਪਾਰਟੀ', 'आम आदमी पार्टी',
  // The CM's seat. Gurmukhi only: Latin "dhuri" hides inside "Madhuri".
  'ਧੂਰੀ',
];

const SOFT_BSK_TOKENS = [
  // Government context that often appears with the leadership
  'punjab government', 'punjab govt', 'government of punjab', 'mann government', 'mann govt', 'mann sarkar',
  'ਪੰਜਾਬ ਸਰਕਾਰ', 'ਮਾਨ ਸਰਕਾਰ', 'पंजाब सरकार', 'मान सरकार',
  'aam aadmi clinic', 'ਆਮ ਆਦਮੀ ਕਲੀਨਿਕ', 'yudh nashian virudh', 'ਯੁੱਧ ਨਸ਼ਿਆਂ ਵਿਰੁੱਧ', 'rangla punjab', 'ਰੰਗਲਾ ਪੰਜਾਬ',
];

function heuristicMatch(text) {
  const lower = String(text || '').toLowerCase();
  for (const t of HARD_BSK_TOKENS) {
    if (lower.includes(t)) return { matched: true, strength: 'hard', token: t };
  }
  for (const t of SOFT_BSK_TOKENS) {
    if (lower.includes(t)) return { matched: true, strength: 'soft', token: t };
  }
  return { matched: false };
}

/* ─── LLM call (RapidAPI ChatGPT-42) ──────────────────────────── */
async function askLLM(tweetText) {
  const prompt = `You are filtering tweets for a political media-monitoring system serving ${CLIENT_DESCRIPTION}.
The system monitors the ${STATE_NAME} state government for the client, which is in opposition.
The primary subject is ${PRIMARY_NAME}, Chief Minister of ${STATE_NAME} (Aam Aadmi Party, which governs alone).
The secondary subject is ${SECONDARY_NAME}, a senior Aam Aadmi Party leader.
Client camp: ${OUR_CAMP_SUMMARY}.
Opposition to the client (incl. the governing AAP): ${OPPOSITION_SUMMARY}.

TWEET (verbatim, may be ${LANGUAGES_DESCRIPTION}):
"""
${String(tweetText || '').slice(0, 800)}
"""

Decide whether this tweet is meaningfully about ${PRIMARY_NAME}, ${SECONDARY_NAME}, the Aam Aadmi
Party in ${STATE_NAME}, or the state government, its departments and schemes, or the CM's constituency
(Dhuri). A tweet that merely mentions ${STATE_NAME} politics generically, or is about Pakistani Punjab,
Haryana or Delhi with no ${STATE_NAME} angle, is NOT relevant. A tweet that targets,
defends, mocks, praises, or reports on this leadership or party IS relevant.

The JSON keys below are fixed identifiers — map: "bsk" = ${PRIMARY_NAME}, "bsk_son" = ${SECONDARY_NAME},
"client_party" = the Aam Aadmi Party / the ${STATE_NAME} government and its departments.

Reply with EXACTLY one JSON object on a single line, no prose, no markdown:
{"is_bsk": true|false, "confidence": 0.0-1.0, "stance": "positive"|"negative"|"neutral"|"unknown", "target": "bsk"|"bsk_son"|"client_party"|"unrelated", "topic": "short label", "reason": "one short sentence"}`;

  try {
    return await chatJson({
      prompt,
      temperature: 0.1,
      maxTokens: 400,
      timeoutMs: LLM_TIMEOUT,
    });
  } catch (err) {
    return { __error: err.message || 'rapidapi call failed' };
  }
}

/* ─── public API ─────────────────────────────────────────────── */
async function checkRelevance(tweetText, { allowLLM = true } = {}) {
  const text = String(tweetText || '').trim();
  if (!text) {
    return { is_bsk: false, confidence: 0, stance: 'unknown', target: 'unrelated', topic: '', reason: 'empty text' };
  }

  // 1. Heuristic fast-path
  const heur = heuristicMatch(text);
  if (heur.matched && heur.strength === 'hard') {
    return {
      is_bsk: true,
      confidence: 0.95,
      stance: 'unknown',
      target: PRIMARY_TOKENS.includes(heur.token) ? 'bsk'
        : SECONDARY_TOKENS.includes(heur.token) ? 'bsk_son'
        : CLIENT_PARTY_TARGET,
      topic: 'name match',
      reason: `Matched token "${heur.token}"`,
      heuristic: true,
    };
  }

  // 2. LLM gate (skip on demand for speed-only runs)
  if (!allowLLM) {
    return heur.matched
      ? { is_bsk: true, confidence: 0.55, stance: 'unknown', target: CLIENT_PARTY_TARGET, topic: 'soft match', reason: `Soft token "${heur.token}"`, heuristic: true }
      : { is_bsk: false, confidence: 0.05, stance: 'unknown', target: 'unrelated', topic: '', reason: 'no token, llm skipped', heuristic: true };
  }

  const llm = await askLLM(text);
  if (!llm || llm.__error) {
    // Fall back to heuristic if RapidAPI broken
    return heur.matched
      ? { is_bsk: true, confidence: 0.5, stance: 'unknown', target: CLIENT_PARTY_TARGET, topic: 'soft match (llm down)', reason: `RapidAPI unreachable; soft heuristic on "${heur.token}"`, heuristic: true, llm_error: llm?.__error }
      : { is_bsk: false, confidence: 0.1, stance: 'unknown', target: 'unrelated', topic: '', reason: 'no match + llm unreachable', heuristic: true, llm_error: llm?.__error };
  }

  // Sanitise LLM output
  return {
    is_bsk:     !!llm.is_bsk,
    confidence: Math.max(0, Math.min(1, Number(llm.confidence) || 0)),
    stance:     ['positive', 'negative', 'neutral', 'unknown'].includes(llm.stance) ? llm.stance : 'unknown',
    target:     ['bsk', 'bsk_son', CLIENT_PARTY_TARGET, 'unrelated'].includes(llm.target) ? llm.target : 'unrelated',
    topic:      String(llm.topic || '').slice(0, 80),
    reason:     String(llm.reason || '').slice(0, 200),
    heuristic:  false,
  };
}

module.exports = {
  checkRelevance,
  heuristicMatch,
  HARD_BSK_TOKENS,
  SOFT_BSK_TOKENS,
};
