import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWorkflow, read, runSource } from './helpers/workflow-runtime.mjs';

const baseCommitments = [
  { user_id: 'chaitanya-test', commitment_key: 'C-1', description: 'Send budget', owner: 'Rahul', recipient: 'Priya', source_meeting: 'Atlas kickoff', created_date: '2026-12-10', due_date: '2026-12-15', status: 'New', evidence: 'Will send budget.', last_updated: '2026-12-10' },
  { user_id: 'chaitanya-test', commitment_key: 'C-2', description: 'Review API plan', owner: 'Chaitanya', recipient: 'team', source_meeting: 'API review', created_date: '2026-12-10', due_date: '2026-12-22', status: 'In progress', evidence: 'Review next.', last_updated: '2026-12-10' },
  { user_id: 'chaitanya-test', commitment_key: 'C-3', description: 'Publish release notes', owner: 'Priya', recipient: 'team', source_meeting: 'Release review', created_date: '2026-12-10', due_date: '', status: 'Blocked', evidence: 'Waiting on API.', last_updated: '2026-12-10' },
  { user_id: 'chaitanya-test', commitment_key: 'C-4', description: 'Archive old branch', owner: 'Rahul', recipient: 'team', source_meeting: 'Release review', created_date: '2026-12-10', due_date: '2026-12-12', status: 'Completed', evidence: 'Branch archived.', completion_date: '2026-12-12', completion_notes: 'Verified in repository.', last_updated: '2026-12-12' },
];

test('webhook request validation ignores body-supplied identity and bank selectors', async () => {
  const [item] = await runSource('workflow-code/validate-request.js', { input: [{ body: {
    request_type: 'list_commitments', user_id: 'attacker', bank_id: 'dh-customer-demo-1', status_filter: 'open',
  } }] });
  assert.equal(item.json.user_id, 'chaitanya-test');
  assert.equal(item.json.bank_id, 'meeting-agent-test');
  assert.equal(item.json.route, 'list_commitments');
  assert.equal(item.json.error, null);
});

test('webhook validation rejects missing, oversized and malformed inputs', async () => {
  for (const body of [
    { request_type: 'ingest_meeting', text: '   ' },
    { request_type: 'ingest_meeting', text: 'x'.repeat(200_001) },
    { request_type: 'prepare_meeting', meeting_title: 'Planning', meeting_date: '2026-02-30' },
    { request_type: 'list_commitments', status_filter: 'unknown' },
    { request_type: 'update_commitment', commitment_id: 'C-1', status: 'Completed' },
    { request_type: 'update_commitment', commitment_id: '', status: 'Completed', completion_notes: 'Done' },
  ]) {
    const [item] = await runSource('workflow-code/validate-request.js', { input: [{ body }] });
    assert.equal(item.json.route, 'invalid', JSON.stringify(body).slice(0, 60));
    assert.ok(item.json.error);
  }
});

test('webhook validation bounds participant input and checks real calendar dates', async () => {
  const [item] = await runSource('workflow-code/validate-request.js', { input: [{ body: {
    request_type: 'prepare_meeting', meeting_title: 'Roadmap', meeting_date: '2028-02-29',
    participants: [' Rahul ', 3, ...Array.from({ length: 70 }, (_, index) => `Person ${index}`)],
  } }] });
  assert.equal(item.json.route, 'prepare_meeting');
  assert.equal(item.json.participants.length, 50);
  assert.equal(item.json.participants[0], 'Rahul');
});

test('internal subworkflow identity cannot be changed by a direct caller', async () => {
  const caller = { user_id: 'other-user', bank_id: 'dh-customer-test-user', today: '1900-01-01', request_type: 'list_commitments' };
  const [normalized] = await runSource('workflow-code/normalize-team-identity.js', { input: [caller] });
  assert.equal(normalized.json.user_id, 'chaitanya-test');
  assert.equal(normalized.json.bank_id, 'meeting-agent-test');
  assert.notEqual(normalized.json.today, '1900-01-01');
  assert.equal(normalized.json.request_type, 'list_commitments');
});

