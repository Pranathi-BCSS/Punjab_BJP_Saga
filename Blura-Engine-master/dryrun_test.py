"""
Dry-run test — runs the pipeline's offline stages (fetch → relevance filter →
Pakistani-Punjab exclusion → image → language / category / district) with the
SAME functions political_rss.py uses, but does NOT touch MongoDB and makes no
LLM calls. Relevance uses the default keyword list (political_config), not the
rsskeywords collection. Shows how many articles pass each stage.
Usage:  python dryrun_test.py            (skips Google News feeds)
        python dryrun_test.py --gnews    (includes Google News feeds)
"""
import sys
import time
from collections import Counter

import feedparser
import requests

import political_rss as pr
from political_config import RSS_FEEDS, POLITICAL_RELEVANCE_KEYWORDS

# Pre-fill the per-run keyword cache so get_relevance_score never queries MongoDB.
pr._keyword_cache = list(POLITICAL_RELEVANCE_KEYWORDS)

include_gnews = '--gnews' in sys.argv

total_entries     = 0
total_relevant    = 0
total_pakistan    = 0
total_with_img    = 0   # had image in RSS
total_placeholder = 0   # needed placeholder
total_passed      = 0
languages  = Counter()
categories = Counter()
districts  = Counter()

print(f"{'Feed':<45} {'Entries':>7} {'Relevant':>8} {'PakPb':>5} {'WithImg':>7} {'Passed':>6}")
print("-" * 84)

for feed in RSS_FEEDS:
    url  = feed['url']
    name = feed['source_name']

    if 'news.google.com' in url and not include_gnews:
        print(f"{'[Google News] ' + name:<45.45} {'SKIP':>7}")
        continue

    try:
        resp = requests.get(url, headers=pr.HEADERS, timeout=15)
        p = feedparser.parse(resp.content)
    except Exception as e:
        print(f"{name:<45.45} {'ERROR':>7}: {e}")
        continue

    entries   = p.entries
    relevant  = 0
    pakistan  = 0
    with_img  = 0
    passed    = 0
    placeheld = 0

    for entry in entries:
        title   = (getattr(entry, 'title', '') or '').strip()
        summary = pr.extract_summary(entry)[:400]
        full_text = f"{title} {summary}"

        score, matched = pr.get_relevance_score(full_text)
        if score < 1:
            continue
        relevant += 1

        location = pr.detect_district(full_text)
        if pr.is_pakistan_punjab_story(full_text, matched, location):
            pakistan += 1
            continue

        img = pr.extract_image(entry)
        if img:
            with_img += 1
        else:
            placeheld += 1  # placeholder (DEFAULT_IMAGE_URL) — not skipped

        languages[pr.detect_language(full_text)] += 1
        categories[pr.detect_category(full_text)] += 1
        districts[location.get('district') or '(none)'] += 1
        passed += 1

    total_entries     += len(entries)
    total_relevant    += relevant
    total_pakistan    += pakistan
    total_with_img    += with_img
    total_placeholder += placeheld
    total_passed      += passed

    print(f"{name:<45.45} {len(entries):>7} {relevant:>8} {pakistan:>5} {with_img:>7} {passed:>6}")
    time.sleep(0.3)

print("=" * 84)
print(f"{'TOTAL':<45} {total_entries:>7} {total_relevant:>8} {total_pakistan:>5} {total_with_img:>7} {total_passed:>6}")
print()
print(f"  Articles with real image  : {total_with_img}")
print(f"  Articles using placeholder: {total_placeholder}")
print(f"  Dropped as Pakistani Punjab: {total_pakistan}")
print(f"  Total that WOULD be inserted (if new): {total_passed}")
print(f"  Languages : {dict(languages)}")
print(f"  Categories: {dict(categories)}")
print(f"  Districts : {dict(districts.most_common(15))}")
