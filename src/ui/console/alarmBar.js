// =============================================================
// alarmBar.js — the alarm line along the bottom of the DP console.
// Level 10 left it empty; Level 11 fills it:
//   the newest unacknowledged (else newest active) alarm, flashing until ACK,
//   a count, and buttons ACK (all), MUTE and LOG (download the event log).
// Click the alarm text to open the Alarms page with the full list.
// =============================================================

export function createAlarmBar(container, { alarms, events, sound, openAlarms }) {
  container.innerHTML = `
    <span class="ab-text"></span>
    <span class="ab-btns"><button data-k="ack">ACK</button><button data-k="mute">MUTE</button><button data-k="log">LOG</button></span>`;
  const text = container.querySelector('.ab-text');
  const mute = container.querySelector('[data-k="mute"]');
  container.querySelector('[data-k="ack"]').addEventListener('click', () => alarms.ackAll());
  container.querySelector('[data-k="log"]').addEventListener('click', () => events.download());
  mute.addEventListener('click', () => sound.setMuted(!sound.isMuted()));
  text.addEventListener('pointerdown', openAlarms);   // pointerdown: the text is redrawn often

  let timer = 0;
  function update(dt) {
    timer += dt;
    if (timer < 0.2) return;
    timer = 0;
    mute.textContent = sound.isMuted() ? 'UNMUTE' : 'MUTE';
    mute.classList.toggle('on', sound.isMuted());
    const list = alarms.list;
    if (!list.length) { text.innerHTML = '<span class="ab-none">No active alarms</span>'; return; }
    const unacked = list.filter((a) => !a.acked);
    const top = unacked[0] || list.find((a) => a.active) || list[0];
    text.innerHTML = `<span class="ab-item ${top.level}${top.acked ? ' acked' : ' flash'}">${alarms.timeText(top)} ${top.text}</span>`
      + `<span class="ab-count">${list.length} alarm${list.length > 1 ? 's' : ''}${unacked.length ? `, ${unacked.length} not ACK` : ''}</span>`;
  }

  return { update };
}
