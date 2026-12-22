import { DAY_NAMES, fmtTime, TIMES } from './engine.js';

// Turns the AI's labels into a phrase from a fixed vocabulary that the rules already understand.
// No AI wording is ever spoken. Returns null when the caller's own words should be used.
const PHRASE = { yes: 'yes', no: 'no thanks', person: 'speak to a person', price: 'how much', change: 'reschedule', urgent: 'emergency', hours: 'opening hours', address: 'address', services: 'what services', policy: 'cancellation policy' };
const SERVICE = { checkup: 'a check-up', followup: 'a follow-up', assessment: 'a full assessment' };
const ORDER = ['first', 'second', 'third'];

export function heardAs(r, said, stage) {
  const intent = r?.intent;
  if (intent === 'urgent') return PHRASE.urgent;
  const name = String(r?.name ?? '').trim();
  const nameOk = name && said.toLowerCase().includes(name.toLowerCase()) && /^[A-Za-z][A-Za-z'’.-]*( [A-Za-z][A-Za-z'’.-]*){0,3}$/.test(name);
  if (stage === 'ask_name' || stage === 'callback_name') return intent === 'person' ? PHRASE.person : nameOk ? `my name is ${name}` : null;
  if (stage === 'offer' && intent === 'choice' && ORDER[r.choice - 1]) return `the ${ORDER[r.choice - 1]} one`;
  if (intent === 'book' || intent === 'choice') {
    const bits = [
      SERVICE[r.service], r.day === 'weekend' ? 'saturday' : DAY_NAMES[r.day],
      /^\d\d:\d\d$/.test(r.time) && TIMES.includes(r.time) ? `at ${fmtTime(r.time)}` : null,
      r.part === 'am' ? 'morning' : r.part === 'pm' ? 'afternoon' : null,
    ].filter(Boolean);
    // a time the diary does not offer is left to the rules, which explain the booking slots
    return r.time && !TIMES.includes(r.time) ? null : ['book', ...bits].join(' ');
  }
  return PHRASE[intent] ?? null;
}
