import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

const root = resolve(import.meta.dirname, '..');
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

const workflows = new Map();
for (const [workflowName, nodeName, sourceName] of bindings) {
  const workflowPath = resolve(root, workflowName);
  const workflow = workflows.get(workflowName) || JSON.parse(await readFile(workflowPath, 'utf8'));
  const node = workflow.nodes.find((item) => item.name === nodeName);
  if (!node) throw new Error(`Missing ${nodeName} in ${workflowName}`);
  node.parameters.jsCode = await readFile(resolve(root, sourceName), 'utf8');
  workflows.set(workflowName, workflow);
}

const knownWorkflowIds = {
  'ai-meeting-agent_workflows_01-webhook-api.json': 'fPTzNoFmRtMbZEPf',
  'ai-meeting-agent_workflows_02-ingest-meeting.json': 'pwPOeYatHX71JAOh',
  'ai-meeting-agent_workflows_03-preparation-briefing.json': 'apKufbJFoO3fHAva',
  'ai-meeting-agent_workflows_04-question-answering.json': 'NW0j3TGFqiCB7VWo',
  'ai-meeting-agent_workflows_05-commitment-tracking.json': '8mAULJ5uzfoWD8Vr',
};
for (const [workflowName, workflowId] of Object.entries(knownWorkflowIds)) workflows.get(workflowName).id = workflowId;

const webhookName = 'ai-meeting-agent_workflows_01-webhook-api.json';
const webhook = workflows.get(webhookName);
const trigger = webhook.nodes.find((node) => node.type === 'n8n-nodes-base.webhook');
trigger.parameters.authentication = 'basicAuth';
const responseNode = webhook.nodes.find((node) => node.name === 'Respond');
responseNode.parameters.options.responseCode = '={{ $json.http_status || ($json.success === false ? 400 : 200) }}';
const router = webhook.nodes.find((node) => node.name === 'Route Request');
const updateRule = router.parameters.rules.values.find((value) => value.outputKey === 'update_commitment');
if (!updateRule) router.parameters.rules.values.push({
  conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: '={{ $json.route }}', rightValue: 'update_commitment', operator: { type: 'string', operation: 'equals' } }], combinator: 'and' },
  renameOutput: true,
  outputKey: 'update_commitment',
});
let updateCall = webhook.nodes.find((node) => node.name === 'Update Commitment');
if (!updateCall) {
  const listCall = webhook.nodes.find((node) => node.name === 'List Commitments');
  updateCall = structuredClone(listCall);
  updateCall.id = randomUUID();
  updateCall.name = 'Update Commitment';
  updateCall.position = [960, 300];
  webhook.nodes.push(updateCall);
}
const routeConnections = webhook.connections['Route Request'].main;
while (routeConnections.length < 6) routeConnections.push([]);
routeConnections[4] = [{ node: 'Update Commitment', type: 'main', index: 0 }];
routeConnections[5] = [{ node: 'Build Error Response', type: 'main', index: 0 }];
webhook.connections['Update Commitment'] = { main: [[{ node: 'Respond', type: 'main', index: 0 }]] };
const internalErrorCode = "const request = $('Validate Request').first().json; const invalid = request.route === 'invalid'; const message = invalid ? request.error : 'The meeting service could not complete this request. Please retry later.'; return [{ json: { success: false, http_status: invalid ? 400 : 502, request_type: request.request_type || null, response: message, error: message } }];";
webhook.nodes.find((node) => node.name === 'Build Error Response').parameters.jsCode = internalErrorCode;
const workflowReferences = {
  'Ingest Meeting': 'pwPOeYatHX71JAOh',
  'Prepare Briefing': 'apKufbJFoO3fHAva',
  'Answer Question': 'NW0j3TGFqiCB7VWo',
  'List Commitments': '8mAULJ5uzfoWD8Vr',
  'Update Commitment': '8mAULJ5uzfoWD8Vr',
};
for (const [nodeName, workflowId] of Object.entries(workflowReferences)) {
  const node = webhook.nodes.find((item) => item.name === nodeName);
  node.parameters.workflowId.value = workflowId;
  node.onError = 'continueErrorOutput';
  webhook.connections[nodeName] = { main: [
    [{ node: 'Respond', type: 'main', index: 0 }],
    [{ node: 'Build Error Response', type: 'main', index: 0 }],
  ] };
}

