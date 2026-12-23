/**
 * mhLeaderMatch — leader / district matching for an optional SECONDARY
 * vertical. DORMANT in the Punjab deployment: no secondary vertical exists,
 * so the roster is empty and every matcher returns "nothing found".
 */

/** Collapse punctuation so "@Some_Handle" ≈ "some handle". */
const norm = (s) => String(s || '')
    .toLowerCase()
    .replace(/[_@#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const TERMS = [];
const DISTRICTS = [];
const LOCALITIES = [];

const leadersIn = () => [];
const namesLeader = (doc, who) => !who;
const authorHandles = () => [];
const districtIn = () => null;
const baseOf = () => null;
const voiceOf = () => null; // null ⇒ caller falls back to 'organic'

module.exports = {
    leadersIn, namesLeader, authorHandles, districtIn, voiceOf, baseOf,
    TERMS, norm, DISTRICTS, LOCALITIES,
};
