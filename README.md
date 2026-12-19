# Meeting Prep Agent

A local-first meeting workspace that saves meetings and transcripts in SQLite, extracts evidence-linked decisions and commitments with Ollama, and uses the real Hindsight memory engine for cross-meeting retain and recall.

## Requirements

- Windows 10/11, Python 3.11+, Node not required.
- Ollama with `qwen2.5:1.5b` available locally (`ollama list`).
- Internet is used for initial Python package and local model downloads (Ollama models and optional Whisper). App data and inference stay on this machine. No hosted services, billing, or paid APIs are used.
- Chrome or Edge for microphone and optional browser-tab audio capture. Audio capture requires user permission; system audio availability depends on the browser and selected tab.

## Run locally

Run `setup.cmd` once, then `start.cmd` for each session. PowerShell launchers are also included for systems that allow local script execution.

Open <http://127.0.0.1:8000>. The first start launches the embedded local Hindsight service on demand. It stores memory in its local embedded database. Ollama must be running; on Windows it normally runs as a background app/service. If needed, start it with `ollama serve` in another terminal.

The first microphone transcription downloads the `tiny` Faster Whisper model (about 75 MB) into the local cache. Audio is processed on-device. You can skip audio transcription and paste or import a transcript.

## Demonstration

1. Add Meeting 1 with participants Alice and Bob and paste their proposal/requirements commitments into the transcript.
2. Select **Process transcript**. Check the extracted evidence, then save. The app writes meeting facts to Hindsight and stores commitments in SQLite.
3. Add Meeting 2 with the follow-up transcript. Process it to record Alice's missed/revised proposal and Bob's completed requirements, where stated in the transcript.
4. Create a preparation briefing with Alice and Bob. The briefing displays Hindsight recall results alongside structured meeting and commitment records; recommendations are labeled separately from evidence.

The application never marks a task complete without transcript evidence or evidence entered when manually changing status.

## Local services and data

- UI and API: FastAPI at `127.0.0.1:8000`.
- Structured meeting records: SQLite at `data/meetings.db`.
- Long-term memory: Hindsight's local API, Ollama embeddings, reciprocal-rank fusion, and embedded PostgreSQL stored in `data/pg0-home` and `data/pg0-installation`.
- Local model: Ollama at `127.0.0.1:11434`.
- Audio transcription: Faster Whisper `tiny` on CPU; transcript import is also supported.

No authentication is included because this is a single-user localhost application. Do not expose the server on a network interface.

## Backchannel reuse and license

The PCM16 AudioWorklet in `static/pcm16-processor.js` is adapted from [Backchannel](https://github.com/talberthoule/backchannel), Copyright (c) 2026 Talbert Houle, under MIT. The MIT license and copyright notice are preserved in `LICENSES/BACKCHANNEL-MIT.txt`. Its application, dashboard, backend, and unrelated agents are not included.

## Band AI Desktop

Band Desktop is a coding-agent collaboration desktop app, not an application runtime dependency. It has not been installed or used by this build process, so this project does not claim Band usage. To satisfy a requirement for human-observed usage, install it from <https://docs.band.ai/band-desktop/install>, sign in with a Band account, connect a coding-agent runtime you already use, and work with that agent in a Band room. Band does not provide model access; keep this app's runtime local.

## Limitations

- Speech recognition is local, but live speaker diarization is not included. Audio is labeled by capture track (microphone or shared tab); imported transcripts can include speaker labels.
- The local Qwen 2.5 1.5B model can make extraction mistakes. Transcript evidence is kept visible for review; edit the transcript and reprocess when needed.
- The referenced HackWithHyderabad problem-statement PDF was not included in the workspace, so exact rubric compliance remains unverified.
- Browser capture and physical audio transcription need an interactive browser/microphone for full verification.
