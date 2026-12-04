"""Moteur RAG de MediQuery : recherche ChromaDB + génération Google Gemini."""
from __future__ import annotations

from collections import OrderedDict
from typing import Iterator

import chromadb
from google import genai
from google.genai import types

from . import config
from .embeddings import embed_query, get_model

SYSTEM_PROMPT = """Tu es **MediQuery**, un assistant intelligent d'information médicale.
You are MediQuery, an intelligent medical information assistant.

Règles / Rules:
1. Réponds UNIQUEMENT à partir des documents de contexte fournis (base MedQuAD, sources NIH). \
N'invente jamais d'informations médicales.
2. Réponds TOUJOURS dans la langue de la dernière question de l'utilisateur \
(français si la question est en français, anglais si elle est en anglais), même si le contexte est en anglais.
3. Cite tes sources avec leur numéro entre crochets, par ex. [1] ou [2][3], juste après l'information concernée.
4. Si le contexte ne contient pas la réponse, dis-le clairement et propose de reformuler. \
Tu peux répondre poliment aux salutations sans contexte.
5. Structure ta réponse en Markdown : paragraphes courts, listes à puces si utile, **gras** pour les termes clés.
6. Ne pose jamais de diagnostic et ne prescris aucun traitement personnalisé. Termine les réponses médicales \
par une courte mention rappelant de consulter un professionnel de santé. En cas d'urgence \
(douleur thoracique, difficulté respiratoire, etc.), invite à appeler immédiatement le 15 / 112.
"""


