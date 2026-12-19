# AI Meeting Agent (n8n + Hindsight + Groq)

Migration backup of the AI Meeting Preparation Agent. Hindsight Cloud is the persistent memory, Groq is the LLM, and an n8n data table tracks commitments. No secrets are included in this repository.

Exported from n8n project "Chaitanya" on 2026-12-19. These are the latest saved drafts. None of the workflows was published when exported. None was changed during export.

## Contents

| Path | What |
|---|---|
| `workflows/01-webhook-api.json` | Webhook entry and router |
| `workflows/02-ingest-meeting.json` | Meeting ingestion and post-meeting processing |
| `workflows/03-preparation-briefing.json` | Pre-meeting briefing |
| `workflows/04-question-answering.json` | Natural-language Q&A |
| `workflows/05-commitment-tracking.json` | Commitment listing and overdue evaluation |
| `workflows-sdk-source/*.workflow.ts` | Same workflows as n8n Workflow SDK code (reference only) |
| `data-table/commitments.schema.json` | Table schema |
| `data-table/commitments.rows.json`, `.csv` | The 2 existing test rows |

## Workflows

1. **Webhook API** (`ytJXKMlWxlEWP5HO`): POST webhook at path `meeting-agent`. "Validate Request" normalises the body, rejects the protected banks `dh-customer-test-user` and `dh-customer-demo-1`, and picks a route. A Switch calls one of the four sub-workflows with Execute Workflow nodes, then "Respond" returns the JSON. Invalid requests get `success:false` with an `error`.
2. **Ingest Meeting** (`4X6MAyIbc2r9k6MK`): recalls prior memory and existing commitments, asks Groq to extract topics, decisions, commitments and unresolved issues, retains the meeting in Hindsight, upserts commitments into the data table, and returns a report. Overdue status is not written at ingest. It is computed when read.
3. **Preparation Briefing** (`Yu8ZpACvTBbgQDRz`): recalls memory about the participants, reads commitments, and one Groq call writes a structured briefing.
4. **Question Answering** (`ck8bB0ZpLOiZJsQA`): recalls memory for the question, reads commitments, and Groq answers only from that context.
5. **Commitment Tracking** (`C808LJyuPzSziZ1I`): reads the table and computes Overdue at read time (due_date earlier than `today` with status New, Pending, In progress or Unconfirmed). It makes no LLM or Hindsight call.

Connections: `Webhook API -> {Ingest, Preparation, Q&A, Commitment Tracking}`. The sub-workflows use an Execute Workflow Trigger (passthrough). They must exist, and be reachable, in the same n8n instance as the webhook workflow.

Sub-workflows need a status that lets the Execute Workflow node call them. In the test run that was exported, the Webhook API failed with "Workflow is not active and cannot be executed" while the sub-workflows were unpublished. Be ready to publish the 4 sub-workflows after import (your decision, not done here). If a sub-workflow call fails with that message, this is the cause.

## Required credentials (names only, create new ones in the target account)

| Credential type | Name used | Used by |
|---|---|---|
| `groqApi` | "Groq account" | Groq Model node in Ingest, Preparation, Q&A |
| `httpTemplatedCustomAuth` | "Hindsight API (Chaitanya)" | "Recall Memories" (Ingest, Preparation, Q&A) and "Retain Memories" (Ingest) |

The Hindsight credential is a custom-auth credential that sends your Hindsight API key as `Authorization: Bearer <key>` (Hindsight keys start with `hsk`). Create it in the new account and select it on those HTTP Request nodes. Never commit keys. Credential IDs inside the JSON (`2tALmc5YdaZIEY56`, `pXkXytqdzWgHVsXi`) are references to the old account and must be re-selected.

LLM: Groq model `openai/gpt-oss-120b`. Availability and limits depend on your Groq account.

## Environment variables

None are required by the workflows. The Hindsight URL `https://api.hindsight.vectorize.io` is hard-coded in the four "Recall Memories"/"Retain Memories" nodes. Edit it there if you use a different host.

## Hindsight bank

