import os
from pymongo import MongoClient
from dotenv import load_dotenv

# Environment, first file wins for each variable (load_dotenv never overrides
# a value that is already set, so real environment variables beat them all):
#   1. Blura-Engine-master/.env          — the engine's own settings
#   2. Blura-Engine-master/.env.punjab   — legacy name used by the original Punjab engine
#   3. Blura-Engine-master/.env.political — name used by the reference engine
#   4. backend/.env                      — fallback: the backend's MONGODB_URI, DB_NAME,
#                                          COHERE_API_KEY, OLLAMA_* …
_ENGINE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ENV_FILES = [
    os.path.normpath(os.path.join(_ENGINE_DIR, '.env')),
    os.path.normpath(os.path.join(_ENGINE_DIR, '.env.punjab')),
    os.path.normpath(os.path.join(_ENGINE_DIR, '.env.political')),
    os.path.normpath(os.path.join(_ENGINE_DIR, '..', 'backend', '.env')),
]
ENV_FILES_LOADED = [p for p in ENV_FILES if os.path.isfile(p) and load_dotenv(dotenv_path=p)]

MONGODB_URI = os.getenv('MONGODB_URI', 'mongodb://localhost:27017')
DB_NAME = os.getenv('DB_NAME')

if not DB_NAME:
    # Take the DB name from MONGODB_URI's path; the Punjab deployment's own
    # database name is the default.
    try:
        rest = MONGODB_URI.split('://', 1)[-1]
        path_part = rest.split('/', 1)[1] if '/' in rest else ''
        DB_NAME = path_part.split('?')[0] or 'punjab-government'
    except Exception:
        DB_NAME = 'punjab-government'

_client = None

def get_db():
    global _client
    if _client is None:
        _client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=5000)
    return _client[DB_NAME]

def get_news_collection():
    return get_db()['newsarticles']