const extraction = {
  meeting: { title: 'Atlas review', date: '2026-12-10', participants: [{ name: 'Rahul', role: 'Engineer' }, { name: 'Priya', role: null }] },
  topics: ['API rollout'],
  important_statements: ['The API is behind schedule.'],
  decisions: [{ text: 'Use the existing endpoint.', changes_earlier_decision: false, note: null }],
  dependencies: ['Vendor sandbox access'],
  risks: ['Launch may slip'],
  commitments: [{ existing_key: null, description: 'Send the budget', owner: 'Rahul', owner_certain: true, recipient: 'Priya', due_date: '2026-12-15', status: 'New', evidence: 'Rahul will send the revised budget by December 15.' }],
  pending_questions: ['Who owns the API tests?'],
  unresolved_issues: ['Sandbox access is pending'],
  follow_up_expectations: ['Review the budget'],
  suggestions: ['Consider a smaller launch'],
  contradictions_with_earlier: [],
  memo: 'The team reviewed the API rollout and budget.',
  warnings: [],
};

async function runExtraction(overrides = {}, existing = []) {
  const request = {
    request_type: 'ingest_meeting', user_id: 'chaitanya-test', bank_id: 'meeting-agent-test',
    today: '2026-12-19', meeting_title: 'Atlas review', meeting_date: '2026-12-10', participants: ['Rahul', 'Priya'],
    text: 'Meeting notes',
  };
  const modelOutput = JSON.stringify({ ...extraction, ...overrides });
  const [result] = await runSource('workflow-code/process-extraction.js', {
    input: [{ text: modelOutput }],
    refs: { 'Normalize Request': request, 'Get Commitments': existing },
  });
  return result.json;
}

test('meeting extraction creates traceable commitments and idempotent Hindsight document IDs', async () => {
  const first = await runExtraction();
  const again = await runExtraction();
  assert.equal(first.success, true);
  assert.equal(first.rows.length, 1);
  assert.equal(first.rows[0].owner, 'Rahul');
  assert.equal(first.rows[0].source_meeting, 'Atlas review (2026-12-10)');
  assert.equal(first.rows[0].completion_date, '');
  assert.equal(first.rows[0].due_date, '2026-12-15');
  assert.equal(first.document_id, 'chaitanya-test|2026-12-10|atlas-review');
  assert.equal(first.document_id, again.document_id);
  assert.equal(first.rows[0].commitment_key, again.rows[0].commitment_key);
  assert.equal(first.retain_body.items[0].document_id, first.document_id);
  assert.match(first.retain_body.items[0].content, /Dependency: Vendor sandbox access/);
  assert.match(first.retain_body.items[0].content, /Risk: Launch may slip/);
});

test('meeting extraction preserves existing keys and owners and records completion evidence', async () => {
  const existing = [{ ...baseCommitments[0], commitment_key: 'C-existing', description: 'Send the budget' }];
  const updated = await runExtraction({ commitments: [{ ...extraction.commitments[0], existing_key: 'C-existing', owner: 'Someone else', status: 'Completed', evidence: 'Budget sent and approved.' }] }, existing);
  assert.equal(updated.rows[0].commitment_key, 'C-existing');
  assert.equal(updated.rows[0].owner, 'Rahul');
  assert.equal(updated.rows[0].status, 'Completed');
  assert.equal(updated.rows[0].completion_date, '2026-12-10');
  assert.equal(updated.rows[0].completion_notes, 'Budget sent and approved.');
  assert.ok(updated.warnings.some((warning) => /owner change/.test(warning)));
});

