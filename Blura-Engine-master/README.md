# Blura Engine — Punjab Political News Engine

The news engine behind **Punjab Political Watch**. It scrapes Punjab and national
RSS feeds and Google News searches in **Punjabi (Gurmukhi), Hindi and English**,
keeps the stories that are relevant to Punjab politics and governance, and writes
them into the backend's MongoDB `newsarticles` collection, where the backend and
dashboard pick them up.

Client context: the **Government of Punjab** and **Chief Minister Bhagwant Mann**
(Aam Aadmi Party; AAP governs alone — no coalition allies). Opposition: INC, SAD,
BJP (and the BJP-led Union government), SAD (Amritsar), BSP, Left. Sentiment is
judged relative to that map (see `_SENTIMENT_PROMPT_TEMPLATE` in `political_rss.py`).

## Pipeline (per feed item)

1. **Fetch** every feed in `political_config.RSS_FEEDS` (Punjabi and Hindi feeds
   first). Items older than `MAX_ARTICLE_AGE_DAYS` (30) are skipped.
2. **Relevance**: at least one keyword must match. Keywords come from the
   `rsskeywords` collection (managed in the dashboard's Keywords modal; seeded by
   the backend from `backend/src/data/rss_keywords.json`); if that collection is
   empty, from `rss_keywords.json`, else from `political_config.PUNJAB_RELEVANCE_KEYWORDS`.
   Latin keywords match whole words; Gurmukhi / Devanagari ones match at the start
   of a word (so ਲੁਧਿਆਣ also finds ਲੁਧਿਆਣੇ). Text is Unicode-normalised first.
3. **Pakistani Punjab exclusion**: a story that names a Pakistani place or party
   (`PAKISTAN_EXCLUSION_TERMS`), names no Indian-Punjab town and matched only
   generic keywords (bare "Punjab" …) is dropped.
4. **Dedup** on the exact title (before any page fetch) and on `source_url` (upsert).
5. **Google News links** are decoded to the real article URL; the article page is
   fetched for full content, image and description.
6. **Language** (`pa` Gurmukhi / `hi` Devanagari / `ur` Shahmukhi / `en`, romanised
   Punjabi → `pa`), **category** (crime, politics, development, agriculture, health,
   education, communal, law_order, accident, sports, culture, general) and
   **district / town** (with coordinates) are detected.
7. **Cohere** (when `COHERE_API_KEY` is set): English title + summary for non-English
   items, and a party-relative sentiment with `sentiment_target`,
   `sentiment_target_alignment`, `sentiment_reasoning`. Without Cohere, a keyword
   heuristic labels the sentiment.
8. Text fields are repaired for mis-decoded UTF-8 and the article is upserted.

## Running

```bash
cd Blura-Engine-master
pip install -r requirements.txt

python political_main.py          # scrape now, then every 5 minutes
python political_main.py --once   # one scrape, then exit
```

Legacy commands still work: `python punjab_main.py [--once]` (delegates to
`political_main.py`) and `python punjab_rss.py` (one scrape). `punjab_config.py` /
`punjab_rss.py` re-export `political_config.py` / `political_rss.py`.

### Helper scripts (all run from this folder)

| Script | What it does |
| --- | --- |
| `dryrun_test.py [--gnews]` | Fetches feeds and shows how many items pass each stage. No DB, no LLM. |
| `diagnose_feeds.py` | Checks every feed returns entries and images. No DB. |
| `backfill_sentiment.py [--confirm] [--all]` | Scores sentiment on existing articles (dry run by default). |
| `backfill_content.py [--confirm]` | Re-fetches content/image for headline-only Google News articles (dry run by default). |
| `test_sentiment_timing.py [--count N] [--cap C] [--confirm]` | Times the sentiment prompt on Ollama for recent articles; writes a report to `timing_results/` (dry run by default). |
| `apply_sentiment_from_report.py <report.json> [--confirm]` | Writes a reviewed timing report's sentiments to MongoDB (dry run by default). |
| `reset_config_keywords.py --yes` | Deletes `rsskeywords` so the backend re-seeds the defaults. |
| `clear_rss_news.py --yes` | Deletes every article in `newsarticles`. |
| `clear_and_rescrape.py --yes` | Deletes every article, then scrapes again (only the last 30 days come back — back up first). |

## Configuration

`political_config.py` holds the feeds (`RSS_FEEDS`, `GOOGLE_NEWS_QUERIES`, optional
per-district feeds `DISTRICTS` / `INCLUDE_DISTRICT_FEEDS`), keywords, categories,
`LOCATION_KEYWORDS` / `LOCATION_META` (town → district, lat, lng), alias blocks
(e.g. "Punjab National Bank", "Punjab Kings") and the Pakistani-Punjab exclusion terms.

### Environment

Read by `DB/mongo_connect.py`, first file wins per variable (real environment
variables beat all of them):

1. `Blura-Engine-master/.env` — the engine's own settings
2. `Blura-Engine-master/.env.punjab` (legacy) and `.env.political`
3. `../backend/.env` — fallback, so the engine shares the backend's settings

| Variable | Used for | Default |
| --- | --- | --- |
| `MONGODB_URI` | MongoDB connection | `mongodb://localhost:27017` |
| `DB_NAME` | database name | the URI's path, else `punjab-government` |
| `COHERE_API_KEY` | English translation + LLM sentiment (optional) | unset → heuristic sentiment, no translation |
| `OLLAMA_URL` / `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_MS` | `test_sentiment_timing.py` only | `http://localhost:11434`, `qwen2.5:7b`, `45000` |

`.env*` files in this folder are git-ignored; never commit keys.
