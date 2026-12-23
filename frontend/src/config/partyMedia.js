/**
 * Punjab Political Watch — branding and media catalogue for the client: the
 * Bharatiya Janata Party, Punjab unit (state president Kewal Singh Dhillon),
 * with the Shiromani Akali Dal as NDA ally.
 *
 * ── THE PRODUCT NAME AND THE CLIENT NAME ARE SEPARATE ───────────────
 * Punjab Political Watch is the platform. BJP Punjab is who this instance
 * works for. The title bar, splash, navbar and login masthead say Punjab
 * Political Watch; the party appears as the client.
 *
 * The AAP government of Chief Minister Bhagwant Mann (in office since
 * 16 March 2022) is the opposition being watched; the Congress is a rival.
 *
 * ── IMAGES ARE LOCAL, NOT REMOTE ────────────────────────────────────
 * Every image below is a path under /public, supplied with the deployment.
 * Nothing here reaches out to a third-party host on page load.
 *
 * FILES IN /public (until supplied the UI shows a neutral placeholder /
 * initials, it does not break):
 *   /bjp-leader-portrait.jpg — BJP Punjab state president (client hero), to be supplied
 *   /cm-portrait.jpg        — CM Bhagwant Mann (AAP govt, watched as opposition)
 *   /party-logo.png         — platform/state emblem (from the original policelogo.jpg)
 *   /state-1.jpg … /state-4.jpg — Punjab imagery for the login collage, optional
 *   /party-logos/{aap,inc,sad,bjp,bsp,ind}.png — marks for PARTY_DIRECTORY, optional
 *
 * Re-branding for another client means editing this file, public/index.html,
 * and the data files in src/data — no page code needs to change.
 */

/* ─── App / client identity ─────────────────────────────────────── */
export const BRAND = {
  appName: 'Punjab Political Watch',
  appShortName: 'Punjab Watch',
  /** What the name stands for — used wherever there is room to expand it. */
  appFullName: 'Social Analytics, Network Knowledge & Engagement Trends',
  tagline: 'Social Analytics, Network Knowledge & Engagement Trends',
  partyName: 'Bharatiya Janata Party, Punjab',
  partyShort: 'BJP Punjab',
  partyUnit: 'BJP Punjab',
  stateName: 'Punjab',
  leaderName: 'Kewal Singh Dhillon',
  leaderTitle: 'State President, BJP Punjab',
  leaderRole: 'State President',
  /** The government being watched as the opposition. */
  opponentName: 'AAP Government of Punjab',
  opponentShort: 'AAP Govt',
  opponentLeaderName: 'Bhagwant Mann',
  opponentLeaderRole: 'Chief Minister (AAP)',
  constituencyCount: 117,
  lokSabhaCount: 13,
};

/* ─── Leaders on the quick-navigation strip (state map) ─────────────
 * Clicking one opens the grievances that name them. `entity` is the backend
 * target_entity key and must not change. The AAP Chief Minister is tracked as
 * the head of the government under watch.
 */
export const PARTY_PORTRAITS = [
  {
    id: 'portrait-primary',
    entity: 'bhagwant-mann',
    src: '/cm-portrait.jpg',
    alt: 'Bhagwant Mann — Chief Minister of Punjab (AAP)',
    caption: 'Bhagwant Mann · AAP CM',
  },
];

/* The client "hero" image used across the app (login, header, film). Until
 * /bjp-leader-portrait.jpg is supplied, PortraitImg shows the initials. */
export const PARTY_HERO = {
  id: 'portrait-client',
  entity: 'bjp-punjab',
  src: '/bjp-leader-portrait.jpg',
  alt: 'Kewal Singh Dhillon — State President, BJP Punjab',
  caption: 'BJP Punjab',
};

/* ─── Punjab imagery ─────────────────────────────────────────────── */
export const STATE_GALLERY = [
  { id: 'pb-harmandir-sahib', src: '/state-1.jpg', alt: 'Sri Harmandir Sahib (Golden Temple), Amritsar', caption: 'Sri Harmandir Sahib · Amritsar' },
  { id: 'pb-anandpur-sahib',  src: '/state-2.jpg', alt: 'Takht Sri Keshgarh Sahib, Anandpur Sahib',     caption: 'Anandpur Sahib · Rupnagar' },
  { id: 'pb-fields',          src: '/state-3.jpg', alt: 'Wheat fields of the Malwa region',              caption: 'Malwa · Punjab' },
  { id: 'pb-chandigarh',      src: '/state-4.jpg', alt: 'Punjab Civil Secretariat, Chandigarh',          caption: 'Capitol Complex · Chandigarh' },
];

