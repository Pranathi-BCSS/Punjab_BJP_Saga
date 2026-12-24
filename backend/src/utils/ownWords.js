/** What the author wrote, without tags and links: "@a @b 🙏 https://…" says nothing. */
const ownWords = (text) => String(text || '').replace(/https?:\S+|[@#]\S+/g, ' ').split(/\s+/).filter((w) => /\p{L}/u.test(w));

/** Posts with fewer words than this carry no message. */
const MIN_OWN_WORDS = 4;

module.exports = { ownWords, MIN_OWN_WORDS };
