#!/usr/bin/env node
/**
 * End-to-end test of the target-aware sentiment pipeline, with the LLM stubbed.
 *
 *   node scripts/test_sentiment_pipeline.js
 *
 * Covers what `test_stance_engine.js` cannot: the WIRING between the stages.
 * The stance engine can be perfect and the pipeline still wrong if Stage 2 does
 * not resolve the author, Stage 3 does not pass `target_tone` to the matrix, or
 * the result object drops a field on its way to the DB.
 *
 * No network, no DB, no real LLM — `llmProvider.chatJson` is replaced in the
 * require cache before the pipeline is loaded, so each case controls exactly
 * what the "model" returned.
 */

const path = require('path');

/* ─── stub the LLM provider BEFORE anything requires it ─────────────── */

const llmProviderPath = require.resolve('../src/services/llmProvider');
let STUB_RESPONSE = null;
let lastPrompt = '';

require.cache[llmProviderPath] = {
    id: llmProviderPath,
    filename: llmProviderPath,
    loaded: true,
    exports: {
        /**
         * NOTE: consumers destructure this (`const { chatJson } = require(...)`),
         * so they capture THIS function object once at load time. Reassigning
         * `exports.chatJson` later would not reach them. All per-case control
         * therefore goes through the mutable `STUB_RESPONSE` below — which may
         * be a value, an Error to throw, or a function of the prompt.
         */
        chatJson: async ({ prompt }) => {
            lastPrompt = prompt;
            if (STUB_RESPONSE instanceof Error) throw STUB_RESPONSE;
            if (typeof STUB_RESPONSE === 'function') return STUB_RESPONSE(prompt);
            return STUB_RESPONSE;
        },
        chatCompletion: async () => '',
        invalidateProviderCache: () => {},
        getProvider: async () => 'ollama',
        withForcedProvider: (_p, fn) => fn(),
        withCollectOnly: (fn) => fn(),
        withManualReview: (_answer, fn) => fn(),
        currentManualAnswer: () => null,
        isCollectOnly: () => false,
        MANUAL_PENDING: 'MANUAL_REVIEW_PENDING',
    },
};

const { buildPoliticalContext } = require('../src/services/politicalContextService');
const { analyzePoliticalSentiment } = require('../src/services/politicalSentimentService');

/* ─── harness ───────────────────────────────────────────────────────── */

let pass = 0;
let fail = 0;

