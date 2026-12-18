// =============================================================
// powerPage.js — DP console POWER page (Level 11).
//   Top:    CONSEQUENCE ANALYSIS (the DP-2 check): green OK, or red with the
//           single failure that would make the ship drift off.
//   Middle: the switchboard: generators G1-G4, bus A and bus B, the bus tie
//           breaker (click to open / close), load % per bus, power limit.
//   Bottom: each thruster's power draw and status, coloured by bus.
// =============================================================

import { CONFIG } from '../../config.js';

const BUS_COLOUR = { A: '#4fc3f7', B: '#ffb74d' };

export function createPowerPage(container, { power, model, consequence, events }) {
  container.innerHTML = `
    <div class="pp-head">CONSEQUENCE ANALYSIS (worst single failure)</div>
    <div class="pw-ca"></div>
    <div class="pp-head">SWITCHBOARD</div>
    <div class="pw-board">
      <div class="pw-bus" data-bus="A"></div>
      <div class="pw-tie"><div class="pw-tie-line"></div><button class="pw-tie-btn"></button><div class="pw-tie-line"></div></div>
      <div class="pw-bus" data-bus="B"></div>
    </div>
    <div class="pw-note">Bus tie OPEN = split buses (normal for DP-2): a fault on one bus cannot reach the other.
      CLOSED = one shared plant, but a bus fault blacks out both.</div>`;

  const ca = container.querySelector('.pw-ca');
  const tieBtn = container.querySelector('.pw-tie-btn');
  tieBtn.addEventListener('click', () => {
    const closed = !power.state.busTieClosed;
    power.setBusTie(closed);
    events.add('POWER', `Bus tie breaker ${closed ? 'CLOSED' : 'OPENED'} by operator`);
  });
  const busBox = { A: container.querySelector('[data-bus="A"]'), B: container.querySelector('[data-bus="B"]') };

  let timer = 0;
  function update(dt, visible) {
    if (!visible) return;
    timer += dt;
    if (timer < 0.25) return;
    timer = 0;

    // Consequence analysis
    const r = consequence.result;
    const cls = r.status === 'OK' ? 'ok' : r.status === 'FAILED' ? 'alarm' : 'dim';
    ca.className = `pw-ca ${r.status === 'FAILED' ? 'bad' : r.status === 'OK' ? 'good' : ''}`;
    ca.innerHTML = `<div class="${cls}"><b>${r.status}</b> · ${r.text}</div>`
      + (r.cases.length ? `<div class="pw-force">Weather force (DP average + ${CONFIG.consequence.marginPercent} %): `
        + `${r.force.X.toFixed(0)} kN ahead, ${r.force.Y.toFixed(0)} kN stbd, ${(r.force.N / 1000).toFixed(1)} MN·m</div>`
        + r.cases.map((c) => `<div class="pw-case"><span class="${c.ok ? 'ok' : 'alarm'}">${c.ok ? '✔' : '✖'}</span> ${c.name}: `
          + `ahead ${c.percent.X.toFixed(0)} % · side ${c.percent.Y.toFixed(0)} % · turn ${c.percent.N.toFixed(0)} %`
          + `<br><span class="dim">left: ${c.left.join(', ') || 'nothing'}</span></div>`).join('') : '');

    // Switchboard
    const ps = power.state;
    tieBtn.textContent = ps.busTieClosed ? 'BUS TIE CLOSED' : 'BUS TIE OPEN';
    tieBtn.classList.toggle('on', ps.busTieClosed);
    container.querySelectorAll('.pw-tie-line').forEach((l) => l.classList.toggle('closed', ps.busTieClosed));
    for (const [name, box] of Object.entries(busBox)) {
      const b = ps.buses[name];
      const pc = b.loadPercent;
      const gens = ps.gens.filter((g) => g.bus === name).map((g) =>
        `<div class="pw-gen ${g.online && b.alive ? 'run' : 'stop'}">${g.name} <span>${g.online ? (b.alive ? `${g.loadKw.toFixed(0)} kW` : 'NO BUS') : 'STOPPED'}</span></div>`).join('');
      const thr = model.list.filter((t) => t.bus === name).map((t) =>
        `<div class="pw-thr"><span>${t.label}</span><span>${power.drawKw(t).toFixed(0)} kW</span>`
        + `<span class="${t.status === 'OK' ? 'ok' : t.status === 'LIMITED' ? 'warn' : 'alarm'}">${t.status}${t.status === 'LIMITED' ? ` ${(t.powerLimit * 100).toFixed(0)} %` : ''}</span></div>`).join('');
      box.innerHTML = `<div class="pw-gens">${gens}</div>`
        + `<div class="pw-bar ${b.alive ? 'live' : 'dead'}" style="border-color:${BUS_COLOUR[name]}">BUS ${name} ${b.alive ? '' : '· BLACKOUT'}</div>`
        + `<div class="pw-load">Load <b class="${pc > CONFIG.power.warnLoadPercent ? 'warn' : 'ok'}">${pc.toFixed(0)} %</b>`
        + ` <span class="dim">${b.loadKw.toFixed(0)} / ${b.availableKw.toFixed(0)} kW</span></div>`
        + `<div class="tp-pbar"><div style="width:${Math.min(100, pc).toFixed(1)}%;background:${pc > CONFIG.power.warnLoadPercent ? '#ffd34d' : BUS_COLOUR[name]}"></div></div>`
        + (b.limit < 0.999 && b.alive ? `<div class="warn">Power limit: thrusters ${(b.limit * 100).toFixed(0)} %</div>` : '')
        + `<div class="pw-thrs">${thr}</div>`;
    }
  }

  return { update };
}
