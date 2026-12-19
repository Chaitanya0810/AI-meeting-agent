const req = $('Normalize Request').first().json;
const context = $('Build Briefing Prompt').first().json;
const raw = String($input.first().json.text || '{}').replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
let result;
const warnings = [];
try {
  result = JSON.parse(raw);
} catch {
  result = {};
  warnings.push('The briefing response could not be parsed.');
}
const strings = (value) => Array.isArray(value) ? value.filter((item) => typeof item === 'string').slice(0, 30) : [];
const briefing = {
  summary: typeof result.summary === 'string' && result.summary.trim() ? result.summary.trim() : (context.memory_count ? 'The model did not return a summary.' : 'No earlier memory was found for this request.'),
  previous_context: strings(result.previous_context),
  previous_decisions: strings(result.previous_decisions),
  participant_responsibilities: strings(result.participant_responsibilities),
  open_commitments: strings(result.open_commitments),
  overdue_commitments: strings(result.overdue_commitments),
  unresolved_issues: strings(result.unresolved_issues),
  suggested_agenda: strings(result.suggested_agenda),
  topics_to_raise: strings(result.topics_to_raise),
  risks_or_contradictions: strings(result.risks_or_contradictions),
  suggested_questions: strings(result.suggested_questions),
};
const modelWarnings = strings(result.warnings);
return [{ json: {
  success: true,
  request_type: 'prepare_meeting',
  response: briefing.summary,
  briefing,
  commitments: context.open_commitments_raw,
  memories_used: { count: context.memory_count },
  warnings: warnings.concat(modelWarnings),
} }];