test('meeting extraction rejects invalid dates and unsupported completion claims', async () => {
  const result = await runExtraction({
    meeting: { ...extraction.meeting, date: '2026-02-30' },
    commitments: [{ ...extraction.commitments[0], due_date: '2026-13-40', status: 'Completed', evidence: '' }],
  });
  assert.equal(result.report.meeting.date, '2026-12-10');
  assert.equal(result.rows[0].due_date, '');
  assert.equal(result.rows[0].status, 'Pending');
  assert.ok(result.warnings.some((warning) => /without supporting evidence/.test(warning)));
});

test('invalid model JSON returns a handled error before memory or commitment writes', async () => {
  const [result] = await runSource('workflow-code/process-extraction.js', {
    input: [{ text: 'this is not json' }],
    refs: { 'Normalize Request': { today: '2026-12-19' }, 'Get Commitments': [] },
  });
  assert.equal(result.json.success, false);
  assert.match(result.json.error, /invalid/);
  const ingest = await parseWorkflow('ai-meeting-agent_workflows_02-ingest-meeting.json');
  assert.ok(ingest.nodes.some((node) => node.name === 'Extraction Valid'));
  assert.equal(ingest.connections['Extraction Valid'].main[0][0].node, 'Retain Memories');
  assert.equal(ingest.connections['Extraction Valid'].main[1][0].node, 'Build Extraction Error');
});

test('commitment listing computes overdue status and filters owner, due date, and meeting', async () => {
  const [result] = await runSource('workflow-code/evaluate-commitments.js', {
    input: baseCommitments,
    refs: { 'Normalize Request': { today: '2026-12-19', person: 'rahul', status_filter: 'open', from_date: '2026-12-01', to_date: '2026-12-20', meeting: 'atlas' } },
  });
  assert.equal(result.json.request_type, 'list_commitments');
  assert.equal(result.json.commitments.length, 1);
  assert.equal(result.json.commitments[0].status, 'Overdue');
  assert.equal(result.json.commitments[0].completion_date, null);
  assert.match(result.json.response, /1 overdue/);
});

test('commitment update enforces user-scoped lookup and saves completion details', async () => {
  const refs = { 'Normalize Request': { request_type: 'update_commitment', today: '2026-12-19', user_id: 'chaitanya-test', commitment_id: 'C-1', status: 'Completed', completion_notes: 'Budget delivered and approved.' } };
  const [result] = await runSource('workflow-code/evaluate-commitments.js', { input: baseCommitments, refs });
  assert.equal(result.json.action, 'update');
  assert.equal(result.json.update.commitment_key, 'C-1');
  assert.equal(result.json.update.user_id, 'chaitanya-test');
  assert.equal(result.json.update.completion_date, '2026-12-19');
  assert.equal(result.json.update.completion_notes, 'Budget delivered and approved.');

  refs['Normalize Request'].commitment_id = 'somebody-elses-key';
  const [notFound] = await runSource('workflow-code/evaluate-commitments.js', { input: baseCommitments, refs });
  assert.equal(notFound.json.action, 'update_error');
  assert.equal(notFound.json.success, false);
});

test('answer formatting rejects unsupported or absent citations', async () => {
  const refs = { 'Build Answer Prompt': { memory_count: 1, commitments_raw: [], allowed_sources: [{ tag: 'M1', source: 'doc-1', date: '2026-12-10' }] } };
  const [grounded] = await runSource('workflow-code/format-answer.js', { input: [{ text: JSON.stringify({ answer: 'The team chose the current endpoint.', answerable: true, sources: ['M1'] }) }], refs });
  assert.equal(grounded.json.answerable, true);
  assert.equal(grounded.json.sources[0].source, 'doc-1');

  const [fabricated] = await runSource('workflow-code/format-answer.js', { input: [{ text: JSON.stringify({ answer: 'Rahul owns the work.', answerable: true, sources: ['M99'] }) }], refs });
  assert.equal(fabricated.json.answerable, false);
  assert.equal(fabricated.json.sources.length, 0);
  assert.match(fabricated.json.response, /not have enough sourced/);
});

