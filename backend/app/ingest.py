"""Indexation du dataset MedQuAD dans ChromaDB.

Usage :  python -m app.ingest            (indexe si la collection est vide)
         python -m app.ingest --reset    (supprime et reconstruit l'index)
"""
import argparse
import re
import time

import chromadb
import pandas as pd

from . import config
from .embeddings import embed_passages


def clean(text: str) -> str:
    text = str(text).replace(" ", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\s*\n\s*", "\n", text)
    return text.strip()


def clean_question(q: str) -> str:
    q = clean(q)
    q = re.sub(r"\s*\?(\s*\?)+", " ?", q)  # "?? ?" -> " ?"
    return q.replace(" ?", "?")


def chunk_text(text: str, size: int, overlap: int) -> list[str]:
    """Découpe en morceaux de ~size caractères en respectant les phrases."""
    if len(text) <= size:
        return [text]
    sentences = re.split(r"(?<=[.!?])\s+|\n", text)
    chunks, current = [], ""
    for s in sentences:
        if not s:
            continue
        if current and len(current) + len(s) + 1 > size:
            chunks.append(current.strip())
            current = current[-overlap:] + " " + s if overlap else s
        else:
            current = f"{current} {s}" if current else s
    if current.strip():
        chunks.append(current.strip())
    return chunks


def load_documents() -> pd.DataFrame:
    df = pd.read_csv(config.DATASET_PATH)
    df = df.dropna(subset=["Question", "Answer"])
    df["Question"] = df["Question"].map(clean_question)
    df["Answer"] = df["Answer"].map(clean)
    df["qtype"] = df["qtype"].fillna("information").str.strip().str.lower()
    df = df[df["Answer"].str.len() > 20]
    df = df.drop_duplicates(subset=["Question", "Answer"]).reset_index(drop=True)
    return df


def build_index(reset: bool = False) -> None:
    client = chromadb.PersistentClient(path=str(config.CHROMA_DIR))
    if reset:
        try:
            client.delete_collection(config.COLLECTION_NAME)
            print("Ancienne collection supprimée.")
        except Exception:
            pass
    col = client.get_or_create_collection(config.COLLECTION_NAME, metadata={"hnsw:space": "cosine"})

    df = load_documents()
    print(f"{len(df)} paires Q/R chargées depuis {config.DATASET_PATH}")

    ids, docs, metas = [], [], []
    for i, row in df.iterrows():
        chunks = chunk_text(row["Answer"], config.CHUNK_SIZE, config.CHUNK_OVERLAP)
        for j, chunk in enumerate(chunks):
            ids.append(f"doc{i}_c{j}")
            # La question est incluse dans chaque chunk pour donner le contexte
            docs.append(f"Question: {row['Question']}\nAnswer: {chunk}")
            metas.append({
                "doc_id": int(i),
                "chunk": j,
                "n_chunks": len(chunks),
                "qtype": row["qtype"],
                "question": row["Question"],
            })
    total = len(docs)

    # Reprise : on saute les chunks déjà présents (indexation interrompue)
    existing = set(col.get(include=[])["ids"]) if col.count() else set()
    if existing:
        keep = [k for k, id_ in enumerate(ids) if id_ not in existing]
        ids, docs, metas = [ids[k] for k in keep], [docs[k] for k in keep], [metas[k] for k in keep]
        print(f"Reprise : {len(existing)} chunks déjà indexés, {len(docs)} restants.")
    if not docs:
        print(f"Collection déjà complète ({col.count()} chunks). Utilisez --reset pour reconstruire.")
        return
    print(f"{len(docs)} chunks à encoder avec {config.EMBEDDING_MODEL} …")

    t0 = time.time()
    batch = 512
    for start in range(0, len(docs), batch):
        end = start + batch
        vectors = embed_passages(docs[start:end], batch_size=32)
        col.add(ids=ids[start:end], documents=docs[start:end], metadatas=metas[start:end], embeddings=vectors)
        done = min(end, len(docs))
        elapsed = time.time() - t0
        eta = elapsed / done * (len(docs) - done)
        print(f"  {total - len(docs) + done}/{total} chunks  ({elapsed:.0f}s écoulées, ~{eta:.0f}s restantes)", flush=True)

    print(f"Indexation terminée : {col.count()} chunks en {time.time() - t0:.0f}s -> {config.CHROMA_DIR}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Indexe MedQuAD dans ChromaDB")
    parser.add_argument("--reset", action="store_true", help="Reconstruit l'index depuis zéro")
    build_index(parser.parse_args().reset)
