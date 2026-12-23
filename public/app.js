import { APPROVED, DAYS, DAY_NAMES, TIMES, SCENARIOS, newCall, greeting, hear, endCall } from './engine.js';
import { aiStatus, aiCall } from './ai-client.js';
import { heardAs } from './ai-rules.js';
import { voice } from './voice.js';

let AI = { live: false };

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const phone = document.querySelector('.vc-phone');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let call, open = true, busy = false, token = 0, shownMessages = 0, started = false;

// ---- static panels
$('approved').innerHTML = [
  ['Hours', APPROVED.hours], ['Location', APPROVED.address], ['Services', APPROVED.services], ['Changes', APPROVED.cancellation],
].map(([k, v]) => `<li><b>${k}</b><span>${v}</span></li>`).join('') +
  `<li class="no"><b>Not provided</b><span>${APPROVED.notProvided.join(', ')}. These go to a callback.</span></li>`;

$('scenarios').innerHTML = SCENARIOS.map((s) =>
  `<button type="button" data-id="${s.id}" aria-pressed="false"><strong>${s.title}</strong><span>${s.blurb}</span></button>`).join('');

function renderCalendar() {
  $('calendar').innerHTML = DAYS.map((d) => `<div class="day"><h4>${d}</h4>${TIMES.map((t) => {
    const slot = call.cal[d][t];
    return `<div class="s ${slot ? (slot.fresh ? 'new' : 'busy') : ''}" title="${DAY_NAMES[d]} ${t}${slot ? ' · ' + (slot.fresh ? esc(slot.who) : 'booked') : ' · free'}"></div>`;
  }).join('')}</div>`).join('');
}

// ---- transcript
function addMessage(m) {
  const box = $('transcript'), el = document.createElement('div'), who = document.createElement('small'), p = document.createElement('span');
  el.className = `pxd-msg ${m.who}`; who.textContent = m.who === 'ai' ? 'Receptionist' : 'Caller';
  // one span per word, so the words can appear as they are said
  p.append(...m.text.split(/(?<=\s)/).map((w) => { const s = document.createElement('span'); s.textContent = w; return s; }));
  el.append(who, p); box.append(el); box.scrollTop = box.scrollHeight;
  return [...p.children];
}
function paceWords(words, ms) {
  if (reduce.matches) return;
  const total = words.reduce((n, w) => n + w.textContent.length, 0); let at = 0;
  for (const w of words) { w.animate([{ opacity: .18 }, { opacity: 1 }], { duration: 220, delay: at / total * ms * .88, fill: 'backwards' }); at += w.textContent.length; }
}

