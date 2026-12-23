import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { SCENARIOS } from '../public/engine.js';
import { clipKey, guidedLines } from '../public/guided.js';

test('guided calls always say the same lines, so recorded clips fit', () => {
  for (const sc of SCENARIOS) {
    const a = guidedLines(sc), b = guidedLines(sc);
    assert.deepEqual(a, b); assert.equal(a[0].who, 'ai'); assert.ok(a.some((l) => l.who === 'caller'));
  }
});
test('every clip in the manifest exists and belongs to a guided line', () => {
  const { clips } = JSON.parse(readFileSync(new URL('../public/voice/manifest.json', import.meta.url)));
  const known = new Set(SCENARIOS.flatMap((sc) => guidedLines(sc).map((l) => clipKey(l.who, l.text))));
  for (const [key, file] of Object.entries(clips)) { assert.ok(known.has(key), key); assert.ok(existsSync(new URL('../public/voice/' + file, import.meta.url)), file); }
});
