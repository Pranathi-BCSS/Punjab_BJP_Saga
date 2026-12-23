"""
Political Saga configuration for Punjab — Blura Engine ("Punjab Political Watch").
RSS feeds, keywords, category rules — covering Punjab state politics and
governance, Indian national politics as it touches Punjab, and district/town
level news (Sangrur district, the Chief Minister's home district, first).

The client is the Bharatiya Janata Party (BJP) in Punjab (state president
Kewal Singh Dhillon) and the BJP-led Union government, with the Shiromani
Akali Dal (SAD — Sukhbir Singh Badal) as NDA partner (re-allied 24 Nov 2026).
The BJP is in opposition in Punjab: the state is governed by Chief Minister
Bhagwant Mann (Aam Aadmi Party, in office since 16 Mar 2022 — AAP won 92 of
117 seats and governs alone). The platform monitors that government. The
opposition to the client is AAP (and its national leadership, Arvind
Kejriwal …), the Congress (INC — Leader of Opposition Partap Singh Bajwa),
SAD (Amritsar), the BSP, the Left and Panthic independents.

Punjab's press works in three languages:
  * Punjabi (Gurmukhi): Ajit, Jagbani, Punjabi Tribune, Rozana Spokesman, PTC
    News, Babushahi, Pro Punjab TV, ABP Sanjha …
  * Hindi (Devanagari): Dainik Bhaskar, Dainik Jagran, Punjab Kesari, Amar
    Ujala, Live Hindustan …
  * English: The Tribune, Hindustan Times Chandigarh, Times of India,
    Indian Express, Daily Post …
Google News queries run in all three (hl=pa / hl=hi / hl=en-IN).

"Punjab" is also a province of Pakistan. Stories whose only link to Punjab is
the bare word "Punjab" and which name a Pakistani place or party are dropped
(see PAKISTAN_EXCLUSION_TERMS / GENERIC_STATE_KEYWORDS below; the list mirrors
backend/src/config/stateLocations.js).

Every feed of the original Punjab engine (punjab_config.py) is kept below,
including the Sangrur-focused Google News searches; its GOOGLE_NEWS_QUERIES
list, which the old scraper never actually fetched, is now turned into feeds.
"""

from urllib.parse import quote_plus

_GN_EN = "https://news.google.com/rss/search?q={q}&hl=en-IN&gl=IN&ceid=IN:en"
_GN_PA = "https://news.google.com/rss/search?q={q}&hl=pa&gl=IN&ceid=IN:pa"
_GN_HI = "https://news.google.com/rss/search?q={q}&hl=hi&gl=IN&ceid=IN:hi"


def _gn(template, query, source_name, language):
    return {
        "url": template.format(q=quote_plus(query)),
        "source_name": source_name,
        "language": language,
        "follow_redirect": True,
    }


