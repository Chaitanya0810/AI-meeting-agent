@echo off
setlocal
where python >nul 2>nul || (echo Python 3.11+ is required.& exit /b 1)
where ollama >nul 2>nul || (echo Install Ollama from https://ollama.com/download/windows.& exit /b 1)
python -c "import sys; sys.exit(0 if sys.version_info >= (3,11) else 1)"
if errorlevel 1 (echo Python 3.11 or newer is required.& exit /b 1)
if not exist .venv\Scripts\python.exe python -m venv .venv
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe -m pip install --upgrade pip
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 exit /b 1
ollama list | findstr /I "qwen2.5:1.5b" >nul
if errorlevel 1 ollama pull qwen2.5:1.5b
if errorlevel 1 exit /b 1
echo Setup complete. Run start.cmd to launch Gather.
