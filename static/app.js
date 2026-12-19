const state = { view: 'home', meetings: [], commitments: [], selected: null, status: null, live: null, toastTimer: null };
const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateLabel = value => { if (!value) return 'Date not set'; const d = new Date(`${value.slice(0,10)}T12:00:00`); return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}); };
const initials = value => (value || '—').slice(0,2).toUpperCase();

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...(options.body instanceof FormData ? {} : {'Content-Type':'application/json'}), ...(options.headers || {}) } });
  const type = response.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) throw new Error(data.detail || data || `Request failed (${response.status})`);
  return data;
}
function toast(message, error = false) {
  const el = $('#toast'); el.textContent = message; el.className = `toast show${error ? ' error' : ''}`;
  clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => el.className = 'toast', 3100);
}
function setView(view) {
  if (state.live && view !== 'meetings') stopLive();
  state.view = view; state.selected = null;
  document.querySelectorAll('.nav-item[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  $('#crumbCurrent').textContent = ({home:'Overview',meetings:'Meetings',commitments:'Commitments',prepare:'Prepare',settings:'Local services'})[view];
  render();
}
async function refresh() {
  try { [state.meetings, state.commitments, state.status] = await Promise.all([request('/api/meetings'), request('/api/commitments'), request('/api/status')]); }
  catch (error) { toast(error.message, true); }
  $('#meetingCount').textContent = state.meetings.length;
  const good = state.status?.hindsight_ready;
  $('#memoryDot').className = `status-dot ${good ? 'good' : state.status?.hindsight_package ? '' : 'bad'}`;
  $('#memorySideStatus').textContent = good ? 'Hindsight is connected' : state.status?.hindsight_package ? 'Ready on first use' : 'Setup required';
  render();
}
function meetingList(items) {
  if (!items.length) return `<div class="empty-state"><div class="empty-icon">▤</div><h3>No meetings saved yet</h3><p>Create a meeting and add its transcript. Gather will carry the useful context into the next conversation.</p><button class="button button-primary" data-action="create">Create your first meeting <span>→</span></button></div>`;
  return `<div class="meeting-list">${items.map(m => `<button class="meeting-row" data-open-meeting="${esc(m.id)}"><span class="meeting-calendar"><small>${esc((m.meeting_date||'').slice(5,7) || '—')}</small><b>${esc((m.meeting_date||'').slice(8,10) || '·')}</b></span><span class="meeting-row-copy"><strong>${esc(m.title)}</strong><span>${esc(dateLabel(m.meeting_date))} · ${esc((m.participants||[]).join(', ') || 'No participants')} ${m.transcript_preview ? ' · Transcript ready' : ''}</span></span><span class="row-status ${m.processed_at?'ready':''}">${m.processed_at?'Processed':'Draft'}</span></button>`).join('')}</div>`;
}
function renderHome() {
  const pending = state.commitments.filter(c => c.status !== 'completed').length;
  const overdue = state.commitments.filter(c => c.status === 'overdue').length;
  $('#view').innerHTML = `<div class="page-heading"><div><div class="eyebrow">YOUR MEETING WORKSPACE</div><h1>Good ${new Date().getHours()<12?'morning':new Date().getHours()<18?'afternoon':'evening'}.</h1><p>Walk into every conversation with the context you need.</p></div><button class="button button-primary" data-action="create">＋ New meeting</button></div>
  <section class="hero"><div class="hero-copy"><div class="hero-kicker"><span>✳</span> CONTEXT THAT COMPOUNDS</div><h2>Your meetings build on each other.</h2><p>Gather remembers who promised what, what changed, and what still needs a conversation — so you can focus on the people in front of you.</p></div><button class="button" data-view="prepare">Prepare for a meeting <span>→</span></button></section>
  <div class="stat-grid"><div class="stat-card"><div class="stat-icon">▤</div><div><span>Meetings captured</span><strong>${state.meetings.length}</strong></div></div><div class="stat-card"><div class="stat-icon">↗</div><div><span>Open commitments</span><strong>${pending}</strong></div></div><div class="stat-card"><div class="stat-icon">◷</div><div><span>Needs follow-up</span><strong>${overdue}</strong></div></div></div>
  <div class="section-head"><h2>Recent meetings</h2><button class="text-link" data-view="meetings">View all →</button></div>
  ${meetingList(state.meetings.slice(0,5))}`;
}
function renderMeetings() {
  const m = state.selected;
  if (!m) {
    $('#view').innerHTML = `<div class="page-heading"><div><div class="eyebrow">MEETING HISTORY</div><h1>Your meetings</h1><p>Every conversation, with its decisions and follow-ups in one place.</p></div><button class="button button-primary" data-action="create">＋ New meeting</button></div>${meetingList(state.meetings)}`;
    return;
  }
  const facts = m.intelligence || {};
  const decisions = facts.decisions || [];
  const linked = state.commitments.filter(c => c.created_meeting_id === m.id);
  $('#view').innerHTML = `<div class="meeting-detail-top"><button class="back-button" data-action="back" aria-label="Back to meetings">←</button><div><div class="eyebrow">MEETING RECORD</div><h1>${esc(m.title)}</h1><div class="detail-meta"><span>${esc(dateLabel(m.meeting_date))}</span><span>·</span><span>${esc((m.participants||[]).join(', ') || 'No participants')}</span></div></div><div class="detail-actions"><a class="button button-quiet button-sm" href="/api/meetings/${esc(m.id)}/transcript.txt" target="_blank" rel="noreferrer">↓ Export transcript</a></div></div>
  <div class="detail-grid"><section class="panel"><div class="panel-toolbar"><div><h2 class="panel-title">Transcript</h2><p class="panel-subtitle">Paste notes, import a transcript, or capture audio.</p></div><div class="toolbar-actions"><button class="button button-quiet button-sm" data-action="import">↑ Import</button><input id="transcriptFile" type="file" accept=".txt,.md,.wav,.mp3,.m4a,.ogg,.flac,.webm" class="hidden"></div></div>
  <textarea id="transcriptText" class="transcript-box" placeholder="Paste a transcript here. Include speaker names where possible for stronger attribution.">${esc(m.transcript || '')}</textarea>
  <div class="audio-row"><button class="button button-quiet button-sm" data-action="live-mic" ${state.live?'disabled':''}>● Record microphone</button><button class="button button-quiet button-sm" data-action="live-tab" ${state.live?'disabled':''}>▣ Mic + browser tab audio</button>${state.live?`<button class="button button-sm" style="background:#f8ecea;color:#a45248" data-action="stop-live">■ Stop recording</button><span class="audio-indicator"><span class="audio-bars"><i></i><i></i><i></i><i></i></span> Live · track labels, no speaker diarization</span>`:`<span class="capture-note">Live capture uses your browser permissions and local transcription.</span>`}</div>
  <div class="panel-toolbar"><span class="small muted">Review transcript before processing</span><button id="processButton" class="button button-primary button-sm" data-action="process">Process transcript <span>→</span></button></div>
  ${m.processed_at?`<div class="small muted">Last processed ${esc(new Date(m.processed_at).toLocaleString())}</div>`:''}</section>
  <section class="panel"><h2 class="panel-title">Meeting intelligence</h2><p class="panel-subtitle">Facts extracted from this transcript</p>
  ${facts.summary?`<div class="callout"><strong>Summary</strong><br>${esc(facts.summary)}</div><div class="quiet-divider"></div>`:`<div class="callout">After processing, this panel will show evidence-linked decisions, promises, deadlines, and open issues.</div>`}
  ${decisions.length?`<div class="fact-list">${decisions.slice(0,5).map(d=>`<div class="fact-item"><strong>${esc(d.text)}</strong><span>${esc(d.evidence||'Decision')}</span></div>`).join('')}</div>`:''}
  ${linked.length?`<div class="quiet-divider"></div><div class="fact-list">${linked.map(c=>`<div class="fact-item"><strong>${esc(c.owner)} · ${esc(c.description)}</strong><span>${esc(c.status)}${c.due_date?` · Due ${esc(c.due_date)}`:''}</span></div>`).join('')}</div>`:''}
  ${m.processed_at?`<div class="quiet-divider"></div><span class="tag completed">✓ Retained in Hindsight</span>`:''}</section></div>`;
}
function renderCommitments() {
  const active = state.commitments.filter(c=>c.status!=='completed');
  const completed = state.commitments.filter(c=>c.status==='completed');
  const card = c => `<article class="commit-card"><div><span class="tag ${esc(c.status)}">${esc((c.status||'pending').replace('_',' '))}</span></div><h3>${esc(c.description)}</h3><p>Owner · ${esc(c.owner)}${c.due_date?` · Due ${esc(c.due_date)}`:''}</p><div class="evidence"><span class="evidence-label">Evidence</span>${esc(c.evidence || 'No excerpt attached')}</div><div class="commit-foot"><span class="commit-owner">${esc(c.meeting_title||'Meeting')} · ${esc(dateLabel(c.meeting_date))}</span>${c.status!=='completed'?`<button class="commit-action" data-complete="${esc(c.id)}">Mark complete →</button>`:`<span class="tag completed">✓ Done</span>`}</div>${(JSON.parseSafeHistory?.(c.history)||[]).map(h=>`<div class="history-line">${esc(h.event)}${h.to?`: ${esc(h.from||'unspecified')} → ${esc(h.to)}`:''}${h.evidence?` · “${esc(h.evidence)}”`:''}</div>`).join('')}</article>`;
  $('#view').innerHTML = `<div class="page-heading"><div><div class="eyebrow">FOLLOW-THROUGH</div><h1>Commitments</h1><p>Promises and next steps tracked across your conversations.</p></div><button class="button button-quiet" data-view="meetings">Browse meetings →</button></div>
  <div class="status-group"><h2>Open · ${active.length}</h2>${active.length?`<div class="commit-grid">${active.map(card).join('')}</div>`:`<div class="callout">Nothing waiting on follow-up right now.</div>`}</div>
  ${completed.length?`<div class="status-group"><h2>Completed · ${completed.length}</h2><div class="commit-grid">${completed.map(card).join('')}</div></div>`:''}`;
}
// Commit history is serialized by the API; parse malformed/old data safely.
JSON.parseSafeHistory = raw => { try { return typeof raw==='string' ? JSON.parse(raw) : raw || []; } catch { return []; } };
function renderBriefSection(title, icon, items) {
  if (!items?.length) return '';
  return `<section class="brief-section"><h3><i>${icon}</i>${title}</h3><ul>${items.map(item=>`<li>${esc(typeof item==='string'?item:item.text||item.description||JSON.stringify(item))}</li>`).join('')}</ul></section>`;
}
function renderPrepare() {
  $('#view').innerHTML = `<div class="page-heading"><div><div class="eyebrow">BEFORE YOU MEET</div><h1>Prepare with context.</h1><p>Recall the people, decisions, and follow-through that matter for what's next.</p></div></div>
  <div class="prepare-layout"><form id="briefForm" class="panel prepare-form"><h2 class="panel-title" style="grid-column:span 2">Upcoming meeting</h2><p class="panel-subtitle" style="grid-column:span 2">Tell Gather who you'll meet and what you need to accomplish.</p><label>Meeting title<input name="title" required placeholder="e.g. Proposal follow-up"></label><label>Date<input name="meeting_date" type="date"></label><label style="grid-column:span 2">Participants<input name="participants" required placeholder="Alice, Bob"><span class="participants-hint">Use the same names as previous meetings.</span></label><label style="grid-column:span 2">Purpose<textarea name="purpose" rows="3" placeholder="What do you want to leave with?"></textarea></label><button class="button button-primary" type="submit" style="grid-column:span 2">Build my briefing <span>→</span></button><div class="callout" style="grid-column:span 2"><strong>Grounded in memory.</strong> Historical context comes from Hindsight recall and saved records. Suggestions are labeled separately.</div></form><div id="briefOutput" class="brief-placeholder"><span>✳</span><h3>Your briefing starts with the people.</h3><p>Add the participants and purpose. Gather will recall earlier meetings before suggesting what to discuss next.</p></div></div>`;
  $('#briefForm').addEventListener('submit', submitBrief);
}
function renderBrief(data, title) {
  const b=data.briefing||{}; const memories=data.recalled_memories||[];
  const memoryHtml=memories.length?`<section class="brief-section"><h3><i>✳</i>Hindsight recalled</h3>${memories.slice(0,8).map(m=>`<div class="memory-source"><small>Remembered context</small><p>${esc(m.text||m.content||JSON.stringify(m))}</p></div>`).join('')}</section>`:`<section class="brief-section"><h3><i>✳</i>Hindsight recalled</h3><p class="small muted">No matching long-term memories were returned. The structured history below may still contain relevant meetings.</p></section>`;
  const out=$('#briefOutput'); out.className='brief-result'; out.innerHTML=`<div class="brief-header"><small>Meeting briefing · grounded in recall</small><h2>${esc(title)}</h2><p>${esc(b.overview||'Use this briefing to guide the conversation.')}</p></div>
    ${memoryHtml}
    ${renderBriefSection('Previous context','◷',b.context)}${renderBriefSection('Prior decisions','✓',b.decisions)}${renderBriefSection('Commitments to follow up','↗',b.commitments?.map(c=>typeof c==='string'?c:`${c.owner}: ${c.description} — ${c.status}${c.due_date?`, due ${c.due_date}`:''}`))}${renderBriefSection('Participant preferences','☼',b.preferences)}${renderBriefSection('What changed','↻',b.changes)}${renderBriefSection('Unresolved issues','?',b.open_issues)}${renderBriefSection('Suggested agenda','≡',b.agenda)}${renderBriefSection('Questions to ask','↗',b.questions)}${renderBriefSection('Potential risks','△',b.risks)}${renderBriefSection('Recommended next steps','→',b.next_steps)}<div class="grounding">${esc(b.provenance||'Historical evidence is separated from recommendations. Verify the transcript excerpts before acting.')}</div>`;
}
async function submitBrief(event) {
  event.preventDefault(); const form=event.currentTarget; const data=Object.fromEntries(new FormData(form));
  const payload={title:data.title,meeting_date:data.meeting_date,participants:data.participants.split(',').map(s=>s.trim()).filter(Boolean),purpose:data.purpose};
  const out=$('#briefOutput'); out.className='brief-placeholder'; out.innerHTML='<span class="spinner"></span><h3>Recalling your conversations…</h3><p>Searching Hindsight and meeting records for useful context.</p>';
  try { const result=await request('/api/briefings',{method:'POST',body:JSON.stringify(payload)}); renderBrief(result,payload.title); }
  catch(error){out.className='error-banner';out.textContent=error.message;}
}
function renderSettings() {
  const s=state.status||{};
  const service=(title,ok,description,detail='')=>`<article class="service-card"><header><h3>${title}</h3><span class="service-status ${ok?'ok':''}">${ok?'Connected':'Not ready'}</span></header><p>${description}</p>${detail?`<div class="switch-note">${esc(detail)}</div>`:''}</article>`;
  $('#view').innerHTML=`<div class="page-heading"><div><div class="eyebrow">LOCAL RUNTIME</div><h1>Services & privacy</h1><p>Everything runs on this device. No API keys or hosted accounts are configured.</p></div><button class="button button-quiet" data-action="refresh">↻ Refresh status</button></div>
    <div class="service-grid">${service('Ollama',s.ollama,`Local model runtime · ${esc(s.model||'qwen2.5:3b')}`,s.model_available?'Model is present':'Run ollama pull qwen2.5:3b')}${service('Hindsight',s.hindsight_ready,'Long-term memory engine · real retain and recall',s.hindsight_package?'Embedded local API starts on first memory operation':'Install dependencies with .\\setup.ps1')}${service('SQLite',true,'Structured meetings, transcripts, and commitments','Stored in ./data/meetings.db')}${service('Speech recognition',true,'Faster Whisper tiny · CPU inference','Weights download locally on first use; no cloud transcription')}</div>
    <div class="panel privacy-note"><h2 class="panel-title">Local-first by default</h2><p class="panel-subtitle">The web server binds only to 127.0.0.1. Transcripts, recordings, meeting records, local model requests, and Hindsight memory are kept on your machine.</p><div class="callout"><strong>Audio permissions.</strong> Microphone and browser-tab capture are requested only after you choose Record. Shared-tab audio depends on browser support and the sharing option you select. The live UI attributes separate tracks, not individual voices; speaker diarization is not enabled.</div></div>
    <div class="panel privacy-note"><h2 class="panel-title">Band AI Desktop</h2><p class="panel-subtitle">Band Desktop is a collaboration tool for coding agents, separate from the running product. It has not been installed or used in this session, so this app makes no claim of Band usage. Setup requires a Band account and an already signed-in coding-agent runtime.</p><a class="text-link" href="https://docs.band.ai/band-desktop/install" target="_blank" rel="noreferrer">Open official setup steps ↗</a></div>`;
}
function render() {
  if (state.view==='home') renderHome();
  else if (state.view==='meetings') renderMeetings();
  else if (state.view==='commitments') renderCommitments();
  else if (state.view==='prepare') renderPrepare();
  else renderSettings();
}
function openDialog() { $('#meetingDialog').showModal(); }
function closeDialog() { $('#meetingDialog').close(); }
async function createMeeting(event) {
  event.preventDefault(); const form=event.currentTarget; const values=Object.fromEntries(new FormData(form));
  try {
    const created=await request('/api/meetings',{method:'POST',body:JSON.stringify({...values,participants:values.participants.split(',').map(s=>s.trim()).filter(Boolean)})});
    closeDialog(); form.reset(); await refresh(); state.view='meetings'; state.selected=created; setActiveNav('meetings'); render(); toast('Meeting created. Add the transcript when you’re ready.');
  } catch(error){toast(error.message,true);}
}
function setActiveNav(view){document.querySelectorAll('.nav-item[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));$('#crumbCurrent').textContent=({home:'Overview',meetings:'Meetings',commitments:'Commitments',prepare:'Prepare',settings:'Local services'})[view];}
async function openMeeting(id){if(state.live)stopLive();try{state.selected=await request(`/api/meetings/${encodeURIComponent(id)}`);state.view='meetings';setActiveNav('meetings');render();}catch(e){toast(e.message,true);}}
async function processTranscript(){
  const text=$('#transcriptText')?.value.trim(); if(!text){toast('Add or import a transcript first.',true);return;}
  const button=$('#processButton');button.disabled=true;button.innerHTML='<span class="spinner"></span> Processing locally…';
  try{const result=await request(`/api/meetings/${encodeURIComponent(state.selected.id)}/process`,{method:'POST',body:JSON.stringify({transcript:text})});state.selected=result.meeting;await refresh();state.view='meetings';setActiveNav('meetings');render();toast('Processed and retained in Hindsight.');}
  catch(e){toast(e.message,true);button.disabled=false;button.innerHTML='Process transcript <span>→</span>';}
}
async function importFile(file){
  if(!file||!state.selected)return;const form=new FormData();form.append('file',file);toast('Importing locally…');
  try{const result=await request(`/api/meetings/${encodeURIComponent(state.selected.id)}/transcript`,{method:'POST',body:form});state.selected=await request(`/api/meetings/${encodeURIComponent(state.selected.id)}`);render();const area=$('#transcriptText');if(area)area.value=result.transcript;toast(result.kind==='audio'?'Audio transcribed locally. Review it before processing.':'Transcript imported. Review it before processing.');}
  catch(e){toast(e.message,true);}
}
async function changeStatus(id,status){
  const evidence=prompt(status==='completed'?'What transcript excerpt or evidence confirms completion?':'Add a short note explaining this status change.');
  if(!evidence||evidence.trim().length<3){toast('Evidence is required to change commitment status.',true);return;}
  try{await request(`/api/commitments/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify({status,evidence})});await refresh();toast('Commitment updated with evidence.');}catch(e){toast(e.message,true);}
}
function addLiveText(text,speaker){const area=$('#transcriptText');if(!area)return;const line=`${speaker}: ${text}`;area.value=area.value.trim()?`${area.value.trim()}\n${line}`:line;area.scrollTop=area.scrollHeight;}
async function startLive(withTab){
  if(!state.selected)return;
  const wsProtocol=location.protocol==='https:'?'wss:':'ws:';const ws=new WebSocket(`${wsProtocol}//${location.host}/api/live/${encodeURIComponent(state.selected.id)}`);ws.binaryType='arraybuffer';
  const live={ws,streams:[],context:null,nodes:[],stopping:false};state.live=live;render();
  ws.onmessage=event=>{try{const msg=JSON.parse(event.data);if(msg.type==='transcript'){addLiveText(msg.text,msg.speaker);state.selected.transcript=(state.selected.transcript||'')+`\n${msg.speaker}: ${msg.text}`;}else if(msg.type==='error')toast(msg.message,true);}catch{}};
  ws.onerror=()=>toast('Live audio connection failed. Check the local server and try again.',true);
  ws.onclose=()=>{if(state.live===live){state.live=null;render();}};
  try{
    const mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});live.streams.push(mic);
    if(withTab){try{const display=await navigator.mediaDevices.getDisplayMedia({audio:true,video:true});display.getVideoTracks().forEach(track=>track.enabled=false);if(display.getAudioTracks().length)live.streams.push(display);else display.getTracks().forEach(track=>track.stop());}catch(e){toast('Tab audio was not shared; continuing with microphone only.');}}
    live.context=new AudioContext({sampleRate:16000});await live.context.audioWorklet.addModule('/static/pcm16-processor.js');
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Audio socket timed out')),8000);ws.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});ws.addEventListener('error',()=>{clearTimeout(timer);reject(new Error('Audio socket failed'));},{once:true});});
    live.streams.forEach((stream,index)=>{const source=live.context.createMediaStreamSource(stream);const node=new AudioWorkletNode(live.context,'pcm16-processor');node.port.onmessage=event=>{if(ws.readyState===WebSocket.OPEN){const pcm=event.data;const packet=new Uint8Array(1+pcm.byteLength);packet[0]=index===0?0:1;packet.set(new Uint8Array(pcm),1);ws.send(packet.buffer);}};source.connect(node);const mute=live.context.createGain();mute.gain.value=0;node.connect(mute);mute.connect(live.context.destination);live.nodes.push(source,node,mute);});
    toast(withTab&&live.streams.length>1?'Recording mic and shared-tab audio locally.':'Recording microphone locally.');
  }catch(e){stopLive();toast(e.message||'Microphone capture could not start.',true);}
}
function stopLive(){const live=state.live;if(!live)return;live.stopping=true;live.nodes.forEach(n=>{try{n.disconnect();}catch{}});live.streams.forEach(s=>s.getTracks().forEach(t=>t.stop()));if(live.context)live.context.close().catch(()=>{});if(live.ws.readyState<2)live.ws.close();state.live=null;render();toast('Capture stopped. Audio chunks under eight seconds may not have been transcribed yet.');}

document.addEventListener('click',event=>{
  const view=event.target.closest('[data-view]');if(view){setView(view.dataset.view);return;}
  const create=event.target.closest('[data-action="create"]');if(create){openDialog();return;}
  const open=event.target.closest('[data-open-meeting]');if(open){openMeeting(open.dataset.openMeeting);return;}
  const action=event.target.closest('[data-action]')?.dataset.action;
  if(action==='close'||action==='cancel')closeDialog();
  if(action==='back'){state.selected=null;render();}
  if(action==='process')processTranscript();
  if(action==='import')$('#transcriptFile')?.click();
  if(action==='live-mic')startLive(false);
  if(action==='live-tab')startLive(true);
  if(action==='stop-live')stopLive();
  if(action==='refresh')refresh();
  const completed=event.target.closest('[data-complete]');if(completed)changeStatus(completed.dataset.complete,'completed');
});
$('#meetingForm').addEventListener('submit',createMeeting);
$('#closeDialog').addEventListener('click',closeDialog);
$('#cancelDialog').addEventListener('click',closeDialog);
document.addEventListener('change',event=>{if(event.target.id==='transcriptFile')importFile(event.target.files?.[0]);});
window.addEventListener('beforeunload',()=>{if(state.live)stopLive();});
refresh();