test('briefing uses actual memories and includes overdue commitment context', async () => {
  const request = { today: '2026-12-19', meeting_title: 'API review', meeting_date: '2026-12-22', participants: ['Rahul'] };
  const [built] = await runSource('workflow-code/build-briefing-prompt.js', {
    input: [baseCommitments[0]],
    refs: { 'Normalize Request': request, 'Recall Memories': { results: [{ mentioned_at: '2026-12-10', document_id: 'atlas-doc', text: 'The team selected the current API endpoint.' }] } },
  });
  assert.match(built.json.prompt, /selected the current API endpoint/);
  assert.match(built.json.prompt, /Overdue/);
  assert.equal(built.json.open_commitments_raw[0].status, 'Overdue');

  const [formatted] = await runSource('workflow-code/format-briefing.js', {
    input: [{ text: JSON.stringify({ summary: 'Review the endpoint choice.', previous_decisions: ['Keep the current endpoint.'], suggested_agenda: ['Confirm rollout date.'] }) }],
    refs: { 'Normalize Request': request, 'Build Briefing Prompt': { memory_count: 1, open_commitments_raw: built.json.open_commitments_raw } },
  });
  assert.equal(formatted.json.success, true);
  assert.deepEqual(formatted.json.briefing.previous_decisions, ['Keep the current endpoint.']);
  assert.deepEqual(formatted.json.briefing.suggested_agenda, ['Confirm rollout date.']);
});

