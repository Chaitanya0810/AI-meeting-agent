const body = $input.first().json.body;
const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).formatToParts(new Date()).filter((part) => part.type !== 'literal').map((part) => part.value);
const today = parts.join('-');
const types = ['ingest_meeting', 'prepare_meeting', 'ask_question', 'list_commitments', 'update_commitment'];
const validDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
};
const participants = Array.isArray(b.participants)
  ? b.participants.filter((person) => typeof person === 'string').slice(0, 50)
    .map((person) => person.trim().slice(0, 120)).filter(Boolean)
  : [];
const out = {
  request_type: typeof b.request_type === 'string' ? b.request_type : '',
  // The deployed Basic Auth credential represents this one private team.
  // Request bodies can never select a different user's rows or Hindsight bank.
  user_id: 'chaitanya-test',
  bank_id: 'meeting-agent-test',
  today,
  meeting_title: typeof b.meeting_title === 'string' ? b.meeting_title.trim().slice(0, 200) || null : null,
  meeting_date: b.meeting_date || null,
  participants,
  text: typeof b.text === 'string' ? b.text : '',
  question: typeof b.question === 'string' ? b.question.trim() : '',
  person: typeof b.person === 'string' ? b.person.trim().slice(0, 120) : '',
  status_filter: typeof b.status_filter === 'string' ? b.status_filter.trim().slice(0, 40) : '',
  from_date: b.from_date || null,
  to_date: b.to_date || null,
  meeting: typeof b.meeting === 'string' ? b.meeting.trim().slice(0, 120) : '',
  commitment_id: typeof b.commitment_id === 'string' ? b.commitment_id.trim().slice(0, 100) : '',
  status: typeof b.status === 'string' ? b.status.trim().slice(0, 40) : '',
  completion_notes: typeof b.completion_notes === 'string' ? b.completion_notes.trim().slice(0, 500) : '',
};
const statuses = ['open', 'new', 'pending', 'in progress', 'blocked', 'completed', 'cancelled', 'unconfirmed', 'overdue'];
const updateStatuses = ['New', 'Pending', 'In progress', 'Blocked', 'Completed', 'Cancelled', 'Unconfirmed'];
let error = null;
if (!types.includes(out.request_type)) error = 'Choose a supported request_type.';
else if (out.request_type === 'ingest_meeting' && !out.text.trim()) error = 'text (meeting notes or transcript) is required for ingest_meeting';
else if (out.request_type === 'ingest_meeting' && out.text.length > 200000) error = 'Meeting text must be at most 200,000 characters.';
else if (out.request_type === 'ask_question' && !out.question) error = 'question is required for ask_question';
else if (out.request_type === 'ask_question' && out.question.length > 2000) error = 'Question must be at most 2,000 characters.';
else if (out.request_type === 'prepare_meeting' && !participants.length && !out.meeting_title) error = 'participants or meeting_title is required for prepare_meeting';
else if (out.request_type === 'update_commitment' && !out.commitment_id) error = 'commitment_id is required for update_commitment';
else if (out.request_type === 'update_commitment' && !updateStatuses.includes(out.status)) error = 'status must be New, Pending, In progress, Blocked, Completed, Cancelled, or Unconfirmed';
else if (out.request_type === 'update_commitment' && out.status === 'Completed' && !out.completion_notes) error = 'completion_notes are required to mark a commitment Completed';
else if (out.meeting_date && !validDate(out.meeting_date)) error = 'meeting_date must be a valid YYYY-MM-DD date';
else if (out.from_date && !validDate(out.from_date)) error = 'from_date must be a valid YYYY-MM-DD date';
else if (out.to_date && !validDate(out.to_date)) error = 'to_date must be a valid YYYY-MM-DD date';
else if (out.from_date && out.to_date && out.from_date > out.to_date) error = 'from_date must be on or before to_date';
else if (out.status_filter && !statuses.includes(out.status_filter.toLowerCase())) error = 'Unsupported status_filter';
if (error) out.route = 'invalid';
else out.route = out.request_type;
out.error = error;
return [{ json: out }];