const ingestName = 'ai-meeting-agent_workflows_02-ingest-meeting.json';
const ingest = workflows.get(ingestName);
const upsert = ingest.nodes.find((node) => node.name === 'Upsert Commitment');
upsert.parameters.columns.mappingMode = 'defineBelow';
upsert.parameters.columns.value.completion_date = '={{ $json.completion_date }}';
upsert.parameters.columns.value.completion_notes = '={{ $json.completion_notes }}';
if (!ingest.nodes.some((node) => node.name === 'Extraction Valid')) {
  ingest.nodes.push({
    parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 1 }, conditions: [{ leftValue: '={{ $json.success }}', rightValue: true, operator: { type: 'boolean', operation: 'true' } }], combinator: 'and' }, options: {} },
    id: randomUUID(), name: 'Extraction Valid', type: 'n8n-nodes-base.if', typeVersion: 2.2, position: [160, 500],
  });
  ingest.nodes.push({
    parameters: { jsCode: "const result = $input.first().json; const message = result.error || 'Meeting extraction failed. Please retry.'; return [{ json: { success: false, http_status: result.http_status || 422, request_type: 'ingest_meeting', response: message, error: message } }];" },
    id: randomUUID(), name: 'Build Extraction Error', type: 'n8n-nodes-base.code', typeVersion: 2, position: [380, 680],
  });
}
const extractionGate = ingest.nodes.find((node) => node.name === 'Extraction Valid');
extractionGate.parameters.conditions = { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 1 }, conditions: [{ leftValue: '={{ $json.success }}', rightValue: true, operator: { type: 'boolean', operation: 'true' } }], combinator: 'and' };
ingest.connections['Process Extraction'] = { main: [[{ node: 'Extraction Valid', type: 'main', index: 0 }]] };
ingest.connections['Extraction Valid'] = { main: [[{ node: 'Retain Memories', type: 'main', index: 0 }], [{ node: 'Build Extraction Error', type: 'main', index: 0 }]] };
ingest.connections['Build Extraction Error'] = { main: [] };

const commitmentName = 'ai-meeting-agent_workflows_05-commitment-tracking.json';
const commitment = workflows.get(commitmentName);
if (!commitment.nodes.some((node) => node.name === 'If Update Request')) {
  commitment.nodes.push({
    parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 1 }, conditions: [{ leftValue: '={{ $json.action }}', rightValue: 'update', operator: { type: 'string', operation: 'equals' } }], combinator: 'and' }, options: {} },
    id: randomUUID(), name: 'If Update Request', type: 'n8n-nodes-base.if', typeVersion: 2.2, position: [680, 300],
  });
  commitment.nodes.push({
    parameters: {
      resource: 'row', operation: 'update', dataTableId: { __rl: true, mode: 'name', value: 'commitments' }, matchType: 'allConditions',
      filters: { conditions: [
        { keyName: 'commitment_key', condition: 'eq', keyValue: '={{ $json.update.commitment_key }}' },
        { keyName: 'user_id', condition: 'eq', keyValue: '={{ $json.update.user_id }}' },
      ] },
      columns: { mappingMode: 'defineBelow', value: {
        status: '={{ $json.update.status }}', completion_date: '={{ $json.update.completion_date }}',
        completion_notes: '={{ $json.update.completion_notes }}', last_updated: '={{ $json.update.last_updated }}',
      } }, options: {},
    },
    id: randomUUID(), name: 'Update Commitment', type: 'n8n-nodes-base.dataTable', typeVersion: 1.1, position: [900, 220],
  });
  commitment.nodes.push({
    parameters: { jsCode: "const update = $('Evaluate Commitments').first().json.update; const changed = $input.all(); if (!changed.length) return [{ json: { success: false, http_status: 404, response: 'The commitment could not be updated.' } }]; return [{ json: { success: true, request_type: 'update_commitment', response: 'Commitment updated.', commitment: { commitment_id: update.commitment_key, status: update.status, completion_date: update.completion_date || null, completion_notes: update.completion_notes || null, last_updated: update.last_updated } } }];" },
    id: randomUUID(), name: 'Build Update Response', type: 'n8n-nodes-base.code', typeVersion: 2, position: [1120, 220],
  });
}
commitment.id = knownWorkflowIds[commitmentName];
commitment.connections['Evaluate Commitments'] = { main: [[{ node: 'If Update Request', type: 'main', index: 0 }]] };
commitment.connections['If Update Request'] = { main: [[{ node: 'Update Commitment', type: 'main', index: 0 }], []] };
commitment.connections['Update Commitment'] = { main: [[{ node: 'Build Update Response', type: 'main', index: 0 }]] };
commitment.connections['Build Update Response'] = { main: [] };

