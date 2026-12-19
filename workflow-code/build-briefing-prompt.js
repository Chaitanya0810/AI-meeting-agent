const req = $('Normalize Request').first().json;
const recalls = $('Recall Memories').first().json.results || [];
const memories = recalls.slice(0, 30).map((memory) => {
  const date = memory.mentioned_at || memory.occurred_start || 'undated';
  const id = memory.document_id || memory.id || '';
  return `- [${date}${id ? `; source ${id}` : ''}] ${String(memory.text || '').slice(0, 2500)}`;
}).join('\n') || '(none)';
const validDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const openStates = ['New', 'Pending', 'In progress', 'Blocked', 'Unconfirmed'];
const rows = $input.all().map((item) => item.json).filter((row) => row.commitment_key).map((row) => ({
  ...row,
  status: openStates.includes(row.status) && validDate(row.due_date) && row.due_date < req.today ? 'Overdue' : row.status,
}));
const commitments = rows.filter((row) => !['Completed', 'Cancelled'].includes(row.status));
const format = (row) => `- [${row.commitment_key}] ${row.description} | owner=${row.owner || 'unconfirmed'} | due=${row.due_date || 'not stated'} | status=${row.status} | source=${row.source_meeting || 'unknown'}${row.evidence ? ` | evidence=${row.evidence}` : ''}`;
const system = 'Prepare a concise meeting briefing using only the historical memories and commitments provided. Do not invent meeting history or generic risks. Clearly identify unknown details, uncertain owners, and conflicts. Preserve source dates and meeting references where supplied. Return only one JSON object.';
const prompt = `TODAY: ${req.today}\nUPCOMING MEETING: ${req.meeting_title || 'not provided'} (${req.meeting_date || 'date not provided'})\nPARTICIPANTS: ${(req.participants || []).join(', ') || 'not provided'}\n\nOPEN OR OVERDUE COMMITMENTS:\n${commitments.map(format).join('\n') || '(none)'}\n\nRELEVANT HISTORICAL MEMORIES:\n${memories}\n\nReturn JSON: {"summary":string,"previous_context":[string],"previous_decisions":[string],"participant_responsibilities":[string],"open_commitments":[string],"overdue_commitments":[string],"unresolved_issues":[string],"suggested_agenda":[string],"topics_to_raise":[string],"risks_or_contradictions":[string],"suggested_questions":[string],"warnings":[string]}. Do not make up history, owners, dates, or risks.`;
return [{ json: { prompt, system, memory_count: recalls.length, open_commitments_raw: commitments } }];