const check = (name, actual, expected) => {
    const ok = actual === expected;
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  ${name}${ok ? '' : `  (got "${actual}", exp "${expected}")`}`);
};

const truthy = (name, actual) => {
    const ok = !!actual;
    if (ok) pass += 1; else fail += 1;
    console.log(`${ok ? 'PASS' : '*** FAIL'}  ${name}${ok ? '' : `  (got "${actual}")`}`);
};

const run = async (text, { author = '', keyword = '', platform = 'x' } = {}, stub) => {
    STUB_RESPONSE = stub;
    const ctx = buildPoliticalContext(text, { authorHandle: author, taggedKeyword: keyword, platform });
    const verdict = await analyzePoliticalSentiment(text, ctx);
    return { ctx, verdict };
};

/* ─── the two posts that exposed the original defect ────────────────── */

(async () => {
    console.log('\n=== 1. Opposition ultimatum aimed at the AAP government (attack on the opposition → pro client) ===');
    console.log('    "The promises made to employees by the Mann government must be');
    console.log('     fulfilled — otherwise Congress will fight on their behalf."');
    {
        // The model returns the SPEAKER as the target (its most common failure),
        // and reads the ultimatum's whole-post mood as merely neutral.
        const { ctx, verdict } = await run(
            'The promises made to employees, teachers and pensioners by the Mann government must be fulfilled — otherwise Congress will fight on their behalf.',
            { author: '@INCPunjab' },
            {
                english_translation: 'The promises ... must be fulfilled, otherwise Congress will fight.',
                candidate_actors: [{ text: 'Congress' }, { text: 'Bhagwant Mann' }],
                candidate_subjects: [{ text: 'employees' }, { text: 'teachers' }],
                sentiment_target: { text: 'Congress' },      // ← WRONG: the speaker
                reasoning: 'The party is demanding the government fulfil its promises.',
                target_tone: 'negative',                   // ← but the tone IS extracted right
                generic_sentiment: 'neutral',
                emotion: 'frustration',
                language_detected: 'english',
            },
        );

        check('author resolves to the opposition', ctx.author_alignment, 'opposition');
        check('both camps detected', String(ctx.mentioned_entities.length >= 2), 'true');
        // The author-is-target correction must fire: target==author's own camp,
        // negative tone, opposite camp present ⇒ re-point at our side.
        check('stance', verdict.stance, 'pro_target_indirect');
        check('target_sentiment', verdict.target_sentiment, 'positive');
        check('bsk_sentiment mirror agrees', verdict.bsk_sentiment, verdict.target_sentiment);
        check('beneficiary', verdict.beneficiary, 'ours');
        truthy('rationale names the correction', /author-is-target/.test(verdict.narrative_direction));
    }

    console.log('\n=== 2. Opposition MLA: supports farmers WHILE attacking the government ===');
    console.log('    Whole-post mood reads positive; tone AT the government is negative.');
    {
        const { verdict } = await run(
            'I fully support the farmers\' just fight. The Mann government\'s ill-considered order must be withdrawn immediately. Instead of solving their problems they are crushing them with police arrests.',
            { author: '@Partap_Sbajwa' },
            {
                english_translation: '...',
                candidate_actors: [{ text: 'Bhagwant Mann' }],
                candidate_subjects: [{ text: 'farmers' }],
                sentiment_target: { text: 'Mann government' },
                reasoning: 'Expresses support for farmers while demanding the government withdraw its order and condemning police action.',
                target_tone: 'negative',      // ← the field that fixes this class
                generic_sentiment: 'positive', // ← whole-post mood genuinely looks positive
                emotion: 'anger',
                language_detected: 'english',
            },
        );

        check('stance uses target_tone, not whole-post mood', verdict.stance, 'pro_target_indirect');
        check('target_sentiment', verdict.target_sentiment, 'positive');
        check('generic_sentiment preserved for display', verdict.generic_sentiment, 'positive');
        check('target_tone persisted', verdict.target_tone, 'negative');
        truthy('target entity resolved to the CM', /Bhagwant Mann/i.test(verdict.target_entity_canonical || ''));
    }

    console.log('\n=== 3. CONTROL: our own account attacking the opposition (must not invert) ===');
    {
        const { verdict } = await run(
            'Congress looted Punjab for years and left the state bankrupt.',
            { author: '@AAPPunjab' },
            {
                candidate_actors: [{ text: 'Congress' }],
                candidate_subjects: [],
                sentiment_target: { text: 'Congress' },
                reasoning: 'Accuses the opposition party of looting the state.',
                target_tone: 'negative',
                generic_sentiment: 'negative',
                emotion: 'anger',
                language_detected: 'english',
            },
        );
        check('stance', verdict.stance, 'pro_target_indirect');
        check('target_sentiment (good news for the client)', verdict.target_sentiment, 'positive');
        check('generic tone stays negative — THE ONE RULE', verdict.generic_sentiment, 'negative');
    }

    console.log('\n=== 4. Cross-camp prior: rival "praising" the AAP CM → review, not a verdict ===');
    {
        const { verdict } = await run(
            'Bhagwant Mann has done a wonderful job, truly remarkable governance.',
            { author: '@INCPunjab' },
            {
                candidate_actors: [{ text: 'Bhagwant Mann' }],
                candidate_subjects: [],
                sentiment_target: { text: 'Bhagwant Mann' },
                reasoning: 'Appears to praise the Chief Minister.',
                target_tone: 'positive',
                generic_sentiment: 'positive',
                emotion: 'joy',
                language_detected: 'english',
            },
        );
        check('downgraded to neutral rather than asserting a verdict', verdict.stance, 'neutral');
        check('target_sentiment', verdict.target_sentiment, 'neutral');
        truthy('rationale records the prior', /cross-camp prior/.test(verdict.narrative_direction));
    }

    console.log('\n=== 5. AAP account praising its own CM → anti client ===');
    {
        const { verdict } = await run(
            'Bhagwant Mann has done a wonderful job, truly remarkable governance.',
            { author: '@AAPPunjab' },
            {
                candidate_actors: [{ text: 'Bhagwant Mann' }],
                candidate_subjects: [],
                sentiment_target: { text: 'Bhagwant Mann' },
                reasoning: 'Praises the Chief Minister for his governance.',
                target_tone: 'positive',
                generic_sentiment: 'positive',
                emotion: 'pride',
                language_detected: 'english',
            },
        );
        check('stance', verdict.stance, 'anti_target_indirect');
        check('target_sentiment', verdict.target_sentiment, 'negative');
    }

    console.log('\n=== 6. NO TONE MIRRORING: emotional but non-political post ===');
    {
        const { verdict } = await run(
            'What a terrible day, my flight got cancelled and I lost my luggage. Absolutely furious.',
            { author: '@some_traveller' },
            {
                candidate_actors: [],
                candidate_subjects: [],
                sentiment_target: null,
                reasoning: 'Personal complaint about travel, no political content.',
                target_tone: 'neutral',
                generic_sentiment: 'negative',
                emotion: 'anger',
                language_detected: 'english',
            },
        );
        check('client-relative verdict is NOT the text tone', verdict.target_sentiment, 'neutral');
        check('generic tone still recorded honestly', verdict.generic_sentiment, 'negative');
        truthy('stance is neutral or unrelated', ['neutral', 'unrelated'].includes(verdict.stance));
    }

    // A Punjab place is named: Gurmukhi script alone is NOT a state signal
    // (it is also written in Pakistani Punjab), so a placeless Gurmukhi
    // complaint is `unrelated` by design.
    console.log('\n=== 7. Gurmukhi civic grievance, nobody named → implicates the ruling AAP govt → pro client ===');
    {
        const { verdict } = await run(
            'ਸੰਗਰੂਰ ਜ਼ਿਲ੍ਹੇ ਦੇ ਸਾਡੇ ਪਿੰਡ ਵਿੱਚ ਬਿਜਲੀ ਵਾਰ-ਵਾਰ ਜਾਂਦੀ ਹੈ, ਸੜਕ ਵਿੱਚ ਟੋਏ ਹੀ ਟੋਏ ਹਨ। ਕੋਈ ਧਿਆਨ ਨਹੀਂ ਦਿੰਦਾ।',
            { author: '@village_citizen' },
            {
                english_translation: 'In our village in Sangrur district the power keeps going, the road is nothing but potholes. Nobody pays attention.',
                candidate_actors: [],
                candidate_subjects: [{ text: 'villagers' }],
                sentiment_target: null,
                reasoning: 'Civic complaint about power cuts and road conditions with no one named.',
                target_tone: 'negative',
                generic_sentiment: 'negative',
                emotion: 'frustration',
                language_detected: 'punjabi',
            },
        );
        check('stance', verdict.stance, 'pro_target_indirect');
        check('target_sentiment', verdict.target_sentiment, 'positive');
    }

    console.log('\n=== 7c. Bare surname settled by the tagged handle (100-post audit) ===');
    {
        const { verdict, ctx: ctx7c } = await run(
            '@officeofssbadal aap doobe rahiye haar ke gam mein Badal ji janta ko pata hai ki unki suraksha ke liye Bhagwant Mann sarkar poori tarah mustaid hai',
            { author: '@PunjabiVoter22' },
            {
                english_translation: 'Keep drowning in the sorrow of defeat, Badal ji; people know the Bhagwant Mann government is fully alert for their safety.',
                candidate_actors: [{ text: '@officeofssbadal' }, { text: 'Badal' }, { text: 'Bhagwant Mann' }],
                candidate_subjects: [],
                praised: [],
                criticised: [{ text: 'Badal' }],
                sentiment_target: { text: 'Badal' },
                reasoning: 'The text mocks Badal over his defeat.',
                target_tone: 'negative',
                generic_sentiment: 'negative',
                emotion: 'sarcasm',
            },
        );
        check('mocking Badal (NDA partner SAD) is neutral for the client', verdict.stance, 'neutral');
        check('"aap" (you) is not the AAP party', ctx7c.mentioned_entities.some((e) => e.key === 'aap'), false);
    }

    console.log('\n=== 7d. Reasoning names the praised side when the lists are garbled ===');
    {
        const { verdict } = await run(
            '@officeofssbadal aap doobe rahiye haar ke gam mein Badal ji janta ko pata hai ki unki suraksha ke liye Bhagwant Mann sarkar poori tarah mustaid hai',
            { author: '@PunjabiVoter22' },
            {
                english_translation: 'Keep drowning in the game of hair; the Bhagwant Mann government is ready.',
                candidate_actors: [{ text: '@officeofssbadal' }, { text: 'Bhagwant Mann Sarkar' }],
                candidate_subjects: [],
                praised: [],
                criticised: [{ text: 'you keep drowning in the game of hair' }],
                sentiment_target: { text: 'Bhagwant Mann Sarkar' },
                reasoning: 'The text criticizes Badal, while praising the Bhagwant Mann government.',
                target_tone: 'negative',
                generic_sentiment: 'negative',
                emotion: 'sarcasm',
            },
        );
        check('praise of the AAP government is not read as an attack on it (→ anti client)', verdict.stance, 'anti_target_indirect');
    }

    console.log('\n=== 7e. Criticising BOTH camps is not support ===');
    {
        const { verdict } = await run(
            'नौटंकी से कुछ नहीं मिलेगा। भगवंत मान की भी एक्टिंग, कांग्रेस की भी एक्टिंग, अकाली दल भी वैसा ही।',
            { author: '@some_voter' },
            {
                english_translation: 'Nothing from drama. Bhagwant Mann acts, Congress acts, the Akali Dal is the same.',
                candidate_actors: [{ text: 'Bhagwant Mann' }, { text: 'Congress' }, { text: 'Akali Dal' }],
                candidate_subjects: [],
                praised: [],
                criticised: [{ text: 'Congress' }, { text: 'Akali Dal' }, { text: 'Bhagwant Mann' }],
                sentiment_target: { text: 'Congress' },
                reasoning: 'The text criticises Bhagwant Mann, Congress and the Akali Dal alike.',
                target_tone: 'negative',
                generic_sentiment: 'negative',
                emotion: 'anger',
            },
        );
        check('both camps criticised → neutral', verdict.stance, 'neutral');
    }

    console.log('\n=== 7f. Tribute to an opposition figure is not opposition ===');
    {
        const { verdict } = await run(
            'पूर्व प्रधानमंत्री डॉ. मनमोहन सिंह जी की जयंती पर पंजाब कांग्रेस की ओर से राहुल गांधी जी ने श्रद्धांजलि अर्पित की',
            { author: '@sevadal_punjab' },
            {
                english_translation: 'On Dr Manmohan Singh\'s birth anniversary, Rahul Gandhi paid tribute on behalf of Punjab Congress.',
                candidate_actors: [{ text: 'Rahul Gandhi' }],
                candidate_subjects: [],
                praised: [{ text: 'Dr. Manmohan Singh' }],
                criticised: [],
                sentiment_target: null,
                reasoning: 'A tribute on a birth anniversary.',
                target_tone: 'positive',
                generic_sentiment: 'positive',
                emotion: 'pride',
            },
        );
        check('ceremonial tribute → neutral', verdict.stance, 'neutral');
    }

    console.log('\n=== 7g. A post with no state context is unrelated (Ghana) ===');
    {
        const { verdict } = await run(
            'Cocoa farmers know who brought the fertilizer shortage. She remains pure gold. We (The NPP and Dr Bawumia) are not going anywhere.',
            { author: '@ghansudoku' },
            {
                english_translation: 'Cocoa farmers know who brought the fertilizer shortage. She remains pure gold.',
                candidate_actors: [{ text: 'Hajia Samira' }],
                candidate_subjects: [{ text: 'cocoa farmers' }],
                praised: [{ text: 'Hajia Samira' }],
                criticised: [],
                sentiment_target: { text: 'Hajia Samira' },
                reasoning: 'The text praises Hajia Samira.',
                target_tone: 'positive',
                generic_sentiment: 'positive',
                emotion: 'pride',
            },
        );
        check('foreign post → unrelated', verdict.stance, 'unrelated');
    }

    console.log('\n=== 8. LLM outage → conservative fallback, flagged for review ===');
    {
        const { verdict } = await run(
            'Bhagwant Mann addressed the assembly today.',
            { author: '@some_news' },
            new Error('provider unreachable'),
        );
        check('provider', verdict.provider, 'fallback');
        check('fallback does NOT publish a confident verdict', verdict.needs_review, true);
        // The old implementation returned an always-'unrelated' variable here,
        // making the whole heuristic branch dead code.
        check('heuristic branch is live (target mentioned → neutral)', verdict.stance, 'neutral');
    }

    console.log('\n=== 9. Malformed LLM output → falls back, never throws ===');
    {
        const { verdict } = await run(
            'Some text about Partap Singh Bajwa.',
            { author: '' },
            'this is not json at all',
        );
        check('provider', verdict.provider, 'fallback');
        truthy('still returns a usable verdict', !!verdict.target_sentiment);
    }

    console.log('\n=== 10. Prompt contract: extractor is not asked for a verdict ===');
    {
        await run('test', {}, { candidate_actors: [], sentiment_target: null, generic_sentiment: 'neutral' });
        truthy('prompt asks for sentiment_target', /sentiment_target/.test(lastPrompt));
        truthy('prompt asks for target_tone', /target_tone/.test(lastPrompt));
        truthy('prompt forbids emitting stance', /Do NOT output any client-perspective verdict/.test(lastPrompt));
        truthy('prompt names the governing camp', /AAP/.test(lastPrompt));
        truthy('prompt names the opposition', /INC/.test(lastPrompt));
        truthy('reasoning is requested BEFORE the tone labels',
            lastPrompt.indexOf('"reasoning"') < lastPrompt.indexOf('"target_tone"'));
    }

    /* ─── analyzeContent: the full orchestrator ──────────────────────── */

    console.log('\n=== 11. analyzeContent(): result consolidation + quality gate ===');
    {
        // mappingService reads policy data from Mongo and falls back to a
        // bundled file when there is no DB, which is exactly what happens here.
        const mappingService = require('../src/services/mappingService');
        mappingService.waitForLoad = async () => {};
        mappingService.resolveMapping = () => ({ legal_sections: [], platform_policies: [], triggered_keywords: [] });

        // Neutralise the shared cache so cases cannot leak into one another.
        const cacheService = require('../src/services/cacheService');
        cacheService.get = async () => null;
        cacheService.set = async () => {};

        // translationService would call Google for the non-English case.
        const translationService = require('../src/services/translationService');
        translationService.translate = async (t) => t;

        const { analyzeContent } = require('../src/services/analysisService');

        // Pass A and Stage 3 share one stubbed provider, so the stub must
        // answer both shapes. Pass A is identified by its own field names.
        const PASS_A = {
            category: 'Normal',
            reasoning: 'Pass A: the post is critical of the state government.',
            grievance_type: 'Political Criticism',
            sentiment: 'negative',
            target_party: 'OUR_GROUP',
            risk_level: 'medium',
            risk_score: 40,
            severity: 'medium',
            concerned_department: 'General Administration',
        };
        const STAGE_3 = {
            english_translation: '...',
            candidate_actors: [{ text: 'Bhagwant Mann' }],
            candidate_subjects: [],
            sentiment_target: { text: 'Bhagwant Mann' },
            reasoning: 'Accuses the government of failing on its promises.',
            target_tone: 'negative',
            generic_sentiment: 'negative',
            emotion: 'anger',
            language_detected: 'english',
        };

        // Dispatch on the PROMPT, not a call counter: analyzeContent issues
        // Pass A and Stage 3 through the same provider, and a counter breaks
        // the moment either stage retries or is skipped by a cache hit.
        // Stage 3's prompt is the only one that mentions `sentiment_target`.
        const isStage3 = (prompt) => /sentiment_target/.test(String(prompt || ''));
        STUB_RESPONSE = (prompt) => (isStage3(prompt) ? STAGE_3 : PASS_A);

        const r = await analyzeContent(
            'The Mann government has failed on every promise it made to farmers.',
            { platform: 'x', authorHandle: '@INCPunjab', skipForensics: true },
        );

        check('risk_level derived from target_sentiment', r.risk_level, 'low');
        check('risk_score derived from target_sentiment', r.risk_score, 15);
        check('sentiment is the client-relative verdict', r.sentiment, 'positive');
        check('target_sentiment', r.target_sentiment, 'positive');
        check('bsk_sentiment mirror agrees', r.bsk_sentiment, r.target_sentiment);
        check('generic_sentiment carried separately', r.generic_sentiment, 'positive');
        check('target_tone persisted (not undefined)', r.target_tone, 'negative');
        check('political_stance mirrors stance', r.political_stance, r.stance);
        check('stance', r.stance, 'pro_target_indirect');
        truthy('confidence bag present', r.confidence && typeof r.confidence.overall === 'number');
        truthy('validation record present', r.validation && Array.isArray(r.validation.reasons));
        check('validation records the target_tone it used', r.validation.sentiment.target_tone, 'negative');
        truthy('llm_analysis carries target_sentiment for the UI', !!r.llm_analysis.target_sentiment);
        truthy('llm_analysis carries political_stance for the UI', !!r.llm_analysis.political_stance);
        truthy('needs_review is a boolean', typeof r.needs_review === 'boolean');

        // Pass A said positive AND claimed a side (OPPOSITION); Stage 4 also says
        // positive — they agree, so no conflict must be raised.
        check('agreeing client-relative verdicts raise no conflict',
            r.validation.reasons.includes('client_sentiment_conflict'), false);
    }

    console.log('\n=== 12. analyzeContent(): genuine two-model contradiction blocks ===');
    {
        const { analyzeContent } = require('../src/services/analysisService');
        STUB_RESPONSE = (prompt) => (/sentiment_target/.test(String(prompt || ''))
            // Stage 3/4 concludes this is an attack on our side...
            ? {
                candidate_actors: [{ text: 'Sunil Jakhar' }],
                candidate_subjects: [],
                sentiment_target: { text: 'Sunil Jakhar' },
                reasoning: 'Condemns the BJP leader.',
                target_tone: 'negative',
                generic_sentiment: 'negative',
                emotion: 'anger',
                language_detected: 'english',
            }
            // ...while Pass A picked a side and called it GOOD for the client.
            : { category: 'Normal', reasoning: 'x', sentiment: 'positive', target_party: 'OUR_GROUP', risk_level: 'low', risk_score: 10 });

        const r = await analyzeContent('Sunil Jakhar must resign immediately.', {
            platform: 'x', authorHandle: '@INCPunjab', skipForensics: true,
        });

        check('two contradicting CLIENT-RELATIVE verdicts → blocking review',
            r.validation.reasons.includes('client_sentiment_conflict'), true);
        check('needs_review set', r.needs_review, true);
    }

    console.log('\n=== 13. analyzeContent(): expected generic-vs-client difference is NOT blocking ===');
    {
        const { analyzeContent } = require('../src/services/analysisService');
        STUB_RESPONSE = (prompt) => (/sentiment_target/.test(String(prompt || ''))
            ? {
                candidate_actors: [{ text: 'Congress' }],
                candidate_subjects: [],
                sentiment_target: { text: 'Congress' },
                reasoning: 'Accuses the opposition party of corruption.',
                target_tone: 'negative',
                generic_sentiment: 'negative',
                emotion: 'anger',
                language_detected: 'english',
            }
            // Pass A did NOT pick a side, so its sentiment is raw tone.
            : { category: 'Normal', reasoning: 'x', sentiment: 'negative', target_party: 'NEUTRAL', risk_level: 'low', risk_score: 10 });

        const r = await analyzeContent('Congress looted the state treasury.', {
            platform: 'x', authorHandle: '@AAPPunjab', skipForensics: true,
        });

        check('attack on opposition is good news for the client', r.target_sentiment, 'positive');
        // ONE sentiment per post: generic_sentiment carries the client-relative
        // verdict too; the model's whole-post mood survives as raw_tone.
        check('generic_sentiment carries the client-relative verdict', r.generic_sentiment, 'positive');
        check('raw tone stays negative', r.raw_tone, 'negative');
        check('generic-vs-client difference is audit-only',
            r.validation.reasons.includes('client_sentiment_conflict'), false);
        check('...and recorded as a warning',
            r.validation.warnings.includes('sentiment_disagreement'), true);
    }

    console.log('\n=== 14. A leader reported as ATTACKING is not the one being criticised ===');
    {
        const mannNegative = (extra = {}) => ({
            candidate_actors: [{ text: 'Bhagwant Mann' }], candidate_subjects: [],
            sentiment_target: { text: 'Bhagwant Mann' }, target_tone: 'negative', generic_sentiment: 'negative',
            reasoning: 'A sharp attack.', emotion: 'anger', language_detected: 'english', ...extra,
        });
        const stanceOf = async (text, extra) => (await run(text, {}, mannNegative(extra))).verdict.stance;
        check('Mann attacks the BJP → against the client', await stanceOf('CM Bhagwant Mann launches sharp attack on BJP over Punjab funds'), 'anti_target');
        check('Mann attacks the Akalis (partner) → neutral', await stanceOf('ਭਗਵੰਤ ਮਾਨ ਨੇ ਅਕਾਲੀਆਂ ’ਤੇ ਵਿੰਨ੍ਹਿਆ ਨਿਸ਼ਾਨਾ, ਅਕਾਲੀ ਦਲ ਨੂੰ ਘੇਰਿਆ', { criticised: [{ text: 'Akali Dal' }] }), 'neutral');
        check('Mann attacks Congress → an attack on an opponent', await stanceOf('Bhagwant Mann slams Congress in Punjab', { criticised: [{ text: 'Congress' }] }), 'pro_target_indirect');
        check('Hindi: Mann attacks the BJP → against the client', await stanceOf('भगवंत मान ने पंजाब में भाजपा पर साधा निशाना'), 'anti_target');
        check('nobody placed as attacked → neutral', await stanceOf('Bhagwant Mann hits out at critics in Punjab'), 'neutral');
        check('Mann attacked BY others is still an attack on Mann', await stanceOf('Bhagwant Mann attacked by BJP over Punjab drugs'), 'pro_target_indirect');
        check('others attacking Mann are untouched', await stanceOf('BJP slams Bhagwant Mann over Punjab law and order'), 'pro_target_indirect');
        check('Punjabi: BJP attacks Mann is untouched', await stanceOf('ਭਾਜਪਾ ਨੇ ਪੰਜਾਬ ਵਿੱਚ ਭਗਵੰਤ ਮਾਨ ’ਤੇ ਨਿਸ਼ਾਨਾ ਸਾਧਿਆ'), 'pro_target_indirect');
        check('the absence OF Mann exposes … is still about Mann', await stanceOf('Meeting in the absence of Bhagwant Mann exposes Punjab remote control'), 'pro_target_indirect');
        check('ने बरसाई लाठियाँ (baton charge) is criticism of Mann', await stanceOf('पंजाब में छात्रों पर भगवंत मान ने बरसाई लाठियाँ'), 'pro_target_indirect');
        check('plain criticism of Mann is untouched', await stanceOf('Bhagwant Mann has failed Punjab farmers'), 'pro_target_indirect');
    }

    console.log('\n=== 15. Good mood with both camps named and no clear target tone ===');
    {
        const { verdict } = await run('BJP workers join Aam Aadmi Party in Punjab, warm welcome by Bhagwant Mann', {}, {
            candidate_actors: [{ text: 'BJP' }, { text: 'Aam Aadmi Party' }], candidate_subjects: [],
            sentiment_target: { text: 'BJP' }, target_tone: 'neutral', generic_sentiment: 'positive',
            reasoning: 'Workers change party.', emotion: 'joy', language_detected: 'english',
        });
        check('a welcome into the AAP is not praise of the BJP', verdict.stance, 'neutral');
    }

    console.log(`\n================  ${pass} passed, ${fail} failed  ================\n`);
    process.exit(fail ? 1 : 0);
})().catch((err) => {
    console.error('\n*** SUITE CRASHED ***');
    console.error(err);
    process.exit(1);
});
