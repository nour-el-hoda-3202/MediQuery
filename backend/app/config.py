"""Configuration centrale de MediQuery (lue depuis les variables d'environnement / .env)."""
from pathlib import Path
import os

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

# --- LLM (Google Gemini) ---
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.6-flash")
# Modèles essayés si le principal est surchargé (503) ou indisponible (404)
GEMINI_FALLBACK_MODELS = [
    m.strip()
    for m in os.getenv("GEMINI_FALLBACK_MODELS", "gemini-3.5-flash,gemini-3.5-flash-lite").split(",")
    if m.strip()
]
GEMINI_TEMPERATURE = float(os.getenv("GEMINI_TEMPERATURE", "0.3"))

# --- Données & index vectoriel ---
DATASET_PATH = Path(os.getenv("DATASET_PATH", BASE_DIR / "data" / "medquad.csv"))
CHROMA_DIR = Path(os.getenv("CHROMA_DIR", BASE_DIR / "chroma_db"))
COLLECTION_NAME = os.getenv("COLLECTION_NAME", "medquad")

# Modèle d'embeddings multilingue (FR/EN) — fonctionne hors ligne après le 1er téléchargement
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "intfloat/multilingual-e5-small")

# --- Découpage (chunking) ---
CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "1000"))        # caractères
CHUNK_OVERLAP = int(os.getenv("CHUNK_OVERLAP", "150"))   # caractères

# --- Recherche ---
DEFAULT_TOP_K = int(os.getenv("TOP_K", "5"))
MAX_HISTORY_TURNS = int(os.getenv("MAX_HISTORY_TURNS", "6"))
