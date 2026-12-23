"""
Punjab Political News Engine — main entry point.
Runs the RSS scrape (political_rss.run_all_feeds) every 5 minutes.
Usage:  python political_main.py
        python political_main.py --once   (single run, no scheduler)
(punjab_main.py is a legacy alias for this script.)
"""

import sys
import time
import schedule
from datetime import datetime

from political_rss import run_all_feeds

def run():
    print(f"\n{'='*60}")
    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] Starting Punjab political news scrape...")
    print('='*60)
    run_all_feeds()

def main(argv=None):
    argv = sys.argv if argv is None else argv
    if '--once' in argv:
        run()
    else:
        print("[SCHEDULER] Punjab political engine started. Running every 5 minutes.")
        print("[SCHEDULER] Press Ctrl+C to stop.\n")

        run()  # immediate first run

        schedule.every(5).minutes.do(run)

        while True:
            schedule.run_pending()
            time.sleep(60)

if __name__ == '__main__':
    main()
