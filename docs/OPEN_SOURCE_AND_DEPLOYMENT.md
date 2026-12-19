# Open-source evaluation and deployment status

Checked on 2026-12-19. No new service or model package was installed.

## Existing components

- **Hindsight** remains the only persistent memory engine. Meeting documents keep a deterministic `document_id` based on team, date and title. Hindsight documents that a repeated retain with the same `document_id` replaces the earlier document, which makes edits to the same meeting idempotent instead of adding duplicate memory. The exports already used this field; the revised extraction keeps it stable. See the [Hindsight retain API](https://github.com/hindsightai/hindsight/blob/main/skills/hindsight-docs/references/developer/api/retain.md).
- **Groq** and the existing model setting are unchanged.
- **n8n Data Table** remains the only commitment store. The local schema now includes `completion_date` and `completion_notes`; adding these two columns to the existing live table is a non-destructive prerequisite for the updated workflow. Do not recreate or reimport the table rows.

## Docling

- Current PyPI stable release observed: **2.159.1**, published 2026-12-16; Python 3.10 or newer. The code is MIT licensed. Model weights and optional OCR backends may have their own terms. See [Docling on PyPI](https://pypi.org/project/docling/2.159.1/) and [installation guidance](https://github.com/docling-project/docling/blob/main/docs/getting_started/installation.md).
- It covers PDF and office formats (DOCX, PPTX, XLSX). CPU installation is supported. The standard package includes RapidOCR; scanned PDFs require OCR model/runtime setup, and the official install guide describes a PyTorch CPU wheel index. Initial model downloads and RAM/CPU requirements make this a real document service, not a lightweight n8n Code node.
- **Decision:** do not install or deploy Docling yet. This repository contains no Python service, container, worker host, or approved free CPU deployment. n8n Cloud cannot run this local Python runtime from these exports. Existing TXT/PDF handling in the unexported Form Interface has not been inspected or changed.

## WhisperX

- Current stable PyPI release observed: **3.8.6**, BSD-2-Clause; Python 3.10–3.13. The project supports CPU inference with `--device cpu --compute_type int8`; CUDA 12.8 is an optional GPU path. See [WhisperX on PyPI](https://pypi.org/project/whisperx/) and the [upstream README](https://github.com/m-bain/whisperX).
- It downloads speech and alignment models. CPU works but may be slow for long recordings. Speaker diarization uses the pyannote community model and requires a Hugging Face read token plus accepting that model's terms; the model is CC-BY-4.0. Diarization returns speaker IDs; the application must not guess names from those IDs.
- **Decision:** keep audio transcription as a future authenticated worker integration. No existing free CPU worker or audio upload workflow is present in the local repository, and the hosted n8n instance is not available for inspection. A real deployment needs a CPU benchmark, file-retention policy, and a separately secured worker endpoint. No GPU or paid transcription API is assumed.

## Identity and memory boundary

The exported API webhook is configured for n8n Basic Auth, and request-body `user_id` and `bank_id` values are ignored. Each child workflow also overwrites those fields with the fixed `chaitanya-test` team and `meeting-agent-test` bank. Commitment reads and updates match both the fixed team ID and commitment key. Team members using the same API credential share this team's memory. This avoids user-selected bank access, but it is a single-team boundary, not per-person identity.

The Form Interface workflow is absent from this checkout, so its `Form Trigger` and call path remain unverified. The local API protects its webhook with Basic Auth. A Form workflow that calls child workflows directly does not pass through that webhook's authentication, so the Form Trigger itself must require authentication before exposure. An unauthenticated form could still read/write the fixed team's data even though it cannot choose a different user's or bank's data. Do not treat the user-entered identity field as authentication.

## Safe Data Table migration

The updated schema adds two string columns to the existing `commitments` table:

- `completion_date`
- `completion_notes`

Use n8n's Data Tables UI to open the existing `commitments` table and add these columns as string fields. Adding columns preserves the existing records; leave the table and current rows in place. Existing records can have blank values in the new fields. Before applying the workflows, verify that the existing row count and commitment keys are unchanged and both columns appear. Do not delete/recreate the table, re-import `ai-meeting-agent_data-table_commitments.rows.csv` / `.json`, or run a destructive migration. No live migration was run in this task.

## Credential and authentication configuration

Keep secrets in n8n Credentials; the exports intentionally do not contain credentials.

1. On **Webhook API**, create/select a dedicated **HTTP Basic Auth** credential and assign it to the Webhook node. Use HTTPS and share that credential only with the intended team. Never commit the secret or paste it into chat.
2. On **Form Interface**, set the Form Trigger's Auth to **Basic Auth** and select a separate credential before exposing the form. This gives a shared team gate, not a unique identity for each submitter. If using n8n User Auth instead, verify the installed Form Trigger version and use it only when the authenticated n8n account is reliably mapped to a backend identity. The current backend intentionally pins all activity to one team.
3. If the Form workflow calls the Webhook API, configure its HTTP Request node with the API Basic Auth credential in n8n Credentials. If it calls child workflows internally, retain Form Trigger authentication; internal calls do not use the API webhook's Basic Auth gate.
4. Preserve and select the existing Groq and Hindsight credentials on their current nodes when importing/updating. Do not replace credentials with values in node parameters.

The Form Trigger supports Basic Auth and, in supported versions, n8n User Auth; verify your instance's node version and settings against the [n8n Form Trigger documentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.formtrigger/). The API webhook's Basic Auth setting is documented in the [n8n Webhook documentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/).

## Cloud access and remaining deployment work

There is no n8n integration or live workflow export in this session. The local checkout has five workflow JSON files; it does not have the sixth `Meeting Agent - Form Interface` export. The export was not found in git history, unreachable git objects, local project files, or available workflow backup files. The Form export or authorized n8n Cloud access is required to finish verifying that flow. Local workflow IDs were aligned to the five IDs supplied in the project prompt, but no live workflow was read, saved, activated or tested.

### Exact activation order (instructions only; no activation was performed)

After export review, schema migration, credentials, and staging checks are complete, activate in this order so subworkflows are available first:

1. **02 Ingest Meeting** (`pwPOeYatHX71JAOh`)
2. **03 Preparation Briefing** (`apKufbJFoO3fHAva`)
3. **04 Question Answering** (`NW0j3TGFqiCB7VWo`)
4. **05 Commitment Tracking** (`8mAULJ5uzfoWD8Vr`)
5. **01 Webhook API** (`fPTzNoFmRtMbZEPf`)
6. **06 Form Interface** (`qCYpHg1qE1VqKzVo`) last, after its authentication and route are confirmed.

This is a deployment instruction only. No workflows were published or activated.

## End-to-end verification

Run all local mocked tests with `node --test`. They simulate service boundaries; no Groq, Hindsight, n8n Cloud, or live Data Table request is made. For a staging environment after importing (do not use production endpoints during this check):

1. Submit invalid and valid requests to the authenticated API. Confirm missing/wrong credentials receive 401 and malformed payloads receive 400/422.
2. Call each route: ingest one meeting, list commitments, update a commitment, ask about a historical decision, and prepare an upcoming meeting. Confirm the API returns useful outputs and failures are handled.
3. Ingest the same meeting twice. Confirm one Hindsight document for the deterministic document ID and one matching commitment row, with no duplicate keys.
4. Verify Hindsight retain and recall use `meeting-agent-test`; try forged `user_id` and `bank_id` values and confirm they are ignored. Verify Data Table reads/updates are scoped by `user_id` and commitment key.
5. Complete a commitment with notes; verify both completion columns persist. Confirm an unknown key is not changed.
6. Submit through the authenticated Form. Confirm an unauthenticated browser cannot submit and that the form does not expose API credentials in client-side fields or responses.
7. Only after the above pass, repeat the smoke tests on production with the owner's approval.

## Production launch checklist

- [ ] Recover/review Form Interface export; confirm Form Trigger authentication, file type/size limits, and API vs direct child-workflow routing.
- [ ] Add both string columns to the existing Data Table and verify existing row count/keys remain intact.
- [ ] Update the five workflows in place using the supplied IDs; verify no duplicate nodes and preserve Groq/Hindsight credential selections.
- [ ] Configure separate Form and Webhook Basic Auth credentials in n8n; confirm HTTPS and appropriate secret access.
- [ ] Run `node --test` and complete the staging end-to-end checks above.
- [ ] Verify the fixed team/bank boundary and shared-team access model are acceptable to the data owner.
- [ ] Obtain explicit launch approval before activation/public exposure; activate in the order listed above.

## Automated checks

Run all dependency-free mocked workflow and integration-contract tests with:

```sh
node --test
```

The suite checks request identity pinning, validation, idempotent document IDs, extraction and completion validation, source-grounded Q&A, commitment filtering and updates, workflow invocation contracts, and mocked Groq/Hindsight/Data Table journeys. It does not call Groq, Hindsight, n8n Cloud, Docling or WhisperX.