# ── RSS Feeds ──────────────────────────────────────────────────────────────────
# "state_only": True marks outlets whose feed carries only Punjab / Chandigarh
# news. When the text names no Punjab town, their items are still tagged with
# state = Punjab. (A relevance keyword is required for every feed.)
RSS_FEEDS = [

    # ── English ─────────────────────────────────────────────
    {"url": "https://timesofindia.indiatimes.com/rssfeeds/1081479906.cms", "source_name": "Times of India Punjab", "language": "en", "state_only": True},
    {"url": "https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms", "source_name": "Times of India Chandigarh", "language": "en", "state_only": True},
    {"url": "https://www.hindustantimes.com/feeds/rss/cities/chandigarh-news/rssfeed.xml", "source_name": "Hindustan Times Chandigarh", "language": "en", "state_only": True},
    # indianexpress.com is in political_rss.SKIP_DOMAINS (also excluded in the
    # API layer), so this feed's items are skipped; kept from the original list.
    {"url": "https://indianexpress.com/section/cities/chandigarh/feed/", "source_name": "Indian Express Chandigarh", "language": "en", "state_only": True},
    {"url": "https://www.thehindu.com/news/national/other-states/feeder/default.rss", "source_name": "The Hindu Punjab", "language": "en"},
    {"url": "https://www.indiatoday.in/rss/1206514", "source_name": "India Today", "language": "en"},
    {"url": "https://www.dailypost.in/feed/", "source_name": "Daily Post Punjab", "language": "en", "state_only": True},
    {"url": "https://www.abplive.com/states/punjab/feed", "source_name": "ABP Live Punjab", "language": "en", "state_only": True},
    {"url": "https://www.news18.com/rss/india/punjab.xml", "source_name": "News18 Punjab", "language": "en", "state_only": True},
    {"url": "https://zeenews.india.com/rss/punjab-haryana-himachal.xml", "source_name": "Zee News Punjab", "language": "en"},
    {"url": "https://www.tribuneindia.com/rss/feed?id=1", "source_name": "Tribune India", "language": "en"},
    {"url": "https://www.tribuneindia.com/rss/feed?id=66", "source_name": "Tribune India Chandigarh", "language": "en", "state_only": True},
    {"url": "https://www.ndtv.com/feed/india-news", "source_name": "NDTV India", "language": "en"},
    {"url": "https://www.theprint.in/feed/", "source_name": "The Print", "language": "en"},
    {"url": "https://scroll.in/feed", "source_name": "Scroll India", "language": "en"},
    {"url": "https://www.business-standard.com/rss/home_page_top_stories.rss", "source_name": "Business Standard", "language": "en"},
    # (The original list carried the TOI Punjab feed twice, also as "TOI Punjab
    # State"; the duplicate URL is dropped by the de-duplication pass below.)
    {"url": "https://timesofindia.indiatimes.com/rssfeeds/1081479906.cms", "source_name": "TOI Punjab State", "language": "en", "state_only": True},
    {"url": "https://punjabkesari.in/feed/", "source_name": "Punjab Kesari EN", "language": "en"},

    # ── Hindi ───────────────────────────────────────────────
    {"url": "https://www.amarujala.com/rss/punjab.xml", "source_name": "Amar Ujala Punjab", "language": "hi", "state_only": True},
    {"url": "https://hindi.news18.com/rss/khabar/state/punjab.xml", "source_name": "News18 Hindi Punjab", "language": "hi", "state_only": True},
    {"url": "https://www.ibc24.in/states/punjab/feed", "source_name": "IBC24 Punjab", "language": "hi", "state_only": True},
    {"url": "https://www.dainiksaveratimes.com/feed/", "source_name": "Dainik Savera", "language": "hi"},
    {"url": "https://www.bhaskar.com/rss-feed/1061/", "source_name": "Dainik Bhaskar Chandigarh", "language": "hi"},
    {"url": "https://www.livehindustan.com/rss/punjab.xml", "source_name": "Live Hindustan Punjab", "language": "hi", "state_only": True},
    {"url": "https://www.jagran.com/rss/news-national-punjab.xml", "source_name": "Dainik Jagran Punjab", "language": "hi", "state_only": True},
    {"url": "https://www.patrika.com/rss/punjab-news.xml", "source_name": "Patrika Punjab", "language": "hi", "state_only": True},
    {"url": "https://navbharattimes.indiatimes.com/rss.cms", "source_name": "Navbharat Times", "language": "hi"},
    {"url": "https://www.punjabkesari.in/feed/", "source_name": "Punjab Kesari", "language": "hi"},
    {"url": "https://hindi.theprint.in/feed/", "source_name": "The Print Hindi", "language": "hi"},

    # ── Punjabi (Gurmukhi) ──────────────────────────────────
    {"url": "https://www.punjabitribune.com/feed/", "source_name": "Punjabi Tribune", "language": "pa"},
    {"url": "https://www.ajitjalandhar.com/feed/", "source_name": "Ajit Jalandhar", "language": "pa"},
    {"url": "https://www.jagbani.com/feed/", "source_name": "Jagbani", "language": "pa"},
    {"url": "https://www.roznama-spokesman.com/feed/", "source_name": "Roznama Spokesman", "language": "pa"},

    # ── Google News (Punjab + Sangrur) — 180d window ──
    {"url": "https://news.google.com/rss/search?q=Sangrur+Punjab+news+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Sangrur EN", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Sangrur+crime+Punjab+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Sangrur Crime", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Sunam+OR+Dhuri+OR+Lehragaga+Punjab+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Sangrur Towns", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=%E0%A8%B8%E0%A9%B0%E0%A8%97%E0%A8%B0%E0%A9%82%E0%A8%B0+%E0%A8%96%E0%A8%AC%E0%A8%B0%E0%A8%BE%E0%A8%82+when:180d&hl=pa&gl=IN&ceid=IN:pa", "source_name": "Google News – ਸੰਗਰੂਰ", "language": "pa", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=%E0%A4%B8%E0%A4%82%E0%A4%97%E0%A4%B0%E0%A5%82%E0%A4%B0+%E0%A4%96%E0%A4%AC%E0%A4%B0+when:180d&hl=hi-IN&gl=IN&ceid=IN:hi", "source_name": "Google News – संगरूर", "language": "hi", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Punjab+Bhagwant+Mann+news+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Govt", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Punjab+crime+police+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Crime", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Punjab+agriculture+farmers+MSP+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Farm", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Punjab+development+project+scheme+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Dev", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Punjab+health+hospital+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Health", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Punjab+education+school+university+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Education", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Amritsar+OR+Ludhiana+OR+Jalandhar+news+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Cities", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Patiala+OR+Bathinda+OR+Mohali+news+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Cities 2", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=%E0%A4%AA%E0%A4%82%E0%A4%9C%E0%A4%BE%E0%A4%AC+%E0%A4%96%E0%A4%AC%E0%A4%B0+when:180d&hl=hi-IN&gl=IN&ceid=IN:hi", "source_name": "Google News – पंजाब हिंदी", "language": "hi", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=%E0%A8%AA%E0%A9%B0%E0%A8%9C%E0%A8%BE%E0%A8%AC+%E0%A8%96%E0%A8%BC%E0%A8%AC%E0%A8%B0%E0%A8%BE%E0%A8%82+when:180d&hl=pa&gl=IN&ceid=IN:pa", "source_name": "Google News – ਪੰਜਾਬ ਖ਼ਬਰਾਂ", "language": "pa", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Punjab+drug+menace+narcotics+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Drugs", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Punjab+road+accident+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Accidents", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Malerkotla+OR+Barnala+OR+Mansa+Punjab+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Districts", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Punjab+gangster+Lawrence+Bishnoi+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab Gangsters", "language": "en", "follow_redirect": True},
    {"url": "https://news.google.com/rss/search?q=Punjab+AAP+government+scheme+2026+when:180d&hl=en-IN&gl=IN&ceid=IN:en", "source_name": "Google News – Punjab AAP 2026", "language": "en", "follow_redirect": True},

    # ── Google News — the monitored AAP government (CM Bhagwant Mann) ──
    _gn(_GN_PA, "ਭਗਵੰਤ ਮਾਨ", "Google News (pa) – Bhagwant Mann", "pa"),
    _gn(_GN_PA, "ਪੰਜਾਬ ਸਰਕਾਰ", "Google News (pa) – Punjab Sarkar", "pa"),
    _gn(_GN_EN, "\"Aam Aadmi Party\" Punjab OR \"AAP Punjab\"", "Google News – AAP Punjab", "en"),
    _gn(_GN_EN, "\"Yudh Nashian Virudh\" OR \"Aam Aadmi Clinic\" OR \"School of Eminence\" Punjab", "Google News – Punjab Govt schemes", "en"),
    # ── Google News — AAP government failures and the client (BJP Punjab) ──
    _gn(_GN_EN, "\"Mann government\" scam OR corruption OR failure OR protest", "Google News – Mann govt failures", "en"),
    _gn(_GN_EN, "Punjab \"law and order\" OR gangsters OR extortion AAP", "Google News – Punjab law & order (AAP)", "en"),
    _gn(_GN_EN, "Punjab debt OR salary OR \"DA arrears\" AAP government", "Google News – Punjab finances (AAP)", "en"),
    _gn(_GN_EN, "\"BJP Punjab\" OR \"Punjab BJP\" OR \"Kewal Singh Dhillon\" OR \"Sunil Jakhar\"", "Google News – BJP Punjab", "en"),
    _gn(_GN_PA, "ਭਾਜਪਾ ਪੰਜਾਬ", "Google News (pa) – BJP Punjab", "pa"),
]

