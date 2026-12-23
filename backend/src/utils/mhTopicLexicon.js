/**
 * mhTopicLexicon — assign an issue topic where the LLM declined to, for an
 * optional SECONDARY vertical. DORMANT in the Punjab deployment:
 * data/mh_topic_lexicon.json is an empty skeleton, so topicFor() returns null.
 *
 * It only fills a NULL topic (an LLM-assigned topic is never overwritten),
 * longest term first so a compound always beats its parts.
 */
const LEX = require('../data/mh_topic_lexicon.json');

/** Flattened, longest first, so a compound always beats its parts. */
const TERMS = [];
for (const [topic, list] of Object.entries(LEX.topics || {})) {
    for (const term of list) {
        const t = String(term || '').trim().toLowerCase();
        if (t.length >= 3) TERMS.push({ term: t, topic });
    }
}
TERMS.sort((a, b) => b.term.length - a.term.length);

/** Every topic this lexicon can produce — used by the tests. */
const TOPICS = [...new Set(TERMS.map((t) => t.topic))];

/**
 * @param {string} text
 * @returns {{topic,term}|null} the first (longest) term found, or null.
 */
const topicFor = (text) => {
    const lower = String(text || '').toLowerCase();
    if (!lower) return null;
    const hit = TERMS.find((t) => lower.includes(t.term));
    return hit ? { topic: hit.topic, term: hit.term } : null;
};

module.exports = { topicFor, TERMS, TOPICS };
