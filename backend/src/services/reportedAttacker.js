/**
 * Is `entity` the one ATTACKING in this text, rather than the one attacked?
 *
 * "Mann launches sharp attack on BJP" and "ਭਗਵੰਤ ਮਾਨ ਨੇ ਅਕਾਲੀਆਂ 'ਤੇ ਵਿੰਨ੍ਹਿਆ ਨਿਸ਼ਾਨਾ"
 * are negative posts that name Mann first, and the extractor returns Mann as
 * the target of the negativity. The grammar says otherwise: Punjabi and Hindi
 * mark the doer with ਨੇ / ने, and English puts the attacker before an active
 * verb. This reads only that grammar, so it holds for any leader or party.
 */
const { POLITICAL_ENTITIES } = require('../config/politicalEntities');

const escapeRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Up to 60 characters with no sentence break between the name and the verb.
const GAP = '[^.!?।|\\n]{0,60}?';
const INDIC_ATTACK = '(?:ਨਿਸ਼ਾਨ|ਤੰਜ|ਘੇਰ|ਵਿੰਨ੍ਹ|ਹਮਲ|ਵਰ੍ਹ(?!ਾ)|ਰਗੜ|निशान|तंज|हमल|घेर|बरस(?!ा)|लताड़)'.normalize('NFC');
const EN_ATTACK = '(?:slams?|slammed|attacks|attacked|blasts?|blasted|targets|targeted|exposes|exposed|criticises|criticised|criticizes|criticized'
    + '|hits? out at|lashe[sd] out at|lash out at|takes? (?:a )?(?:dig|swipe|jibe) at|took (?:a )?(?:dig|swipe|jibe) at'
    + '|(?:has |have )?(?:launche[sd]|launch|mounts?|mounted) (?:an? )?(?:\\w+ ){0,2}attack on|trains? (?:his |her |their )?guns on|accuses|accused|corners|cornered)';
// Between an English name and its verb: titles and adverbs only, never a
// passive ("was slammed by"), a possessive object or a new clause.
const EN_GAP = "(?:\\s+(?:singh|mann|government|govt|sarkar|punjab|led|cm|chief minister|sharply|strongly|again|today|also|has|have))*\\s+";
// "Mann attacked by BJP", "Mann exposed over sand mining", "... in assembly".
const EN_PASSIVE = '(?!\\s+(?:by|over|for|in|as|on|at|with|amid|after|during|from)\\b)';

// "the absence of Bhagwant Mann exposes ...": the name hangs off a preposition,
// so it is not the subject of the verb.
const EN_NOT_OBJECT = '(?<!\\b(?:of|at|by|on|against|with|from|to|for) (?:(?:punjab|cm|chief minister) )*)';

const aliasesOf = (entity) => {
    const ent = entity && entity.key ? POLITICAL_ENTITIES[entity.key] : null;
    return [entity && entity.text, entity && entity.canonical, ent && ent.canonical, ...((ent && ent.aliases) || [])]
        .map((a) => String(a || '').normalize('NFC').toLowerCase().trim())
        .filter((a, i, all) => a.length >= 3 && !/^[@#]/.test(a) && all.indexOf(a) === i)
        .sort((a, b) => b.length - a.length);
};

const isReportedAttacker = (text, entity) => {
    const names = aliasesOf(entity);
    if (!text || !names.length) return false;
    const t = String(text).normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
    const alt = names.map(escapeRx).join('|');
    const indic = new RegExp(`(?:${alt})(?:\\s+(?:ਸਰਕਾਰ|ਮਾਨ|सरकार|मान))?\\s+(?:ਨੇ|ने)\\s${GAP}${INDIC_ATTACK}`, 'u');
    if (indic.test(t)) return true;
    const english = new RegExp(`(?<![\\w'])${EN_NOT_OBJECT}(?:${alt})(?!')${EN_GAP}${EN_ATTACK}(?!\\w)${EN_PASSIVE}`, 'u');
    return english.test(t);
};

module.exports = { isReportedAttacker };
