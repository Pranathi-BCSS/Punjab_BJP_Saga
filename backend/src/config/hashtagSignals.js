/**
 * hashtagSignals
 * ─────────────────────────────────────────────────────────────────────────────
 * Two small jobs, both about hashtags, both deliberately conservative.
 *
 *   1. segmentHashtags()  — split compound hashtags so the existing alias scan
 *                           can see the entity glued inside them.
 *   2. STANCE_HASHTAGS    — the curated few that carry a DIRECTION, not just a
 *                           name.
 *
 * ── 1. WHY SEGMENTATION, AND WHY SO LITTLE OF IT ──
 * The alias scan already catches many hashtags, because it is a substring match:
 * `#BhagwantMannGovt` and `#CongressPunjab` already contain the aliases
 * "bhagwantmann" and "congress". Multi-word aliases ("bhagwant mann",
 * "akali dal") need the space that segmentation below restores.
 *
 * What fails is a SHORT alias glued to a preceding word. Aliases of 4 characters
 * or fewer require a non-word boundary (so "inc" does not match "including"), and
 * in `#PunjabRejectsBJP` the "bjp" is preceded by "s" — no boundary, no match.
 * Splitting on case transitions turns it into "Punjab Rejects BJP" and the
 * existing rule works.
 *
 * So this adds ONE narrow capability. It does not attempt general word
 * segmentation of `#savepunjabwater` — that needs a dictionary, and guessing
 * word boundaries invents entities that were never mentioned.
 *
 * ── 2. WHY A CURATED LIST FOR STANCE ──
 * `#UdtaPunjab` names no one, yet it is a jibe at whoever governs the state on
 * drugs; `#IkMaukaKejriwalNu` ("one chance to Kejriwal") is AAP's own 2022
 * slogan. The direction lives in the campaign phrase, which cannot be derived
 * from a roster of names.
 *
 * These cannot be generated, only listed, so the list is short and explicit.
 * Anything not on it contributes an entity mention and nothing more.
 *
 * ── THE GUARDS ──
 * • Capped. A stuffed post (one real example carried 12 hashtags) would otherwise
 *   look like it is about everyone.
 * • Advisory only. These signals are exposed on the context for the prompt and
 *   for review; they never overrule what the sentence itself says. A hashtag can
 *   ADD an entity, never outrank the body text.
 */

/**
 * Hashtags carrying a direction, not just a name. `target` is a roster key
 * (politicalEntities.js ids: 'aap', 'bhagwant-mann', 'arvind-kejriwal', 'inc',
 * 'sad', 'bjp', 'state_government', 'union_government', 'scheme-…').
 * Keys are lower-case; Gurmukhi keys would be kept as written (toLowerCase
 * leaves them unchanged) — none is listed yet, because no Gurmukhi-script
 * campaign tag could be confirmed in use.
 *
 * THE CLIENT IS THE BJP IN PUNJAB (with its NDA partner the SAD and the
 * BJP-led 'union_government'). 'aap' / 'bhagwant-mann' / 'state_government' /
 * scheme-* are the OPPOSITION (the AAP government): "attack" on them is
 * pro-client in effect, "support" for them is anti-client. 'inc' is also
 * opposition. Direction is stored relative to the TARGET; the client-relative
 * reading comes from the target's alignment in politicalEntities.
 *
 * Direction traps, read before adding tags:
 * • #UdtaPunjab is a 2016 film title and was first used against the SAD–BJP
 *   government; today the opposition uses it against the AAP government. Filed
 *   as an attack on the state government; the body decides.
 * • Scheme / campaign tags (#YudhNashianVirudh, #AamAadmiClinic,
 *   #1000Gift4PunjabWomen, #PunjabSikhyaKranti) are mostly
 *   government publicity, but critics also use them to mock the drive or
 *   complain about a clinic. They are filed as support and stay advisory.
 * • #DrugFreePunjab and #KisanAndolan are used by government and critics alike;
 *   #FarmersProtest, #SYL, #PunjabDaPaani and #Chandigarh are argued by every
 *   side (against the Centre, the state or a neighbouring state) — not curated.
 *
 * Kept deliberately small: only tags whose campaign phrase is well established.
 * Extend as new campaign tags appear, with an example post URL in the research
 * notes.
 */
