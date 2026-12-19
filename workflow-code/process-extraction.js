const req = $('Normalize Request').first().json;
const warnings = [];
let extracted;
try {
  const raw = String($input.first().json.text || '').replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
  extracted = JSON.parse(raw);
} catch {
  return [{ json: { success: false, http_status: 422, error: 'The meeting could not be processed because the extraction response was invalid. Please retry once.' } }];
}
if (!extracted || typeof extracted !== 'object' || Array.isArray(extracted)) {
  return [{ json: { success: false, http_status: 422, error: 'The meeting extraction response was not a JSON object.' } }];
}
const list = (value) => Array.isArray(value) ? value.filter((item) => typeof item === 'string' || (item && typeof item === 'object')) : [];
const validDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const slug = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const hash = (value) => { let h = 5381; for (const char of value) h = ((h * 33) ^ char.charCodeAt(0)) >>> 0; return h.toString(36); };
const existing = {};
for (const item of $('Get Commitments').all()) {
  const row = item.json;
  if (row.commitment_key) existing[row.commitment_key] = row;
}
const requestedTitle = typeof req.meeting_title === 'string' ? req.meeting_title.trim().slice(0, 200) : '';
const extractedTitle = typeof extracted.meeting?.title === 'string' ? extracted.meeting.title.trim().slice(0, 200) : '';
const title = requestedTitle || extractedTitle || 'Untitled meeting';
let meetingDate = validDate(req.meeting_date) ? req.meeting_date : (validDate(extracted.meeting?.date) ? extracted.meeting.date : req.today);
if (!validDate(req.meeting_date) && !validDate(extracted.meeting?.date)) warnings.push(`No valid meeting date was found; recorded under ${req.today}.`);
const participants = [];
for (const person of list(extracted.meeting?.participants)) {
  if (typeof person.name !== 'string' || !person.name.trim()) continue;
  const name = person.name.trim().slice(0, 120);
  if (!participants.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
    participants.push({ name, role: typeof person.role === 'string' ? person.role.trim().slice(0, 120) || null : null });
  }
}
for (const name of req.participants || []) {
  if (!participants.some((item) => item.name.toLowerCase() === name.toLowerCase())) participants.push({ name, role: null });
}
const validStatuses = ['New', 'Pending', 'In progress', 'Blocked', 'Completed', 'Cancelled', 'Unconfirmed'];
const rows = [];
for (const item of list(extracted.commitments).slice(0, 100)) {
  const description = typeof item.description === 'string' ? item.description.trim().slice(0, 500) : '';
  if (!description) { warnings.push('An empty commitment was ignored.'); continue; }
  const previous = typeof item.existing_key === 'string' ? existing[item.existing_key] : null;
  if (item.existing_key && !previous) warnings.push(`Unknown existing commitment key for: ${description}`);
  let status = validStatuses.includes(item.status) ? item.status : 'Unconfirmed';
  const evidence = typeof item.evidence === 'string' ? item.evidence.trim().slice(0, 400) : '';
  if (status === 'Completed' && !evidence) {
    status = previous?.status === 'Completed' ? 'Completed' : 'Pending';
    warnings.push(`Completion without supporting evidence was not accepted for: ${description}`);
  }
  const extractedOwner = typeof item.owner === 'string' ? item.owner.trim().slice(0, 120) : '';
  let owner = previous?.owner || extractedOwner;
  if (previous?.owner && extractedOwner && previous.owner.toLowerCase() !== extractedOwner.toLowerCase()) {
    warnings.push(`Possible owner change for ${description} was not applied; confirm it in the source meeting.`);
  }
  if (!owner || item.owner_certain === false) {
    owner = previous?.owner || '';
    if (!previous) status = status === 'Completed' ? status : 'Unconfirmed';
    warnings.push(`Owner is unconfirmed for: ${description}`);
  }
  const dueDate = validDate(item.due_date) ? item.due_date : (previous?.due_date && validDate(previous.due_date) ? previous.due_date : '');
  if (!dueDate) warnings.push(`No valid deadline is recorded for: ${description}`);
  const key = previous?.commitment_key || `C-${hash(`${req.user_id}|${slug(description)}|${slug(owner)}|${meetingDate}`)}`;
  const recipient = typeof item.recipient === 'string' ? item.recipient.trim().slice(0, 120) : '';
  const completed = status === 'Completed';
  rows.push({
    user_id: req.user_id,
    commitment_key: key,
    description: previous?.description || description,
    owner,
    recipient: recipient || previous?.recipient || '',
    source_meeting: previous?.source_meeting || `${title} (${meetingDate})`,
    created_date: previous?.created_date || meetingDate,
    due_date: dueDate,
    status,
    evidence: evidence ? `${evidence} [meeting ${meetingDate}]`.slice(0, 500) : (previous?.evidence || ''),
    completion_date: completed ? (previous?.completion_date || meetingDate) : (previous?.completion_date || ''),
    completion_notes: completed ? (evidence || previous?.completion_notes || '') : (previous?.completion_notes || ''),
    last_updated: req.today,
  });
}
const normalized = {
  meeting: { title, date: meetingDate, participants },
  topics: list(extracted.topics).filter((item) => typeof item === 'string').slice(0, 50),
  important_statements: list(extracted.important_statements).filter((item) => typeof item === 'string').slice(0, 50),
  decisions: list(extracted.decisions).slice(0, 50),
  dependencies: list(extracted.dependencies).filter((item) => typeof item === 'string').slice(0, 50),
  risks: list(extracted.risks).filter((item) => typeof item === 'string').slice(0, 50),
  pending_questions: list(extracted.pending_questions).filter((item) => typeof item === 'string').slice(0, 50),
  unresolved_issues: list(extracted.unresolved_issues).filter((item) => typeof item === 'string').slice(0, 50),
  follow_up_expectations: list(extracted.follow_up_expectations).filter((item) => typeof item === 'string').slice(0, 50),
  suggestions_not_commitments: list(extracted.suggestions).filter((item) => typeof item === 'string').slice(0, 50),
  contradictions_with_earlier: list(extracted.contradictions_with_earlier).filter((item) => typeof item === 'string').slice(0, 50),
  new_or_updated_commitments: rows,
};
const memoryLines = [
  `Meeting: ${title} on ${meetingDate}. Participants: ${participants.map((person) => person.name + (person.role ? ` (${person.role})` : '')).join(', ') || 'not stated'}.`,
  typeof extracted.memo === 'string' ? extracted.memo.trim().slice(0, 3000) : '',
  ...normalized.important_statements.map((text) => `Fact: ${text}`),
  ...normalized.topics.map((text) => `Topic: ${text}`),
  ...normalized.decisions.map((decision) => typeof decision.text === 'string' ? `Decision${decision.changes_earlier_decision ? ' (changes an earlier decision)' : ''}: ${decision.text}${decision.note ? ` — ${decision.note}` : ''}` : ''),
  ...normalized.dependencies.map((text) => `Dependency: ${text}`),
  ...normalized.risks.map((text) => `Risk: ${text}`),
  ...rows.map((row) => `Commitment ${row.commitment_key}: ${row.owner || 'owner unconfirmed'} -> ${row.recipient || 'unspecified'}: ${row.description}. Due: ${row.due_date || 'no deadline stated'}. Status: ${row.status}. Evidence: ${row.evidence || 'not stated'}`),
  ...normalized.unresolved_issues.map((text) => `Unresolved issue: ${text}`),
  ...normalized.pending_questions.map((text) => `Pending question: ${text}`),
  ...normalized.follow_up_expectations.map((text) => `Follow-up: ${text}`),
  ...normalized.suggestions_not_commitments.map((text) => `Suggestion (not a commitment): ${text}`),
  ...normalized.contradictions_with_earlier.map((text) => `Contradiction with earlier record: ${text}`),
].filter(Boolean);
const documentId = `${slug(req.user_id)}|${meetingDate}|${slug(title)}`;
const memoryContent = memoryLines.join('\n');
if (memoryContent.length > 20000) warnings.push('The stored memory summary was capped at 20,000 characters; review the source meeting if details appear missing.');
const retainBody = {
  items: [{
    content: memoryContent.slice(0, 20000),
    context: `Meeting "${title}" on ${meetingDate}`,
    timestamp: `${meetingDate}T00:00:00+05:30`,
    document_id: documentId,
    tags: [`user:${slug(req.user_id)}`, ...participants.map((person) => `person:${slug(person.name)}`)],
    metadata: { meeting_title: title, meeting_date: meetingDate, user_id: req.user_id },
  }],
};
const report = { meeting: normalized.meeting, topics: normalized.topics, decisions: normalized.decisions, important_statements: normalized.important_statements, dependencies: normalized.dependencies, risks: normalized.risks, new_or_updated_commitments: rows, pending_questions: normalized.pending_questions, unresolved_issues: normalized.unresolved_issues, follow_up_expectations: normalized.follow_up_expectations, suggestions_not_commitments: normalized.suggestions_not_commitments, contradictions_with_earlier: normalized.contradictions_with_earlier };
const modelWarnings = list(extracted.warnings).filter((warning) => typeof warning === 'string').slice(0, 10);
return [{ json: { success: true, bank_id: req.bank_id, request_type: req.request_type, retain_body: retainBody, rows, report, warnings: warnings.concat(modelWarnings), document_id: documentId } }];
