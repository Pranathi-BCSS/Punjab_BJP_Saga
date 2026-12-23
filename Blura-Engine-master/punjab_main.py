"""
Punjab News Engine — legacy entry point, kept so existing run commands work.
Delegates to political_main.py (same flags):
Usage:  python punjab_main.py
        python punjab_main.py --once   (single run, no scheduler)
"""

from political_main import main, run  # noqa: F401  (run kept for importers)


if __name__ == '__main__':
    main()
