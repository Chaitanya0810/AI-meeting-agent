const req = $('Normalize Request').first().json;
const memoryRows = $('Recall Memories').first().json.results || [];
const memorySources = memoryRows.slice(0, 40).map((memory, index) => {
  const tag = `M${index + 1}`;
  const date = memory.mentioned_at || memory.occurred_start || 'undated';
  const documentId = memory.document_id || memory.id || null;
  return { tag, date, source: documentId || date, text: memory.text || '' };
});
const mems = memorySources.map((source) => `[${source.tag}] (${source.date}) ${source.text}`).join('\n') || '(none)';
const OPEN = ['New', 'Pending', 'In progress', 'Blocked', 'Unconfirmed'];
const isDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const rows = $input.all().map((item) => item.json).filter((row) => row.commitment_key).map((row) => ({ ...row, status: OPEN.includes(row.status) && isDate(row.due_date) && row.due_date < req.today ? 'Overdue' : row.status }));
const commitmentSources = rows.map((row) => ({ tag: `C-${row.commitment_key}`, source: row.source_meeting, date: row.created_date }));
const commitmentText = rows.map((row) => `[C-${row.commitment_key}] ${row.description} | owner=${row.owner || 'unknown'} | due=${row.due_date || 'none'} | status=${row.status} | source=${row.source_meeting || 'unknown'} | evidence=${row.evidence || 'none'}`).join('\n') || '(none)';
const system = 'Answer only from the provided meeting memories and tracked commitments. Never invent or infer unsupported facts. If the evidence is insufficient, say you do not have that information. Cite each factual answer using the exact [M#] memory or [C-commitment-key] commitment tag. If sources conflict, explain the difference and cite both. Return only a JSON object.';
const prompt = `TODAY: ${req.today}\nQUESTION: ${req.question}\n\nMEMORIES:\n${mems}\n\nTRACKED COMMITMENTS:\n${commitmentText}\n\nReturn JSON: {"answer":string,"answerable":boolean,"sources":[string],"warnings":[string]}. Each sources entry must be an exact tag shown above (for example M1 or C-C-3hksz3). If unsupported, answerable=false and sources=[].`;
return [{ json: { prompt, system, memory_count: memoryRows.length, commitments_raw: rows, allowed_sources: memorySources.concat(commitmentSources) } }];
