// =============================================================
// worker.js — runs core.js in its own thread and talks to the windows.
//
// The 3D view starts this worker. The worker also joins a "broadcast
// channel", a little radio that every window of this website can hear,
// so the DP console can sit in another window or on a second screen.
// =============================================================
import { createSimulator, PHYSICS_DT } from './core.js';
import { CONFIG } from '../config.js';

const sim = createSimulator(), radio = new BroadcastChannel('dp-simulator');
let last = performance.now(), owed = 0, speed = 1, paused = false, sendTimer = 0;

const say = (msg) => { self.postMessage(msg); radio.postMessage(msg); };
function hear(e) {
  const m = e.data;
  if (m?.to !== 'sim') return;
  if (m.cmd === 'speed') speed = m.args[0];
  else if (m.cmd === 'pause') paused = m.args[0];
  else if (m.cmd === 'hello') radio.postMessage({ type: 'log', all: true, list: sim.allEvents() });
  else if (m.cmd === 'fastForward') { for (let i = 0; i < m.args[0] / PHYSICS_DT; i++) sim.step(); self.postMessage({ type: 'done', id: m.id }); }
  else sim.command(m.cmd, ...(m.args || []));
}
self.onmessage = hear; radio.onmessage = hear;

setInterval(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, CONFIG.sim.maxFrameTime); last = now;
  if (!paused) { owed += dt * speed; while (owed >= PHYSICS_DT) { sim.step(); owed -= PHYSICS_DT; } }
  sendTimer += dt;
  if (sendTimer >= 1 / CONFIG.sim.snapshotHz) {
    sendTimer = 0;
    say({ type: 'state', s: { ...sim.snapshot(), speed, paused, stamp: performance.timeOrigin + performance.now() } });
    const ev = sim.newEvents(); if (ev.length) say({ type: 'log', list: ev });
  }
}, 8);
