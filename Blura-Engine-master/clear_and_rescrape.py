"""
Clears all RSS articles from MongoDB and runs a fresh full scrape.
Usage:  python clear_and_rescrape.py --yes

DESTRUCTIVE: deletes EVERY document in newsarticles. The re-scrape only brings
back items that are still in the feeds and at most
political_rss.MAX_ARTICLE_AGE_DAYS old, so older history is lost for good —
back the collection up first (mongodump --collection newsarticles).
"""
import sys

from DB.mongo_connect import get_db, get_news_collection
from political_rss import run_all_feeds, MAX_ARTICLE_AGE_DAYS

if '--yes' not in sys.argv:
    print(f"This deletes EVERY article in {get_db().name}.newsarticles and re-scrapes only the last "
          f"{MAX_ARTICLE_AGE_DAYS} days. Back it up first, then re-run with --yes to confirm.")
    sys.exit(1)

col = get_news_collection()
count = col.count_documents({})
col.delete_many({})
print(f"[CLEARED] Deleted {count} articles from newsarticles collection.")

print(f"[SCRAPE] Starting full re-scrape (items up to {MAX_ARTICLE_AGE_DAYS} days old)...")
run_all_feeds()
