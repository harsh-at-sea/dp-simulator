// =============================================================
// eventLog.js — the DP event log (Level 11).
// Every alarm, acknowledgement, drill, mode change and power change is
// written here with the simulator clock and the real clock, like the
// event printer on a real DP system. After a demo it can be downloaded
// as a plain text file.
// =============================================================

const pad = (n) => String(n).padStart(2, '0');

// Simulator time (s) -> "HH:MM:SS"
export function clock(simSeconds) {
  const t = Math.max(0, Math.floor(simSeconds));
  return `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`;
}

export function createEventLog(getSimTime) {
  const entries = [];            // { sim, wall, kind, text }
  const started = new Date();
  const listeners = [];

  // kind: 'ALARM', 'WARNING', 'CLEARED', 'ACK', 'DRILL', 'MODE', 'POWER', 'CA', 'INFO'
  function add(kind, text) {
    const e = { sim: getSimTime(), wall: new Date(), kind, text };
    entries.push(e);
    if (entries.length > 5000) entries.shift();          // keep the newest 5,000
    for (const fn of listeners) fn(e);
    return e;
  }

  // One line of the file
  const line = (e) => `${clock(e.sim)}  ${e.wall.toLocaleTimeString('en-GB')}  ${e.kind.padEnd(8)} ${e.text}`;

  // Save the whole log as a .txt file (the browser downloads it)
  function download() {
    const head = [
      'DP-2 PSV SIMULATOR — EVENT LOG',
      `Session started ${started.toLocaleString('en-GB')}`,
      `Saved           ${new Date().toLocaleString('en-GB')}`,
      'Model values only, not a real vessel.',
      '',
      'SIM TIME  REAL TIME  TYPE     EVENT',
      '--------------------------------------------------------------------',
    ];
    const text = head.concat(entries.map(line)).join('\r\n') + '\r\n';
    const blob = new Blob([text], { type: 'text/plain' });
    const a = document.createElement('a');
    const d = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = `DP-event-log-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return { add, entries, line, download, onAdd: (fn) => listeners.push(fn) };
}
