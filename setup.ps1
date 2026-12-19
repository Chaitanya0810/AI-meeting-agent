$ErrorActionPreference = 'Stop'

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  throw 'Python 3.11 or newer is required.'
}
if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {
  throw 'Install Ollama from https://ollama.com/download/windows and run: ollama pull qwen2.5:1.5b'
}
$version = python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
if ([version]$version -lt [version]'3.11') { throw "Python 3.11+ required; found $version" }
if (-not (Test-Path -LiteralPath '.venv\Scripts\python.exe')) { python -m venv .venv }
& '.venv\Scripts\python.exe' -m pip install --upgrade pip
& '.venv\Scripts\python.exe' -m pip install -r requirements.txt
if (-not (ollama list 2>$null | Select-String -SimpleMatch 'qwen2.5:1.5b')) {
  ollama pull qwen2.5:1.5b
}
Write-Host 'Setup complete. Start the app with .\start.ps1'