# ── Google News keyword searches (kept from the original Punjab engine) ─────────
# The original scraper never fetched these; each one is now a feed of its own
# (English / Hindi / Punjabi edition chosen by the query's script).
GOOGLE_NEWS_QUERIES = [
    # English
    'Punjab crime news today',
    'Punjab politics news',
    'Punjab government scheme 2024',
    'Bhagwant Mann news',
    'Punjab police action',
    'Punjab agriculture farmers',
    'Punjab drug menace',
    'Punjab development project',
    'Chandigarh news today',
    'Punjab road accident',
    'Punjab education news',
    'Punjab health department',
    'Punjab floods',
    # Sangrur-specific
    'Sangrur news today',
    'Sangrur Punjab crime',
    'Sangrur development',
    # Hindi
    'पंजाब आज की खबर',
    'पंजाब सरकार योजना',
    'भगवंत मान',
    'पंजाब अपराध समाचार',
    'संगरूर खबर',
    # Punjabi
    'ਪੰਜਾਬ ਕਿਸਾਨ',
    'ਪੰਜਾਬ ਖ਼ਬਰਾਂ',
    'ਸੰਗਰੂਰ ਖ਼ਬਰਾਂ',
]


def _query_feed(query):
    if any('\u0A00' <= ch <= '\u0A7F' for ch in query):
        return _gn(_GN_PA, query, f"Google News (pa) – {query}", "pa")
    if any('\u0900' <= ch <= '\u097F' for ch in query):
        return _gn(_GN_HI, query, f"Google News (hi) – {query}", "hi")
    return _gn(_GN_EN, query, f"Google News – {query}", "en")


INCLUDE_GOOGLE_NEWS_QUERY_FEEDS = True
if INCLUDE_GOOGLE_NEWS_QUERY_FEEDS:
    RSS_FEEDS += [_query_feed(q) for q in GOOGLE_NEWS_QUERIES]

# ── Domains to crawl for article URLs (kept from the original Punjab engine;
# not read by political_rss, which works from RSS_FEEDS) ──────────────────────
DOMAINS = [
    "https://www.tribuneindia.com/news/punjab",
    "https://timesofindia.indiatimes.com/city/chandigarh",
    "https://www.hindustantimes.com/cities/chandigarh-news",
]

# ── Per-district coverage (all 23 districts) ─────────────────────────────────
# One English and one Punjabi Google News query per district. The canonical
# district name is the one the original Punjab engine wrote into
# detected_location.district (the backend's canonicalDistrict() maps every
# official / legacy spelling — SAS Nagar, Sri Muktsar Sahib, Shaheed Bhagat
# Singh Nagar, Ropar, Firozpur — onto its canonical key). Malerkotla became a
# district in 2021. Ambiguous names carry "Punjab" or "district"; the negative
# terms drop car-price, air-quality and weather pages.
# (canonical district, English query, Punjabi query)
DISTRICTS = [
    ("Amritsar", "Amritsar", "ਅੰਮ੍ਰਿਤਸਰ"),
    ("Barnala", "Barnala Punjab", "ਬਰਨਾਲਾ"),
    ("Bathinda", "Bathinda", "ਬਠਿੰਡਾ"),
    ("Faridkot", "Faridkot", "ਫਰੀਦਕੋਟ"),
    ("Fatehgarh Sahib", "\"Fatehgarh Sahib\" OR Sirhind", "ਫਤਹਿਗੜ੍ਹ ਸਾਹਿਬ"),
    ("Fazilka", "Fazilka OR Abohar", "ਫਾਜ਼ਿਲਕਾ"),
    ("Ferozepur", "Ferozepur OR Firozpur", "ਫਿਰੋਜ਼ਪੁਰ"),
    ("Gurdaspur", "Gurdaspur OR Batala", "ਗੁਰਦਾਸਪੁਰ"),
    ("Hoshiarpur", "Hoshiarpur", "ਹੁਸ਼ਿਆਰਪੁਰ"),
    ("Jalandhar", "Jalandhar", "ਜਲੰਧਰ"),
    ("Kapurthala", "Kapurthala OR Phagwara", "ਕਪੂਰਥਲਾ"),
    ("Ludhiana", "Ludhiana", "ਲੁਧਿਆਣਾ"),
    ("Malerkotla", "Malerkotla", "ਮਲੇਰਕੋਟਲਾ"),
    ("Mansa", "\"Mansa district\" OR \"Mansa Punjab\"", "ਮਾਨਸਾ"),
    ("Moga", "Moga Punjab", "ਮੋਗਾ"),
    ("Mohali", "Mohali OR \"SAS Nagar\" OR Kharar OR Zirakpur", "ਮੋਹਾਲੀ"),
    ("Muktsar", "\"Sri Muktsar Sahib\" OR Muktsar", "ਮੁਕਤਸਰ"),
    ("Nawanshahr", "Nawanshahr OR \"Shaheed Bhagat Singh Nagar\"", "ਨਵਾਂਸ਼ਹਿਰ"),
    ("Pathankot", "Pathankot", "ਪਠਾਨਕੋਟ"),
    ("Patiala", "Patiala OR Rajpura OR Nabha", "ਪਟਿਆਲਾ"),
    ("Rupnagar", "Rupnagar OR Ropar OR \"Anandpur Sahib\"", "ਰੂਪਨਗਰ"),
    ("Sangrur", "Sangrur OR Dhuri OR Sunam", "ਸੰਗਰੂਰ"),
    ("Tarn Taran", "\"Tarn Taran\"", "ਤਰਨ ਤਾਰਨ"),
]

_DISTRICT_NEG_EN = " -price -\"on road\" -AQI -\"air quality\" -weather"


def _district_feeds(canonical, query_en, query_pa):
    return [
        {**_gn(_GN_EN, query_en + _DISTRICT_NEG_EN, f"Punjab District – {canonical}", "en"), "district": canonical},
        {**_gn(_GN_PA, query_pa, f"Punjab District (pa) – {canonical}", "pa"), "district": canonical},
    ]