const STANCE_HASHTAGS = {
    // ── attacks on the AAP state government (pro-client) ──
    udtapunjab: { target: 'state_government', direction: 'attack' },

    // ── support for AAP / its government and schemes (anti-client) ──
    ikmaukakejriwalnu: { target: 'aap', direction: 'support' },          // AAP's 2022 assembly-campaign slogan
    ekmaukakejriwalnu: { target: 'aap', direction: 'support' },
    kejriwaldiguarantee: { target: 'aap', direction: 'support' },        // AAP's 2022 guarantees campaign
    yudhnashianvirudh: { target: 'scheme-yudh-nashian-virudh', direction: 'support' }, // government anti-drug drive (2025)
    yudhnasheyanvirudh: { target: 'scheme-yudh-nashian-virudh', direction: 'support' },
    aamaadmiclinic: { target: 'scheme-aam-aadmi-clinic', direction: 'support' },
    '1000gift4punjabwomen': { target: 'scheme-mawan-dheeyan-satkar', direction: 'support' }, // ₹1,000-a-month women's scheme
    punjabsikhyakranti: { target: 'scheme-sikhya-kranti', direction: 'support' },          // government education drive
};

/** Hard ceiling on hashtags considered, defeating hashtag-stuffing. */
const MAX_HASHTAGS = parseInt(process.env.MAX_HASHTAGS_CONSIDERED || '12', 10);

/** Lookup / de-duplication key: lower-case, zero-width (non-)joiners removed. */
const tagKey = (tag) => String(tag).toLowerCase().replace(/[\u200c\u200d]/g, '');

/**
 * Every hashtag in the post, `#` stripped, in order, capped.
 *
 * CASE IS PRESERVED. Segmentation splits on case transitions, so lowercasing
 * here would destroy the only boundary "#PunjabRejectsBJP" has and silently reduce this
 * module to a no-op. Callers that need a lookup key lowercase at the point of
 * use; de-duplication is case-insensitive so "#BJP" and "#bjp" count once.
 */
const extractHashtags = (text) => {
    const out = [];
    const seen = new Set();
    // \p{L}\p{M}\p{N} keeps Gurmukhi and Devanagari tags whole — Indic vowel
    // signs (ਿ ੀ ੁ, addak ੱ, tippi ੰ) are separate combining marks and \w alone
    // would cut a tag in half ("#ਭਗਵੰਤ_ਮਾਨ"). Zero-width (non-)joiners (U+200C /
    // U+200D, format characters, not marks) can appear inside Indic words after a
    // virama, so ZWNJ/ZWJ are allowed inside a tag.
    const rx = /#([\p{L}\p{M}\p{N}_\u200c\u200d]{2,60})/gu;
    let m;
    while ((m = rx.exec(String(text || ''))) !== null) {
        const tag = m[1];
        const key = tagKey(tag);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(tag);
        if (out.length >= MAX_HASHTAGS) break;
    }
    return out;
};

/**
 * Split compound hashtags on case transitions and separators, and return the
 * pieces as spaced text for the alias scan to read.
 *
 * `#PunjabRejectsBJP` → "Punjab Rejects BJP" → the short alias "bjp" now has a word boundary.
 *
 * Returns '' when nothing splits, so callers can skip a second scan entirely.
 */
const segmentHashtags = (text) => {
    const pieces = [];
    for (const tag of extractHashtags(text)) {
        const split = String(tag)
            // camelCase / PascalCase boundaries, both directions, so "PunjabRejectsBJP"
            // and "BJPPunjab" both break correctly.
            .replace(/([a-z\d])([A-Z])/g, '$1 $2')
            .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
            .replace(/[_\-.]+/g, ' ')
            .trim();
        // Only worth adding when it actually changed — otherwise the plain scan
        // has already seen this exact string.
        if (split && split !== tag) pieces.push(split);
    }
    return pieces.join(' ');
};

/**
 * Curated stance hashtags present in the text.
 * @returns {Array<{tag, target, direction}>}
 */
const findStanceHashtags = (text) => {
    const out = [];
    for (const tag of extractHashtags(text)) {
        const hit = STANCE_HASHTAGS[tagKey(tag)];
        if (hit) out.push({ tag, target: hit.target, direction: hit.direction });
    }
    return out;
};

module.exports = {
    STANCE_HASHTAGS,
    MAX_HASHTAGS,
    extractHashtags,
    segmentHashtags,
    findStanceHashtags,
};
