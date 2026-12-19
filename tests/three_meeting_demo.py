"""Real local-service acceptance run. Requires Ollama and Hindsight dependencies.

Run with: .venv\\Scripts\\python.exe tests\\three_meeting_demo.py
No mocked memory/model calls are used. SQLite is temporary; the temporary Hindsight
bank is deleted after the run when possible.
"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app


def require(response, label: str):
    if response.status_code >= 400:
        raise RuntimeError(f"{label}: HTTP {response.status_code}: {response.text}")
    return response.json()


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="gather-check-") as temp:
        app.DB_PATH = Path(temp) / "check.db"
        app.HINDSIGHT_BANK = "meeting-check-" + next(tempfile._get_candidate_names())
        client = TestClient(app.app)
        client.__enter__()
        try:
            m1 = require(client.post("/api/meetings", json={
                "title": "Proposal kickoff", "meeting_date": "2026-12-04",
                "participants": ["Alice", "Bob"], "purpose": "Agree the proposal and technical inputs",
            }), "create meeting 1")
            fetched = require(client.get(f"/api/meetings/{m1['id']}"), "retrieve meeting 1")
            assert fetched["title"] == "Proposal kickoff"
            first = require(client.post(f"/api/meetings/{m1['id']}/process", json={
                "transcript": "Alice: I promise to deliver the project proposal by Friday. Bob: I will provide the technical requirements for the project."
            }), "process and retain meeting 1")
            assert first["hindsight"] == "retained"
            assert len(first["intelligence"]["commitments"]) >= 2, json.dumps(first["intelligence"], indent=2)

            m2 = require(client.post("/api/meetings", json={
                "title": "Proposal follow-up", "meeting_date": "2026-12-11",
                "participants": ["Alice", "Bob"], "purpose": "Review delivery and technical requirements",
            }), "create meeting 2")
            second = require(client.post(f"/api/meetings/{m2['id']}/process", json={
                "transcript": "Alice: I did not deliver the project proposal by Friday. I need to move delivery to next Tuesday. Bob: I have provided the technical requirements."
            }), "process and retain meeting 2")
            assert second["hindsight"] == "retained"
            assert second["intelligence"]["missed_commitments"], json.dumps(second["intelligence"], indent=2)
            assert second["intelligence"]["deadline_changes"], json.dumps(second["intelligence"], indent=2)
            assert second["intelligence"]["completed_commitments"], json.dumps(second["intelligence"], indent=2)

            commitments = require(client.get("/api/commitments"), "list commitments")
            alice = next((c for c in commitments if c["owner"].casefold() == "alice"), None)
            bob = next((c for c in commitments if c["owner"].casefold() == "bob"), None)
            assert alice and alice["status"] == "overdue", json.dumps(commitments, indent=2)
            assert "Tuesday" in alice["due_date"], json.dumps(alice, indent=2)
            assert bob and bob["status"] == "completed", json.dumps(commitments, indent=2)

            m3 = require(client.post("/api/meetings", json={
                "title": "Proposal decision", "meeting_date": "2026-12-15",
                "participants": ["Alice", "Bob"], "purpose": "Confirm proposal delivery and agree next steps",
            }), "create meeting 3")
            briefing = require(client.post("/api/briefings", json={
                "title": m3["title"], "meeting_date": m3["meeting_date"],
                "participants": m3["participants"], "purpose": m3["purpose"],
            }), "Hindsight recall and generate meeting 3 briefing")
            assert briefing["recalled_memories"], json.dumps(briefing, indent=2)
            assert briefing["source_meetings"], "No relevant persisted meeting records were included"
            assert any("Alice" in json.dumps(x) or "proposal" in json.dumps(x).casefold() for x in briefing["recalled_memories"])

            changed = next(c for c in commitments if c["owner"].casefold() == "alice")
            response = client.patch(f"/api/commitments/{changed['id']}", json={"status": "in_progress", "evidence": "Alice confirmed she is drafting the revised proposal."})
            require(response, "evidence-backed commitment status update")
            print(json.dumps({
                "result": "PASS: real local Ollama extraction, Hindsight retain/recall, SQLite history and cross-meeting briefing",
                "meeting_ids": [m1["id"], m2["id"], m3["id"]],
                "alice_commitment": {"status_before_manual_update": changed["status"], "updated_deadline": changed["due_date"]},
                "bob_commitment": {"status": bob["status"], "description": bob["description"]},
                "hindsight_memories_recalled": len(briefing["recalled_memories"]),
            }, indent=2))
        finally:
            try:
                memory = app.hindsight_client()
                memory.banks.delete(bank_id=app.HINDSIGHT_BANK)
            except Exception:
                pass
            client.__exit__(None, None, None)


if __name__ == "__main__":
    main()
