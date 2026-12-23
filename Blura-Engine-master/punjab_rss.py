"""
Punjab RSS Scraper — legacy module name, kept so existing imports and run
commands work. The scraper now lives in political_rss.py; everything is
re-exported from there.
Usage:  python punjab_rss.py   (one full scrape, same as political_rss.py)
"""

from political_rss import *  # noqa: F401,F403
from political_rss import run_all_feeds


if __name__ == '__main__':
    run_all_feeds()
