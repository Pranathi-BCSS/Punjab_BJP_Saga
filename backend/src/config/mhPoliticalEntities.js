/**
 * mhPoliticalEntities — roster for an optional SECONDARY vertical.
 *
 * DORMANT in the Punjab deployment: config/verticals.js defines no secondary
 * political vertical, so nothing routes here. The module keeps the exported
 * shape the shared pipeline expects (entityResolver, politicalContextService,
 * politicalSentimentService …) but carries no roster, so every lookup
 * resolves to "nothing found". No other state's political data lives here.
 */

/* Same ladder as the host roster, so priorities mean the same thing. */
const PRIORITY = {
    CHIEF_MINISTER: 100,
    DEPUTY_CM: 94,
    PARTY_STATE: 90,
    OPPOSITION_LEADER: 88,
    MINISTER: 80,
    MP: 72,
    MLA: 68,
    PARTY_NATIONAL: 60,
    SCHEME: 55,
    INSTITUTION: 50,
    NATIONAL_FIGURE: 45,
};

const MH_ENTITIES = {};
const MH_ALIAS_INDEX = [];
const MH_PRIMARY_TARGET_KEY = null;

const mhAliasOccursIn = (haystackLower, alias) => {
    if (!alias) return false;
    if (/^[a-z0-9 .]+$/i.test(alias)) {
        return new RegExp(`(^|[^a-z0-9])${alias}([^a-z0-9]|$)`, 'i').test(haystackLower);
    }
    return String(haystackLower || '').includes(alias);
};

const mhFindMentionedEntities = () => [];
const mhResolveAuthorEntity = () => null;

module.exports = {
    MH_ENTITIES,
    MH_ALIAS_INDEX,
    MH_PRIMARY_TARGET_KEY,
    mhFindMentionedEntities,
    mhResolveAuthorEntity,
    mhAliasOccursIn,
    PRIORITY,
};
