"""Diagnostic: test all configured RSS feeds + image extraction.
Reads the feed list from political_config.RSS_FEEDS. No database access."""
import feedparser
import time
import re
import sys

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, 'reconfigure'):
        _stream.reconfigure(encoding='utf-8', errors='replace')

HEADERS = {
    'User-Agent': (
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
        'AppleWebKit/537.36 (KHTML, like Gecko) '
        'Chrome/120.0.0.0 Safari/537.36'
    )
}

from political_config import RSS_FEEDS


def extract_image(entry):
    def _valid(url):
        return bool(url and isinstance(url, str) and url.startswith('http')
                    and not url.endswith('.gif'))

    for thumb in getattr(entry, 'media_thumbnail', []):
        if _valid(thumb.get('url', '')):
            return thumb['url']

    for mc in getattr(entry, 'media_content', []):
        url = mc.get('url', '')
        medium = mc.get('medium', '')
        mtype = mc.get('type', '')
        if _valid(url) and ('image' in medium or 'image' in mtype or medium == ''):
            return url

    for enc in getattr(entry, 'enclosures', []):
        if enc.get('type', '').startswith('image/') and _valid(enc.get('href', '')):
            return enc['href']

    for link in getattr(entry, 'links', []):
        lt = link.get('type', '')
        if lt.startswith('image/') and _valid(link.get('href', '')):
            return link['href']

    for html_src in [
        (entry.content[0].get('value', '') if getattr(entry, 'content', None) else ''),
        getattr(entry, 'summary_detail', {}).get('value', ''),
        getattr(entry, 'summary', '') or '',
    ]:
        if not html_src:
            continue
        m = re.search(r'<img[^>]+src=["\']?([^"\'>\s]+)["\']?', html_src, re.IGNORECASE)
        if m and _valid(m.group(1)):
            return m.group(1)

    return None


print(f'Total feeds configured: {len(RSS_FEEDS)}')
print()

for feed in RSS_FEEDS:
    url = feed['url']
    name = feed['source_name']

    if 'news.google.com' in url:
        print(f'[SKIP] {name} (Google News — needs redirect)')
        continue

    try:
        p = feedparser.parse(url, request_headers=HEADERS)
        n = len(p.entries)
        status = getattr(p, 'status', 'N/A')
        if n == 0:
            print(f'DEAD  [{n:3d}] status={status} | {name}')
        else:
            imgs = sum(1 for e in p.entries[:5] if extract_image(e))
            print(f'OK    [{n:3d}] entries | {imgs}/5 have image in RSS | {name}')
    except Exception as e:
        print(f'ERR   {name}: {e}')

    time.sleep(0.4)
