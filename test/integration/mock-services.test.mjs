import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWorkflow, runSource } from '../helpers/workflow-runtime.mjs';

const request = {
  request_type: 'ingest_meeting', user_id: 'chaitanya-test', bank_id: 'meeting-agent-test',
  today: '2026-12-19', meeting_title: 'Atlas review', meeting_date: '2026-12-10',
  participants: ['Rahul', 'Priya'], text: 'Rahul will send the revised budget by December 15.',
};
const groqExtraction = {
  meeting: { title: 'Atlas review', date: '2026-12-10', participants: [{ name: 'Rahul' }, { name: 'Priya' }] },
  topics: ['Budget'], important_statements: ['The budget is being revised.'],
  decisions: [{ text: 'Use the existing API endpoint.', changes_earlier_decision: false }],
  dependencies: [], risks: [], pending_questions: ['Who owns API testing?'], unresolved_issues: [],
  follow_up_expectations: ['Review the budget'], suggestions: [], contradictions_with_earlier: [],
  memo: 'The team reviewed the budget and confirmed the endpoint.', warnings: [],
  commitments: [{ description: 'Send the revised budget', owner: 'Rahul', owner_certain: true,
    recipient: 'Priya', due_date: '2026-12-15', status: 'New', evidence: 'Rahul will send the revised budget by December 15.' }],
};

test('mocked n8n invocation, Groq extraction, Hindsight retain and idempotent commitment upsert', async () => {
  const ingest = await parseWorkflow('ai-meeting-agent_workflows_02-ingest-meeting.json');
  const retainNode = ingest.nodes.find((node) => node.name === 'Retain Memories');
  assert.ok(retainNode, 'n8n ingest workflow has a Hindsight retain node');
  assert.ok(ingest.nodes.some((node) => node.name === 'Extract Meeting Facts'));

  const normalized = (await runSource('workflow-code/normalize-team-identity.js', {
    input: [{ ...request, user_id: 'forged', bank_id: 'another-tenant' }],
  }))[0].json;
  const table = new Map();
  const memoryStore = new Map();
  const runIngest = async () => {
    const memories = [...memoryStore.values()].filter((memory) => memory.bank_id === normalized.bank_id);
    const processed = (await runSource('workflow-code/process-extraction.js', {
      input: [{ text: JSON.stringify(groqExtraction) }],
      refs: { 'Normalize Request': normalized, 'Get Commitments': [...table.values()] },
    }))[0].json;
    assert.equal(processed.success, true);
    // Mock Hindsight's document_id upsert behavior; no network call is made.
    const item = processed.retain_body.items[0];
    memoryStore.set(`${normalized.bank_id}:${item.document_id}`, { ...item, bank_id: normalized.bank_id });
    // Mock the n8n Data Table upsert key: user_id + commitment_key.
    for (const row of processed.rows) table.set(`${row.user_id}:${row.commitment_key}`, row);
    return { processed, memories };
  };

  const first = await runIngest();
  const replay = await runIngest();
  assert.equal(first.processed.document_id, replay.processed.document_id);
  assert.equal(table.size, 1);
  assert.equal(memoryStore.size, 1);
  assert.equal([...table.values()][0].owner, 'Rahul');
  assert.equal([...memoryStore.values()][0].bank_id, 'meeting-agent-test');
});

test('mocked historical question answering and meeting preparation use scoped recall and commitments', async () => {
  const storedMemory = { mentioned_at: '2026-12-10', document_id: 'atlas-review',
    text: 'Decision: Use the existing API endpoint. Rahul will send the revised budget.' };
  const commitments = [{ user_id: 'chaitanya-test', commitment_key: 'C-budget', description: 'Send revised budget',
    owner: 'Rahul', recipient: 'Priya', source_meeting: 'Atlas review', created_date: '2026-12-10', due_date: '2026-12-15',
    status: 'New', evidence: 'Rahul will send the revised budget.', last_updated: '2026-12-10' }];

  const [answerPrompt] = await runSource('workflow-code/build-answer-prompt.js', {
    input: commitments,
    refs: { 'Normalize Request': { ...request, question: 'Which API endpoint did we choose?' },
      'Recall Memories': { results: [storedMemory] } },
  });
  assert.match(answerPrompt.json.prompt, /existing API endpoint/);
  const [answer] = await runSource('workflow-code/format-answer.js', {
    input: [{ text: JSON.stringify({ answer: 'The team chose the existing API endpoint.', answerable: true, sources: ['M1'] }) }],
    refs: { 'Build Answer Prompt': answerPrompt.json },
  });
  assert.equal(answer.json.answerable, true);
  assert.equal(answer.json.sources[0].source, 'atlas-review');

  const [briefingPrompt] = await runSource('workflow-code/build-briefing-prompt.js', {
    input: commitments,
    refs: { 'Normalize Request': { ...request, request_type: 'prepare_meeting', meeting_title: 'API planning',
      meeting_date: '2026-12-22', participants: ['Rahul'] }, 'Recall Memories': { results: [storedMemory] } },
  });
  assert.match(briefingPrompt.json.prompt, /existing API endpoint/);
  assert.match(briefingPrompt.json.prompt, /Send revised budget/);
  const [briefing] = await runSource('workflow-code/format-briefing.js', {
    input: [{ text: JSON.stringify({ summary: 'Confirm the endpoint and budget status.',
      previous_decisions: ['Keep the existing endpoint.'], suggested_agenda: ['Check budget delivery.'] }) }],
    refs: { 'Normalize Request': { ...request, request_type: 'prepare_meeting', meeting_title: 'API planning',
      meeting_date: '2026-12-22', participants: ['Rahul'] },
      'Build Briefing Prompt': { memory_count: 1, open_commitments_raw: briefingPrompt.json.open_commitments_raw } },
  });
  assert.equal(briefing.json.success, true);
});

test('mocked commitment completion is user-scoped and persists completion columns', async () => {
  const row = { user_id: 'chaitanya-test', commitment_key: 'C-budget', description: 'Send revised budget',
    owner: 'Rahul', recipient: 'Priya', source_meeting: 'Atlas review', created_date: '2026-12-10', due_date: '2026-12-15',
    status: 'In progress', evidence: 'Budget requested.', last_updated: '2026-12-10' };
  const req = { request_type: 'update_commitment', user_id: 'chaitanya-test', today: '2026-12-19',
    commitment_id: 'C-budget', status: 'Completed', completion_notes: 'Revised budget delivered and checked.' };
  const [result] = await runSource('workflow-code/evaluate-commitments.js', {
    input: [row], refs: { 'Normalize Request': req },
  });
  assert.equal(result.json.action, 'update');
  // Mock Data Table update with both filters used by the exported n8n node.
  const updated = { ...row, ...result.json.update };
  assert.equal(updated.user_id, 'chaitanya-test');
  assert.equal(updated.status, 'Completed');
  assert.equal(updated.completion_date, '2026-12-19');
  assert.equal(updated.completion_notes, 'Revised budget delivered and checked.');
});
