// Pixel AI Solutions: voice receptionist demo engine.
// Fixed rules on sample data. No AI model, phone line, calendar or network is used. Everything runs in the browser.

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const DAY_NAMES = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday' };
export const TODAY = 'Mon';
export const TIMES = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30'];

export const SERVICES = {
  checkup: { label: 'check-up', minutes: 30, slots: 1 },
  followup: { label: 'follow-up visit', minutes: 30, slots: 1 },
  assessment: { label: 'full assessment', minutes: 60, slots: 2 },
};

// What the receptionist is allowed to say. Anything not listed here (prices, insurance, advice) is never guessed.
export const APPROVED = {
  business: 'Northwind Clinic',
  hours: 'We are open Monday to Friday, 9:00 am to 5:00 pm.',
  address: 'We are at 12 Harbour Street, second floor. There is public parking next to the building.',
  services: 'We offer check-ups (30 minutes), follow-up visits (30 minutes) and full assessments (60 minutes).',
  cancellation: 'Appointments can be moved or cancelled up to 24 hours before the visit.',
  notProvided: ['Pricing and fees', 'Insurance questions', 'Medical advice'],
};

const BOOKED_AT_START = {
  Mon: ['09:00', '10:30', '14:00'],
  Tue: ['10:00', '10:30', '15:00'],
  Wed: ['09:30', '13:00', '14:30'],
  Thu: ['11:00'],
  Fri: ['09:00', '09:30', '14:00'],
};

export function freshCalendar() {
  const cal = {};
  for (const d of DAYS) { cal[d] = {}; for (const t of TIMES) cal[d][t] = null; }
  for (const [d, list] of Object.entries(BOOKED_AT_START)) for (const t of list) cal[d][t] = { who: 'Booked', fresh: false };
  return cal;
}

export function fmtTime(t) {
  const [h, m] = t.split(':').map(Number);
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
const dayTime = (d, t) => `${d} ${fmtTime(t)}`;
const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

// ---- calendar checks (the "tool" the receptionist calls)
export function isFree(cal, day, time, slots) {
  const i = TIMES.indexOf(time);
  if (i < 0 || i + slots > TIMES.length) return false;
  for (let k = 0; k < slots; k++) if (cal[day][TIMES[i + k]]) return false;
  return true;
}
export function freeStarts(cal, day, slots, part) {
  return TIMES.filter((t) => isFree(cal, day, t, slots) && (part === 'am' ? mins(t) < 720 : part === 'pm' ? mins(t) >= 720 : true));
}
function spread(list, n = 3) {              // earliest, middle and latest: a useful spread of choices
  if (list.length <= n) return list;
  return [list[0], list[Math.floor((list.length - 1) / 2)], list[list.length - 1]];
}
function nearest(cal, day, slots, wanted, n = 3) {
  const all = freeStarts(cal, day, slots);
  if (!wanted) return all.slice(0, n);
  return all.sort((a, b) => Math.abs(mins(a) - mins(wanted)) - Math.abs(mins(b) - mins(wanted)) || mins(a) - mins(b)).slice(0, n).sort((a, b) => mins(a) - mins(b));
}
function nextDayWithRoom(cal, from, slots, part) {
  for (let i = DAYS.indexOf(from) + 1; i < DAYS.length; i++) if (freeStarts(cal, DAYS[i], slots, part).length) return DAYS[i];
  return null;
}
export function book(cal, day, time, slots, who) {
  const i = TIMES.indexOf(time);
  for (let k = 0; k < slots; k++) cal[day][TIMES[i + k]] = { who, fresh: true };
}

// ---- reading the caller's words
const rx = {
  emergency: /\b(emergency|urgent|severe|bleeding|chest pain|can'?t breathe|unconscious|ambulance|heart attack|overdose)\b/i,
  person: /\b(speak to|talk to|real person|human|someone|somebody|receptionist|manager|representative|operator|front desk|put me through|transfer)\b/i,
  price: /\b(price|prices|cost|costs|how much|fee|fees|charge|charges|insurance|cover(ed|age)?|quote|discount|payment plan)\b/i,
  hours: /\b(hours|open|opening|close|closing|closed|when are you)\b/i,
  address: /\b(where|address|located|location|directions|parking|find you)\b/i,
  services: /\b(what do you (offer|do)|services|treatments|what can you)\b/i,
  cancelPolicy: /\b(cancellation policy|cancel(l)?ing|late cancel|policy)\b/i,
  change: /\b(reschedule|cancel|move my|change my|existing appointment|my booking)\b/i,
  book: /\b(book|appointment|appt|schedule|slot|available|availability|come in|visit|see (a|the) (doctor|nurse|clinician)|check-?up|assessment|follow-?up)\b/i,
  yes: /^(yes|yeah|yep|yup|ok|okay|sure|please|that works|sounds good|perfect|go ahead|that one|works for me|fine)\b/i,
  no: /^(no|nope|nah|not really|none|that'?s all|that is all|nothing|no thanks|no thank you)\b/i,
  thanks: /\b(thanks|thank you|cheers|bye|goodbye)\b/i,
};

function parseService(text) {
  if (/\bfull\b|assessment|60 ?min|an hour|one hour/i.test(text)) return 'assessment';
  if (/follow-?up|follow up|review visit|come back/i.test(text)) return 'followup';
  if (/check-?up|check up|routine|general visit|general appointment/i.test(text)) return 'checkup';
  return null;
}
function parseDay(text) {
  const t = text.toLowerCase();
  const map = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri' };
  const m = t.match(/\b(mon|tue|wed|thu|fri)(?:day|sday|nesday|rsday)?\b/);
  if (m) return map[m[1]];
  if (/\btoday\b/.test(t)) return TODAY;
  if (/\btomorrow\b/.test(t)) return DAYS[DAYS.indexOf(TODAY) + 1];
  if (/\b(saturday|sunday|sat|sun|weekend)\b/.test(t)) return 'weekend';
  return null;
}
function parseTime(text) {
  const t = text.toLowerCase();
  let m = t.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)\b/);
  if (m) {
    let h = Number(m[1]); const min = Number(m[2] || 0); const pm = m[3].startsWith('p');
    if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12;
    return normalise(h, min);
  }
  m = t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m) { let h = Number(m[1]); const min = Number(m[2]); if (h >= 1 && h <= 6) h += 12; return normalise(h, min); }
  m = t.match(/\bat (\d{1,2})\b/);
  if (m) { let h = Number(m[1]); if (h >= 1 && h <= 6) h += 12; return normalise(h, 0); }
  if (/\bnoon\b/.test(t)) return '12:00';
  return null;
}
function normalise(h, min) {
  const snapped = min >= 45 ? 0 : min >= 15 ? 30 : 0;
  const hh = min >= 45 ? h + 1 : h;
  const s = `${String(hh).padStart(2, '0')}:${String(snapped).padStart(2, '0')}`;
  return TIMES.includes(s) ? s : `off:${s}`;
}
function parsePart(text) { return /\bmorning\b/i.test(text) ? 'am' : /\b(afternoon|evening|after lunch)\b/i.test(text) ? 'pm' : null; }

