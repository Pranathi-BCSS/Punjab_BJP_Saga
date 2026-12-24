/**
 * stanceEngine.js — Stage 4 of the target-aware sentiment pipeline.
 *
 * Given the resolved actors, the resolved sentiment TARGET, the tone aimed at
 * that target, and the Stage 2 context, this computes the client-relative
 * stance DETERMINISTICALLY. No LLM call, no network, no DB — the same inputs
 * always produce the same verdict.
 *
 * ═══ THE ONE RULE ═══════════════════════════════════════════════════════
 *   generic_sentiment = the literal tone of the text
 *   target_sentiment  = is this good or bad FOR OUR CLIENT (the BJP in Punjab and its NDA camp)
 *
 *   These are different values. "The Akalis looted Punjab" is generically NEGATIVE
 *   and client-POSITIVE. NEVER convert one directly into the other — always
 *   resolve the target and its camp first. Every historical bug in this
 *   subsystem has been a variant of that rule being broken.
 * ════════════════════════════════════════════════════════════════════════
 *
 * The decision matrix is client-agnostic: it reasons in terms of ally and
 * opposition, never BJP or INC by name. Alignment comes from the roster
 * (config/politicalEntities.js), which is the only state-specific input.
 */

const { POLITICAL_ENTITIES, resolveEntityKey } = require('../config/politicalEntities');
const { OUR_PARTY } = require('../config/politicalData');

/**
 * ═══ CLIENT RULE ═══════════════════════════════════════════════════════
 * The client is the BJP in Punjab (and the BJP-led Union government). Attacks
 * on BJP leaders, the BJP and the Centre are negative for the client; attacks
 * on the OPPOSITION — above all CM Bhagwant Mann, AAP, the AAP state
 * government and its schemes — are pro-client. The Shiromani Akali Dal is the
 * NDA coalition partner: an `ally` entity of another party is neither the
 * client's problem nor its credit (coalition-partner branch below).
 * An unnamed civic complaint lands on the STATE GOVERNMENT — AAP governs Punjab
 * alone, and it is the opposition here — so a service failure is pro-client
 * (indirect) and a civic improvement credits the opposition. The department is
 * named when ctx.client_department (from politicalContextService) recognises
 * one; `dept.minister` is then the AAP minister who owns it.
 * ════════════════════════════════════════════════════════════════════════
 */
const CLIENT_PARTY = String(OUR_PARTY.id || '').toLowerCase();
/** Display label of the state government (AAP's — the client's opposition). */
const STATE_GOVERNMENT_LABEL = (POLITICAL_ENTITIES.state_government && POLITICAL_ENTITIES.state_government.canonical) || 'State Government';

const CANONICAL_TO_KEY = new Map(
    Object.entries(POLITICAL_ENTITIES).map(([k, e]) => [String(e.canonical || '').toLowerCase(), k]),
);

/** Roster entity for an actor object, a key or a canonical label. */
const entityFor = (ref) => {
    if (!ref) return null;
    if (typeof ref === 'string') {
        const key = resolveEntityKey(ref) || CANONICAL_TO_KEY.get(ref.toLowerCase());
        return key ? POLITICAL_ENTITIES[key] : null;
    }
    const key = resolveEntityKey(ref.key || ref.canonical)
        || CANONICAL_TO_KEY.get(String(ref.canonical || ref.text || '').toLowerCase());
    return key ? POLITICAL_ENTITIES[key] : null;
};

/**
 * True when an ALLY-side entity is a coalition partner rather than the client
 * (an ally of another party, or a scheme the client does not run). In Punjab
 * that is the SAD (NDA partner since 24 Nov 2026). Unknown entities
 * are not treated as partners, so the matrix behaves as before for them.
 */
const isCoalitionPartner = (ref) => {
    const ent = entityFor(ref);
    if (!ent || ent.alignment !== 'ally') return false;
    if (String(ent.party || '').toLowerCase() !== CLIENT_PARTY) return true;
    return ent.type === 'scheme' && ent.client_owned === false;
};

