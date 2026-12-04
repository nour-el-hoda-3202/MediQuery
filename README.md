# 🩺 MediQuery – Intelligent Medical Information Assistant

MediQuery is a **Retrieval-Augmented Generation (RAG)** chatbot that answers health questions using only
the **MedQuAD** dataset (16,407 question–answer pairs from U.S. National Institutes of Health websites).
Instead of letting an LLM answer from memory, MediQuery first retrieves the most relevant passages,
then asks **Google Gemini** to write an answer grounded in them, with numbered citations.

It ships as a **web app** (React) and a **mobile app** (Expo / React Native, Android & iOS).

## ✨ Features

- **Bilingual (English / French)**: ask in French, get answers from English sources in French
- **Cited sources**: every answer links to the MedQuAD entries it is based on, with a relevance score
- **Streaming responses**: answers appear word by word
- **Conversation memory**: follow-up questions understand context; history is stored on the device
- **Category filter**: symptoms, treatment, causes, inheritance, exams, prevention…
- **Automatic model fallback**: switches to a backup Gemini model if the main one is overloaded
- **Safety first**: no diagnosis, explicit medical disclaimer, emergency reminder

## 🏗️ Architecture

```
             ┌───────────────┐       ┌───────────────────┐
 Web (React) │               │ HTTP  │  FastAPI backend  │──► Google Gemini (Flash)
 Mobile      │   Chat UI     │──────►│  /api/chat/stream │
 (Expo)      │  + history    │◄──────│  (NDJSON stream)  │──► ChromaDB (vector index)
             └───────────────┘       └───────────────────┘        ▲
                                                                  │ multilingual-e5-small embeddings
                                                       medquad.csv (Q&A split into chunks)
```

| Layer          | Technology                                              |
|----------------|---------------------------------------------------------|
| LLM            | Google Gemini Flash (`gemini-3.6-flash`, configurable, with fallbacks) |
| Embeddings     | `intfloat/multilingual-e5-small` (local, 384-dim, EN/FR) |
| Vector store   | ChromaDB (persistent, cosine similarity)                |
| Backend        | Python · FastAPI · Uvicorn · NDJSON streaming           |
| Web app        | React 19 · Vite · TypeScript                            |
| Mobile app     | Expo · React Native · TypeScript                        |

**Pipeline:** MedQuAD CSV → cleaning & deduplication → sentence-aware chunking (31k chunks) →
E5 embeddings → ChromaDB → top-5 semantic retrieval → grounded prompt → Gemini → streamed answer with citations.

## 🚀 Getting started

### 1. Backend (Python)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
```

1. Copy `backend/.env.example` to `backend/.env` and add your key: `GEMINI_API_KEY=...`
   (free key at https://aistudio.google.com/apikey)
2. Index the dataset (once, ~25–40 min on CPU; resumes automatically if interrupted):
   ```powershell
   python -m app.ingest          # --reset to rebuild from scratch
   ```
3. Start the API:
   ```powershell
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
   Interactive docs: http://localhost:8000/docs

#### API endpoints

| Method | Route               | Description                                        |
|--------|---------------------|----------------------------------------------------|
| GET    | `/api/health`       | Server and index status                            |
| GET    | `/api/categories`   | Question categories (qtype) and entry counts       |
| POST   | `/api/search`       | Semantic search only                               |
| POST   | `/api/chat`         | Full answer `{answer, sources}`                    |
| POST   | `/api/chat/stream`  | NDJSON streaming: `sources` → `token`* → `done`    |

Chat request body: `{"message": "...", "history": [{"role":"user","content":"..."}], "category": "symptoms", "top_k": 5}`

### 2. Web app

```powershell
cd web
npm install
npm run dev        # http://localhost:5173
```
The API URL is set in `web/.env` (`VITE_API_URL`). Production build: `npm run build` → `web/dist/`.

### 3. Mobile app

```powershell
cd mobile
npm install
npx expo start
```
Scan the QR code with the **Expo Go** app (Android/iOS). The phone must be on the same Wi-Fi network as the PC.
The backend address is detected automatically; otherwise set it in the ⚙️ screen (e.g. `http://192.168.1.20:8000`)
or in `mobile/.env` (`EXPO_PUBLIC_API_URL`). Allow port 8000 through the Windows firewall.

Installable build (APK/IPA): `npx eas-cli@latest build -p android --profile preview`.

#### Running the mobile app on a PC (without Expo Go)

- **In the browser** (simplest): `npx expo start --web` in `mobile/` (or `start-mobile-web.bat`),
  then in Chrome press F12 → "Toggle device toolbar" (Ctrl+Shift+M) to display it in a phone frame.
- **Android emulator** (true native rendering): install Android Studio, create a virtual device, then run
  `npx expo run:android` (builds a native development APK, no Expo Go). The API is then reached at `http://10.0.2.2:8000`.

### Quick start (Windows)

Double-click `start-backend.bat`, then `start-web.bat`, `start-mobile.bat` or `start-mobile-web.bat`
at the project root.

## 📁 Project structure

```
backend/
  app/config.py       settings loaded from .env
  app/embeddings.py   E5 embedding model
  app/ingest.py       cleaning, chunking and indexing into ChromaDB
  app/rag.py          RAG engine: retrieval, prompt, Gemini generation
  app/main.py         FastAPI routes
  data/medquad.csv    MedQuAD dataset
web/                  React + Vite web app
mobile/               Expo / React Native mobile app
```

## ⚠️ Disclaimer

MediQuery provides general medical information for educational purposes only.
It is not a substitute for professional medical advice, diagnosis, or treatment.
In an emergency, call your local emergency number.