test('updated workflow exports keep the specified IDs and require authenticated webhooks', async () => {
  const files = [
    ['ai-meeting-agent_workflows_01-webhook-api.json', 'fPTzNoFmRtMbZEPf'],
    ['ai-meeting-agent_workflows_02-ingest-meeting.json', 'pwPOeYatHX71JAOh'],
    ['ai-meeting-agent_workflows_03-preparation-briefing.json', 'apKufbJFoO3fHAva'],
    ['ai-meeting-agent_workflows_04-question-answering.json', 'NW0j3TGFqiCB7VWo'],
    ['ai-meeting-agent_workflows_05-commitment-tracking.json', '8mAULJ5uzfoWD8Vr'],
  ];
  const workflows = new Map();
  for (const [path, id] of files) {
    const workflow = await parseWorkflow(path);
    workflows.set(path, workflow);
    assert.equal(workflow.id, id);
    assert.equal(workflow.nodes.length, new Set(workflow.nodes.map((node) => node.name)).size);
  }
  const api = workflows.get(files[0][0]);
  assert.equal(api.nodes.find((node) => node.type === 'n8n-nodes-base.webhook').parameters.authentication, 'basicAuth');
  assert.equal(api.nodes.find((node) => node.type === 'n8n-nodes-base.webhook').credentials, undefined);
  assert.equal(api.nodes.find((node) => node.name === 'Respond').parameters.options.responseCode, '={{ $json.http_status || ($json.success === false ? 400 : 200) }}');
  const expectedTargets = ['Ingest Meeting', 'Prepare Briefing', 'Answer Question', 'List Commitments', 'Update Commitment'];
  for (const name of expectedTargets) {
    const node = api.nodes.find((item) => item.name === name);
    assert.ok(node);
    assert.equal(node.onError, 'continueErrorOutput');
    const id = node.parameters.workflowId.value;
    assert.ok(files.some(([, workflowId]) => workflowId === id));
  }
  const update = workflows.get(files[4][0]).nodes.find((node) => node.name === 'Update Commitment');
  const updateFilters = update.parameters.filters.conditions.map((condition) => condition.keyName);
  assert.deepEqual(updateFilters, ['commitment_key', 'user_id']);
  assert.ok(!workflows.get(files[4][0]).nodes.some((node) => /delete/i.test(node.name)));
  for (const [path] of files.slice(1)) {
    const workflow = workflows.get(path);
    const normalize = workflow.nodes.find((node) => node.name === 'Normalize Request');
    assert.ok(normalize, `${path} pins team identity inside the child workflow`);
    assert.equal(workflow.connections.Start.main[0][0].node, 'Normalize Request');
    assert.match(normalize.parameters.jsCode, /user_id: 'chaitanya-test'/);
    assert.match(normalize.parameters.jsCode, /bank_id: 'meeting-agent-test'/);
    const readNode = workflow.nodes.find((node) => node.name === 'Get Commitments');
    assert.ok(readNode.parameters.filters.conditions.some((condition) => condition.keyName === 'user_id'));
    for (const node of workflow.nodes) {
      if (typeof node.parameters?.jsCode === 'string') assert.doesNotMatch(node.parameters.jsCode, /\$\(['"]Start['"]\)/, `${path}/${node.name} uses normalized request`);
    }
  }
  for (const [path] of files) {
    const workflow = workflows.get(path);
    const names = new Set(workflow.nodes.map((node) => node.name));
    for (const connections of Object.values(workflow.connections || {})) {
      for (const output of Object.values(connections)) {
        for (const branch of output) for (const connection of branch) assert.ok(names.has(connection.node), `${path} has dangling connection to ${connection.node}`);
      }
    }
  }
});

test('exported credential and data table contracts include completion fields and stable source links', async () => {
  const schema = await parseWorkflow('ai-meeting-agent_data-table_commitments.schema.json');
  const columns = schema.columns.map((column) => column.name);
  for (const name of ['user_id', 'commitment_key', 'source_meeting', 'completion_date', 'completion_notes']) assert.ok(columns.includes(name));
  const rows = await parseWorkflow('ai-meeting-agent_data-table_commitments.rows.json');
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => 'completion_date' in row && 'completion_notes' in row));
  const ingest = workflowsOrParse(await parseWorkflow('ai-meeting-agent_workflows_02-ingest-meeting.json'));
  const get = ingest.nodes.find((node) => node.name === 'Get Commitments');
  assert.equal(get.parameters.filters.conditions[0].keyName, 'user_id');
  const upsert = ingest.nodes.find((node) => node.name === 'Upsert Commitment');
  assert.ok('completion_date' in upsert.parameters.columns.value);
  assert.ok('completion_notes' in upsert.parameters.columns.value);
  const bindings = [
    ['ai-meeting-agent_workflows_01-webhook-api.json', 'Validate Request', 'workflow-code/validate-request.js'],
    ['ai-meeting-agent_workflows_02-ingest-meeting.json', 'Build Extraction Prompt', 'workflow-code/build-extraction-prompt.js'],
    ['ai-meeting-agent_workflows_02-ingest-meeting.json', 'Process Extraction', 'workflow-code/process-extraction.js'],
    ['ai-meeting-agent_workflows_03-preparation-briefing.json', 'Build Briefing Prompt', 'workflow-code/build-briefing-prompt.js'],
    ['ai-meeting-agent_workflows_03-preparation-briefing.json', 'Format Briefing', 'workflow-code/format-briefing.js'],
    ['ai-meeting-agent_workflows_04-question-answering.json', 'Build Answer Prompt', 'workflow-code/build-answer-prompt.js'],
    ['ai-meeting-agent_workflows_04-question-answering.json', 'Format Answer', 'workflow-code/format-answer.js'],
    ['ai-meeting-agent_workflows_05-commitment-tracking.json', 'Evaluate Commitments', 'workflow-code/evaluate-commitments.js'],
  ];
  for (const [workflowPath, nodeName, sourcePath] of bindings) {
    const workflow = await parseWorkflow(workflowPath);
    const source = await read(sourcePath);
    assert.equal(workflow.nodes.find((node) => node.name === nodeName).parameters.jsCode, source);
  }
});

function workflowsOrParse(workflow) { return workflow; }
