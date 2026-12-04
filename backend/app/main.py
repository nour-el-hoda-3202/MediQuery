"""API FastAPI de MediQuery.

Lancement :  uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
Docs :       http://localhost:8000/docs
"""
import json
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from . import config
from .rag import RAGEngine

engine: RAGEngine | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global engine
    engine = RAGEngine()
    if not engine.is_indexed:
        print("⚠️  Index vide : lancez `python -m app.ingest` avant d'utiliser le chatbot.")
    yield


app = FastAPI(
    title="MediQuery API",
    description="Assistant intelligent d'information médicale (RAG sur MedQuAD + Google Gemini)",
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    history: list[Message] = []
    category: str | None = None
    top_k: int = Field(config.DEFAULT_TOP_K, ge=1, le=10)


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    category: str | None = None
    top_k: int = Field(config.DEFAULT_TOP_K, ge=1, le=20)


def _engine() -> RAGEngine:
    if engine is None or not engine.is_indexed:
        raise HTTPException(503, "Index non disponible : exécutez `python -m app.ingest`.")
    return engine


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "indexed_chunks": engine.collection.count() if engine else 0,
        "llm_model": config.GEMINI_MODEL,
        "embedding_model": config.EMBEDDING_MODEL,
        "llm_configured": bool(config.GEMINI_API_KEY),
    }


@app.get("/api/categories")
def categories():
    return _engine().categories


@app.post("/api/search")
def search(req: SearchRequest):
    return _engine().retrieve(req.query, req.top_k, req.category or None)


@app.post("/api/chat")
def chat(req: ChatRequest):
    eng = _engine()
    try:
        history = [m.model_dump() for m in req.history]
        return eng.answer(req.message, history, req.top_k, req.category or None)
    except RuntimeError as exc:
        raise HTTPException(500, str(exc))


@app.post("/api/chat/stream")
def chat_stream(req: ChatRequest):
    """Réponse en streaming au format NDJSON (un objet JSON par ligne)."""
    eng = _engine()
    history = [m.model_dump() for m in req.history]

    def gen():
        for event in eng.stream_answer(req.message, history, req.top_k, req.category or None):
            yield json.dumps(event, ensure_ascii=False) + "\n"

    return StreamingResponse(
        gen(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
