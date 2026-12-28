// sound.js — alarm sounds made in the browser (no sound files). Alarm = two tones, warning = one short tone.
let ctx = null, silenced = false, next = 0, lastSeen = '';
window.addEventListener('pointerdown', () => { ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); });
function tone(f, at, len, vol = 0.07) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.01); g.gain.setValueAtTime(vol, at + len - 0.03); g.gain.linearRampToValueAtTime(0, at + len); o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + len); }
export const audio = () => ctx;                                     // the one audio device of this window (null until the first click)
export const click = () => { if (ctx) tone(1900, ctx.currentTime, 0.035, 0.03); };
export function alarmSound(s) {
  const now = performance.now(), key = s.alarms.filter((a) => !a.acked).map((a) => a.id).join(); if (key !== lastSeen) { if (key.length > lastSeen.length) silenced = false; lastSeen = key; }     // a NEW alarm ends the silence
  if (!ctx || !s.unacked || silenced || now < next) return;
  next = now + (s.unacked === 'alarm' ? 1800 : 5000); const t = ctx.currentTime + 0.02; tone(s.unacked === 'alarm' ? 880 : 620, t, 0.2); if (s.unacked === 'alarm') tone(660, t + 0.24, 0.26);
}
export const silence = () => { silenced = true; };
export const isSilenced = () => silenced;
