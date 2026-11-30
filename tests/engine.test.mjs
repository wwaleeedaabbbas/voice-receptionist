import test from 'node:test';
import assert from 'node:assert/strict';
import { newCall, greeting, hear, endCall, SCENARIOS, freeStarts, isFree, TIMES, DAYS, SERVICES } from '../public/engine.js';

const call = (opts) => greeting(newCall(opts));
const say = (s, ...lines) => { for (const l of lines) hear(s, l); return s; };
const last = (s) => s.messages.filter((m) => m.who === 'ai').at(-1).text;
const bookedCount = (cal) => DAYS.reduce((n, d) => n + TIMES.filter((t) => cal[d][t]).length, 0);

test('books an appointment end to end and writes it to the calendar', () => {
  const s = call();
  say(s, "Hi, I'd like to book a check-up", 'Wednesday afternoon');
  assert.match(last(s), /Wednesday I can offer/);
  const offered = s.offered.slice();
  assert.equal(offered.length, 3);
  assert.ok(offered[0] < offered[1] && offered[1] < offered[2], 'times are ordered');
  assert.ok(offered[2] >= '15:00', 'the spread reaches the late afternoon, not just the start of the window');
  say(s, '3:30 please');
  assert.match(last(s), /free\. May I have your name/);
  say(s, 'Sara Khan');
  assert.equal(s.outcome, 'booked');
  assert.equal(s.cal.Wed['15:30'].who, 'Sara Khan');
  assert.match(last(s), /You're booked, Sara/);
});

test('never double-books a taken slot and offers nearby alternatives', () => {
  const s = call();
  const before = bookedCount(s.cal);
  say(s, 'Can I book a follow-up on Tuesday at 10am?');
  assert.match(last(s), /10:00 am has just been taken/);
  assert.equal(bookedCount(s.cal), before, 'calendar unchanged');
  assert.match(s.events.map((e) => e.text).join('|'), /nothing double-booked/);
  say(s, 'The first one', 'Omar Ali');
  assert.equal(s.outcome, 'booked');
  assert.equal(bookedCount(s.cal), before + 1);
});

test('a 60-minute visit needs two consecutive free slots', () => {
  const s = call();
  // Wed 13:00 is booked, so a 60-minute visit cannot start at 12:30 even though 12:30 itself is free
  assert.equal(isFree(s.cal, 'Wed', '12:30', 1), true);
  assert.equal(isFree(s.cal, 'Wed', '12:30', SERVICES.assessment.slots), false);
  assert.ok(!freeStarts(s.cal, 'Wed', 2).includes('12:30'));
  assert.ok(!freeStarts(s.cal, 'Mon', 2).includes('16:30'), 'cannot run past closing');
  say(s, 'I need a full assessment on Friday morning', 'The second one', 'Priya Nair');
  assert.equal(s.outcome, 'booked');
  const taken = TIMES.filter((t) => s.cal.Fri[t]?.who === 'Priya Nair');
  assert.equal(taken.length, 2);
});

test('pricing is never guessed: a callback is logged and no amount is spoken', () => {
  const s = call();
  say(s, 'How much does a full assessment cost?');
  assert.doesNotMatch(last(s), /[$£€]|\b\d+\s?(dollars|pounds|euros)\b/i);
  assert.match(last(s), /don't have pricing/);
  say(s, 'Layla Hassan');
  assert.equal(s.outcome, 'callback');
  assert.equal(s.done, true);
  assert.match(s.events.map((e) => e.text).join('|'), /Pricing is not in the approved information/);
  assert.equal(s.summary.reason, 'Pricing question');
});

test('urgent wording alerts the team and gives no medical advice', () => {
  const s = call();
  say(s, 'I have severe bleeding and I need help');
  assert.equal(s.outcome, 'urgent');
  assert.match(last(s), /can't give medical advice/);
  assert.match(last(s), /emergency number/);
  assert.equal(s.summary.next, 'Call the caller immediately.');
});

test('asking for a person transfers when open and takes a callback when closed', () => {
  const open = say(call({ open: true }), 'Can I speak to a real person?');
  assert.equal(open.outcome, 'transfer');
  const closed = say(call({ open: false }), 'Can I speak to a real person?');
  assert.equal(closed.done, false);
  assert.match(last(closed), /closed right now/);
  say(closed, 'Ahmed Raza');
  assert.equal(closed.outcome, 'callback');
});

test('opening hours come from the approved information', () => {
  const s = say(call(), 'What are your opening hours?');
  assert.match(last(s), /Monday to Friday, 9:00 am to 5:00 pm/);
  assert.match(s.events[0].text, /approved information: opening hours/);
});

test('unknown questions are not answered: callback instead', () => {
  const s = say(call(), 'Do you treat sports injuries from last year?');
  assert.match(last(s), /only answer from the information/);
  assert.equal(s.stage, 'callback_name');
});

test('after hours it can still book', () => {
  const s = call({ open: false });
  assert.match(s.messages[0].text, /closed right now, but I can still book appointments/);
  say(s, 'Book a check-up Thursday morning', 'The first one', 'Nadia Farah');
  assert.equal(s.outcome, 'booked');
});

test('names: rejects non-names and accepts "my name is"', () => {
  const s = call();
  say(s, 'Book a check-up on Monday at 11am');
  say(s, 'yes');
  assert.match(last(s), /didn't catch/);
  say(s, 'my name is zainab ali');
  assert.equal(s.cal.Mon['11:00'].who, 'Zainab Ali');
});

test('weekend and off-grid times are handled politely', () => {
  const s = call();
  say(s, 'Can I come in on Saturday for a check-up?');
  assert.match(last(s), /closed at weekends/);
  say(s, 'Friday at 8pm');
  assert.doesNotMatch(last(s), /free\. May I have your name/);
});

test('reschedule and cancel go to the team rather than being guessed', () => {
  const s = say(call(), 'I need to reschedule my appointment');
  assert.match(last(s), /existing bookings/);
  assert.equal(s.stage, 'callback_name');
});

test('every guided scenario finishes with a summary and never double-books', () => {
  for (const sc of SCENARIOS) {
    const s = call({ open: sc.open });
    for (const line of sc.lines) hear(s, line);
    if (!s.done) endCall(s);
    assert.ok(s.summary, sc.id + ' has a summary');
    const slots = DAYS.flatMap((d) => TIMES.map((t) => s.cal[d][t]).filter(Boolean));
    assert.equal(slots.filter((x) => x.fresh).length, s.outcome === 'booked' ? SERVICES[s.booking.service].slots : 0, sc.id);
  }
});