# Off by default, as in the reference engine: 46 per-district Google News
# queries add several minutes to every run. Sangrur and the big cities are
# already covered by the feeds above. Set True to bring district coverage in.
INCLUDE_DISTRICT_FEEDS = False
if INCLUDE_DISTRICT_FEEDS:
    for _canonical, _en, _pa in DISTRICTS:
        RSS_FEEDS += _district_feeds(_canonical, _en, _pa)

# De-duplicate by URL (first occurrence wins).
_seen_urls = set()
RSS_FEEDS = [f for f in RSS_FEEDS if not (f["url"] in _seen_urls or _seen_urls.add(f["url"]))]

# Fetch regional-language (Punjabi, then Hindi) and district feeds FIRST each
# cycle. A single run can be slow, so front-loading them guarantees that
# coverage is collected even if a run doesn't get through every English
# national feed. Python's sort is stable, so order within each group is kept.
PRIORITY_LANGUAGES = ("pa", "hi")
RSS_FEEDS.sort(key=lambda f: 0 if (f.get('language') in PRIORITY_LANGUAGES or f.get('district')) else 1)

# ── Relevance filter keywords (any 1 match = relevant) ───────────────────────
# Used only when the rsskeywords collection in MongoDB is empty — the backend
# seeds and manages that collection from backend/src/data/rss_keywords.json.
# Gurmukhi and Devanagari aliases match as substrings that start a word (so
# postpositions and oblique endings still match); Latin ones as whole words.
# Zero-width joiners are removed from the text before matching
# (political_rss._fold).
PUNJAB_RELEVANCE_KEYWORDS = list(dict.fromkeys([
    # English — Sangrur first (the CM's home district)
    'sangrur', 'sunam', 'lehragaga', 'malerkotla', 'dhuri', 'moonak',
    'punjab', 'punjabi', 'chandigarh', 'ludhiana', 'amritsar', 'jalandhar',
    'patiala', 'bathinda', 'mohali', 'gurdaspur', 'hoshiarpur', 'ferozepur',
    'firozpur', 'barnala', 'mansa', 'muktsar', 'faridkot', 'moga',
    'kapurthala', 'nawanshahr', 'rupnagar', 'ropar', 'pathankot', 'tarn taran',
    'fatehgarh sahib', 'bhagwant mann', 'bhagwant maan',
    'punjab government', 'punjab police', 'punjab cabinet', 'punjab assembly',
    'akali dal', 'shiromani', 'sgpc', 'golden temple', 'wagah', 'harmandir sahib',
    'aap punjab', 'aam aadmi party punjab',
    # Hindi (Devanagari) — Sangrur first
    'संगरूर', 'सुनाम', 'मलेरकोटला', 'धूरी',
    'पंजाब', 'चंडीगढ़', 'भगवंत मान', 'पंजाब सरकार', 'पंजाब पुलिस',
    'अमृतसर', 'लुधियाना', 'जालंधर', 'पटियाला', 'बठिंडा',
    'पंजाब विधानसभा', 'आम आदमी पार्टी', 'अकाली दल', 'किसान', 'नशा',
    'गुरदासपुर', 'होशियारपुर', 'फिरोजपुर', 'मोहाली',
    # Punjabi (Gurmukhi) — Sangrur first
    'ਸੰਗਰੂਰ', 'ਸੁਨਾਮ', 'ਮਲੇਰਕੋਟਲਾ', 'ਧੂਰੀ',
    'ਪੰਜਾਬ', 'ਚੰਡੀਗੜ੍ਹ', 'ਭਗਵੰਤ ਮਾਨ', 'ਪੰਜਾਬ ਸਰਕਾਰ', 'ਪੰਜਾਬ ਪੁਲਿਸ',
    'ਅੰਮ੍ਰਿਤਸਰ', 'ਲੁਧਿਆਣਾ', 'ਜਲੰਧਰ', 'ਪਟਿਆਲਾ', 'ਬਠਿੰਡਾ',
    'ਅਕਾਲੀ ਦਲ', 'ਆਮ ਆਦਮੀ ਪਾਰਟੀ', 'ਕਿਸਾਨ', 'ਨਸ਼ਾ',
    'ਗੁਰਦਾਸਪੁਰ', 'ਹੁਸ਼ਿਆਰਪੁਰ', 'ਫਿਰੋਜ਼ਪੁਰ', 'ਮੋਹਾਲੀ',
]))


def _load_shared_keywords():
    """The same list the backend seeds into rsskeywords:
    backend/src/data/rss_keywords.json ({"keywords": [...]}). Falls back to
    PUNJAB_RELEVANCE_KEYWORDS when that file is missing or unreadable, so the
    engine never fails to import."""
    import json, os
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'backend', 'src', 'data', 'rss_keywords.json')
    try:
        with open(path, encoding='utf-8') as fh:
            keywords = json.load(fh)['keywords']
        if keywords:
            return [k if isinstance(k, str) else k.get('keyword', '') for k in keywords if k]
    except Exception:
        pass
    return list(PUNJAB_RELEVANCE_KEYWORDS)


POLITICAL_RELEVANCE_KEYWORDS = [k for k in _load_shared_keywords() if k]

# ── Pakistani Punjab exclusion ───────────────────────────────────────────────
# Mirrors PAKISTAN_EXCLUSION_TERMS in backend/src/config/stateLocations.js,
# plus Pakistani-Punjab party/leader names. An article that names one of these
# AND whose only relevance matches are the generic words below (bare "Punjab",
# "Punjab government", "kisan" …) AND that names no Indian-Punjab town is about
# Pakistan's province and is dropped. A border story ("drone from Pakistan
# seized in Tarn Taran", "SGPC jatha to Nankana Sahib") names an Indian place or
# a specific keyword and is kept.
PAKISTAN_EXCLUSION_TERMS = [
    'pakistan', 'lahore', 'faisalabad', 'rawalpindi', 'islamabad', 'gujranwala', 'multan', 'peshawar', 'karachi',
    'quetta', 'sialkot', 'sargodha', 'bahawalpur', 'sheikhupura', 'pak punjab', 'punjab pakistan', 'punjab, pakistan',
    'pakistani punjab', 'west punjab', 'kasur', 'okara', 'sahiwal', 'nankana', 'kartarpur corridor pakistan',
    'maryam nawaz', 'nawaz sharif', 'shehbaz sharif', 'pml-n',
    'پاکستان', 'لاہور', 'ਪਾਕਿਸਤਾਨ', 'ਲਾਹੌਰ', 'पाकिस्तान', 'लाहौर',
]

