# 🩺 MediQuery — Assistant intelligent d'information médicale

Chatbot **RAG** (Retrieval-Augmented Generation) basé sur le dataset **MedQuAD** (16 407 Q/R issues des NIH),
disponible en **application web** (React) et **application mobile** (Expo / React Native, Android & iOS).

## Architecture

```
            ┌──────────────┐      ┌──────────────────┐
 Web (React)│              │ HTTP │  FastAPI backend │──► Google Gemini (Flash)
 Mobile     │  Chat UI     │─────►│  /api/chat/stream│
 (Expo)     │  + historique│◄─────│  (NDJSON stream) │──► ChromaDB (index vectoriel)
            └──────────────┘      └──────────────────┘        ▲
                                                              │ embeddings multilingual-e5-small
                                                     medquad.csv (Q/R découpées en chunks)
```

| Élément      | Choix                                                      |
|--------------|------------------------------------------------------------|
| LLM          | Google Gemini Flash (`gemini-flash-latest`, configurable)  |
| Embeddings   | `intfloat/multilingual-e5-small` (local, FR/EN)            |
| Vector DB    | ChromaDB persistant (distance cosinus)                     |
| Backend      | FastAPI + Uvicorn                                          |
| Web          | React 19 + Vite + TypeScript                               |
| Mobile       | Expo (React Native) + TypeScript                           |

**Fonctionnalités** : réponses bilingues FR/EN · sources citées `[n]` avec score de pertinence ·
historique de conversations (stocké sur l'appareil) et prise en compte du contexte · réponse en streaming ·
filtre par catégorie (symptômes, traitement, causes…) · bouton stop · avertissement médical.

## 1. Backend (Python)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
```

1. Ouvrez `backend/.env` et collez votre clé : `GEMINI_API_KEY=...` (https://aistudio.google.com/apikey)
2. Indexez le dataset (une seule fois, ~10-20 min sur CPU) :
   ```powershell
   python -m app.ingest          # --reset pour reconstruire
   ```
3. Lancez l'API :
   ```powershell
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
   Documentation interactive : http://localhost:8000/docs

### Endpoints

| Méthode | Route               | Description                                   |
|---------|---------------------|-----------------------------------------------|
| GET     | `/api/health`       | État du serveur et de l'index                 |
| GET     | `/api/categories`   | Catégories (qtype) et nombre de fiches        |
| POST    | `/api/search`       | Recherche sémantique seule                    |
| POST    | `/api/chat`         | Réponse complète `{answer, sources}`          |
| POST    | `/api/chat/stream`  | Streaming NDJSON : `sources` → `token`* → `done` |

Corps de requête du chat : `{"message": "...", "history": [{"role":"user","content":"..."}], "category": "symptoms", "top_k": 5}`

## 2. Application web

```powershell
cd web
npm install
npm run dev        # http://localhost:5173
```
L'URL de l'API se règle dans `web/.env` (`VITE_API_URL`). Build de production : `npm run build` → `web/dist/`.

## 3. Application mobile

```powershell
cd mobile
npm install
npx expo start
```
Scannez le QR code avec l'app **Expo Go** (Android/iOS). Le téléphone doit être sur le même Wi-Fi que le PC.
L'adresse du backend est détectée automatiquement ; sinon réglez-la dans ⚙️ (ex. `http://192.168.1.20:8000`)
ou dans `mobile/.env` (`EXPO_PUBLIC_API_URL`). Pensez à autoriser le port 8000 dans le pare-feu Windows.

Build installable (APK/IPA) : `npx eas-cli@latest build -p android --profile preview`.

### Afficher l'app mobile sur le PC, sans Expo Go

- **Dans le navigateur** (le plus simple) : `npx expo start --web` dans `mobile/` (ou `start-mobile-web.bat`),
  puis F12 → « Toggle device toolbar » (Ctrl+Shift+M) dans Chrome pour l'afficher au format téléphone.
- **Émulateur Android** (rendu natif réel) : installer Android Studio, créer un appareil virtuel, puis
  `npx expo run:android` (compile un vrai APK de développement, sans Expo Go). L'API est alors `http://10.0.2.2:8000`.

## Lancement rapide (Windows)

`start-backend.bat`, `start-web.bat`, `start-mobile.bat` et `start-mobile-web.bat` à la racine du projet.

## ⚠️ Avertissement

MediQuery fournit des informations médicales générales à but éducatif. Il ne remplace pas une consultation,
un diagnostic ou un traitement par un professionnel de santé.
