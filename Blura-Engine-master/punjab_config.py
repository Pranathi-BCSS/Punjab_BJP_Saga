"""
Punjab-specific configuration — legacy module name, kept so existing imports
work. The configuration now lives in political_config.py (Punjab feeds,
Google News queries, relevance / category / location keywords in English,
Hindi and Punjabi); everything is re-exported from there, including the old
names PUNJAB_RELEVANCE_KEYWORDS, GOOGLE_NEWS_QUERIES, DOMAINS, PUNJAB_LAT and
PUNJAB_LNG.
"""

from political_config import *  # noqa: F401,F403
from political_config import (  # noqa: F401  (explicit legacy names)
    RSS_FEEDS,
    GOOGLE_NEWS_QUERIES,
    DOMAINS,
    PUNJAB_RELEVANCE_KEYWORDS,
    CATEGORY_KEYWORDS,
    LOCATION_KEYWORDS,
    PUNJAB_LAT,
    PUNJAB_LNG,
)
