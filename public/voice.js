// The sound of the call. Guided calls play recorded clips when all of their lines have one (voice/manifest.json, made by
// scripts/make-voice.mjs). Everything else uses the voice built into the browser. Never a mix within one call.
import { clipKey, guidedLines } from './guided.js';

let clips = {}, on = true, useClips = false, current = null, level = 0, speaker = '';
const synth = window.speechSynthesis, player = new Audio(); let analyser, bins, ctx;
fetch('voice/manifest.json').then((r) => (r.ok ? r.json() : {})).then((m) => { clips = m.clips || {}; }).catch(() => {});

// Clips are fetched whole: Safari will not play a file by address unless the server can send it in ranges.
const ready = new Map();
const clip = (file) => { if (!ready.has(file)) ready.set(file, fetch(`voice/${file}`).then((r) => { if (!r.ok) throw new Error('clip'); return r.blob(); }).then((b) => URL.createObjectURL(b))); return ready.get(file); };
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

const GOOD = [/natural/i, /neural/i, /google uk english female/i, /samantha|serena|karen|moira/i, /sonia|libby|jenny|aria|zira|hazel/i, /google us english/i];
const OTHER = [/ryan|guy|daniel|george|david|mark/i, /google uk english male/i];
function pick(who) {
  const all = (synth?.getVoices() || []).filter((v) => /^en/i.test(v.lang)); const by = (list) => { for (const re of list) { const v = all.find((x) => re.test(x.name)); if (v) return v; } return null; };
  const main = by(GOOD) || all[0] || null; if (who === 'ai') return main;
  return by(OTHER) || all.find((v) => v !== main) || main;
}

export const voice = {
  get on() { return on; },
  set(value) { on = value; if (!on) this.stop(); },
  // must run inside a click, or browsers keep the page silent
  unlock(scenario) {
    const files = scenario ? guidedLines(scenario).map((l) => clips[clipKey(l.who, l.text)]) : [];
    useClips = files.length > 0 && files.every(Boolean); if (!useClips) return;
    for (const f of files) clip(f).catch(() => {});
    player.src = SILENCE; player.play().catch(() => {});
    if (ctx) return; try {
      ctx = new AudioContext(); analyser = ctx.createAnalyser(); analyser.fftSize = 64; bins = new Uint8Array(32);
      ctx.createMediaElementSource(player).connect(analyser); analyser.connect(ctx.destination); ctx.resume();
    } catch { analyser = null; }
  },
  stop() { current?.(); current = null; synth?.cancel(); player.pause(); speaker = ''; },
  // Resolves when the line has been said, or read if the sound is off. onStart gets the length in ms, to pace the words.
  say(who, text, onStart) {
    this.stop(); speaker = who;
    const read = 700 + text.length * 26, spoken = 500 + text.length * 62;
    return new Promise((resolve) => {
      let timer; const done = () => { clearTimeout(timer); if (current === done) { current = null; speaker = ''; } player.onended = player.onerror = null; resolve(); };
      current = done; const silent = () => { onStart(read); timer = setTimeout(done, read); };
      if (!on) return silent();
      if (useClips) {
        clip(clips[clipKey(who, text)]).then((url) => { if (current !== done) return null; player.src = url; player.onended = done; return player.play(); }).then(() => { if (current !== done) return; const ms = (player.duration || spoken / 1000) * 1000; onStart(ms); timer = setTimeout(done, ms + 1500); }).catch(() => { if (current === done) silent(); }); return;
      }
      if (!synth || !synth.getVoices().length) return silent();
      const u = new SpeechSynthesisUtterance(text); u.voice = pick(who); u.lang = u.voice?.lang || 'en-GB'; u.rate = 1.04; u.pitch = who === 'ai' ? 1.02 : .96;
      let began = false; u.onstart = () => { began = true; onStart(spoken); }; u.onend = done; u.onerror = () => { if (current === done && !began) silent(); else done(); };
      synth.speak(u); timer = setTimeout(() => { if (current !== done) return; if (began) timer = setTimeout(done, spoken * 1.6); else { synth.cancel(); silent(); } }, 1600);
    });
  },
  // 0 to 1 for each column of the pixel display: real loudness for clips, a speech-like movement otherwise
  levels(n, t) {
    if (!speaker) return null; if (useClips && on && analyser) { analyser.getByteFrequencyData(bins); return Array.from({ length: n }, (_, i) => bins[2 + Math.floor(Math.abs(i - n / 2) * 1.4)] / 255); }
    const beat = .55 + .45 * Math.sin(t / 95) * Math.sin(t / 233); level += (beat - level) * .4;
    return Array.from({ length: n }, (_, i) => { const mid = 1 - Math.abs(i - (n - 1) / 2) / (n / 2); return Math.max(.08, (mid * .75 + .25) * level * (.6 + .4 * Math.sin(t / 70 + i * 1.9))); });
  },
  get speaker() { return speaker; },
};
