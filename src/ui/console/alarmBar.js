// =============================================================
// alarmBar.js — the alarm line along the bottom of the DP console (Level 10).
// Empty for now ("No active alarms"). Level 11 fills it: each alarm has a
// level (warning / alarm), a time, a text, and the operator acknowledges it.
// =============================================================

export function createAlarmBar(container) {
  let alarms = [];        // [{ level: 'warning' | 'alarm', text, time, acked }]

  function render() {
    if (!alarms.length) { container.innerHTML = '<span class="ab-none">No active alarms</span>'; return; }
    container.innerHTML = alarms.map((a) =>
      `<span class="ab-item ${a.level}${a.acked ? ' acked' : ''}">${a.time} ${a.text}</span>`).join('');
  }
  render();

  // Level 11 calls this with the current list of alarms
  function set(list) { alarms = list; render(); }

  return { set };
}