function renderLog() {
  const list = $('log'); if (!call.events.length) { list.innerHTML = '<li class="empty">Actions appear here as the call goes on.</li>'; return; }
  list.querySelector('.empty')?.remove();
  for (const e of call.events.slice(list.children.length)) { const li = document.createElement('li'); li.className = `${e.kind || ''} in`; li.textContent = e.text; list.append(li); if (e.kind === 'success') window.PXT?.ringFrom(li, true, 700); }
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
  const box = $('handoff'), first = box.hidden && call.summary; box.hidden = !call.summary;
  if (!call.summary) return;
  if (first && !reduce.matches) box.animate([{ opacity: 0, transform: 'translateX(-60px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.22,1,.36,1)' });
  const s = call.summary;
  $('summary').innerHTML = [
    ['Caller', s.caller], ['Reason', s.reason], ['Outcome', s.outcome + (s.detail ? ` (${s.detail})` : '')],
    ['Next step', s.next], ['Attached', `Full transcript (${s.messages} lines)`],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
}
function setControls() {
  const locked = busy || call.done;
  $('say-input').disabled = locked; $('say-send').disabled = locked; $('end-call').disabled = call.done;
  phone.dataset.state = call.done ? 'done' : started ? 'live' : 'idle'; $('new-call').textContent = call.done ? 'Start a new call' : 'Call the clinic'; showState(); $('transcript').scrollTop = 1e6;
}

// Say whatever the engine added since the last render, one line at a time. A line the visitor typed is shown, not spoken.
async function sync(myToken, typed = false) {
  while (shownMessages < call.messages.length) {
    const m = call.messages[shownMessages++], words = addMessage(m);
    if (m.who === 'ai' || !typed) {
      const said = voice.say(m.who, m.text, (ms) => paceWords(words, ms)); showState(); draw(); await said; showState();
      if (myToken !== token) return;
      await wait(m.who === 'ai' ? 260 : 420); if (myToken !== token) return;
    } else { renderLog(); await wait(320); if (myToken !== token) return; }
  }
  renderLog(); renderCalendar(); renderSummary(); renderChips(); setControls();
}
function showState() {
  const live = $('live'), on = started && !call.done;
  live.textContent = !started ? 'Ready' : call.done ? 'Call ended' : voice.speaker === 'ai' ? 'Receptionist is speaking' : voice.speaker === 'caller' ? 'Caller is speaking' : busy ? 'Listening' : 'Your turn';
  live.className = 'pxd-live' + (on ? ' on' : '');
}

// ---- the pixel display: columns of squares that move with the voice
const wave = $('wave'), ink = wave.getContext('2d'); let drawing = 0;
function draw() { if (!drawing) drawing = requestAnimationFrame(frame); }
function frame(t) {
  drawing = 0; const d = Math.min(2, devicePixelRatio || 1), w = wave.clientWidth, h = wave.clientHeight; if (!w || !h) return;
  if (wave.width !== Math.round(w * d) || wave.height !== Math.round(h * d)) { wave.width = Math.round(w * d); wave.height = Math.round(h * d); }
  ink.setTransform(d, 0, 0, d, 0, 0); ink.clearRect(0, 0, w, h);
  const size = 9, gap = 5, step = size + gap, cols = Math.floor((w - 40) / step) | 1, rows = Math.max(3, Math.floor((h - 14) / step) | 1), mid = (rows - 1) / 2, x0 = (w - cols * step + gap) / 2, y0 = started ? (h - rows * step + gap) / 2 : 8;
  const levels = reduce.matches && voice.speaker ? Array.from({ length: cols }, (_, i) => 1 - Math.abs(i - cols / 2) / cols * 1.4) : voice.levels(cols, t), idle = !started && !reduce.matches;
  for (let i = 0; i < cols; i++) {
    const v = levels ? levels[i] : idle ? .16 + .5 * Math.max(0, Math.sin(t / 700 - Math.abs(i - (cols - 1) / 2) * .34)) ** 3 : 0;
    for (let j = 0; j < (started ? rows : Math.min(rows, 15)); j++) {
      const m = started ? mid : (Math.min(rows, 15) - 1) / 2, lit = Math.abs(j - m) <= v * (m + .4);
      ink.fillStyle = lit ? (voice.speaker === 'caller' ? '#dfeceb' : '#f3b63f') : '#ffffff12'; ink.globalAlpha = lit ? Math.max(.45, 1 - Math.abs(j - m) / (m + 1)) : 1; ink.fillRect(x0 + i * step, y0 + j * step, size, size);
    }
  }
  ink.globalAlpha = 1; if ((voice.speaker && !reduce.matches) || (idle && !document.hidden)) draw();
}
new ResizeObserver(draw).observe(wave); document.addEventListener('visibilitychange', draw);

async function callerSays(text, typed = false) {
  if (busy || call.done) return;
  busy = true; setControls(); renderChips();
  const myToken = token;
  let heard = null;
  if (typed && AI.live) {
    try { const r = await aiCall({ task: 'hear', text, stage: call.stage, offered: call.offered }); heard = heardAs(r.result, text, call.stage); } catch { /* the rules read the words as they are */ }
    if (myToken !== token) return;
  }
  hear(call, text, heard);
  await sync(myToken, true);
  if (myToken !== token) return;
  busy = false; setControls(); renderChips();
  if (!call.done && matchMedia('(hover: hover)').matches) $('say-input').focus({ preventScroll: true });
}

function reset() {
  token++; voice.stop(); started = false;
  call = newCall({ open }); busy = false; shownMessages = 0;
  $('transcript').replaceChildren();
  $('log').innerHTML = '<li class="empty">Actions appear here as the call goes on.</li>';
  $('handoff').hidden = true; $('chips').innerHTML = '';
  document.querySelectorAll('#scenarios [aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  renderCalendar(); setControls();
  draw();
}

async function startCall(scenario) {
  reset(); const myToken = token; voice.unlock(scenario); started = true;
  greeting(call); busy = true; setControls(); await sync(myToken);
  if (myToken !== token) return;
  busy = !!scenario; setControls(); if (!scenario) renderChips();
}

async function playScenario(id) {
  const sc = SCENARIOS.find((s) => s.id === id);
  setOffice(sc.open, false);
  const begun = startCall(sc), myToken = token;
  document.querySelector(`#scenarios [data-id="${id}"]`).setAttribute('aria-pressed', 'true');
  const r = phone.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight + 40) phone.scrollIntoView({ block: 'center', behavior: reduce.matches ? 'auto' : 'smooth' });
  await begun;
  for (const line of sc.lines) {
    if (myToken !== token || call.done) return;
    await wait(260); if (myToken !== token) return;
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
  if (restart) reset();
}

// ---- events
$('scenarios').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) playScenario(b.dataset.id); });
$('office-open').addEventListener('click', () => setOffice(true));
$('office-closed').addEventListener('click', () => setOffice(false));
$('new-call').addEventListener('click', () => startCall());
$('sound').addEventListener('click', () => { voice.set(!voice.on); $('sound').textContent = voice.on ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', String(voice.on)); });
$('end-call').addEventListener('click', async () => { if (call.done) return; token++; voice.stop(); busy = false; endCall(call); await sync(token); });
$('say').addEventListener('submit', (e) => { e.preventDefault(); const v = $('say-input').value.trim(); if (!v) return; $('say-input').value = ''; callerSays(v, true); });

// speak instead of typing, where the browser supports it
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Recognition) {
  const mic = document.createElement('button'); mic.type = 'button'; mic.id = 'mic'; mic.className = $('say-send').className; mic.textContent = 'Speak';
  $('say-send').after(mic);
  mic.addEventListener('click', () => {
    if (busy || call.done) return;
    const rec = new Recognition(); const myToken = token; rec.lang = 'en-GB';
    mic.textContent = 'Listening…'; mic.disabled = true;
    rec.onresult = (e) => { if (myToken === token) callerSays(e.results[0][0].transcript.slice(0, 300), true); };
    rec.onend = () => { mic.textContent = 'Speak'; mic.disabled = false; };
    rec.start();
  });
}
aiStatus().then((s) => {
  AI = s;
  const badge = document.createElement('span'); badge.textContent = s.live ? `AI on · ${s.label}` : 'AI off · built-in rules';
  badge.className = 'vc-ai'; badge.style.cssText = 'font-size:12px;font-weight:600;padding:3px 9px;border-radius:99px;border:1px solid currentColor;margin-left:auto;white-space:nowrap';
  $('sound').before(badge);
});

reset();
speechSynthesis?.getVoices?.();