const NOT_NAMES = new Set(['yes', 'no', 'ok', 'okay', 'thanks', 'thank', 'hello', 'hi', 'hey', 'sure', 'please', 'bye', 'what', 'why', 'how', 'when', 'where']);
function parseName(text, strict) {
  let s = text.trim();
  const m = s.match(/(?:my name is|this is|i am|i'm|it's|its|name's|call me)\s+(.+)$/i);
  if (m) s = m[1];
  else if (!strict) return null;
  s = s.replace(/[.!?,]+$/g, '').replace(/^(yes|yeah|sure|ok|okay)[, ]+/i, '').replace(/\s+(please|thanks|thank you)$/i, '').trim();
  if (!/^[A-Za-z][A-Za-z'’.-]*(\s+[A-Za-z][A-Za-z'’.-]*){0,3}$/.test(s)) return null;
  if (s.split(/\s+/).some((w) => NOT_NAMES.has(w.toLowerCase()))) return null;
  return s.replace(/\b([a-z])/g, (c) => c.toUpperCase());
}
function ordinalChoice(text, n) {
  if (/\b(first|1st|earliest|earlier|the former)\b/i.test(text)) return 0;
  if (/\b(second|2nd|middle)\b/i.test(text) && n > 1) return 1;
  if (/\b(third|3rd|last|latest|later|the latter)\b/i.test(text)) return n - 1;
  return null;
}

// ---- a call
export function newCall({ open = true } = {}) {
  return {
    open, cal: freshCalendar(), stage: 'greet', booking: { service: null, day: null, time: null, part: null, name: null },
    offered: [], reason: null, callbackTopic: null, name: null, outcome: null, messages: [], events: [], suggestions: [], done: false, summary: null,
  };
}
const say = (s, text) => s.messages.push({ who: 'ai', text });
const log = (s, text, kind = 'info') => s.events.push({ text, kind });

export function greeting(s) {
  say(s, s.open ? `Hello, you've reached ${APPROVED.business}. I'm the virtual receptionist. How can I help?`
    : `Hello, you've reached ${APPROVED.business}. The office is closed right now, but I can still book appointments and take messages. What can I do for you?`);
  s.stage = 'idle'; s.suggestions = ['I\'d like to book a check-up', 'What are your opening hours?', 'How much is a full assessment?', 'Can I speak to a person?'];
  return s;
}

// heard: an optional plain restatement of the caller's words (from the AI); the transcript keeps what was said
export function hear(s, raw, heard) {
  const said = String(raw || '').trim();
  if (!said || s.done) return s;
  s.messages.push({ who: 'caller', text: said });
  s.suggestions = [];
  return handle(s, rx.emergency.test(said) ? said : heard || said);
}

function handle(s, text) {

  // urgent matters always go to a person first
  if (rx.emergency.test(text)) return urgent(s);

  // slot-filling stages take priority over keyword intents
  if (s.stage === 'callback_name') return takeCallbackName(s, text);
  if (s.stage === 'ask_name') {
    if (rx.person.test(text) && !parseName(text, true)) return wantsPerson(s);
    return takeBookingName(s, text);
  }
  if (s.stage === 'closing') return closing(s, text);

  if (rx.person.test(text)) return wantsPerson(s);
  if (rx.price.test(text)) return needsCallback(s, 'Pricing question', 'I don\'t have pricing in the information I\'m approved to share, and I don\'t want to guess a number.');
  if (rx.change.test(text)) return needsCallback(s, 'Change or cancel an existing appointment', 'I can\'t see existing bookings from this call, so I\'ll have the team confirm that for you.');

  const inBooking = ['ask_service', 'ask_when', 'offer'].includes(s.stage);
  if (rx.book.test(text) || inBooking || parseDay(text) || parseTime(text)) return bookingTurn(s, text);

  if (rx.hours.test(text)) return info(s, 'opening hours', APPROVED.hours);
  if (rx.address.test(text)) return info(s, 'location', APPROVED.address);
  if (rx.services.test(text)) return info(s, 'services', APPROVED.services);
  if (rx.cancelPolicy.test(text)) return info(s, 'cancellation policy', APPROVED.cancellation);
  if (rx.thanks.test(text)) { say(s, 'You\'re welcome. Goodbye.'); return finish(s, s.outcome || 'info'); }
  return needsCallback(s, 'Question outside approved information', 'I\'m not sure about that one, and I only answer from the information my clinic has approved.');
}

function info(s, topic, answer) {
  log(s, `Looked up approved information: ${topic}`);
  say(s, `${answer} Is there anything else I can help with?`);
  s.reason = s.reason || `Asked about ${topic}`;
  s.stage = 'closing'; s.suggestions = ['I\'d like to book a check-up', 'No, that\'s all'];
  if (!s.outcome) s.outcome = 'info';
  return s;
}

function closing(s, text) {
  if (rx.no.test(text) || rx.thanks.test(text)) { say(s, 'Thanks for calling. Goodbye.'); return finish(s, s.outcome || 'info'); }
  s.stage = 'idle';
  return handle(s, text);
}

function urgent(s) {
  log(s, 'Urgent wording detected: the team is alerted and no advice is given', 'alert');
  say(s, 'That sounds urgent. I can\'t give medical advice. If someone is in danger, please call your local emergency number now. I\'m alerting our team to call you straight away.');
  s.reason = 'Urgent: caller needs a person now';
  return finish(s, 'urgent');
}

function wantsPerson(s) {
  if (s.open) {
    log(s, 'Transferred the call to the front desk, with a summary');
    say(s, 'Of course. I\'ll transfer you to the front desk now. I\'m sending them a short summary so you don\'t have to repeat yourself.');
    s.reason = s.reason || 'Asked for a person';
    return finish(s, 'transfer');
  }
  s.reason = s.reason || 'Asked for a person (office closed)';
  s.callbackTopic = 'Asked to speak to a person';
  s.stage = 'callback_name';
  log(s, 'Office closed: offered a callback instead of a transfer');
  say(s, 'The office is closed right now. I can book a callback for when we open at 9:00 am. May I have your name?');
  return s;
}

function needsCallback(s, topic, why) {
  log(s, topic === 'Pricing question' ? 'Pricing is not in the approved information: callback requested, no number given' : `Outside approved information (${topic.toLowerCase()}): callback requested`, 'alert');
  s.callbackTopic = topic; s.reason = s.reason || topic; s.stage = 'callback_name';
  say(s, `${why} I can have the team call you back with the right answer. May I have your name?`);
  return s;
}
function takeCallbackName(s, text) {
  const name = parseName(text, true);
  if (!name) { say(s, 'Sorry, I didn\'t catch your name. Could you say just your name?'); return s; }
  s.name = name;
  log(s, `Callback logged for ${name}: ${s.callbackTopic}`);
  say(s, `Thanks, ${name.split(' ')[0]}. I've logged a callback and told the team why you called (${s.callbackTopic.toLowerCase()}). They'll ring you back on this number.`);
  return finish(s, 'callback');
}

// ---- booking
function bookingTurn(s, text) {
  const b = s.booking; const svc = parseService(text); const day = parseDay(text); const time = parseTime(text); const part = parsePart(text);
  if (svc) b.service = svc;
  if (day === 'weekend') { say(s, 'We\'re closed at weekends. I can offer Monday to Friday. Which day suits you?'); s.stage = 'ask_when'; s.suggestions = ['Wednesday afternoon', 'Friday morning']; return s; }
  if (day) b.day = day;
  if (part) b.part = part;
  if (time) b.time = time;
  s.reason = s.reason && s.reason !== 'Asked about opening hours' ? s.reason : 'Wants to book an appointment';

  // a reply to an offer: "yes", "the second one", "3:30"
  if (s.stage === 'offer' && s.offered.length) {
    const idx = ordinalChoice(text, s.offered.length);
    if (idx !== null) { b.time = s.offered[idx]; }
    else if (rx.yes.test(text) && s.offered.length === 1) { b.time = s.offered[0]; }
    else if (b.time && !s.offered.includes(b.time) && !String(b.time).startsWith('off:')) { /* a different time: checked below */ }
    else if (!b.time && !day && !part) { say(s, `Which would you like: ${listTimes(s.offered)}?`); s.suggestions = s.offered.map(fmtTime); return s; }
  }

  if (!b.service) { s.stage = 'ask_service'; say(s, 'Happy to help. Is that a check-up, a follow-up visit, or a full assessment?'); s.suggestions = ['A check-up', 'A follow-up visit', 'A full assessment']; return s; }
  const svcInfo = SERVICES[b.service];
  if (!b.day) { s.stage = 'ask_when'; say(s, `A ${svcInfo.label} takes ${svcInfo.minutes} minutes. Which day works for you?`); s.suggestions = ['Tomorrow', 'Wednesday afternoon', 'Friday morning']; return s; }

  if (b.time && String(b.time).startsWith('off:')) {
    const alt = nearest(s.cal, b.day, svcInfo.slots, b.time.slice(4), 3); b.time = null;
    log(s, 'Checked the calendar: that time is outside our booking slots');
    return offer(s, alt, 'We book on the hour and half hour, within opening hours.');
  }

  if (!b.time) {
    log(s, `Checked the calendar: ${DAY_NAMES[b.day]} availability`);
    const opts = spread(freeStarts(s.cal, b.day, svcInfo.slots, b.part));
    if (!opts.length) return nextDay(s, svcInfo, b.part);
    return offer(s, opts, null);
  }

  if (!isFree(s.cal, b.day, b.time, svcInfo.slots)) {
    log(s, `Checked the calendar: ${dayTime(b.day, b.time)} is already booked, nothing double-booked`, 'alert');
    const alt = nearest(s.cal, b.day, svcInfo.slots, b.time, 3); const wanted = b.time; b.time = null;
    if (!alt.length) return nextDay(s, svcInfo, b.part);
    return offer(s, alt, `${fmtTime(wanted)} has just been taken.`);
  }

  log(s, `Checked the calendar: ${dayTime(b.day, b.time)} is free for ${svcInfo.minutes} minutes`);
  s.stage = 'ask_name';
  say(s, `${DAY_NAMES[b.day]} at ${fmtTime(b.time)} is free. May I have your name to book it?`);
  return s;
}
function listTimes(list) { const f = list.map(fmtTime); return f.length === 1 ? f[0] : f.slice(0, -1).join(', ') + ' or ' + f[f.length - 1]; }
function offer(s, opts, lead) {
  const b = s.booking; s.offered = opts; s.stage = 'offer';
  if (!opts.length) return nextDay(s, SERVICES[b.service], b.part);
  s.suggestions = opts.map(fmtTime);
  say(s, `${lead ? lead + ' ' : ''}On ${DAY_NAMES[b.day]} I can offer ${listTimes(opts)}. Which would you like?`);
  return s;
}
function nextDay(s, svcInfo, part) {
  const b = s.booking; const nd = nextDayWithRoom(s.cal, b.day, svcInfo.slots, part) || nextDayWithRoom(s.cal, b.day, svcInfo.slots, null);
  if (!nd) { return needsCallback(s, 'Booking: no availability this week', 'We\'re fully booked this week.'); }
  const opts = spread(freeStarts(s.cal, nd, svcInfo.slots, part)); const was = b.day; b.day = nd;
  const list = opts.length ? opts : spread(freeStarts(s.cal, nd, svcInfo.slots));
  return offer(s, list, `${DAY_NAMES[was]} is full. The next opening is ${DAY_NAMES[nd]}.`);
}
function takeBookingName(s, text) {
  const name = parseName(text, true);
  if (!name) { say(s, 'Sorry, I didn\'t catch that. Could you tell me your name?'); return s; }
  const b = s.booking; const svc = SERVICES[b.service];
  if (!isFree(s.cal, b.day, b.time, svc.slots)) { b.time = null; s.stage = 'offer'; return bookingTurn(s, ''); }  // safety net: re-check before writing
  book(s.cal, b.day, b.time, svc.slots, name); b.name = name; s.name = name;
  log(s, `Booked: ${name}, ${svc.label}, ${dayTime(b.day, b.time)}`, 'success');
  log(s, 'Calendar updated and the front desk notified');
  say(s, `You're booked, ${name.split(' ')[0]}: a ${svc.label} on ${DAY_NAMES[b.day]} at ${fmtTime(b.time)}. Our team has the details. Is there anything else?`);
  s.outcome = 'booked'; s.stage = 'closing'; s.suggestions = ['No, that\'s all'];
  return s;
}

function finish(s, outcome) {
  s.outcome = outcome; s.done = true; s.stage = 'done'; s.suggestions = [];
  s.summary = summary(s);
  log(s, 'Summary and transcript sent to the team', 'success');
  return s;
}

export function endCall(s) { if (!s.done) { s.messages.push({ who: 'ai', text: 'Thanks for calling. Goodbye.' }); return finish(s, s.outcome || 'info'); } return s; }

export function summary(s) {
  const b = s.booking; const svc = b.service && SERVICES[b.service];
  const when = b.day && b.time && !String(b.time).startsWith('off:') ? dayTime(b.day, b.time) : null;
  const out = {
    booked: { outcome: 'Appointment booked', next: 'Nothing to do. It is in the calendar.' },
    callback: { outcome: 'Callback requested', next: 'Call the caller back with the answer.' },
    transfer: { outcome: 'Transferred to the front desk', next: 'Caller is already on the line with a person.' },
    urgent: { outcome: 'Urgent: needs a person now', next: 'Call the caller immediately.' },
    info: { outcome: 'Question answered from approved information', next: 'No action needed.' },
  }[s.outcome] || { outcome: 'Call ended', next: 'No action needed.' };
  return {
    caller: s.name || 'Not given',
    reason: s.outcome === 'booked' && svc ? `Book a ${svc.label}` : (s.callbackTopic || s.reason || 'General enquiry'),
    outcome: out.outcome, detail: s.outcome === 'booked' && when ? `${svc.label}, ${when}` : null, next: out.next,
    messages: s.messages.length,
  };
}

export function transcriptText(s) { return s.messages.map((m) => `${m.who === 'ai' ? 'Receptionist' : 'Caller'}: ${m.text}`).join('\n'); }

// ---- guided calls (the caller's lines, played one by one)
export const SCENARIOS = [
  { id: 'book', title: 'Book an appointment', blurb: 'Asks for a time, picks a slot, gives a name.', open: true,
    lines: ['Hi, I\'d like to book a check-up', 'Wednesday afternoon', '3:30 please', 'Sara Khan', 'No, that\'s all'] },
  { id: 'taken', title: 'The slot is already taken', blurb: 'Asks for a time that is booked. Nothing is double-booked.', open: true,
    lines: ['Hello, can I book a follow-up on Tuesday at 10am?', 'The first one', 'Omar Ali', 'No thanks'] },
  { id: 'price', title: 'Asks for a price', blurb: 'Pricing is not in the approved information, so no number is made up.', open: true,
    lines: ['How much does a full assessment cost?', 'Layla Hassan'] },
  { id: 'person', title: 'Wants a person', blurb: 'Transfers with a summary. After hours, it books a callback.', open: true,
    lines: ['Can I speak to a real person please?'] },
  { id: 'urgent', title: 'Something urgent', blurb: 'No advice. The team is alerted straight away.', open: true,
    lines: ['I have severe bleeding and I need help'] },
  { id: 'afterhours', title: 'Calls after hours', blurb: 'The office is closed. It still books, or logs a callback.', open: false,
    lines: ['Hi, can I book a full assessment on Friday morning?', 'The second one', 'Priya Nair', 'That\'s all'] },
];