- Default bank: `meeting-agent-test` (used when the request has no `bank_id`, set in "Validate Request" in the Webhook API).
- Banks live in your Hindsight Cloud account, not in n8n. The bank is not in this repository. Memories are not exported.
- To reconnect with the same Hindsight account: create the credential above and keep `meeting-agent-test`. The memory (one retained document, `chaitanya-test|2026-12-10|project-atlas-kickoff`) is still there.
- To use a new Hindsight account or bank: create the bank first with `PUT /v1/default/banks/{bank_id}` (Recall does not create banks and returns 404 "Bank not found"), then pass `bank_id` in requests or change the default in "Validate Request".
- Never use banks `dh-customer-test-user` or `dh-customer-demo-1`. The webhook rejects them.
- Endpoints used: retain `POST /v1/default/banks/{bank_id}/memories`, recall `POST /v1/default/banks/{bank_id}/memories/recall`.

## Commitments data table

Name: `commitments` (workflows look it up by name, so keep the name). Columns, all string: `user_id`, `commitment_key`, `description`, `owner`, `recipient`, `source_meeting`, `created_date`, `due_date`, `status`, `evidence`, `last_updated`. See `data-table/`. Statuses used: New, Pending, In progress, Unconfirmed, Completed, Cancelled, and computed Overdue. Dates are `YYYY-MM-DD`.

Create the table in the target project with those columns, then optionally import the 2 rows from `commitments.rows.csv`. They are test data for `user_id = chaitanya-test`.

## Webhook

`POST https://<your-n8n-host>/webhook/meeting-agent` (test URL: `/webhook-test/meeting-agent`). Content-Type `application/json`. No authentication is configured on the webhook. Add auth before exposing it publicly.

Common fields: `request_type` (required), `user_id` (default `default-user`), `bank_id` (default `meeting-agent-test`).

| request_type | Extra fields |
|---|---|
| `ingest_meeting` | `text` (required), `meeting_title`, `meeting_date` (YYYY-MM-DD), `participants` (array) |
| `prepare_meeting` | `participants` (array) or `meeting_title` (one required), `meeting_date` |
| `ask_question` | `question` (required) |
| `list_commitments` | `person`, `status_filter` (`open` or a status name) |

Example:
```json
{"request_type":"ask_question","user_id":"chaitanya-test","bank_id":"meeting-agent-test","question":"What did Rahul promise Priya?"}
```

Responses are HTTP 200 JSON with `success`, `request_type`, `response` (text) plus:
- ingest: a report (topics, decisions, commitments, unresolved issues)
- prepare: `briefing` {summary, previous_context, open_commitments, overdue_commitments, unresolved_issues, topics_to_raise, risks_or_contradictions, suggested_questions}, `commitments`, `memories_used`, `warnings`
- ask: `answerable`, `sources`, `commitments`, `memories_used`, `warnings`
- list: `commitments` (commitment_id, description, owner, recipient, source_meeting, created_date, due_date, status, supporting_evidence, last_updated)
- error: `{"success":false,"request_type":...,"response":"<message>","error":"<message>"}`

Exact field names for ingest's report are in node "Build Report" in `02-ingest-meeting.json`.

## Restore steps

1. Create credentials (Groq, Hindsight) and the `commitments` data table.
2. Import the four sub-workflows (02 to 05) first, then 01. Import with Workflows > Import from file.
3. In 01, open each of "Ingest Meeting", "Prepare Briefing", "Answer Question", "List Commitments" and select the newly imported workflow. The old IDs will not exist.
4. Select the credentials on every Groq and Hindsight node.
5. Check the `commitments` table is selected (by name) in the "Get Commitments" and "Upsert Commitment" nodes.
6. Test, then publish when you decide to.

## IDs and references to update after migration

| Item | Old value |
|---|---|
| Ingest workflow ID, used in Webhook API node "Ingest Meeting" | `4X6MAyIbc2r9k6MK` |
| Preparation workflow ID, node "Prepare Briefing" | `Yu8ZpACvTBbgQDRz` |
| Q&A workflow ID, node "Answer Question" | `ck8bB0ZpLOiZJsQA` |
| Commitment workflow ID, node "List Commitments" | `C808LJyuPzSziZ1I` |
| Webhook workflow ID | `ytJXKMlWxlEWP5HO` |
| Groq credential ID | `pXkXytqdzWgHVsXi` |
| Hindsight credential ID | `2tALmc5YdaZIEY56` |
| Data table ID (old project) | `rIgG2cPfksyZaIMC` |
| Webhook URL host | `https://sl5g.app.n8n.cloud/webhook/meeting-agent` |

## Known status at export

Verified by live runs: Ingest (execution 8), Commitment Tracking (execution 9). Not run live: Preparation Briefing, Question Answering, and the Webhook end to end. The read-time Overdue change in Preparation and Q&A is unverified.
