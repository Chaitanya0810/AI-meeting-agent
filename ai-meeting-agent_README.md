# AI Meeting Intelligence Agent

This repository is a set of n8n workflow exports and data-table fixtures for a single authenticated team. It preserves the existing n8n + Groq + Hindsight + Data Table architecture; it does not contain or replace the n8n Form Interface application.

## Local contents

| File | Purpose |
|---|---|
| `ai-meeting-agent_workflows_01-webhook-api.json` | Authenticated API router |
| `ai-meeting-agent_workflows_02-ingest-meeting.json` | Meeting recall, extraction, Hindsight retain and commitment upsert |
| `ai-meeting-agent_workflows_03-preparation-briefing.json` | History-backed preparation brief |
| `ai-meeting-agent_workflows_04-question-answering.json` | History-backed Q&A with validated source tags |
| `ai-meeting-agent_workflows_05-commitment-tracking.json` | Commitment listing, filtering, overdue evaluation and status updates |
| `ai-meeting-agent_data-table_commitments.schema.json` | Table fields, including completion metadata |
| `ai-meeting-agent_data-table_commitments.rows.json` / `.csv` | Two existing sample rows; do not reimport into a table that already contains them |
| `workflow-code/` | Source files synchronized into the relevant n8n Code nodes |
| `scripts/sync-workflow-code.mjs` | Regenerates workflow exports from the source Code node files and updates the sample fixtures |
| `test/workflow.test.mjs` | Dependency-free mocked contract tests |
| `docs/OPEN_SOURCE_AND_DEPLOYMENT.md` | Open-source evaluation, access limits and launch checklist |

The five local workflow IDs match those supplied in the completion prompt:

- Webhook API: `fPTzNoFmRtMbZEPf`
- Ingest: `pwPOeYatHX71JAOh`
- Briefing: `apKufbJFoO3fHAva`
- Question answering: `NW0j3TGFqiCB7VWo`
- Commitment tracking: `8mAULJ5uzfoWD8Vr`

The Form Interface ID `qCYpHg1qE1VqKzVo` was supplied by the user, but its export is not present here. The actual saved cloud workflows were not accessible in this session.

## Run local checks

```sh
node scripts/sync-workflow-code.mjs
node --test test/workflow.test.mjs
```

Tests use mocked n8n inputs. They do not call live Groq, Hindsight, n8n, Docling, or WhisperX.

## Security model

- The Webhook API export uses n8n's Basic Auth mode. Select a dedicated Basic Auth credential in n8n before activation; the export contains no secret.
- The validator ignores caller-supplied `user_id` and `bank_id` and pins requests to `chaitanya-test` and the existing `meeting-agent-test` bank.
- This intentionally defines one team boundary. Anyone with the shared API credential belongs to that team and shares its meeting memory. It is not per-person multi-tenant authentication.
- Commitment reads and updates are scoped by both the fixed team ID and commitment key. Protected Hindsight banks are never selected or modified.
- The Form Interface workflow is missing from this checkout, so its unauthenticated Form Trigger cannot be fixed or verified here.

## Data Table change

The `commitments` schema adds `completion_date` and `completion_notes` so that a completed action records when it was completed and the supporting note. Add those two string columns to the existing live table without deleting rows. The updated upsert and status-update nodes map these columns. Do not recreate the table or reimport the sample rows.

## Live setup still required

1. Export the current Form Interface workflow and review its authentication and TXT/PDF file handling.
2. Apply the workflow changes to the existing IDs, preserving the selected Groq and Hindsight credentials and sub-workflow links.
3. Select the n8n Basic Auth credential on the Webhook API and require authentication on the Form Trigger before exposing it.
4. Add the two completion columns to the existing table, then run real n8n, Groq and Hindsight integration tests.
5. Keep workflows unpublished until authentication, the Form Interface and live integration checks are complete.

Docling and WhisperX were evaluated but not installed: there is no existing document/audio worker host or local service in this repo. See [the deployment evaluation](docs/OPEN_SOURCE_AND_DEPLOYMENT.md).
