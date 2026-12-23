/**
 * mhPromptProfile — prompt context for an optional SECONDARY vertical.
 *
 * DORMANT in the Punjab deployment (no secondary vertical is configured in
 * config/verticals.js; verticalProfiles.js maps only the host). Kept so the
 * shared prompt builders can require it; it carries no state's political data.
 */
module.exports = {
    state: null,
    country: 'India',
    languages: '',
    map: '',
    targetExamples: '',
    pairExample: '',
};
