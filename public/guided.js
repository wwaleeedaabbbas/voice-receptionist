// Every line of a guided call, worked out by the same engine that runs the call. The voice script and the player both use it.
import { newCall, greeting, hear, endCall } from './engine.js';

export function guidedLines(scenario) {
  const call = newCall({ open: scenario.open }); greeting(call);
  for (const line of scenario.lines) { if (call.done) break; hear(call, line); }
  if (!call.done) endCall(call);
  return call.messages.map(({ who, text }) => ({ who, text }));
}
export const clipKey = (who, text) => `${who}|${text}`;
