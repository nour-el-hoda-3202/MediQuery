"""Encodeur d'embeddings (sentence-transformers, modèle E5 multilingue)."""
from functools import lru_cache

from sentence_transformers import SentenceTransformer

from . import config

# Les modèles E5 attendent des préfixes "query: " / "passage: "
_IS_E5 = "e5" in config.EMBEDDING_MODEL.lower()


@lru_cache(maxsize=1)
def get_model() -> SentenceTransformer:
    return SentenceTransformer(config.EMBEDDING_MODEL)


def embed_passages(texts: list[str], batch_size: int = 64, show_progress: bool = False) -> list[list[float]]:
    if _IS_E5:
        texts = [f"passage: {t}" for t in texts]
    vecs = get_model().encode(
        texts, batch_size=batch_size, normalize_embeddings=True, show_progress_bar=show_progress
    )
    return vecs.tolist()


def embed_query(text: str) -> list[float]:
    if _IS_E5:
        text = f"query: {text}"
    return get_model().encode([text], normalize_embeddings=True)[0].tolist()