const childWorkflows = [
  'ai-meeting-agent_workflows_02-ingest-meeting.json',
  'ai-meeting-agent_workflows_03-preparation-briefing.json',
  'ai-meeting-agent_workflows_04-question-answering.json',
  commitmentName,
];
const identityCode = await readFile(resolve(root, 'workflow-code/normalize-team-identity.js'), 'utf8');
for (const workflowName of childWorkflows) {
  const workflow = workflows.get(workflowName);
  let normalize = workflow.nodes.find((node) => node.name === 'Normalize Request');
  if (!normalize) {
    const first = workflow.connections.Start.main[0][0];
    const firstNode = workflow.nodes.find((node) => node.name === first.node);
    normalize = {
      parameters: { jsCode: identityCode },
      id: randomUUID(),
      name: 'Normalize Request',
      type: 'n8n-nodes-base.code',
      typeVersion: 2,
      position: [firstNode.position[0] - 180, firstNode.position[1]],
    };
    workflow.nodes.push(normalize);
    workflow.connections.Start = { main: [[{ node: 'Normalize Request', type: 'main', index: 0 }]] };
    workflow.connections['Normalize Request'] = { main: [[{ node: first.node, type: 'main', index: 0 }]] };
  }
  normalize.parameters.jsCode = identityCode;
  for (const node of workflow.nodes) {
    if (typeof node.parameters?.jsCode === 'string') node.parameters.jsCode = node.parameters.jsCode.replaceAll("$('Start')", "$('Normalize Request')");
    if (node.parameters) {
      const replaceStartRefs = (value) => {
        if (typeof value === 'string') return value.replaceAll('$(\"Start\")', '$(\"Normalize Request\")').replaceAll("$('Start')", "$('Normalize Request')");
        if (Array.isArray(value)) return value.map(replaceStartRefs);
        if (value && typeof value === 'object') for (const key of Object.keys(value)) value[key] = replaceStartRefs(value[key]);
        return value;
      };
      node.parameters = replaceStartRefs(node.parameters);
    }
  }
}

for (const [workflowName, workflow] of workflows) {
  await writeFile(resolve(root, workflowName), `${JSON.stringify(workflow, null, 2)}\n`, 'utf8');
}

const rowsPath = resolve(root, 'ai-meeting-agent_data-table_commitments.rows.json');
const rows = JSON.parse(await readFile(rowsPath, 'utf8'));
for (const row of rows) {
  row.completion_date ??= '';
  row.completion_notes ??= '';
}
await writeFile(rowsPath, `${JSON.stringify(rows, null, 2)}\n`, 'utf8');
const columns = ['user_id', 'commitment_key', 'description', 'owner', 'recipient', 'source_meeting', 'created_date', 'due_date', 'status', 'evidence', 'completion_date', 'completion_notes', 'last_updated'];
const csvCell = (value) => {
  const text = String(value ?? '');
  return /[\",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const csv = [columns.join(','), ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(','))].join('\r\n') + '\r\n';
await writeFile(resolve(root, 'ai-meeting-agent_data-table_commitments.rows.csv'), csv, 'utf8');