const isClientEntity = (ref) => {
    const ent = entityFor(ref);
    return !!ent && ent.alignment === 'ally' && !isCoalitionPartner(ref);
};

/**
 * Alignment for a resolved actor. Prefers the affiliation the resolver already
 * attached; falls back to a roster lookup by entity key or canonical name so a
 * partially-populated actor object still lands on the right side.
 */
/** Party code of a resolved actor/target ('inc', 'bjp', …) from the roster, or null. */
const partyOf = (resolvedActor) => {
    if (!resolvedActor) return null;
    const key = resolveEntityKey(resolvedActor.key || resolvedActor.canonical);
    const ent = key ? POLITICAL_ENTITIES[key] : null;
    return ent && ent.party ? String(ent.party).toLowerCase() : null;
};

const alignmentOf = (resolvedActor) => {
    if (!resolvedActor) return null;
    if (resolvedActor.affiliation === 'ally' || resolvedActor.affiliation === 'opposition') {
        return resolvedActor.affiliation;
    }
    if (resolvedActor.affiliation === 'neutral') return 'neutral';

    const key = resolveEntityKey(resolvedActor.key || resolvedActor.canonical);
    const ent = key ? POLITICAL_ENTITIES[key] : null;
    return ent ? ent.alignment || null : null;
};

/**
 * The display name for a resolved actor/target — never the bare roster key or
 * the raw matched text ("bjp", "bhagwant-mann", a bare @handle). `.canonical`
 * is usually already set by the resolver, but every call site here used to
 * fall back straight to `.text`/`.key` whenever it wasn't. Roster lookup by
 * key is the correct fallback: it is only the raw string when the entity
 * genuinely isn't on the roster at all.
 */
const canonicalOf = (resolvedActor) => {
    if (!resolvedActor) return '';
    if (resolvedActor.canonical) return resolvedActor.canonical;
    const key = resolveEntityKey(resolvedActor.key || resolvedActor.text);
    const ent = key ? POLITICAL_ENTITIES[key] : null;
    return (ent && ent.canonical) || resolvedActor.text || resolvedActor.key || '';
};

/**
 * Find an ally/opposition hit straight from the deterministic Stage 2 pre-scan.
 * Used when the LLM's actor extraction surfaced nobody resolvable — e.g. a
 * passing mention, or a joke where the entity is present in the text but the
 * model did not treat them as "the actor".
 */
const findCtxHit = (ctx, alignment) => {
    const list = ctx && Array.isArray(ctx.mentioned_entities) ? ctx.mentioned_entities : [];
    // On the ally side, a client entity outranks a coalition partner named
    // alongside it (BJP outranks its partner SAD).
    if (alignment === 'ally') {
        const own = list.find((e) => e.alignment === 'ally' && isClientEntity(e));
        if (own) return own;
    }
    return list.find((e) => e.alignment === alignment) || null;
};

/**
 * THE DECISION MATRIX, IN ONE PLACE.
 *
 * Every branch below calls this, so the rules cannot drift apart per branch —
 * which is exactly how a matrix ends up disagreeing with itself.
 *
 * Note the deliberate asymmetry: PRAISE leaves `attack_target` empty —
 * whether the praise is of an ally or of the opposition, nobody is being
 * attacked. Only a NEGATIVE tone names the entity it lands on. Filling it on
 * praise-of-opposition made cards read "attack on <the leader being welcomed>"
 * (seen on three Congress posts welcoming their own state in-charge).
 * This is pinned by the regression suite.
 */
const applyMatrix = (side, entityLabel, tone, rationale) => ({
    ...applyMatrixCore(side, entityLabel, tone, rationale),
    // The entity the verdict was scored on. Callers use it as `target_entity`,
    // so leader popularity credits the same person the stance is about.
    scored_entity: entityLabel || '',
    scored_side: side,
});

