const request = $input.first().json || {};
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).formatToParts(new Date()).filter((part) => part.type !== 'literal').map((part) => part.value);
return [{ json: {
  ...request,
  // Sub-workflows may be called by a Form Trigger instead of the API router.
  // Keep the deployment single-team even when a caller includes forged IDs.
  user_id: 'chaitanya-test',
  bank_id: 'meeting-agent-test',
  today: parts.join('-'),
} }];
