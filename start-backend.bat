@echo off
cd /d "%~dp0backend"
echo Verification de l index MedQuAD (reprise automatique si incomplet)...
.venv\Scripts\python.exe -m app.ingest
.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
