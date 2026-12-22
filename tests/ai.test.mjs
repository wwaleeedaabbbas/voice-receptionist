import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heardAs } from '../public/ai-rules.js';
import { newCall, greeting, hear } from '../public/engine.js';

test('labels become fixed phrases; the transcript keeps the caller\'s words', () => {
  const s = greeting(newCall()); const said = 'my knee needs looking at, midweek after lunch';
  hear(s, said, heardAs({ intent: 'book', service: 'checkup', day: 'Wed', part: 'pm' }, said, s.stage));
  assert.equal(s.messages.at(-2).text, said);
  assert.equal(s.stage, 'offer'); assert.equal(s.booking.day, 'Wed');
  hear(s, 'the earliest you said', heardAs({ intent: 'choice', choice: 1 }, 'the earliest you said', s.stage));
  assert.equal(s.stage, 'ask_name');
  hear(s, 'it is Sara Khan here', heardAs({ intent: 'name', name: 'Sara Khan' }, 'it is Sara Khan here', s.stage));
  assert.equal(s.outcome, 'booked');
});
test('a name the caller never said is ignored, and urgent escalates', () => {
  assert.equal(heardAs({ intent: 'name', name: 'Bob' }, 'hello there', 'ask_name'), null);
  const s = greeting(newCall()); hear(s, 'my arm went numb', heardAs({ intent: 'urgent' }, 'my arm went numb', s.stage));
  assert.equal(s.outcome, 'urgent');
});
