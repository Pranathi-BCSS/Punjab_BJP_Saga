/**
 * verticalProfiles — who "we" are, per client dataset.
 *
 * ── THE PROBLEM THIS SOLVES ──────────────────────────────────────────
 * The vertical filter separates ROWS. It does nothing about CONFIG.
 * `politicalData.js` is a module-level singleton read once at startup, so
 * `OUR_PARTY.chief` is the same for every request on this process —
 * including requests from a second client's user.
 *
 * The visible result in the reference build: a second client's login opened
 * the Intelligence Brief and saw correctly-filtered counts under the host
 * client's frame. The data was right and the question was wrong, which is
 * worse than an error, because the page looks like it is working.
 *
 * A full fix means making the whole political config per-tenant, which is
 * weeks of work across 20 files. This covers the part the brief actually
 * displays: who the principal is, which party is "ours", and which state
 * the page is about.
 *
 * ── WHAT THIS DOES NOT FIX ───────────────────────────────────────────
 * Voice classification, entity resolution and the stance engine still read
 * the host deployment's roster at module scope. This deployment has a single
 * client (Punjab), so only the host profile exists.
 */
const { OUR_PARTY } = require('./politicalData');
const { DEFAULT_VERTICAL, currentVerticals } = require('./verticals');

const PROFILES = {
    // The host deployment (Punjab). Null means "use politicalData as-is".
    // The reference build's second vertical is not part of this
    // deployment; add a profile here only if a second client is ever onboarded.
    cg: null,
};

/** The profile for an explicit vertical, or for the current request. */
const profileFor = (vertical) => {
    const v = vertical || (currentVerticals() || [])[0] || DEFAULT_VERTICAL;
    return PROFILES[v] || null;
};

/**
 * `OUR_PARTY`, resolved for this request. Falls back to the deployment's own
 * config, so any vertical without a profile behaves exactly as before.
 */
const ourPartyFor = (vertical) => {
    const p = profileFor(vertical);
    if (!p) return OUR_PARTY;
    return { ...OUR_PARTY, ...p };
};

module.exports = { PROFILES, profileFor, ourPartyFor };