const applyMatrixCore = (side, entityLabel, tone, rationale) => {
    if (side === 'ally' && isCoalitionPartner(entityLabel)) {
        // Client rule (top of file): a coalition partner is neither the client's
        // problem nor the client's credit.
        return {
            stance: 'neutral',
            beneficiary: 'none',
            attack_target: '',
            rationale: `${rationale} — coalition partner, not ${OUR_PARTY.name} (neutral)`,
        };
    }
    if (side === 'ally') {
        if (tone === 'negative') {
            return { stance: 'anti_target', beneficiary: 'opposition', attack_target: entityLabel || '', rationale };
        }
        if (tone === 'positive') {
            return { stance: 'pro_target', beneficiary: 'ours', attack_target: '', rationale };
        }
        return { stance: 'neutral', beneficiary: 'none', attack_target: '', rationale };
    }

    // opposition
    if (tone === 'negative') {
        // Negative about the opposition helps our client indirectly.
        return { stance: 'pro_target_indirect', beneficiary: 'ours', attack_target: entityLabel || '', rationale };
    }
    if (tone === 'positive') {
        // Praise, not an attack — see the asymmetry note on applyMatrix.
        return { stance: 'anti_target_indirect', beneficiary: 'opposition', attack_target: '', rationale };
    }
    return { stance: 'neutral', beneficiary: 'none', attack_target: '', rationale };
};

/**
 * Civic grievance with no named political actor. A service-failure complaint
 * implicates the RULING state government by default, and a civic improvement
 * credits it. In Punjab the ruling government (AAP) is the OPPOSITION to the
 * client, so the matrix runs on the opposition side.
 */
/** Side of the state government in the matrix ('opposition' here: AAP runs it, the client is BJP). */
const STATE_GOVERNMENT_SIDE = (POLITICAL_ENTITIES.state_government && POLITICAL_ENTITIES.state_government.alignment) === 'ally' ? 'ally' : 'opposition';

const civicVerdict = (tone, ctx) => {
    // Client rule: AAP governs Punjab alone, so an unnamed service-failure
    // complaint lands on the state government — the opposition. When
    // politicalContextService recognised the department (power, health, civil
    // supplies, police …) it is named in the rationale; `dept.minister` holds
    // the owner label (the AAP minister in charge).
    const dept = ctx && ctx.client_department;
    if (dept && dept.minister) {
        const why = `civic grievance about a state-government department (${dept.department})`;
        if (tone === 'positive' || tone === 'negative') {
            return { ...applyMatrixCore(STATE_GOVERNMENT_SIDE, dept.minister, tone, why), scored_entity: dept.minister, scored_side: STATE_GOVERNMENT_SIDE };
        }
        return { stance: 'neutral', beneficiary: 'none', attack_target: '', rationale: `${why}, neutral tone` };
    }
    const why = `civic grievance (unnamed) — ${STATE_GOVERNMENT_LABEL}, run by AAP alone (opposition to ${OUR_PARTY.name})`;
    if (tone === 'positive' || tone === 'negative') {
        // Negative ⇒ pro_target_indirect with the state government as attack_target;
        // positive ⇒ anti_target_indirect (credit to the opposition's government).
        return { ...applyMatrixCore(STATE_GOVERNMENT_SIDE, STATE_GOVERNMENT_LABEL, tone, why), scored_entity: STATE_GOVERNMENT_LABEL, scored_side: STATE_GOVERNMENT_SIDE };
    }
    return { stance: 'neutral', beneficiary: 'none', attack_target: '', rationale: `${why}, neutral tone` };
};

/**
 * @param {object}   input
 * @param {Array}    input.resolvedActors     entities appearing in the post
 * @param {object}   input.resolvedTarget     the entity the tone is aimed AT (may be null)
 * @param {Array}    input.candidateSubjects  beneficiary groups (students, farmers…)
 * @param {string}   input.generic_sentiment  the tone the matrix should consume —
 *                                            callers pass `target_tone` here when
 *                                            it was extracted (see politicalSentimentService)
 * @param {object}   input.ctx                politicalContextService snapshot
 */