GENERIC_STATE_KEYWORDS = [
    'punjab', 'punjabi', 'punjab government', 'punjab police', 'punjab cabinet', 'punjab assembly',
    'ਪੰਜਾਬ', 'ਪੰਜਾਬੀ', 'ਪੰਜਾਬ ਸਰਕਾਰ', 'ਪੰਜਾਬ ਪੁਲਿਸ', 'ਕਿਸਾਨ', 'ਨਸ਼ਾ',
    'पंजाब', 'पंजाब सरकार', 'पंजाब पुलिस', 'पंजाब विधानसभा', 'किसान', 'नशा',
    'kisan', 'farmers', 'drugs',
]

# ── Category classification keywords ─────────────────────────────────────────
# Categories match the NewsArticle.category enum in the backend.
CATEGORY_KEYWORDS = {
    'crime': [
        # English
        'crime', 'murder', 'theft', 'robbery', 'rape', 'assault', 'arrested', 'gangster',
        'drug', 'drugs', 'narcotics', 'heroin', 'smuggling', 'fraud', 'scam', 'kidnap', 'extortion',
        'police', 'fir', 'case registered', 'nabbed', 'caught', 'crime branch', 'drug haul',
        'cyber fraud', 'corruption', 'bribery', 'vigilance bureau', 'embezzlement', 'money laundering',
        'disproportionate assets', 'ed raid', 'sit probe', 'illegal mining', 'drone',
        # Hindi
        'हत्या', 'गिरफ्तार', 'चोरी', 'डकैती', 'नशा', 'अपराध', 'बलात्कार', 'धोखाधड़ी',
        'तस्करी', 'फरार', 'मुठभेड़', 'गैंगस्टर', 'एफआईआर', 'पुलिस', 'भ्रष्टाचार', 'रिश्वत', 'हेरोइन',
        # Punjabi
        'ਕਤਲ', 'ਗ੍ਰਿਫਤਾਰ', 'ਗ੍ਰਿਫ਼ਤਾਰ', 'ਚੋਰੀ', 'ਨਸ਼ਾ', 'ਅਪਰਾਧ', 'ਬਲਾਤਕਾਰ', 'ਧੋਖਾਧੜੀ',
        'ਤਸਕਰੀ', 'ਗੈਂਗਸਟਰ', 'ਐਫਆਈਆਰ', 'ਪੁਲਿਸ', 'ਭ੍ਰਿਸ਼ਟਾਚਾਰ', 'ਰਿਸ਼ਵਤ', 'ਹੈਰੋਇਨ', 'ਵਿਜੀਲੈਂਸ',
    ],
    'politics': [
        # English
        'politics', 'political', 'election', 'vote', 'bjp', 'congress', 'aap', 'akali',
        'mla', 'mp', 'minister', 'cabinet', 'assembly', 'parliament', 'rally', 'campaign',
        'bhagwant mann', 'bhagwant maan', 'sidhu', 'channi', 'badal', 'kejriwal',
        'lok sabha', 'vidhan sabha', 'constituency', 'manifesto', 'party', 'governance',
        'opposition', 'ruling', 'seat', 'candidate', 'bypoll', 'by-election', 'sarpanch',
        'panchayat polls', 'municipal polls', 'local body polls', 'bajwa', 'warring', 'jakhar',
        # Hindi
        'राजनीति', 'चुनाव', 'मंत्री', 'विधायक', 'कांग्रेस', 'भाजपा', 'आम आदमी पार्टी', 'अकाली',
        'मुख्यमंत्री', 'भगवंत मान', 'विधानसभा', 'लोकसभा', 'सरकार', 'नेता', 'उपचुनाव', 'सरपंच',
        # Punjabi
        'ਰਾਜਨੀਤੀ', 'ਚੋਣ', 'ਮੰਤਰੀ', 'ਵਿਧਾਇਕ', 'ਕਾਂਗਰਸ', 'ਭਾਜਪਾ', 'ਆਮ ਆਦਮੀ ਪਾਰਟੀ', 'ਅਕਾਲੀ',
        'ਮੁੱਖ ਮੰਤਰੀ', 'ਭਗਵੰਤ ਮਾਨ', 'ਵਿਧਾਨ ਸਭਾ', 'ਲੋਕ ਸਭਾ', 'ਸਰਕਾਰ', 'ਨੇਤਾ', 'ਜ਼ਿਮਨੀ ਚੋਣ', 'ਸਰਪੰਚ',
        'ਵਿਰੋਧੀ ਧਿਰ',
    ],
    'development': [
        # English
        'development', 'infrastructure', 'project', 'scheme', 'highway', 'bridge',
        'metro', 'flyover', 'smart city', 'industrial', 'investment', 'tender',
        'construction', 'inaugurate', 'launch', 'upgrade', 'fund released', 'foundation stone',
        'welfare', 'yojana', 'free electricity', '300 units', 'pension', 'drinking water',
        'water supply', 'sewage', 'drainage', 'road repair', 'streetlight', 'mou',
        # Hindi
        'विकास', 'परियोजना', 'योजना', 'सड़क', 'पुल', 'निर्माण', 'औद्योगिक',
        'निवेश', 'उद्घाटन', 'स्मार्ट सिटी', 'मेट्रो', 'फ्लाईओवर', 'शिलान्यास', 'मुफ्त बिजली',
        # Punjabi
        'ਵਿਕਾਸ', 'ਪ੍ਰਾਜੈਕਟ', 'ਯੋਜਨਾ', 'ਸੜਕ', 'ਪੁਲ', 'ਉਸਾਰੀ', 'ਉਦਘਾਟਨ',
        'ਮੇਟਰੋ', 'ਸਮਾਰਟ ਸਿਟੀ', 'ਨੀਂਹ ਪੱਥਰ', 'ਨਿਵੇਸ਼', 'ਮੁਫ਼ਤ ਬਿਜਲੀ', 'ਪੀਣ ਵਾਲਾ ਪਾਣੀ',
    ],
    'agriculture': [
        # English
        'farmer', 'farmers', 'agriculture', 'crop', 'wheat', 'paddy', 'rice',
        'msp', 'minimum support price', 'stubble', 'burning', 'irrigation',
        'kisan', 'harvest', 'fertilizer', 'pesticide', 'mandi', 'procurement', 'loan waiver',
        # Hindi
        'किसान', 'खेती', 'फसल', 'गेहूं', 'धान', 'एमएसपी', 'पराली', 'सिंचाई',
        'मंडी', 'कृषि', 'खाद', 'कर्जमाफी',
        # Punjabi
        'ਕਿਸਾਨ', 'ਖੇਤੀ', 'ਫਸਲ', 'ਕਣਕ', 'ਝੋਨਾ', 'ਐਮਐਸਪੀ', 'ਪਰਾਲੀ', 'ਸਿੰਚਾਈ',
        'ਮੰਡੀ', 'ਖੇਤੀਬਾੜੀ', 'ਕਰਜ਼ਾ ਮਾਫ਼ੀ',
    ],
    'health': [
        # English
        'hospital', 'health', 'disease', 'covid', 'dengue', 'malaria', 'cancer',
        'doctor', 'vaccination', 'outbreak', 'epidemic', 'patient', 'surgery',
        'aam aadmi clinic', 'mohalla clinic', 'health department', 'sehat bima',
        # Hindi
        'अस्पताल', 'स्वास्थ्य', 'बीमारी', 'डॉक्टर', 'टीकाकरण', 'मरीज',
        'आम आदमी क्लिनिक', 'डेंगू', 'मलेरिया', 'स्वास्थ्य विभाग',
        # Punjabi
        'ਹਸਪਤਾਲ', 'ਸਿਹਤ', 'ਬਿਮਾਰੀ', 'ਡਾਕਟਰ', 'ਟੀਕਾਕਰਣ', 'ਮਰੀਜ਼',
        'ਆਮ ਆਦਮੀ ਕਲੀਨਿਕ', 'ਡੇਂਗੂ', 'ਸਿਹਤ ਵਿਭਾਗ',
    ],
    'education': [
        # English
        'school', 'education', 'university', 'college', 'student', 'teacher',
        'exam', 'result', 'scholarship', 'admission', 'board', 'cbse', 'pseb',
        'school of eminence', 'merit',
        # Hindi
        'स्कूल', 'शिक्षा', 'विश्वविद्यालय', 'कॉलेज', 'छात्र', 'शिक्षक',
        'परीक्षा', 'परिणाम', 'छात्रवृत्ति', 'प्रवेश', 'बोर्ड',
        # Punjabi
        'ਸਕੂਲ', 'ਸਿੱਖਿਆ', 'ਯੂਨੀਵਰਸਿਟੀ', 'ਕਾਲਜ', 'ਵਿਦਿਆਰਥੀ', 'ਅਧਿਆਪਕ',
        'ਪ੍ਰੀਖਿਆ', 'ਨਤੀਜਾ', 'ਵਜ਼ੀਫਾ', 'ਦਾਖਲਾ', 'ਬੋਰਡ',
    ],
    'communal': [
        'communal', 'riot', 'religious tension', 'communal tension', 'hate speech', 'forced conversion',
        'religious conversion', 'conversion', 'anti-conversion', 'sacrilege', 'beadbi', 'desecration',
        'gutka sahib', 'moral policing', 'khalistan', 'radical',
        'सांप्रदायिक', 'बेअदबी', 'धर्मांतरण', 'धर्म परिवर्तन', 'खालिस्तान',
        'ਫਿਰਕੂ', 'ਬੇਅਦਬੀ', 'ਧਰਮ ਪਰਿਵਰਤਨ', 'ਧਰਮ ਤਬਦੀਲੀ', 'ਖਾਲਿਸਤਾਨ',
    ],
    'law_order': [
        # English
        'law and order', 'law & order', 'curfew', 'protest', 'agitation', 'strike', 'bandh',
        'section 144', 'section 163', 'prohibitory orders', 'tear gas', 'lathi charge', 'riot',
        'unrest', 'demonstration', 'crackdown', 'operation', 'anti-terror', 'nia', 'nsa', 'detention',
        'dharna', 'gherao', 'rail roko', 'rasta roko', 'encounter', 'grenade attack', 'police clash',
        # Hindi
        'कानून व्यवस्था', 'कर्फ्यू', 'विरोध', 'आंदोलन', 'हड़ताल', 'बंद',
        'धारा 144', 'दंगा', 'प्रदर्शन', 'एनआईए', 'ऑपरेशन', 'धरना',
        # Punjabi
        'ਕਾਨੂੰਨ ਵਿਵਸਥਾ', 'ਕਰਫਿਊ', 'ਵਿਰੋਧ', 'ਅੰਦੋਲਨ', 'ਹੜਤਾਲ', 'ਬੰਦ',
        'ਦੰਗਾ', 'ਪ੍ਰਦਰਸ਼ਨ', 'ਐਨਆਈਏ', 'ਧਰਨਾ', 'ਮੁਕਾਬਲਾ',
    ],
    'accident': [
        # English
        'accident', 'crash', 'collision', 'fire', 'explosion', 'flood', 'disaster',
        'injured', 'dead', 'killed', 'casualty', 'rescue', 'relief',
        'road accident', 'train accident', 'building collapse',
        # Hindi
        'हादसा', 'दुर्घटना', 'टक्कर', 'आग', 'विस्फोट', 'बाढ़', 'आपदा',
        'घायल', 'मृत', 'मारे गए', 'बचाव', 'राहत', 'सड़क दुर्घटना',
        # Punjabi
        'ਹਾਦਸਾ', 'ਦੁਰਘਟਨਾ', 'ਟੱਕਰ', 'ਅੱਗ', 'ਧਮਾਕਾ', 'ਹੜ੍ਹ', 'ਆਪਦਾ',
        'ਜ਼ਖਮੀ', 'ਮੌਤ', 'ਬਚਾਅ', 'ਰਾਹਤ', 'ਸੜਕ ਹਾਦਸਾ',
    ],
    'sports': [
        # English
        'sports', 'cricket', 'hockey', 'football', 'kabaddi', 'wrestling',
        'olympics', 'commonwealth', 'tournament', 'championship', 'medal',
        'player', 'coach', 'stadium', 'match',
        # Hindi
        'खेल', 'क्रिकेट', 'हॉकी', 'फुटबॉल', 'कबड्डी', 'कुश्ती',
        'टूर्नामेंट', 'चैंपियनशिप', 'मेडल', 'खिलाड़ी', 'मैच',
        # Punjabi
        'ਖੇਡ', 'ਕ੍ਰਿਕੇਟ', 'ਹਾਕੀ', 'ਫੁੱਟਬਾਲ', 'ਕਬੱਡੀ', 'ਕੁਸ਼ਤੀ',
        'ਟੂਰਨਾਮੈਂਟ', 'ਮੈਡਲ', 'ਖਿਡਾਰੀ', 'ਮੈਚ',
    ],
    'culture': [
        # English
        'culture', 'festival', 'heritage', 'religion', 'temple', 'gurudwara', 'gurdwara',
        'art', 'music', 'dance', 'bhangra', 'giddha', 'baisakhi', 'vaisakhi', 'lohri',
        'gurpurab', 'golden temple', 'punjabi culture', 'hola mohalla',
        # Hindi
        'संस्कृति', 'त्योहार', 'विरासत', 'धर्म', 'मंदिर', 'गुरुद्वारा',
        'कला', 'संगीत', 'नृत्य', 'भांगड़ा', 'बैसाखी', 'लोहड़ी', 'गुरपर्व',
        # Punjabi
        'ਸੱਭਿਆਚਾਰ', 'ਤਿਉਹਾਰ', 'ਵਿਰਾਸਤ', 'ਧਰਮ', 'ਮੰਦਰ', 'ਗੁਰਦੁਆਰਾ',
        'ਕਲਾ', 'ਸੰਗੀਤ', 'ਨਾਚ', 'ਭੰਗੜਾ', 'ਵਿਸਾਖੀ', 'ਲੋਹੜੀ', 'ਗੁਰਪੁਰਬ',
    ],
}

