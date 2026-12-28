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
import { rigDistance, RIG_LIMIT } from '../utils/rig.js';
import { CONFIG } from '../config.js';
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
  const plate = el('header', 'plate', '<b>MV AEMA</b><span>Dynamic positioning, class 2</span><button class="light sOFF" title="Status light: click for the reasons"><i></i><u></u></button><time>--:--:--</time>'), clock = plate.lastChild, light = plate.querySelector('.light'); panel.append(plate); light.onclick = () => { click(); screen.show('Status'); };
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
  function move(ahead, stbd) { const s = link.state(), h = (s.dp.setpoint.headingDeg * Math.PI) / 180, n = s.dp.setpoint.north + ahead * Math.cos(h) - stbd * Math.sin(h), e = s.dp.setpoint.east + ahead * Math.sin(h) + stbd * Math.cos(h); if (rigDistance(n, e, s.dp.setpoint.headingDeg) < RIG_LIMIT) { screen.show('Position'); screen.ask(`<p class="bad">Refused: her hull would be only ${Math.round(rigDistance(n, e, s.dp.setpoint.headingDeg))} m from the rig.</p>`, []); } else link.send('setpoint', n, e); }
  const M = (t, a, b, c) => key(t, { act: () => move(a * size, b * size), dead: (s) => s.mode !== 'AUTO', cls: c }), mv = el('div', 'grp mv', '<h4>Move</h4>'), C = CONFIG.moveChoices; let size = 10;
  const next = (L, v) => L[(L.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(L[b] - v) ? i : b), 0) + 1) % L.length], small = (t, live, act, cls, title) => { const b = key(t, { act, live, title, cls: 'tiny ' + cls }); mv.append(b); return b; };
  small('10 m', () => `Step<br>${size} m`, () => { size = next(C.steps, size); }, 'c1', 'How far one press moves her');
  small('', (s) => (s.dp.steady.speed ? `Steady<br>${(s.dp.steady.speed / 0.5144).toFixed(1)} kn` : `Speed<br>${(s.dp.speed / 0.5144).toFixed(1)} kn`), () => { const s = link.state(), kn = (v) => `${(v / 0.5144).toFixed(1)} kn`; screen.show('Position'); if (s.dp.steady.speed) { screen.ask('<p>Steady speed is on. Stop the ship?</p>', [['Stop', () => link.send('steadySpeed', 0), true]]); return; }
    screen.ask('<p>Speed of planned moves</p>', [...C.speeds.map((v) => [kn(v), () => link.send('limits', v, null), Math.abs(v - s.dp.speed) < 0.01]), ['Steady speed', () => setTimeout(() => screen.ask('<p>Keep going ahead at a steady speed. She stops by herself before the rig.</p>', C.steadySpeeds.map((v) => [kn(v), () => link.send('steadySpeed', v)])))]]); }, 'c2', 'Speed of planned moves, or a steady speed');
  small('', (s) => (s.dp.steady.rot ? 'Turning<br>steady' : `Turn<br>${Math.round(s.dp.turn * 60)}°/min`), () => { const s = link.state(), dm = (v) => `${Math.round(v * 60)}°/min`; screen.show('Position'); if (s.dp.steady.rot) { screen.ask('<p>She keeps turning. Stop the turn?</p>', [['Stop', () => link.send('steadyTurn', 0), true]]); return; }
    screen.ask('<p>Rate of turn</p>', [...C.turns.map((v) => [dm(v), () => link.send('limits', null, v), Math.abs(v - s.dp.turn) < 0.01]), ['Keep turning', () => setTimeout(() => screen.ask('<p>Keep turning, 20° a minute</p>', [['To port', () => link.send('steadyTurn', -C.steadyTurns[1])], ['To starboard', () => link.send('steadyTurn', C.steadyTurns[1])]]))]]); }, 'c3', 'Rate of turn, or a steady turn');
  mv.append(key('Follow<br>ROV', { twice: true, cls: 'tiny c4', act: () => link.send('follow', !link.state().rov.following), lit: (s) => s.rov.following, dead: (s) => s.mode !== 'AUTO', title: 'The ship follows the underwater robot' }));
  mv.append(M('Ahead', 1, 0, 'n'), M('Port', 0, -1, 'w'), key('Stop', { cls: 'c', act: () => { const s = link.state(); if (s.mode === 'MANUAL') s.thrusters.forEach((t) => link.send('lever', t.name, 0, t.lever.angle)); else link.send('hold'); }, dead: (s) => !['AUTO', 'MANUAL'].includes(s.mode), title: 'Stop and hold here. In Levers: all thrusters to zero' }), M('Stbd', 0, 1, 'e'), M('Astern', -1, 0, 's'));
  low.append(jb, hd, mv); panel.append(low); screws(panel); screws(strip); const gauges = createStrip(strip, { link, open: screen.show });

  // ---------- Ten times a second ----------
  let tick = 0, lastH = -1, seen = 0;
  link.onState((s) => {
    seen = performance.now(); alarmSound(s);
    if (s.t < lastH) for (const k in history) history[k].length = 0;
    
    if (s.t - lastH >= 1 || s.t < lastH) { lastH = s.t; const auto = s.mode === 'AUTO', add = (k, v) => { (history[k] ||= []).push(v); if (history[k].length > 600) history[k].shift(); }; add('dist', auto ? s.dp.error.dist : 0); add('hdg', auto || s.mode === 'JS_HDG' ? s.dp.error.headingDeg : 0); add('wind', s.vote.wind.speedKn); add('load', (100 * s.thrusters.reduce((q, t) => q + Math.abs(t.thrust), 0)) / s.thrusters.reduce((q, t) => q + t.max, 0)); const w = s.est.wave; s.refs.forEach((r, i) => { add('ref' + i, r.pos && s.est.valid ? Math.min(20, Math.hypot(r.pos.north - s.est.north - w.north, r.pos.east - s.est.east - w.east)) : null); add('share' + i, r.weight * 100); }); for (const [n, k, f] of [['gyro', 'headingDeg', (v) => ((v - s.vote.heading.value + 540) % 360) - 180], ['anemo', 'speedKn', (v) => v]]) [1, 2, 3].forEach((i) => { const r = s.sensors.find((q) => q.name === n + i)?.reading; add(n + (i - 1), r ? f(r[k]) : null); }); if (s.est.valid) add('track', [s.est.north, s.est.east]); }
    if (++tick % 3) return;
    screen.update(s); gauges.update(s); if (tick % 6) return;
    K.update(s); line(s); stick.update(s); sheet.update(s); clock.textContent = hms(s.t); light.className = `light s${s.status.level}`; light.lastChild.textContent = s.status.level === 'OFF' ? 'Status off' : `Status ${s.status.level.toLowerCase()}`;
    if (!edited || performance.now() - edited > 15000) { edited = 0; wanted = Math.round(['AUTO', 'JS_HDG'].includes(s.mode) ? s.dp.setpoint.headingDeg : s.est.headingDeg); led.textContent = deg3(wanted) + '°'; } led.classList.toggle('edit', !!edited);
  });
  setInterval(() => { if (seen && performance.now() - seen > 3000) { msg.className = 'msg alarm'; txt.children[1].textContent = 'No contact with the simulator. Is the ship view still open?'; } }, 1000);
  screen.show('Position');
  return { screen, sheet, events, history, scale: () => u, fit };
}