const compute = ({
    resolvedActors = [],
    resolvedTarget = null,
    candidateSubjects = [],
    generic_sentiment = 'neutral',
    raw_sentiment = null,
    ctx = {},
} = {}) => {
    // `generic_sentiment` here is the tone aimed AT the target. When the model
    // could not read one ("neutral") but the post itself clearly leans
    // positive or negative ("CM inaugurated the bridge, great relief!"), the
    // post's raw sentiment decides. A deliberate mixed post keeps its explicit
    // target tone ("I back the farmers — the govt order must go" = negative).
    const rawTone = raw_sentiment === 'positive' || raw_sentiment === 'negative' ? raw_sentiment : null;
    // 'moderate' is the retired name of 'neutral'.
    const targetTone = generic_sentiment === 'moderate' ? 'neutral' : generic_sentiment;
    // Not when BOTH camps are named and the target tone was read as neutral: the
    // post's good mood then belongs to one of them and nothing says which ("BJP
    // workers join AAP, warm welcome" is not praise of the BJP).
    const campsNamed = new Set([...resolvedActors, resolvedTarget, ...((ctx && ctx.mentioned_entities) || [])]
        .map((r) => alignmentOf(r)).filter((a) => a === 'ally' || a === 'opposition'));
    const moodIsAmbiguous = rawTone === 'positive' && resolvedTarget && campsNamed.size === 2;
    const tone = targetTone === 'neutral' && rawTone && !moodIsAmbiguous ? rawTone : targetTone;
    // A civic complaint names no target, so its raw tone is the only signal.
    const civicTone = rawTone || tone;

    // Nothing to reason about at all — except a civic grievance, which
    // implicates the government even when nobody is named ("no water in
    // Sangrur for 4 days").
    if (!resolvedActors.length && !candidateSubjects.length && !resolvedTarget) {
        if (ctx && ctx.mode === 'civic_grievance') return civicVerdict(civicTone, ctx);
        // The extractor named nobody, but the post itself names roster entities
        // of ONE camp only (a tagged handle, 'ਪੰਜਾਬ ਸਰਕਾਰ') and has a clear tone:
        // that camp is what the tone is about.
        const ctxSides = [...new Set((ctx?.mentioned_entities || []).map((e) => e.alignment).filter((a) => a === 'ally' || a === 'opposition'))];
        if (ctxSides.length === 1 && (tone === 'positive' || tone === 'negative')) {
            const named = findCtxHit(ctx, ctxSides[0]);
            return applyMatrix(ctxSides[0], canonicalOf(named), tone, 'context rule (one camp named)');
        }
        return { stance: 'unrelated', beneficiary: 'none', attack_target: '', rationale: 'no actors/subjects' };
    }

    // A client actor outranks a coalition partner named in the same post.
    const allyHit = resolvedActors.find((r) => alignmentOf(r) === 'ally' && isClientEntity(r))
        || resolvedActors.find((r) => alignmentOf(r) === 'ally');
    const oppHit = resolvedActors.find((r) => alignmentOf(r) === 'opposition');

    // Stage 2 found nothing political, but the extractor resolved a rostered
    // actor or target (typically a name written in a script Stage 2 has no
    // alias for). The resolver is the later, better-informed signal, so the
    // "irrelevant" short-circuit applies only when nothing resolved to a side.
    const targetResolvesToSide = ['ally', 'opposition'].includes(alignmentOf(resolvedTarget));
    if (ctx && ctx.mode === 'irrelevant' && !targetResolvesToSide && !allyHit && !oppHit) {
        return { stance: 'unrelated', beneficiary: 'none', attack_target: '', rationale: 'context not relevant' };
    }

    /**
     * AUTHORITATIVE: who the tone is actually directed AT.
     *
     * The actor list answers "who appears in this post", NOT "who is this post
     * about" — and `.find()` over it picks whichever side the extractor happened
     * to list first, so a post naming BOTH camps could resolve either way on
     * different runs of the same text. That is the non-determinism this field
     * exists to kill.
     *
     * Purely additive: when `sentiment_target` is absent, or resolves to
     * nothing/neutral, every branch below runs exactly as it did before, so
     * single-side posts are unaffected.
     */
    const targetAlignment = alignmentOf(resolvedTarget);
    const targetSide = (targetAlignment === 'ally' || targetAlignment === 'opposition')
        ? targetAlignment
        : null;

    /**
     * CROSS-CAMP PRIOR — an opponent addressing our side is not endorsing it.
     *
     * A deterministic backstop for the case where the extractor picks the right
     * target but the wrong tone. When a roster-resolved OPPOSITION author
     * addresses OUR side and the extractor still claims the tone is positive,
     * that is the far less likely reading: genuine cross-camp praise is rare,
     * whereas criticism wrapped around support for a sympathetic group is the
     * single most common political post shape.
     *
     * It does NOT silently invert the verdict — that would suppress real
     * congratulations and condolences. It downgrades the tone to `neutral`, so
     * the post lands on `neutral` + human review instead of asserting good news
     * for the client. Symmetric for an ally author addressing the opposition.
     * Fires only when the author actually resolves to the roster, so citizen and
     * parody accounts are untouched.
     */
    const authorAlignment = ctx && ctx.author_alignment;
    const authorIsRostered = authorAlignment === 'ally' || authorAlignment === 'opposition';

    /**
     * The prior also covers RIVALS INSIDE THE OPPOSITION CAMP. With the BJP as
     * client, AAP (the state government) and the Congress are both opposition
     * but bitter rivals: a Congress account "praising" Bhagwant Mann is far
     * likelier sarcasm than endorsement. Allies praising each other (BJP/SAD)
     * stay untouched — the client camp is one coalition.
     */
    const targetPartyForPrior = partyOf(resolvedTarget);
    const rivalInOpposition = targetSide === 'opposition' && authorAlignment === 'opposition'
        && ctx.author_party && targetPartyForPrior && ctx.author_party !== targetPartyForPrior;
    let effectiveTone = tone;
    if (targetSide && authorIsRostered && (authorAlignment !== targetSide || rivalInOpposition) && tone === 'positive') {
        effectiveTone = 'neutral';
    }

    if (targetSide) {
        /**
         * AUTHOR-IS-TARGET CORRECTION — "a speaker does not attack themselves".
         *
         * The extractor's most common failure is returning the SPEAKER as the
         * sentiment target. When the extracted target is the author's OWN side,
         * the tone is negative, and the OTHER camp is present in the post, the
         * extraction is almost certainly inverted — so re-point it.
         *
         * Kept deliberately narrow so it cannot corrupt legitimate cross-camp
         * attacks. Requires ALL of:
         *   • the author actually resolves to the roster (null ⇒ never fires);
         *   • the OPPOSITE camp is present, so an opposition account attacking
         *     another opposition party (no ally named) is untouched;
         *   • negative tone only — praise of one's own side is normal.
         */
        if (effectiveTone === 'negative' && authorIsRostered && targetSide === authorAlignment) {
            const otherSide = authorAlignment === 'ally' ? 'opposition' : 'ally';
            const otherHit = findCtxHit(ctx, otherSide);
            if (otherHit) {
                return applyMatrix(
                    otherSide,
                    canonicalOf(otherHit),
                    effectiveTone,
                    `author-is-target correction (author=${authorAlignment}, re-pointed to ${otherSide})`,
                );
            }
            // No other camp named, and the target is the author's OWN party.
            // If ANOTHER PARTY of the same camp is named (a Congress account
            // attacking the AAP government — both opposition to the BJP
            // client), the speaker is attacking that rival: re-point to it.
            const targetParty = partyOf(resolvedTarget);
            if (ctx.author_party && targetParty && ctx.author_party === targetParty) {
                const rival = ((ctx && ctx.mentioned_entities) || []).find((e) => {
                    if (e.alignment !== targetSide) return false;
                    const ent = entityFor(e.key || e.canonical);
                    const p = ent && ent.party ? String(ent.party).toLowerCase() : null;
                    return p && p !== ctx.author_party;
                });
                if (rival) {
                    return applyMatrix(
                        targetSide,
                        canonicalOf(rival),
                        effectiveTone,
                        `author-is-target correction (author party ${ctx.author_party} = target party; re-pointed to rival ${canonicalOf(rival)})`,
                    );
                }
            }
            // Otherwise the speaker is attacking someone the roster does not
            // place (the Election Commission, an institution, an unnamed
            // "they"), not itself. Scoring it as an attack on its own party
            // would invert it, so it is neutral. A different party of the same
            // camp as TARGET (AAP attacking Congress) is a real attack and is
            // left alone.
            if (ctx.author_party && targetParty && ctx.author_party === targetParty) {
                return applyMatrix(
                    targetSide,
                    canonicalOf(resolvedTarget),
                    'neutral',
                    `author-is-target correction (author party ${ctx.author_party} = target party, no other camp named — neutral)`,
                );
            }
        }

        return applyMatrix(
            targetSide,
            canonicalOf(resolvedTarget),
            effectiveTone,
            `sentiment-target rule (${targetSide}${effectiveTone !== tone ? (rivalInOpposition ? ', cross-camp prior applied (rival opposition party)' : ', cross-camp prior applied') : ''})`,
        );
    }

    /**
     * Actor-based fallback (no usable target). Same "a speaker does not attack
     * itself" guard as the target branch: when the only side found is the
     * AUTHOR'S OWN party and the tone is negative, the anger is aimed at
     * someone the roster does not place (the Election Commission, an unnamed
     * "they") — neutral, not an attack on the author's own party.
     */
    const scoreHit = (side, hit, rule) => {
        if (tone === 'negative' && ctx && ctx.author_party && partyOf(hit) === ctx.author_party) {
            return applyMatrix(side, canonicalOf(hit), 'neutral', `${rule} — author's own party with negative tone, target not placed — neutral`);
        }
        return applyMatrix(side, canonicalOf(hit), tone, rule);
    };

    if (allyHit) {
        return scoreHit('ally', allyHit, 'ally-based rule');
    }

    if (oppHit) {
        return scoreHit('opposition', oppHit, 'opposition-based rule');
    }

    // Neither the extractor's actors nor the target resolved to a side. Before
    // giving up, consult the Stage 2 pre-scan directly — it can carry a hit the
    // "candidate actor" framing missed (a name mentioned only in passing, or
    // inside a joke/parody post).
    const ctxAlly = findCtxHit(ctx, 'ally');
    if (ctxAlly) {
        return scoreHit('ally', ctxAlly, 'ally-based rule (context fallback)');
    }

    const ctxOpp = findCtxHit(ctx, 'opposition');
    if (ctxOpp) {
        return scoreHit('opposition', ctxOpp, 'opposition-based rule (context fallback)');
    }

    /**
     * Civic grievance with no named political actor. A service-failure complaint
     * still implicates the RULING government by default (the AAP government
     * here — the client's opposition), and a civic improvement still credits
     * it — independent of whether any leader was named.
     */
    if (ctx && ctx.mode === 'civic_grievance') {
        return civicVerdict(civicTone, ctx);
    }

    /**
     * No identifiable political side at all.
     *
     * Do NOT mirror the generic text tone onto the client-relative stance (see
     * THE ONE RULE at the top). An off-topic, joke, or generically-emotional
     * post with no resolvable actor or target is politically NEUTRAL regardless
     * of how positive or negative its language is.
     */
    return {
        stance: 'neutral',
        beneficiary: 'none',
        attack_target: '',
        rationale: 'no resolvable political actor — neutral (not mirroring generic sentiment)',
    };
};

module.exports = { compute, applyMatrix, alignmentOf, isCoalitionPartner, isClientEntity };
