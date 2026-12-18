// =============================================================
// alarmsPage.js — DP console ALARMS page (Level 11).
//   The full alarm list: time, level, text and state. Click a row to
//   acknowledge it, or ACK ALL. Unacknowledged alarms flash.
//   Below it, the newest lines of the event log and a button to download
//   the whole log as a text file.
// =============================================================

export function createAlarmsPage(container, { alarms, events, sound }) {
  container.innerHTML = `
    <div class="pp-row">
      <button data-k="ack">ACK ALL</button>
      <button data-k="mute">MUTE</button>
      <button data-k="log">Download event log</button>
    </div>
    <table class="al-table"><thead><tr><th>Time</th><th>Level</th><th>Alarm</th><th>State</th></tr></thead><tbody></tbody></table>
    <div class="pp-head">EVENT LOG (newest first)</div>
    <div class="al-log"></div>`;

  const body = container.querySelector('tbody'), logBox = container.querySelector('.al-log');
  const muteBtn = container.querySelector('[data-k="mute"]');
  container.querySelector('[data-k="ack"]').addEventListener('click', () => alarms.ackAll());
  container.querySelector('[data-k="log"]').addEventListener('click', () => events.download());
  muteBtn.addEventListener('click', () => sound.setMuted(!sound.isMuted()));
  // pointerdown, not click: the rows are redrawn 4 times a second and a click could land between two redraws
  body.addEventListener('pointerdown', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) alarms.ack(tr.dataset.id); });

  let timer = 0;
  function update(dt, visible) {
    if (!visible) return;
    timer += dt;
    if (timer < 0.25) return;
    timer = 0;
    muteBtn.textContent = sound.isMuted() ? 'UNMUTE' : 'MUTE';
    muteBtn.classList.toggle('on', sound.isMuted());
    const rows = [...alarms.list].sort((a, b) => (a.acked - b.acked) || (b.time - a.time));
    body.innerHTML = rows.length ? rows.map((a) => `<tr data-id="${a.id}" class="al-${a.level}${a.acked ? '' : ' flash'}">`
      + `<td>${alarms.timeText(a)}</td><td>${a.level === 'alarm' ? 'ALARM' : 'WARN'}</td><td>${a.text}</td>`
      + `<td>${a.active ? 'ACTIVE' : 'CLEARED'}${a.acked ? ' · ACK' : ''}</td></tr>`).join('')
      : '<tr><td colspan="4" class="dim">No alarms</td></tr>';
    logBox.innerHTML = events.entries.slice(-40).reverse().map((e) => `<div class="al-${e.kind.toLowerCase()}">${events.line(e)}</div>`).join('');
  }

  return { update };
}
