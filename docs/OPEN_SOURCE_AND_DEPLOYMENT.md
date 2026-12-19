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

The exported API webhook is configured for n8n Basic Auth, and request-body `user_id` and `bank_id` values are ignored. The supplied IDs bind this deployment to the existing `chaitanya-test` team and `meeting-agent-test` bank, preserving that test data. Commitment reads and updates always match both the fixed team ID and commitment key. Team members using the same API credential share this team's memory.

This is a **single-team boundary**, not multi-tenant per-user identity. Do not issue the shared Basic Auth credential to unrelated users. The Form Interface workflow is absent from this checkout, so its `Form Trigger` remains unverified and may still allow unauthenticated access. Its native authentication must be set before that form is exposed.

## Cloud access and remaining deployment work

There is no n8n integration or live workflow export in this session. The local checkout has five workflow JSON files; it does not have the sixth `Meeting Agent - Form Interface` export. Local workflow IDs were aligned to the five IDs supplied in the project prompt, but no live workflow was read, saved, activated or tested.

Before production use:

1. Export the current Form Interface workflow and add it to this repository. Verify its authentication, file upload limits, and how it invokes the authenticated webhook.
2. In the live Webhook API, select a dedicated n8n Basic Auth credential before activation. Keep the credential secret in n8n; never add it to this repository.
3. Add the `completion_date` and `completion_notes` string columns to the existing `commitments` table. Preserve all current rows.
4. Check that the five updated workflow exports are applied to their existing IDs, child workflow references resolve to those IDs, and required Groq/Hindsight credentials remain selected.
5. Test the live API against the existing Hindsight bank and table. Do not publish/activate until the Form Trigger and webhook authentication are confirmed.

## Automated checks

Run the dependency-free mocked workflow tests with:

```sh
node --test test/workflow.test.mjs
```

The suite checks request identity pinning, validation, idempotent document IDs, extraction and completion validation, source-grounded Q&A formatting, commitment filtering and updates, and export wiring. It does not call Groq, Hindsight, n8n Cloud, Docling or WhisperX.
