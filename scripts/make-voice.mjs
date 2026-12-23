// Records the guided calls once with ElevenLabs, so visitors hear a real voice and no visitor ever spends credits.
//   node scripts/make-voice.mjs          shows how many characters it would send (nothing is sent)
//   node scripts/make-voice.mjs --make   records what is missing
// Needs in .env.local (git-ignored): ELEVENLABS_API_KEY, ELEVENLABS_VOICE_RECEPTIONIST, ELEVENLABS_VOICE_CALLER_A, ELEVENLABS_VOICE_CALLER_B
// The free ElevenLabs plan does not allow commercial use, so record the clips you publish on a paid plan.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SCENARIOS } from '../public/engine.js';
import { clipKey, guidedLines } from '../public/guided.js';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
if (existsSync(at('../.env.local'))) for (const line of readFileSync(at('../.env.local'), 'utf8').split(/\r?\n/)) { const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }

const SECOND_CALLER = new Set(['taken', 'person']);
const lines = new Map();
for (const sc of SCENARIOS) for (const l of guidedLines(sc)) { const key = clipKey(l.who, l.text); if (!lines.has(key)) lines.set(key, { ...l, voice: l.who === 'ai' ? 'RECEPTIONIST' : SECOND_CALLER.has(sc.id) ? 'CALLER_B' : 'CALLER_A' }); }

const dir = at('../public/voice/'); mkdirSync(dir, { recursive: true });
const fileOf = (key) => createHash('sha256').update(key).digest('hex').slice(0, 12) + '.mp3';
const missing = [...lines].filter(([key]) => !existsSync(dir + fileOf(key)));
const chars = missing.reduce((n, [, l]) => n + l.text.length, 0);
console.log(`${lines.size} different lines, ${missing.length} still to record, ${chars} characters.`);

if (process.argv.includes('--make')) {
  const need = ['ELEVENLABS_API_KEY', 'ELEVENLABS_VOICE_RECEPTIONIST', 'ELEVENLABS_VOICE_CALLER_A', 'ELEVENLABS_VOICE_CALLER_B'].filter((k) => !process.env[k]);
  if (need.length) { console.error(`Missing in .env.local: ${need.join(', ')}`); process.exit(1); }
  for (const [key, l] of missing) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${process.env['ELEVENLABS_VOICE_' + l.voice]}?output_format=mp3_44100_64`, {
      method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ text: l.text, model_id: 'eleven_multilingual_v2' }),
    });
    if (!res.ok) { console.error(`Stopped at "${l.text.slice(0, 40)}": ${res.status} ${(await res.text()).slice(0, 300)}`); break; }
    writeFileSync(dir + fileOf(key), Buffer.from(await res.arrayBuffer())); console.log(`recorded: ${l.text.slice(0, 60)}`);
  }
  const clips = Object.fromEntries([...lines.keys()].filter((k) => existsSync(dir + fileOf(k))).map((k) => [k, fileOf(k)]));
  writeFileSync(dir + 'manifest.json', JSON.stringify({ clips }, null, 1) + '\n');
  console.log(`${Object.keys(clips).length} of ${lines.size} lines have a clip.`);
}
