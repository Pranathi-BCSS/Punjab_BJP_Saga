/**
 * Content languages tracked for Punjab. Mirrors the backend enums
 * (Keyword/Event: pa, en, hi, all; NewsArticle: en, pa, hi, ur, unknown).
 *
 * Punjabi (Gurmukhi script) is the state's official language and the language
 * of most of its press and political posts (very often romanised on social
 * media). English is common in official handles and national media; Hindi
 * (Devanagari) covers the Hindi press — Dainik Bhaskar, Dainik Jagran, Punjab
 * Kesari, Amar Ujala. 'ur' (Shahmukhi / Urdu script) is kept only as a label:
 * it is mostly Pakistani Punjab and out of scope, so it is not offered in pickers.
 */
export const LANGUAGE_LABELS = {
  pa: 'Punjabi',
  en: 'English',
  hi: 'Hindi',
  ur: 'Urdu (Shahmukhi)',
  all: 'All',
  unknown: 'Unknown',
};

/* The state's local language: the default wherever a picker concerns it. */
export const LOCAL_LANGUAGE = 'pa';

/* Options for keyword / event language pickers, in display order. */
export const KEYWORD_LANGUAGE_OPTIONS = ['pa', 'en', 'hi', 'all'].map((value) => ({
  value,
  label: LANGUAGE_LABELS[value],
}));

export const languageLabel = (code) => LANGUAGE_LABELS[code] || LANGUAGE_LABELS.en;

/* Web fonts per script, for on-screen text and PDF export. */
export const SCRIPT_FONTS = {
  pa: { family: 'Noto Sans Gurmukhi', file: '/fonts/NotoSansGurmukhi-Regular.ttf' },
  hi: { family: 'Noto Sans Devanagari', file: '/fonts/NotoSansDevanagari-Regular.ttf' },
};

/* CSS font stack that renders Gurmukhi, Devanagari and Latin. */
export const INDIC_FONT_STACK = '"Noto Sans Gurmukhi", "Noto Sans Devanagari", "Nirmala UI", "Raavi", "Segoe UI", Arial, sans-serif';

/**
 * Google Input Tools code for phonetic typing (romanised → native script).
 * Punjabi (Gurmukhi) is the default; Hindi keeps its own tool.
 */
export const transliterationCode = (lang) =>
  ({ pa: 'pa-t-i0-und', hi: 'hi-t-i0-und' }[lang] || 'pa-t-i0-und');