# ── Punjab location mapping (districts and towns with their Gurmukhi, Hindi
# and press spellings) ────────────────────────────────────────────────────────
# Gurmukhi / Devanagari aliases match as substrings that must start a word (see
# political_rss._alias_position), so a stem without the final vowel sign also
# catches the oblique form: ਲੁਧਿਆਣ matches ਲੁਧਿਆਣਾ and ਲੁਧਿਆਣੇ. Every alias of
# the original Punjab engine is kept; the Sangrur towns it folded into Sangrur
# (Sunam, Dhuri, Lehragaga, Moonak, Longowal) are now towns of their own that
# still map to Sangrur district. Deliberately absent: bare "khanna" (a common
# surname); "mansa devi" (the Panchkula temple) is blocked below.
LOCATION_KEYWORDS = {
    'Dhuri':           ['dhuri', 'ਧੂਰੀ', 'धूरी'],
    'Sangrur':         ['sangrur', 'ਸੰਗਰੂਰ', 'संगरूर'],
    'Sunam':           ['sunam', 'sunam udham singh wala', 'ਸੁਨਾਮ', 'सुनाम'],
    'Lehragaga':       ['lehragaga', 'ਲਹਿਰਾਗਾਗਾ', 'लहरागागा'],
    'Moonak':          ['moonak', 'ਮੂਨਕ'],
    'Longowal':        ['longowal', 'ਲੌਂਗੋਵਾਲ'],
    'Malerkotla':      ['malerkotla', 'ਮਲੇਰਕੋਟਲਾ', 'ਮਾਲੇਰਕੋਟਲਾ', 'मलेरकोटला'],
    'Amritsar':        ['amritsar', 'golden temple', 'harmandir sahib', 'ਅੰਮ੍ਰਿਤਸਰ', 'अमृतसर'],
    'Ludhiana':        ['ludhiana', 'ਲੁਧਿਆਣ', 'लुधियाना'],
    'Jalandhar':       ['jalandhar', 'ਜਲੰਧਰ', 'जालंधर'],
    'Patiala':         ['patiala', 'ਪਟਿਆਲ', 'पटियाला'],
    'Rajpura':         ['rajpura', 'ਰਾਜਪੁਰਾ', 'राजपुरा'],
    'Nabha':           ['nabha', 'ਨਾਭਾ', 'नाभा'],
    'Bathinda':        ['bathinda', 'bhatinda', 'ਬਠਿੰਡ', 'बठिंडा'],
    'Talwandi Sabo':   ['talwandi sabo', 'ਤਲਵੰਡੀ ਸਾਬੋ'],
    'Mohali':          ['mohali', 'sas nagar', 'sahibzada ajit singh nagar', 'ਮੋਹਾਲੀ', 'मोहाली'],
    'Kharar':          ['kharar', 'ਖਰੜ', 'खरड़'],
    'Zirakpur':        ['zirakpur', 'ਜ਼ੀਰਕਪੁਰ', 'जीरकपुर'],
    'Chandigarh':      ['chandigarh', 'ਚੰਡੀਗੜ੍ਹ', 'चंडीगढ़'],
    'Gurdaspur':       ['gurdaspur', 'ਗੁਰਦਾਸਪੁਰ', 'गुरदासपुर'],
    'Batala':          ['batala', 'ਬਟਾਲਾ', 'बटाला'],
    'Hoshiarpur':      ['hoshiarpur', 'ਹੁਸ਼ਿਆਰਪੁਰ', 'होशियारपुर'],
    'Ferozepur':       ['ferozepur', 'firozpur', 'ਫਿਰੋਜ਼ਪੁਰ', 'ਫ਼ਿਰੋਜ਼ਪੁਰ', 'फिरोजपुर'],
    'Barnala':         ['barnala', 'ਬਰਨਾਲ', 'बरनाला'],
    'Mansa':           ['mansa', 'ਮਾਨਸਾ', 'मानसा'],
    'Faridkot':        ['faridkot', 'ਫਰੀਦਕੋਟ', 'ਫ਼ਰੀਦਕੋਟ', 'फरीदकोट'],
    'Moga':            ['moga', 'ਮੋਗਾ', 'मोगा'],
    'Kapurthala':      ['kapurthala', 'ਕਪੂਰਥਲਾ', 'कपूरथला'],
    'Phagwara':        ['phagwara', 'ਫਗਵਾੜਾ', 'फगवाड़ा'],
    'Tarn Taran':      ['tarn taran', 'ਤਰਨ ਤਾਰਨ', 'तरन तारन', 'तरनतारन'],
    'Rupnagar':        ['rupnagar', 'ropar', 'ਰੂਪਨਗਰ', 'ਰੋਪੜ', 'रूपनगर'],
    'Anandpur Sahib':  ['anandpur sahib', 'ਆਨੰਦਪੁਰ ਸਾਹਿਬ'],
    'Nawanshahr':      ['nawanshahr', 'shaheed bhagat singh nagar', 'ਨਵਾਂਸ਼ਹਿਰ', 'नवांशहर'],
    'Pathankot':       ['pathankot', 'ਪਠਾਨਕੋਟ', 'पठानकोट'],
    'Fatehgarh Sahib': ['fatehgarh sahib', 'sirhind', 'ਫਤਹਿਗੜ੍ਹ ਸਾਹਿਬ', 'ਫ਼ਤਹਿਗੜ੍ਹ ਸਾਹਿਬ', 'फतेहगढ़ साहिब'],
    'Muktsar':         ['muktsar', 'sri muktsar sahib', 'ਮੁਕਤਸਰ', 'मुक्तसर'],
    'Fazilka':         ['fazilka', 'ਫਾਜ਼ਿਲਕਾ', 'ਫ਼ਾਜ਼ਿਲਕਾ', 'फाजिल्का'],
    'Abohar':          ['abohar', 'ਅਬੋਹਰ', 'अबोहर'],
}

