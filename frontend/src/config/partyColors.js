/**
 * Party palette for Punjab — the single source for every party colour in the
 * UI (maps, badges, dots, comparison cards). Keys are the party codes used in
 * src/data/stateMLAs.js and the backend roster.
 *
 * The client is the BJP (Punjab unit), so the BJP leads every legend, then its
 * NDA ally the Shiromani Akali Dal, then the AAP (the governing party, watched
 * as the opposition) and the Congress.
 * AAP is blue, INC sky blue, SAD amber, BJP saffron. SAD(A), BSP, CPI and
 * CPI(M) get distinct hues for readability; these are UI choices, not official
 * party colours. Common alternate spellings resolve through partyStyle().
 */
const AAP_STYLE = { hex: '#0066A4', soft: '#DBEAFE', text: '#1E3A8A', ring: '#3B82F6', grad: 'from-blue-600 to-blue-800', badge: 'bg-blue-100 text-blue-800 border-blue-300', dot: 'bg-blue-700' };
const SAD_STYLE = { hex: '#CA8A04', soft: '#FEF9C3', text: '#854D0E', ring: '#FACC15', grad: 'from-yellow-500 to-yellow-700', badge: 'bg-yellow-100 text-yellow-800 border-yellow-300', dot: 'bg-yellow-600' };
const SADA_STYLE = { hex: '#1E3A8A', soft: '#E0E7FF', text: '#1E1B4B', ring: '#6366F1', grad: 'from-indigo-800 to-indigo-950', badge: 'bg-indigo-100 text-indigo-900 border-indigo-300', dot: 'bg-indigo-900' };
const CPM_STYLE = { hex: '#B91C1C', soft: '#FEE2E2', text: '#7F1D1D', ring: '#EF4444', grad: 'from-red-700 to-red-900', badge: 'bg-rose-100 text-rose-900 border-rose-300', dot: 'bg-red-800' };

export const PARTY_PALETTE = {
  AAP:    AAP_STYLE,
  INC:    { hex: '#0EA5E9', soft: '#E0F2FE', text: '#075985', ring: '#38BDF8', grad: 'from-sky-400 to-sky-600', badge: 'bg-sky-100 text-sky-700 border-sky-300', dot: 'bg-sky-500' },
  SAD:    SAD_STYLE,
  'SAD(B)': SAD_STYLE,
  'SAD(A)': SADA_STYLE,
  SADA:   SADA_STYLE,
  'SAD(WPD)': SADA_STYLE,
  'AD(WPD)': SADA_STYLE,
  'SAD(PS)': SAD_STYLE,
  BJP:    { hex: '#F97316', soft: '#FFEDD5', text: '#9A3412', ring: '#FB923C', grad: 'from-orange-400 to-orange-600', badge: 'bg-orange-100 text-orange-700 border-orange-300', dot: 'bg-orange-500' },
  BSP:    { hex: '#7C3AED', soft: '#EDE9FE', text: '#5B21B6', ring: '#8B5CF6', grad: 'from-violet-500 to-violet-700', badge: 'bg-violet-100 text-violet-700 border-violet-300', dot: 'bg-violet-600' },
  CPI:    { hex: '#DB2777', soft: '#FCE7F3', text: '#9D174D', ring: '#EC4899', grad: 'from-pink-500 to-pink-700', badge: 'bg-pink-100 text-pink-700 border-pink-300', dot: 'bg-pink-600' },
  'CPI(M)': CPM_STYLE,
  CPM:    CPM_STYLE,
  IND:    { hex: '#64748B', soft: '#F1F5F9', text: '#334155', ring: '#94A3B8', grad: 'from-slate-400 to-slate-600', badge: 'bg-slate-100 text-slate-700 border-slate-300', dot: 'bg-slate-500' },
  VACANT: { hex: '#D4D4D8', soft: '#F4F4F5', text: '#52525B', ring: '#A1A1AA', grad: 'from-zinc-300 to-zinc-400', badge: 'bg-zinc-100 text-zinc-500 border-zinc-300 border-dashed', dot: 'bg-zinc-300' },
};

export const DEFAULT_PARTY_STYLE = PARTY_PALETTE.IND;

/* Legend / tab order: the client first, then its ally, then the AAP
 * government and the other rivals by Assembly strength. SAD(A), the Left, IND and VACANT are left out of the legend but
 * PARTY_PALETTE still carries every code so partyStyle() keeps working
 * wherever they appear in data. */
export const PARTY_ORDER = ['BJP', 'SAD', 'AAP', 'INC', 'BSP'];

export const PARTY_FULL_NAMES = {
  AAP: 'Aam Aadmi Party',
  INC: 'Indian National Congress',
  SAD: 'Shiromani Akali Dal',
  'SAD(B)': 'Shiromani Akali Dal',
  'SAD(A)': 'Shiromani Akali Dal (Amritsar)',
  SADA: 'Shiromani Akali Dal (Amritsar)',
  'SAD(WPD)': 'Akali Dal (Waris Punjab De)',
  'AD(WPD)': 'Akali Dal (Waris Punjab De)',
  'SAD(PS)': 'Shiromani Akali Dal (Punar Surjit)',
  BJP: 'Bharatiya Janata Party',
  BSP: 'Bahujan Samaj Party',
  CPI: 'Communist Party of India',
  'CPI(M)': 'Communist Party of India (Marxist)',
  CPM: 'Communist Party of India (Marxist)',
  IND: 'Independent',
  VACANT: 'Vacant seat',
};

export const partyStyle = (party) =>
  PARTY_PALETTE[String(party || '').trim().toUpperCase()] || DEFAULT_PARTY_STYLE;
