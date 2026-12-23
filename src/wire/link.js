// =============================================================
// link.js — how a window talks to the simulator.
//
// Every window (3D view, DP console) uses this one small object:
//   link.send('mode', 'AUTO')        ask the DP computer for something
//   link.onState(fn)                 fn gets the newest snapshot, 30 x a second
//   link.onLog(fn)                   fn gets new event log lines
// The 3D view owns the simulator thread. Other windows reach it by
// BroadcastChannel, a radio shared by all windows of this website.
// =============================================================
export function createLink({ owner = false } = {}) {
  const radio = new BroadcastChannel('dp-simulator'), state = [], log = [];
  let worker = null, last = null, waiting = {}, id = 0;
  const hear = (m) => {
    if (m.type === 'state') { last = m.s; state.forEach((f) => f(m.s)); }
    else if (m.type === 'log') log.forEach((f) => f(m.list, m.all));
    else if (m.type === 'done') { waiting[m.id]?.(); delete waiting[m.id]; }
  };
  if (owner) { worker = new Worker(new URL('../sim/worker.js', import.meta.url), { type: 'module' }); worker.onmessage = (e) => hear(e.data); worker.onerror = (e) => window.dispatchEvent(new ErrorEvent('error', { message: 'Simulator thread: ' + (e.message || 'could not start') })); }
  else radio.onmessage = (e) => hear(e.data);
  const post = (m) => (worker ? worker.postMessage(m) : radio.postMessage(m));
  return {
    send: (cmd, ...args) => post({ to: 'sim', cmd, args }), onState: (f) => state.push(f), onLog: (f) => { log.push(f); post({ to: 'sim', cmd: 'hello' }); }, state: () => last,
    fastForward: (s) => new Promise((ok) => { waiting[++id] = ok; post({ to: 'sim', cmd: 'fastForward', args: [s], id }); }),
  };
}
