const req = $('Normalize Request').first().json;
const today = req.today;
const OPEN = ['New', 'Pending', 'In progress', 'Blocked', 'Unconfirmed'];
const isDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const statusName = (value) => {
  const key = String(value || '').trim().toLowerCase();
  const names = { 'in progress': 'In progress', blocked: 'Blocked', completed: 'Completed', cancelled: 'Cancelled', new: 'New', pending: 'Pending', unconfirmed: 'Unconfirmed' };
  return names[key] || 'Unconfirmed';
};
const sourceRows = $input.all().map((item) => item.json).filter((row) => row.commitment_key);
if (req.request_type === 'update_commitment') {
  const previous = sourceRows.find((row) => row.commitment_key === req.commitment_id);
  if (!previous) return [{ json: { success: false, action: 'update_error', error: 'That commitment was not found in this workspace.' } }];
  const allowed = ['New', 'Pending', 'In progress', 'Blocked', 'Completed', 'Cancelled', 'Unconfirmed'];
  if (!allowed.includes(req.status)) return [{ json: { success: false, action: 'update_error', error: 'Unsupported commitment status.' } }];
  const completionNotes = String(req.completion_notes || '').trim().slice(0, 500);
  if (req.status === 'Completed' && !completionNotes) return [{ json: { success: false, action: 'update_error', error: 'Add completion notes before marking this commitment Completed.' } }];
  return [{ json: {
    action: 'update',
    update: {
      user_id: req.user_id,
      commitment_key: previous.commitment_key,
      status: req.status,
      completion_date: req.status === 'Completed' ? today : '',
      completion_notes: req.status === 'Completed' ? completionNotes : '',
      last_updated: today,
    },
  } }];
}
const effectiveStatus = (row) => OPEN.includes(statusName(row.status)) && isDate(row.due_date) && isDate(today) && row.due_date < today ? 'Overdue' : statusName(row.status);
let list = sourceRows.map((row) => ({
  commitment_id: row.commitment_key,
  description: row.description,
  owner: row.owner || null,
  assigned_person: row.owner || null,
  recipient: row.recipient || null,
  source_meeting: row.source_meeting || null,
  created_date: row.created_date || null,
  due_date: isDate(row.due_date) ? row.due_date : null,
  status: effectiveStatus(row),
  supporting_evidence: row.evidence || null,
  completion_date: row.completion_date || null,
  completion_notes: row.completion_notes || null,
  last_updated: row.last_updated || null,
}));
const person = String(req.person || '').trim().toLocaleLowerCase();
if (person) list = list.filter((item) => `${item.owner || ''} ${item.recipient || ''} ${item.description || ''}`.toLocaleLowerCase().includes(person));
const status = String(req.status_filter || '').trim().toLowerCase();
if (status === 'open') list = list.filter((item) => item.status !== 'Completed' && item.status !== 'Cancelled');
else if (status) list = list.filter((item) => item.status.toLowerCase() === status);
const from = req.from_date || '';
const to = req.to_date || '';
if (from) list = list.filter((item) => item.due_date && item.due_date >= from);
if (to) list = list.filter((item) => item.due_date && item.due_date <= to);
const meeting = String(req.meeting || '').trim().toLocaleLowerCase();
if (meeting) list = list.filter((item) => String(item.source_meeting || '').toLocaleLowerCase().includes(meeting));
list.sort((a, b) => (a.due_date || '9999-12-31').localeCompare(b.due_date || '9999-12-31') || a.commitment_id.localeCompare(b.commitment_id));
const overdue = list.filter((item) => item.status === 'Overdue');
const open = list.filter((item) => OPEN.includes(statusName(item.status)));
const completed = list.filter((item) => item.status === 'Completed');
const cancelled = list.filter((item) => item.status === 'Cancelled');
const describe = (item) => `- ${item.description} (owner: ${item.owner || 'unknown'}, due: ${item.due_date || 'no deadline'}, status: ${item.status})`;
let response = `As of ${today}: ${list.length} commitment(s): ${overdue.length} overdue, ${open.length} open, ${completed.length} completed, ${cancelled.length} cancelled.`;
if (list.length === 0) response = 'No tracked commitments match those filters.';
else {
  if (overdue.length) response += `\nOverdue:\n${overdue.map(describe).join('\n')}`;
  if (open.length) response += `\nOpen:\n${open.map(describe).join('\n')}`;
}
const out = { success: true, request_type: 'list_commitments', response, commitments: list };
if (list.some((item) => !item.due_date)) out.warnings = ['Some commitments have no valid deadline, so they cannot be judged overdue or included in date filters.'];
return [{ json: out }];
