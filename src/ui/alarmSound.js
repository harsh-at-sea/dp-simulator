// =============================================================
// alarmSound.js — the alarm buzzer (Level 11), made with the Web Audio API
// (no sound files). While an alarm is not acknowledged:
//   alarm   -> two sharp beeps every 2 s
//   warning -> one softer beep every 5 s
// MUTE silences it (the alarms still flash). Browsers only allow sound
// after the user has clicked or pressed a key on the page, so the audio
// starts at the first click.
// =============================================================

import { CONFIG } from '../config.js';

export function createAlarmSound() {
  let ctx = null;
  let muted = false;
  let timer = 0;

  // Create the audio system on the first user action (browser rule)
  const unlock = () => {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; } }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  function beep(freq, start, length, volume) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime + start);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + start + 0.01);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + start);
    osc.stop(ctx.currentTime + start + length + 0.02);
  }

  // Called every frame with the highest unacknowledged level ('alarm', 'warning' or null)
  function update(dt, level) {
    if (!level) { timer = 0; return; }
    timer -= dt;
    if (timer > 0) return;
    timer = CONFIG.alarms.beepEverySeconds[level];
    if (muted || !ctx || ctx.state !== 'running') return;
    if (level === 'alarm') { beep(1040, 0, 0.14, 0.08); beep(1040, 0.22, 0.14, 0.08); }
    else beep(700, 0, 0.18, 0.05);
  }

  return { update, setMuted: (m) => { muted = m; }, isMuted: () => muted };
}