# Town -> (district, lat, lng). Approximate town-centre coordinates (±0.05°).
# None falls back to the state centroid. Chandigarh is a Union Territory and
# the shared capital; the original engine tagged it as a Punjab location and
# that is kept.
LOCATION_META = {
    'Dhuri':           ('Sangrur', 30.3683, 75.8677),
    'Sangrur':         ('Sangrur', 30.2458, 75.8421),
    'Sunam':           ('Sangrur', 30.1286, 75.7990),
    'Lehragaga':       ('Sangrur', 29.9450, 75.9500),
    'Moonak':          ('Sangrur', 29.8200, 75.8800),
    'Longowal':        ('Sangrur', 30.2170, 75.6830),
    'Malerkotla':      ('Malerkotla', 30.5309, 75.8794),
    'Amritsar':        ('Amritsar', 31.6340, 74.8723),
    'Ludhiana':        ('Ludhiana', 30.9010, 75.8573),
    'Jalandhar':       ('Jalandhar', 31.3260, 75.5762),
    'Patiala':         ('Patiala', 30.3398, 76.3869),
    'Rajpura':         ('Patiala', 30.4840, 76.5940),
    'Nabha':           ('Patiala', 30.3750, 76.1500),
    'Bathinda':        ('Bathinda', 30.2110, 74.9455),
    'Talwandi Sabo':   ('Bathinda', 29.9870, 75.0800),
    'Mohali':          ('Mohali', 30.7046, 76.7179),
    'Kharar':          ('Mohali', 30.7460, 76.6450),
    'Zirakpur':        ('Mohali', 30.6425, 76.8173),
    'Chandigarh':      ('Chandigarh', 30.7333, 76.7794),
    'Gurdaspur':       ('Gurdaspur', 32.0414, 75.4031),
    'Batala':          ('Gurdaspur', 31.8186, 75.2028),
    'Hoshiarpur':      ('Hoshiarpur', 31.5143, 75.9115),
    'Ferozepur':       ('Ferozepur', 30.9331, 74.6225),
    'Barnala':         ('Barnala', 30.3745, 75.5487),
    'Mansa':           ('Mansa', 29.9988, 75.3933),
    'Faridkot':        ('Faridkot', 30.6769, 74.7583),
    'Moga':            ('Moga', 30.8165, 75.1717),
    'Kapurthala':      ('Kapurthala', 31.3800, 75.3800),
    'Phagwara':        ('Kapurthala', 31.2240, 75.7700),
    'Tarn Taran':      ('Tarn Taran', 31.4519, 74.9278),
    'Rupnagar':        ('Rupnagar', 30.9661, 76.5331),
    'Anandpur Sahib':  ('Rupnagar', 31.2390, 76.5020),
    'Nawanshahr':      ('Nawanshahr', 31.1255, 76.1161),
    'Pathankot':       ('Pathankot', 32.2643, 75.6421),
    'Fatehgarh Sahib': ('Fatehgarh Sahib', 30.6435, 76.3970),
    'Muktsar':         ('Muktsar', 30.4762, 74.5122),
    'Fazilka':         ('Fazilka', 30.4028, 74.0280),
    'Abohar':          ('Fazilka', 30.1445, 74.1955),
}

# Latin aliases match as whole words and Indic ones as word-initial
# substrings, so a few need false continuations blocked: "mansa devi" is a
# temple in Panchkula (Haryana); "punjab national bank", "punjab kings" (the
# IPL team) and "punjab & sind bank" are not news about the state, nor is
# "punjabi bagh" (a Delhi neighbourhood).
ALIAS_BLOCKED_CONTINUATIONS = {
    'mansa': (' devi',),
    'ਮਾਨਸਾ': (' ਦੇਵੀ',),
    'मानसा': (' देवी',),
    'punjab': (' national bank', ' kings', ' & sind bank', ' and sind bank'),
    'punjabi': (' bagh',),
}

STATE_NAME = 'Punjab'

# ── Punjab centroid (fallback coordinates for towns without their own) ───────
STATE_LAT = 31.1471
STATE_LNG = 75.3412

# Legacy names used by the original Punjab engine.
PUNJAB_LAT = STATE_LAT
PUNJAB_LNG = STATE_LNG
