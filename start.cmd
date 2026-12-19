@echo off
setlocal
if not exist .venv\Scripts\python.exe (echo Run setup.cmd first.& exit /b 1)
where ollama >nul 2>nul || (echo Ollama is required.& exit /b 1)
set OLLAMA_BASE_URL=http://127.0.0.1:11434
set PG0_HOME=%CD%\data\pg0-home
set PG0_INSTALLATION_DIR=%CD%\data\pg0-installation
set HINDSIGHT_API_LLM_PROVIDER=ollama
set HINDSIGHT_API_LLM_BASE_URL=http://127.0.0.1:11434/v1
set OLLAMA_MODEL=qwen2.5:1.5b
set HINDSIGHT_API_LLM_MODEL=qwen2.5:1.5b
set HINDSIGHT_API_LLM_MAX_CONCURRENT=1
set HINDSIGHT_API_LLM_TIMEOUT=300
set HINDSIGHT_API_RETAIN_LLM_TIMEOUT=300
set HINDSIGHT_API_ENABLE_OBSERVATIONS=false
set HINDSIGHT_API_EMBEDDINGS_PROVIDER=openai
set HINDSIGHT_API_EMBEDDINGS_OPENAI_API_KEY=local-ollama
set HINDSIGHT_API_EMBEDDINGS_OPENAI_BASE_URL=http://127.0.0.1:11434/v1
set HINDSIGHT_API_EMBEDDINGS_OPENAI_MODEL=nomic-embed-text
set HINDSIGHT_API_ENABLE_RERANKING=false
set HINDSIGHT_API_RERANKER_PROVIDER=rrf
.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000
