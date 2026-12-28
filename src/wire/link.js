// =============================================================
// link.js — how a window talks to the simulator.
//
// Every window (3D view, DP console) uses this one small object:
//   link.send('mode', 'AUTO')        ask the DP computer for something
//   link.onState(fn)                 fn gets the newest snapshot, 30 x a second
//   link.onLog(fn)                   fn gets new event log lines
// The window that owns the simulator also keeps a TAPE of the last minutes. replay()
// plays it to the listeners in place of the live snapshots (view/replay.js).
// The 3D view owns the simulator thread. Other windows reach it by
// BroadcastChannel, a radio shared by all windows of this website.
// =============================================================
const STEP = 0.5, KEEP = 430;                                    // s between two pictures on the tape; s kept
const mix = (a, b, f) => a + (b - a) * f, turn = (a, b, f) => a + (((((b - a) % 360) + 540) % 360) - 180) * f;
// A snapshot between two on the tape: moving things are blended, all the rest is taken from the first
function between(a, b, f) {
  const s = { ...a, t: mix(a.t, b.t, f), true: { ...a.true }, est: { ...a.est }, motion: { ...a.motion } };
  for (const k of ['north', 'east', 'u', 'v', 'r']) s.true[k] = mix(a.true[k], b.true[k], f);
  for (const k of ['north', 'east', 'speedKn']) s.est[k] = mix(a.est[k], b.est[k], f);
  for (const k of ['heave', 'roll', 'pitch']) s.motion[k] = mix(a.motion[k], b.motion[k], f);
  s.true.headingDeg = turn(a.true.headingDeg, b.true.headingDeg, f); s.est.headingDeg = turn(a.est.headingDeg, b.est.headingDeg, f);
  s.thrusters = a.thrusters.map((t, i) => ({ ...t, thrust: mix(t.thrust, b.thrusters[i].thrust, f), rpm: mix(t.rpm, b.thrusters[i].rpm, f), angle: turn(t.angle, b.thrusters[i].angle, f) }));
  return s;
}

export function createLink({ owner = false } = {}) {
  const radio = new BroadcastChannel('dp-simulator'), state = [], log = [];
  let worker = null, last = null, waiting = {}, id = 0;
  const tape = []; let R = null;
  const tell = (s) => { last = s; state.forEach((f) => f(s)); };
  const hear = (m) => {
    if (m.type === 'state') {
      if (R) return;                                               // a replay is running: the live ship waits
      if (owner) { const p = tape.at(-1); if (p && m.s.t < p.t) tape.length = 0; if (!p || m.s.t - p.t >= STEP) { tape.push(m.s); while (m.s.t - tape[0].t > KEEP) tape.shift(); } }
      tell(m.s);
    }
    else if (m.type === 'log') log.forEach((f) => f(m.list, m.all));
    else if (m.type === 'done') { waiting[m.id]?.(); delete waiting[m.id]; }
  };
  if (owner) { worker = new Worker(new URL('../sim/worker.js', import.meta.url), { type: 'module' }); worker.onmessage = (e) => hear(e.data); worker.onerror = (e) => window.dispatchEvent(new ErrorEvent('error', { message: 'Simulator thread: ' + (e.message || 'could not start') })); }
  else radio.onmessage = (e) => hear(e.data);
  const post = (m) => (worker ? worker.postMessage(m) : radio.postMessage(m));
  function tick() {
    const now = performance.now(); if (R.playing) R.at = Math.min(R.t1, R.at + ((now - R.last) / 1000) * R.rate); R.last = now; if (R.at >= R.t1) R.playing = false;
    let i = tape.findIndex((s) => s.t > R.at); if (i < 0) i = tape.length - 1; const b = tape[i], a = tape[Math.max(0, i - 1)], f = b.t > a.t ? Math.max(0, Math.min(1, (R.at - a.t) / (b.t - a.t))) : 0;
    tell({ ...between(a, b, f), paused: !R.playing, speed: R.rate, replay: { playing: R.playing } });
  }
  const live = (on) => post({ to: 'sim', cmd: 'pause', args: [!on] });
  return {
    tape: () => tape, replayState: () => R,
    replay(t0, t1) { R = { t0, t1, at: t0, rate: 1, playing: true, last: performance.now() }; live(false); R.timer = setInterval(tick, 33); },
    seek(t) { if (R) { R.at = Math.max(R.t0, Math.min(R.t1, t)); tick(); } }, rate(x) { if (R) R.rate = x; }, playing(on) { if (!R) return; if (on && R.at >= R.t1) R.at = R.t0; R.playing = on; },
    stopReplay() { if (!R) return; clearInterval(R.timer); R = null; live(true); },
    send: (cmd, ...args) => { if (!R) post({ to: 'sim', cmd, args }); }, onState: (f) => state.push(f), onLog: (f) => { log.push(f); post({ to: 'sim', cmd: 'hello' }); }, state: () => last,
    fastForward: (s) => new Promise((ok) => { waiting[++id] = ok; post({ to: 'sim', cmd: 'fastForward', args: [s], id }); }),
  };
}
