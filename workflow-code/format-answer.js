const ctx = $('Build Answer Prompt').first().json;
const raw = String($input.first().json.text || '{}').replace(/^\s*```(json)?/i, '').replace(/```\s*$/, '').trim();
const warnings = [];
let answer;
try {
  answer = JSON.parse(raw);
} catch {
  answer = {};
  warnings.push('The model returned an invalid answer format.');
}
const allowed = new Map((ctx.allowed_sources || []).map((source) => [source.tag, source]));
const cited = Array.isArray(answer.sources) ? [...new Set(answer.sources.map((source) => String(source).replace(/^\[|\]$/g, '').trim()).filter((source) => allowed.has(source)))] : [];
const answerable = answer.answerable === true && cited.length > 0 && typeof answer.answer === 'string' && Boolean(answer.answer.trim());
if (answer.sources?.length && cited.length !== answer.sources.length) warnings.push('Unsupported source labels were removed from the answer.');
const response = answerable ? answer.answer.trim() : 'I do not have enough sourced meeting information to answer that.';
const sources = cited.map((tag) => ({ tag, source: allowed.get(tag).source, date: allowed.get(tag).date || null }));
return [{ json: {
  success: true,
  request_type: 'ask_question',
  response,
  answerable,
  sources,
  commitments: ctx.commitments_raw,
  memories_used: { count: ctx.memory_count },
  warnings: warnings.concat(Array.isArray(answer.warnings) ? answer.warnings.filter((warning) => typeof warning === 'string').slice(0, 10) : []),
} }];