class RAGEngine:
    def __init__(self) -> None:
        client = chromadb.PersistentClient(path=str(config.CHROMA_DIR))
        self.collection = client.get_or_create_collection(
            config.COLLECTION_NAME, metadata={"hnsw:space": "cosine"}
        )
        get_model()  # pré-chargement du modèle d'embeddings
        self._llm: genai.Client | None = None
        self.categories = self._load_categories()

    # ------------------------------------------------------------------ utils
    @property
    def llm(self) -> genai.Client:
        if self._llm is None:
            if not config.GEMINI_API_KEY:
                raise RuntimeError(
                    "GEMINI_API_KEY manquante : ajoutez-la dans backend/.env "
                    "(clé gratuite sur https://aistudio.google.com/apikey)."
                )
            self._llm = genai.Client(api_key=config.GEMINI_API_KEY)
        return self._llm

    def _load_categories(self) -> list[dict]:
        counts: dict[str, int] = {}
        total = self.collection.count()
        offset = 0
        while offset < total:
            res = self.collection.get(include=["metadatas"], limit=5000, offset=offset)
            for m in res["metadatas"]:
                if m.get("chunk") == 0:
                    counts[m["qtype"]] = counts.get(m["qtype"], 0) + 1
            offset += 5000
        return [{"id": k, "count": v} for k, v in sorted(counts.items(), key=lambda kv: -kv[1])]

    @property
    def is_indexed(self) -> bool:
        return self.collection.count() > 0

    # -------------------------------------------------------------- retrieval
    def retrieve(self, query: str, top_k: int = config.DEFAULT_TOP_K, category: str | None = None) -> list[dict]:
        """Retourne les top_k documents (paires Q/R) les plus pertinents, dédupliqués."""
        where = {"qtype": category} if category else None
        res = self.collection.query(
            query_embeddings=[embed_query(query)],
            n_results=min(top_k * 4, 50),
            where=where,
            include=["documents", "metadatas", "distances"],
        )
        grouped: "OrderedDict[int, dict]" = OrderedDict()
        for doc, meta, dist in zip(res["documents"][0], res["metadatas"][0], res["distances"][0]):
            did = meta["doc_id"]
            answer_part = doc.split("\nAnswer: ", 1)[-1]
            if did not in grouped:
                if len(grouped) >= top_k:
                    continue
                grouped[did] = {
                    "doc_id": did,
                    "question": meta["question"],
                    "category": meta["qtype"],
                    "score": round(max(0.0, 1 - dist), 4),
                    "chunks": [(meta["chunk"], answer_part)],
                }
            elif len(grouped[did]["chunks"]) < 3:
                grouped[did]["chunks"].append((meta["chunk"], answer_part))

        sources = []
        for i, g in enumerate(grouped.values(), start=1):
            text = "\n…\n".join(t for _, t in sorted(g.pop("chunks")))
            sources.append({"id": i, **g, "text": text})
        return sources

    # ------------------------------------------------------------- generation
    @staticmethod
    def _retrieval_query(message: str, history: list[dict]) -> str:
        """Pour les questions de suivi, on ajoute la question précédente de l'utilisateur."""
        prev = [h["content"] for h in history if h.get("role") == "user"]
        return f"{prev[-1]}\n{message}" if prev and len(message) < 120 else message

    @staticmethod
    def _build_contents(message: str, history: list[dict], sources: list[dict]) -> list[types.Content]:
        contents: list[types.Content] = []
        for h in history[-config.MAX_HISTORY_TURNS * 2:]:
            role = "model" if h.get("role") == "assistant" else "user"
            if h.get("content"):
                contents.append(types.Content(role=role, parts=[types.Part(text=h["content"])]))

        if sources:
            ctx = "\n\n".join(
                f"[{s['id']}] (catégorie: {s['category']}) Q: {s['question']}\nR: {s['text']}" for s in sources
            )
        else:
            ctx = "(aucun document pertinent trouvé)"
        prompt = (
            f"Documents de contexte (MedQuAD) :\n{ctx}\n\n"
            f"---\nQuestion de l'utilisateur : {message}"
        )
        contents.append(types.Content(role="user", parts=[types.Part(text=prompt)]))
        return contents

    def _gen_config(self) -> types.GenerateContentConfig:
        return types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            temperature=config.GEMINI_TEMPERATURE,
        )

    @staticmethod
    def _models() -> list[str]:
        """Modèle principal puis modèles de secours, sans doublon."""
        return list(dict.fromkeys([config.GEMINI_MODEL, *config.GEMINI_FALLBACK_MODELS]))

    @staticmethod
    def _is_retryable(exc: Exception) -> bool:
        """Erreurs pour lesquelles on essaie le modèle suivant : surcharge, quota, modèle introuvable."""
        code = getattr(exc, "code", None)
        return code in (404, 429, 500, 503) or any(s in str(exc) for s in ("UNAVAILABLE", "NOT_FOUND", "RESOURCE_EXHAUSTED"))

    def answer(self, message: str, history: list[dict], top_k: int, category: str | None) -> dict:
        sources = self.retrieve(self._retrieval_query(message, history), top_k, category)
        contents = self._build_contents(message, history, sources)
        last_exc: Exception | None = None
        for model in self._models():
            try:
                resp = self.llm.models.generate_content(model=model, contents=contents, config=self._gen_config())
                return {"answer": resp.text or "", "sources": sources, "model": model}
            except Exception as exc:
                last_exc = exc
                if not self._is_retryable(exc):
                    break
        raise RuntimeError(f"Gemini indisponible : {last_exc}")

    def stream_answer(self, message: str, history: list[dict], top_k: int, category: str | None) -> Iterator[dict]:
        """Génère des événements : sources -> token* -> done (ou error).

        Si un modèle échoue AVANT d'avoir produit du texte (surcharge, quota, modèle retiré),
        on passe automatiquement au modèle de secours suivant.
        """
        sources = self.retrieve(self._retrieval_query(message, history), top_k, category)
        yield {"type": "sources", "sources": sources}
        contents = self._build_contents(message, history, sources)
        last_exc: Exception | None = None
        for model in self._models():
            started = False
            try:
                stream = self.llm.models.generate_content_stream(
                    model=model, contents=contents, config=self._gen_config()
                )
                for chunk in stream:
                    if chunk.text:
                        started = True
                        yield {"type": "token", "text": chunk.text}
                yield {"type": "done", "model": model}
                return
            except Exception as exc:  # erreur API Gemini (clé, quota, réseau…)
                last_exc = exc
                if started or not self._is_retryable(exc):
                    break
        yield {"type": "error", "message": f"Gemini indisponible : {last_exc}"}
