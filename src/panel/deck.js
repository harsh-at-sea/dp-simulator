// =============================================================
// deck.js — puts the control panel together.
//
//   right : the steel panel (screen, soft keys, alarm line, main keys, joystick)
//   below : the gauge strip (plain words, thrusters, power, sensor lamps)
//
// It never touches the ship. It shows what the DP computer reports and sends the
// operator's orders over the link (wire/link.js). index.html and console.html
// (a second monitor) use the very same panel.
// =============================================================
import { el, deg3, hms, createKeys } from './parts.js';
import { createScreen } from './screen.js';
import { createStrip } from './gauges.js';
import { createJoystick } from './joystick.js';
import { createCapabilitySheet } from './capabilitySheet.js';
import { rigDistance, RIG_LIMIT } from './plot.js';
import { click, silence, alarmSound } from './sound.js';

const GAINS = ['Relaxed', 'Normal', 'Tight'];
const screws = (box) => { for (const c of ['tl', 'tr', 'bl', 'br']) box.append(el('i', 'screw ' + c)); };

export function createDeck({ link, panel, strip }) {
  const events = [], history = { dist: [], hdg: [], wind: [], load: [], track: [] };
  link.onLog((list, all) => { if (all) events.length = 0; events.push(...list); if (events.length > 3000) events.splice(0, events.length - 3000); });

  // The panel is drawn 600 x 880 and then enlarged or reduced to fit the window
  let u = 1; const root = document.documentElement;
  function fit() { u = Math.max(0.6, Math.min(1.7, innerHeight / 880, (innerWidth * 0.42) / 600)); root.style.setProperty('--u', u.toFixed(3)); }
  fit(); addEventListener('resize', fit);

  const sheet = createCapabilitySheet({ link });
  const K = createKeys(), { key } = K, send = (...a) => () => link.send(...a);
  const plate = el('header', 'plate', '<b>MV AEMA</b><span>Dynamic positioning, class 2</span><time>--:--:--</time>'), clock = plate.lastChild; panel.append(plate);
  const screen = createScreen({ link, events, history, scale: () => u, openSheet: sheet.open }); panel.append(screen.glass, screen.soft);

  // ---------- Alarm line ----------
  const msg = el('div', 'msg', '<button class="txt"><time></time><span>Waiting for the simulator. Open the ship view (index.html) first.</span><em></em></button>'), txt = msg.firstChild; txt.onclick = () => { click(); screen.show('Alarms'); }; let hint = null;
  msg.append(key('Silence', { act: silence, dead: (s) => !s.unacked }), key('Ack', { act: send('ack'), cls: 'red', dead: (s) => !s.alarms.some((a) => !a.acked), title: 'Acknowledge: I have seen it' })); panel.append(msg);
  K.onArm((t) => { hint = t; if (link.state()) line(link.state()); });
  function line(s) {
    const A = s.alarms, pick = (f) => A.find((a) => f(a) && a.level === 'alarm') || A.find(f), a = pick((q) => q.active && !q.acked) || pick((q) => !q.acked) || pick((q) => q.active), [time, words, more] = txt.children, n = A.filter((q) => q.active).length;
    msg.className = `msg ${hint ? 'arm' : a ? (a.active ? `${a.level} ${a.acked ? '' : 'flash'}` : 'warning') : ''}`; time.textContent = !hint && a ? hms(a.time) : ''; more.textContent = !hint && n > 1 ? `+${n - 1}` : '';
    words.textContent = hint ? `Press ${hint} once more to confirm.` : a ? (a.id === 'ca' ? a.text.replace('Consequence analysis: ', '').split(',')[0] : a.text) + (a.active ? '' : ' (over)') : 'No alarms';
  }

  // ---------- Main keys ----------
  const main = el('div', 'keys'), mode = (m, label, title) => key(label, { twice: true, act: send('mode', m), lit: (s) => s.mode === m, title });
  main.append(mode('STANDBY', 'Standby', 'DP off, thrusters stopped'), mode('MANUAL', 'Levers', 'You control each thruster'), mode('JOYSTICK', 'Joystick', 'You push the ship as a whole'), mode('JS_HDG', 'Joystick<br>+ heading', 'You push, the DP holds the heading'),
    mode('AUTO', 'Auto<br>position', 'The DP holds position and heading'),
    key('Bow to<br>weather', { twice: true, act: () => { if (link.state().mode !== 'AUTO') link.send('mode', 'AUTO'); link.send('vane', !link.state().dp.vane); }, lit: (s) => s.mode === 'AUTO' && s.dp.vane, title: 'The DP keeps turning the bow into the weather' }),
    key('Gain', { act: () => link.send('gains', GAINS[(GAINS.indexOf(link.state().dp.gain) + 1) % 3]), live: (s) => `Gain<br>${s.dp.gain}`, title: 'How hard the DP reacts' }),
    key('Dim', { act: () => root.classList.toggle('dim'), live: () => (root.classList.contains('dim') ? 'Bright' : 'Dim'), title: 'Dim the panel for night' })); panel.append(main);

  // ---------- Joystick, heading, moves ----------
  const low = el('div', 'low'), stick = createJoystick({ link }), jb = el('div', 'grp', '<h4>Joystick</h4>'); jb.append(stick.box);
  let wanted = 0, edited = 0; const led = el('div', 'order', '---°'), bump = (d) => key(`${d > 0 ? '+' : '−'}${Math.abs(d)}`, { act: () => { wanted = (wanted + d + 360) % 360; edited = performance.now(); led.textContent = deg3(wanted) + '°'; }, dead: (s) => !['AUTO', 'JS_HDG'].includes(s.mode) });
  const hd = el('div', 'grp hd', '<h4>Heading order</h4>'), turn = key('Turn', { act: () => { link.send('heading', wanted); edited = 0; }, dead: (s) => !['AUTO', 'JS_HDG'].includes(s.mode) }); hd.append(led, bump(-10), bump(10), bump(-1), bump(1), turn); turn.classList.add('wide');
  function move(ahead, stbd) { const s = link.state(), h = (s.dp.setpoint.headingDeg * Math.PI) / 180, n = s.dp.setpoint.north + ahead * Math.cos(h) - stbd * Math.sin(h), e = s.dp.setpoint.east + ahead * Math.sin(h) + stbd * Math.cos(h); if (rigDistance(n, e) < RIG_LIMIT) { screen.show('Position'); screen.ask(`<p class="bad">Refused: that is only ${Math.round(rigDistance(n, e))} m from the rig.</p>`, []); } else link.send('setpoint', n, e); }
  const M = (t, a, b, c) => key(t, { act: () => move(a, b), dead: (s) => s.mode !== 'AUTO', cls: c }), mv = el('div', 'grp mv', '<h4>Move 10 m</h4>');
  mv.append(M('Ahead', 10, 0, 'n'), M('Port', 0, -10, 'w'), key('Stop', { cls: 'c', act: () => { const s = link.state(); if (s.mode === 'MANUAL') s.thrusters.forEach((t) => link.send('lever', t.name, 0, t.lever.angle)); else link.send('hold'); }, dead: (s) => !['AUTO', 'MANUAL'].includes(s.mode), title: 'Stop and hold here. In Levers: all thrusters to zero' }), M('Stbd', 0, 10, 'e'), M('Astern', -10, 0, 's'));
  low.append(jb, hd, mv); panel.append(low); screws(panel); screws(strip); const gauges = createStrip(strip, { link, open: screen.show });

  // ---------- Ten times a second ----------
  let tick = 0, lastH = -1, seen = 0;
  link.onState((s) => {
    seen = performance.now(); alarmSound(s);
    if (s.t < lastH) for (const k in history) history[k].length = 0;
    if (s.t - lastH >= 1 || s.t < lastH) { lastH = s.t; const auto = s.mode === 'AUTO', add = (k, v) => { history[k].push(v); if (history[k].length > 600) history[k].shift(); }; add('dist', auto ? s.dp.error.dist : 0); add('hdg', auto || s.mode === 'JS_HDG' ? s.dp.error.headingDeg : 0); add('wind', s.vote.wind.speedKn); add('load', (100 * s.thrusters.reduce((q, t) => q + Math.abs(t.thrust), 0)) / s.thrusters.reduce((q, t) => q + t.max, 0)); if (s.est.valid) add('track', [s.est.north, s.est.east]); }
    if (++tick % 3) return;
    screen.update(s); gauges.update(s); if (tick % 6) return;
    K.update(s); line(s); stick.update(s); sheet.update(s); clock.textContent = hms(s.t);
    if (!edited || performance.now() - edited > 15000) { edited = 0; wanted = Math.round(['AUTO', 'JS_HDG'].includes(s.mode) ? s.dp.setpoint.headingDeg : s.est.headingDeg); led.textContent = deg3(wanted) + '°'; } led.classList.toggle('edit', !!edited);
  });
  setInterval(() => { if (seen && performance.now() - seen > 3000) { msg.className = 'msg alarm'; txt.children[1].textContent = 'No contact with the simulator. Is the ship view still open?'; } }, 1000);
  screen.show('Position');
  return { screen, sheet, scale: () => u, fit };
}