/* ─── Party visual marks ─────────────────────────────────────────── */
export const PARTY_MARK = {
  flag: '/party-flag.jpg',
  logo: '/party-logo.png',
};

/* ─── Parties in the Punjab contest ─────────────────────────────────
 * Colours match src/config/partyColors.js. `side` is relative to the client:
 * 'ours' for the BJP, 'ally' for the SAD (NDA), 'opposition' for everyone else.
 */
export const PARTY_DIRECTORY = [
  { code: 'BJP',    id: 'bjp',   name: 'Bharatiya Janata Party',          short: 'BJP',      side: 'ours',       color: '#F97316', logo: '/party-logos/bjp.png', symbol: 'Lotus',    x: '@BJP4Punjab', note: 'Client — leads the Union government' },
  { code: 'SAD',    id: 'sad',   name: 'Shiromani Akali Dal',             short: 'Akali Dal', side: 'ally',       color: '#CA8A04', logo: '/party-logos/sad.png', symbol: 'Scales',   x: '@Akali_Dal_', note: 'NDA ally' },
  { code: 'AAP',    id: 'aap',   name: 'Aam Aadmi Party',                 short: 'AAP',      side: 'opposition', color: '#0066A4', logo: '/party-logos/aap.png', symbol: 'Broom',    x: '@AAPPunjab', note: 'Governs Punjab (CM Bhagwant Mann) — government under watch' },
  { code: 'INC',    id: 'inc',   name: 'Indian National Congress',        short: 'Congress', side: 'opposition', color: '#0EA5E9', logo: '/party-logos/inc.png', symbol: 'Hand',     x: '@INCPunjab', note: 'Principal opposition in the Assembly; rival' },
  { code: 'BSP',    id: 'bsp',   name: 'Bahujan Samaj Party',             short: 'BSP',      side: 'opposition', color: '#7C3AED', logo: '/party-logos/bsp.png', symbol: 'Elephant', x: '' },
  { code: 'IND',    id: 'ind',   name: 'Independent',                     short: 'IND',      side: 'opposition', color: '#64748B', logo: '/party-logos/ind.png', symbol: '',         x: '' },
];

/* ─── Local fallback served from /public ─────────────────────────── */
export const LOCAL_FALLBACK = '/bjp-leader-portrait.jpg';
export const LOCAL_LOGO = '/party-logo.png';

/* ─── Key constituencies to watch ────────────────────────────────────
 * District names match backend/src/data/state_voter_profiles.json (the 23
 * districts, Malerkotla included).
 */
export const KEY_CONSTITUENCIES = [
  { name: 'Dhuri',  district: 'Sangrur' },     // Chief Minister Bhagwant Mann (AAP)
  { name: 'Sunam',  district: 'Sangrur' },     // Aman Arora (AAP)
  { name: 'Dirba',  district: 'Sangrur' },     // Harpal Singh Cheema (AAP)
  { name: 'Qadian', district: 'Gurdaspur' },   // Partap Singh Bajwa, Leader of Opposition (INC)
  { name: 'Lambi',  district: 'Sri Muktsar Sahib' }, // the Badal family's seat until 2022 (SAD)
  { name: 'Amritsar East', district: 'Amritsar' },
];

/* ─── Issues to track against the AAP government (AI summary / dashboard) ── */
export const FOCUS_TOPICS = [
  'Drugs — results of the AAP government\'s Yudh Nashian Virudh campaign',
  'Law and order, gangsters, extortion and targeted killings',
  'Women\'s ₹1,000-a-month guarantee and other unmet poll promises',
  'State debt, finances and delayed salaries/dues',
  'Farmers — paddy procurement, MSP, stubble management and canal water',
  'Government jobs, youth unemployment and migration abroad',
  'Health — Aam Aadmi Clinics, hospital staffing and the state health cover',
  'Education — Schools of Eminence and government-school staffing',
  'River waters — BBMB, SYL and Punjab’s share',
  'Flood relief and rehabilitation',
  'Industry, investment and power supply',
];
