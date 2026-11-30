import { APPROVED, DAYS, DAY_NAMES, TIMES, SCENARIOS, newCall, greeting, hear, endCall } from './engine.js';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));

let call, open = true, busy = false, token = 0, shownMessages = 0, shownEvents = 0;

// ---- static panels
$('approved').innerHTML = [
  ['Hours', APPROVED.hours], ['Location', APPROVED.address], ['Services', APPROVED.services], ['Changes', APPROVED.cancellation],
].map(([k, v]) => `<li><b>${k}</b><span>${v}</span></li>`).join('') +
  `<li class="no"><b>Not provided</b><span>${APPROVED.notProvided.join(', ')}. These go to a callback.</span></li>`;

$('scenarios').innerHTML = SCENARIOS.map((s) =>
  `<button type="button" class="pxd-record" data-id="${s.id}" aria-pressed="false"><strong>${s.title}</strong><span>${s.blurb}</span></button>`).join('');

function renderCalendar() {
  $('calendar').innerHTML = DAYS.map((d) => `<div class="day"><h4>${d}</h4>${TIMES.map((t) => {
    const slot = call.cal[d][t];
    return `<div class="s ${slot ? (slot.fresh ? 'new' : 'busy') : ''}" title="${DAY_NAMES[d]} ${t}${slot ? ' · ' + (slot.fresh ? slot.who : 'booked') : ' · free'}"></div>`;
  }).join('')}</div>`).join('');
}

// ---- transcript
function addMessage(m, typing = false) {
  const box = $('transcript');
  box.querySelector('.pxd-empty')?.remove();
  const el = document.createElement('div');
  el.className = `pxd-msg ${m.who}${typing ? ' typing' : ''}`;
  el.innerHTML = `<small>${m.who === 'ai' ? 'Receptionist' : 'Caller'}</small>`;
  const p = document.createElement('span'); p.textContent = typing ? 'is speaking…' : m.text; el.appendChild(p);
  box.appendChild(el); box.scrollTop = box.scrollHeight;
  return el;
}
function speak(text) {
  if (!$('read-aloud').checked || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

function renderLog() {
  const list = $('log');
  if (!call.events.length) { list.innerHTML = '<li class="empty">Actions appear here as the call goes on.</li>'; return; }
  list.innerHTML = call.events.map((e) => `<li class="${e.kind}">${e.text}</li>`).join('');
}
function renderChips() {
  $('chips').innerHTML = '';
  if (busy || call.done) return;
  for (const text of call.suggestions) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
    b.addEventListener('click', () => callerSays(text)); $('chips').appendChild(b);
  }
}
function renderSummary() {
  $('handoff').hidden = !call.summary;
  if (!call.summary) return;
  const s = call.summary;
  $('summary').innerHTML = [
    ['Caller', s.caller], ['Reason', s.reason], ['Outcome', s.outcome + (s.detail ? ` (${s.detail})` : '')],
    ['Next step', s.next], ['Attached', `Full transcript (${s.messages} lines)`],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
}
function setControls() {
  const locked = busy || call.done;
  $('say-input').disabled = locked; $('say-send').disabled = locked; $('end-call').disabled = call.done;
  const live = $('live');
  live.textContent = call.done ? 'Call ended' : 'Live'; live.className = 'pxd-live' + (call.done ? '' : ' on');
}

// reveal whatever the engine added since the last render, one message at a time
async function sync(myToken) {
  while (shownMessages < call.messages.length) {
    const m = call.messages[shownMessages++];
    if (m.who === 'ai') {
      const t = addMessage(m, true); await wait(550);
      if (myToken !== token) return;
      t.remove(); addMessage(m); speak(m.text);
    } else addMessage(m);
    if (shownEvents < call.events.length) { shownEvents = call.events.length; renderLog(); }
  }
  shownEvents = call.events.length; renderLog(); renderCalendar(); renderSummary(); renderChips(); setControls();
}

async function callerSays(text) {
  if (busy || call.done) return;
  busy = true; setControls(); renderChips();
  const myToken = token;
  hear(call, text);
  await sync(myToken);
  if (myToken !== token) return;
  busy = false; setControls(); renderChips();
  if (!call.done) $('say-input').focus();
}

function reset() {
  token++; speechSynthesis?.cancel?.();
  call = newCall({ open }); busy = false; shownMessages = 0; shownEvents = 0;
  $('transcript').innerHTML = '<div class="pxd-empty">Choose a call on the left, or type below as the caller.</div>';
  $('log').innerHTML = '<li class="empty">Actions appear here as the call goes on.</li>';
  $('handoff').hidden = true; $('chips').innerHTML = '';
  document.querySelectorAll('#scenarios [aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  renderCalendar(); setControls();
  $('live').textContent = 'Ready'; $('live').className = 'pxd-live';
}

async function startCall() {
  reset(); const myToken = token;
  greeting(call); busy = true; setControls(); await sync(myToken);
  if (myToken !== token) return;
  busy = false; setControls(); renderChips();
}

async function playScenario(id) {
  const sc = SCENARIOS.find((s) => s.id === id);
  setOffice(sc.open, false);
  await startCall(); const myToken = token;
  document.querySelector(`#scenarios [data-id="${id}"]`).setAttribute('aria-pressed', 'true');
  for (const line of sc.lines) {
    if (myToken !== token || call.done) return;
    await wait(700); if (myToken !== token) return;
    busy = true; setControls(); renderChips();
    hear(call, line); await sync(myToken); if (myToken !== token) return;
  }
  if (myToken !== token) return;
  if (!call.done) { await wait(600); endCall(call); await sync(myToken); }
  busy = false; setControls();
}

function setOffice(isOpen, restart = true) {
  open = isOpen;
  $('office-open').setAttribute('aria-pressed', String(isOpen)); $('office-closed').setAttribute('aria-pressed', String(!isOpen));
  if (restart) startCall();
}

// ---- events
$('scenarios').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) playScenario(b.dataset.id); });
$('office-open').addEventListener('click', () => setOffice(true));
$('office-closed').addEventListener('click', () => setOffice(false));
$('new-call').addEventListener('click', startCall);
$('end-call').addEventListener('click', async () => { if (call.done) return; token++; busy = false; endCall(call); await sync(token); });
$('say').addEventListener('submit', (e) => { e.preventDefault(); const v = $('say-input').value.trim(); if (!v) return; $('say-input').value = ''; callerSays(v); });

reset();
startCall();
