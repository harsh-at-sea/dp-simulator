// =============================================================
// howSheHolds.js — the "How she holds" page: the DP loop, live, in six steps.
//
//   sensors -> voting -> filter -> controller -> thrusters -> the ship -> sensors ...
//
// Six cards at the bottom of the ship window, one for each step. A card shows
// the most important number of its step and turns red when that step has
// trouble, so after a failure you can SEE where the DP caught it.
// Click a card: the camera flies to the right part of the ship, lines point at
// the real equipment, and the space under the cards explains what happens now.
//
// Nothing here is a recording or a guess. Every number comes from the same
// snapshot the control panel gets (sim/core.js). This file only draws.
// =============================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';

const G = 9.81, t1 = (kN) => { const t = Math.abs(kN) / G; return t < 9.95 ? t.toFixed(1) : t.toFixed(0); }, OK = '#62e884', BAD = '#ff6a55', DIM = '#8fb0ba', INK = '#dff0f4';
const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const REFS = ['dgps1', 'dgps2', 'fanbeam', 'cyscan', 'hpr'], HUE = { dgps1: '#ffd24a', dgps2: '#ff9f45', fanbeam: '#ff6f91', cyscan: '#c58bff', hpr: '#4cc3ff' };
const PART = [['P', 'Get back to the spot', '#ffd24a'], ['D', 'Slow down, or start a move', '#ff9f45'], ['I', 'Hold against current and waves', '#4cc3ff'], ['FF', 'Hold against the wind', '#c58bff']];
const FORCE = [['wind', 'Wind', '#c58bff'], ['waves', 'Waves', '#4cc3ff'], ['water', 'Current', '#3fd9c4']];
const deg = (v, n) => { const q = v.toFixed(n); return Number(q) === 0 ? q.replace('-', '') : q; };      // no "-0.0"
const good = (r) => r.weight > 0, len = (f) => Math.hypot(f.X, f.Y), svgText = (x, y, t, size, fill, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${more}>${t}</text>`;
const say = (x, y) => { const m = Math.hypot(x, y) || 1, a = Math.abs(x / m) > 0.35 ? (x > 0 ? 'ahead' : 'astern') : '', b = Math.abs(y / m) > 0.35 ? (y > 0 ? 'to starboard' : 'to port') : ''; return [a, b].filter(Boolean).join(' and '); };
const outvoted = (s) => Object.entries(s.vote.sensors).filter(([, v]) => v !== 'OK').map(([n]) => CONFIG.sensors[n].label);

// ---------- The six steps ----------
// view: camera. code: the file a judge can open. big: number on the card. bad: is this step in trouble? now: the live sentence.
const STEPS = [
  { name: 'Sensors', view: 10, code: 'src/dp/sensors.js', why: 'Five instruments measure where she is, three gyros where she points. Every reading is a little wrong, and each in its own way.',
    big: (s) => `${s.refs.filter(good).length} of 5<small>references in use</small>`, bad: (s) => s.refs.some((r) => !good(r)),
    now: (s) => { const b = s.refs.filter((r) => !good(r)).map((r) => r.label); return b.length ? `Not used now: ${b.join(', ')}.` : 'All five are in use. The dots show how far apart their answers are.'; } },
  { name: 'Voting', view: 10, code: 'src/dp/voting.js, references.js', why: 'Two that agree outvote one that does not. That is why there are three gyros, three wind sensors and three motion sensors. Position references are compared with the middle of the others.',
    big: (s) => { const n = outvoted(s).length; return n ? `${n} out<small>outvoted, not used</small>` : '9 of 9<small>sensors agree</small>'; }, bad: (s) => outvoted(s).length > 0,
    now: (s) => { const b = outvoted(s); return b.length ? `Outvoted: ${b.join(', ')}. The DP goes on with the other two.` : 'Nobody is outvoted. Try it: Instructor, Gyro 2 freezes, and then turn the ship.'; } },
  { name: 'Kalman filter', view: 11, code: 'src/dp/estimator.js', why: 'The DP knows the mass of the ship and the push of the thrusters, so it can predict where she should be. It mixes that with the readings. The to-and-fro of the waves is taken out, because no thruster can stop it.',
    big: (s) => `${{ REFERENCES: 'Steady', 'DEAD RECKONING': 'Guessing', 'POSITION LOST': 'Lost', STARTING: 'Starting' }[s.est.mode]}<small>${s.est.mode === 'REFERENCES' ? 'one clean position' : s.est.mode === 'DEAD RECKONING' ? `${Math.max(0, CONFIG.estimator.deadReckoningSeconds - s.est.drSeconds).toFixed(0)} s left` : 'no position'}</small>`, bad: (s) => s.est.mode !== 'REFERENCES',
    now: (s) => (s.est.mode === 'REFERENCES' ? `Dots: what the instruments say. White cross: what the DP believes. The dots are drawn 10 times further apart than they are.` : s.est.mode === 'DEAD RECKONING' ? 'No reference left. It runs on the prediction alone, and that slowly goes wrong.' : 'Too long without a reference. The DP does not know where she is.') },
  { name: 'Controller', view: 11, code: 'src/dp/controller.js', dp: true, why: 'How hard must the ship be pushed, and which way? Four small answers are added up: get back to the spot, slow down, hold against current and waves, hold against the wind.',
    big: (s) => `${t1(len(s.dp.demand))} t<small>push needed</small>`, bad: (s) => s.mode === 'AUTO' && s.dp.error.dist > s.radii.alarm,
    now: (s) => `Together: ${t1(len(s.dp.demand))} tonnes ${say(s.dp.demand.X, s.dp.demand.Y)}, and a turn of ${Math.abs(s.dp.demand.N / G).toFixed(0)} tonne-metres.` },
  { name: 'Thrusters', view: 11, code: 'src/sim/allocation.js', dp: true, why: 'One order for the ship becomes four orders, one for each thruster, with as little work as possible. If a thruster fails, the others share its part. Heading comes first.',
    big: (s) => `${s.thrusters.filter((t) => t.status === 'OK').length} of 4<small>thrusters ready</small>`, bad: (s) => s.thrusters.some((t) => t.status !== 'OK'),
    now: (s) => { const b = s.thrusters.filter((t) => t.status !== 'OK'); return b.length ? `${b.map((t) => `${t.label}: ${t.status.toLowerCase()}`).join('. ')}. The rest do the work.` : 'The arrows show which way each thruster pushes the ship.'; } },
  { name: 'The ship', view: 11, code: 'src/sim/physics.js', dp: true, why: 'Wind, waves and current push one way, the thrusters the other. When they balance, 5,000 tonnes of ship stand still. Then everything starts again, ten times a second.',
    big: (s) => (s.mode === 'AUTO' ? `${s.dp.error.dist.toFixed(1)} m<small>off her spot</small>` : `${s.est.speedKn.toFixed(1)} kn<small>moving</small>`), bad: (s) => s.mode === 'AUTO' && s.dp.error.dist > s.radii.warn,
    now: () => 'The weather arrows are the true forces. Only the simulator knows them. A real DP has to work them out.' },
];
const WALK_SECONDS = 13;

export function createHowSheHolds({ link, cams, ship, host, onChange }) {
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); layer.setAttribute('class', 'howlines'); layer.style.display = 'none'; host.append(layer);
  const box = el('section', 'how'); box.hidden = true; host.append(box);
  const head = el('header', '', '<h2>How she holds</h2>'), walkB = el('button', '', 'Walk me through'), shut = el('button', '', 'Close'), loop = el('ol'), info = el('div', 'info'), words = el('div', 'words'), pic = el('div', 'pic'), dpOn = el('button', 'on2', 'Switch the DP on');
  head.append(walkB, shut); info.append(words, pic); box.append(head, loop, info);
  const why = el('p'), now = el('p', 'now'), code = el('p', 'code'); words.append(why, now, dpOn, code); dpOn.onclick = () => link.send('mode', 'AUTO');
  const cards = STEPS.map((q, i) => { const li = el('li'), b = el('button', '', `<b>${i + 1}. ${q.name}</b><span></span>`); b.onclick = () => { walk = false; pick(i); }; li.append(b); loop.append(li); return b; });
  let open = false, step = 0, walk = false, left = 0, last = 0, k = 0; const trace = [], soft = {}, a = new THREE.Vector3();

  function pick(i) { step = i; left = WALK_SECONDS; cams.setView(STEPS[i].view); cards.forEach((c, n) => { c.classList.toggle('on', n === i); c.setAttribute('aria-pressed', n === i); }); why.textContent = STEPS[i].why; code.textContent = `In the code: ${STEPS[i].code}`; k = 0; walkB.textContent = walk ? 'Stop the walk' : 'Walk me through'; }
  function toggle(v = !open) { if (v === open) return; open = v; box.hidden = !v; layer.style.display = v ? '' : 'none'; document.body.classList.toggle('showhow', v); walk = false; if (v) pick(0); else cams.setView(0); onChange(v); }
  walkB.onclick = () => { walk = !walk; pick(walk ? 0 : step); }; shut.onclick = () => toggle(false);

  // Numbers that jump with every wave are averaged over a few seconds before they are drawn as arrows
  function smooth(key, f, dt) { const q = (soft[key] ||= { X: f.X, Y: f.Y }), c = 1 - Math.exp(-dt / 3); q.X += (f.X - q.X) * c; q.Y += (f.Y - q.Y) * c; return q; }

  // ---------- Lines over the 3D picture. Ship point (ahead, starboard, up; metres) -> place on the screen ----------
  function onScreen(x, y, up) { a.set(y, up, -x); ship.localToWorld(a); a.project(cams.camera); return [((a.x + 1) / 2) * layer.clientWidth, ((1 - a.y) / 2) * layer.clientHeight, a.z < 1]; }
  // Labels stand in two columns, so they never cover each other; a thin line leads to the part
  function labels(list) {
    const W = layer.clientWidth, H = layer.clientHeight, L = list.map((q) => ({ ...q, p: onScreen(...q.at) })).filter((q) => q.p[2]).sort((p, q) => p.p[0] - q.p[0]), half = Math.ceil(L.length / 2); let o = '';
    [L.slice(0, half), L.slice(half)].forEach((side, right) => { side.sort((p, q) => p.p[1] - q.p[1]); const gap = Math.min(34, (H - 90) / Math.max(1, side.length)), top = Math.max(62, Math.min(H - 26 - gap * (side.length - 1), side.reduce((n, q) => n + q.p[1], 0) / Math.max(1, side.length) - (gap * (side.length - 1)) / 2));
      side.forEach((q, i) => { const y = top + i * gap, w = q.text.length * 7.6 + 20, x = right ? W - w - 14 : 14, e = right ? x : x + w; o += `<path d="M${e} ${y}L${q.p[0].toFixed(1)} ${q.p[1].toFixed(1)}" stroke="${q.hue}" stroke-width="1.6" opacity=".9"/><circle cx="${q.p[0].toFixed(1)}" cy="${q.p[1].toFixed(1)}" r="${q.big || 4}" fill="${q.hue}" stroke="#07131a"/><rect x="${x}" y="${y - 12}" width="${w}" height="24" rx="3" fill="#07131a" fill-opacity=".86" stroke="${q.hue}"/>${svgText(x + w / 2, y + 5, q.text, 14.5, INK, 'text-anchor="middle" font-weight="600"')}`; }); });
    return o;
  }
  // An arrow from a ship point, X ahead and Y to starboard, L metres long
  function arrow(x, y, up, X, Y, L, hue, w = 6, tag = '') {
    const m = Math.hypot(X, Y); if (m < 1 || L < 1.5) return ''; const p = onScreen(x, y, up), q = onScreen(x + (X / m) * L, y + (Y / m) * L, up); if (!p[2] || !q[2]) return '';
    const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n, h = Math.min(w * 2.4, n * 0.6), bx = q[0] - ux * h, by = q[1] - uy * h, f = (v) => v.toFixed(1);
    return `<path d="M${f(p[0])} ${f(p[1])}L${f(bx)} ${f(by)}" stroke="#07131a" stroke-width="${w + 3}" opacity=".55"/><path d="M${f(p[0])} ${f(p[1])}L${f(bx)} ${f(by)}" stroke="${hue}" stroke-width="${w}"/><path d="M${f(q[0])} ${f(q[1])}L${f(bx - uy * h * 0.62)} ${f(by + ux * h * 0.62)}L${f(bx + uy * h * 0.62)} ${f(by - ux * h * 0.62)}Z" fill="${hue}" stroke="#07131a" stroke-width="1"/>${tag ? svgText(f(q[0] + ux * 16), f(q[1] + uy * 16 + 5), tag, 15, INK, `text-anchor="${ux > 0.3 ? 'start' : ux < -0.3 ? 'end' : 'middle'}" font-weight="700" stroke="#07131a" stroke-width="4" paint-order="stroke"`) : ''}`;
  }
  const spot = (n) => { const c = CONFIG.sensors[n]; return [c.x, c.y, -c.z]; };
  const offOf = (r, s) => (r.pos ? [r.pos.north - s.est.north, r.pos.east - s.est.east] : null);
  const DRAW = [
    (s) => labels(REFS.map((n) => { const r = s.refs.find((q) => q.name === n); return { at: spot(n), hue: good(r) ? OK : BAD, text: good(r) ? `${r.label.replace(' laser', '')}, share ${Math.round(r.weight * 100)}%` : `${r.label}: not used` }; })),
    (s) => labels(s.sensors.filter((q) => /^(gyro|anemo|mru)/.test(q.name)).map((q) => { const v = q.reading, ok = s.vote.sensors[q.name] === 'OK', t = !v ? 'no data' : q.name.startsWith('gyro') ? `${v.headingDeg.toFixed(1)}°` : q.name.startsWith('anemo') ? `${v.speedKn.toFixed(0)} kn` : `roll ${deg(v.rollDeg, 1)}°`; return { at: spot(q.name), hue: ok ? OK : BAD, text: `${q.label}: ${t}${ok ? '' : ', out'}` }; })),
    (s) => { const h = (s.est.headingDeg * Math.PI) / 180, c = Math.cos(h), n = Math.sin(h), lim = (v) => Math.max(-60, Math.min(60, v * 10));
      const dots = s.refs.filter((r) => r.pos).map((r) => { const d = offOf(r, s); return { at: [lim(d[0] * c + d[1] * n), lim(-d[0] * n + d[1] * c), 4], hue: good(r) ? HUE[r.name] : BAD, text: good(r) ? r.label : `${r.label}: not used`, big: 7 }; }), p = onScreen(0, 0, 4);
      return `${labels(dots)}<path d="M${p[0] - 15} ${p[1]}h30M${p[0]} ${p[1] - 15}v30" stroke="#07131a" stroke-width="8"/><path d="M${p[0] - 14} ${p[1]}h28M${p[0]} ${p[1] - 14}v28" stroke="#fff" stroke-width="4"/>`; },
    (s, dt) => { const F = PART.map(([id, , hue]) => [smooth(id, s.dp.parts[id], dt), hue]), T = smooth('sum', s.dp.demand, dt), big = Math.max(60, len(T), ...F.map(([f]) => len(f))); return F.map(([f, hue]) => arrow(0, 0, 6, f.X, f.Y, (len(f) / big) * 42, hue, 6)).join('') + arrow(0, 0, 6, T.X, T.Y, (len(T) / big) * 42, '#fff', 8, `${t1(len(T))} t`); },
    (s) => s.thrusters.map((q) => { const t = CONFIG.thrusters[q.name], az = q.type === 'azimuth', r = (q.angle * Math.PI) / 180, X = az ? q.thrust * Math.cos(r) : 0, Y = az ? q.thrust * Math.sin(r) : q.thrust; return arrow(t.x, t.y || 0, 4, X, Y, 5 + (Math.abs(q.thrust) / q.max) * 40, q.status === 'OK' ? OK : BAD, 7); }).join('') + labels(s.thrusters.map((q) => ({ at: [CONFIG.thrusters[q.name].x, CONFIG.thrusters[q.name].y || 0, 4], hue: q.status === 'OK' ? OK : BAD, text: q.status === 'OK' ? `${q.label}: ${t1(q.thrust)} t` : `${q.label}: ${q.status.toLowerCase()}` }))),
    (s, dt) => { const F = FORCE.map(([id, n, hue]) => [smooth(id, s.force[id], dt), hue, n]), T = smooth('push', s.force.thrust, dt), big = Math.max(60, len(T), ...F.map(([f]) => len(f))); return F.map(([f, hue, n], i) => arrow([16, 0, -16][i], 0, 6, f.X, f.Y, (len(f) / big) * 42, hue, 6, len(f) > big * 0.12 ? n : '')).join('') + arrow(0, 0, 6, T.X, T.Y, (len(T) / big) * 42, OK, 9, `Thrusters ${t1(len(T))} t`); },
  ];

  // ---------- Small pictures beside the words, 380 x 118 ----------
  const frame = (g) => `<svg viewBox="0 0 380 118">${g}</svg>`;
  const bars = (rows, max, unit) => rows.map(([n, v, hue, txt], i) => { const h = 118 / rows.length, y = i * h + h / 2; return `${svgText(0, y + 5, n, 14.5, INK)}<rect x="212" y="${y - 6}" width="118" height="12" fill="#12303c"/><rect x="212" y="${y - 6}" width="${(Math.min(1, v / max) * 118).toFixed(1)}" height="12" fill="${hue}"/>${svgText(380, y + 5, txt ?? `${t1(v)} ${unit}`, 14.5, INK, 'text-anchor="end" font-weight="600"')}`; }).join('');
  const PICTURE = [
    (s) => { let o = ''; for (const [r, t] of [[18, '1 m'], [36, '2 m'], [54, '3 m']]) o += `<circle cx="59" cy="59" r="${r}" fill="none" stroke="#1f4252"/>${svgText(62, 59 - r + 12, t, 11, DIM)}`; s.refs.forEach((r, i) => { const d = offOf(r, s); if (d) { const m = Math.min(1, 56 / (Math.hypot(...d) * 18 || 1)); o += `<circle cx="${59 + d[1] * 18 * m}" cy="${59 - d[0] * 18 * m}" r="5" fill="${good(r) ? HUE[r.name] : 'none'}" stroke="${good(r) ? 'none' : BAD}" stroke-width="2"/>`; } o += `<circle cx="150" cy="${13 + i * 23}" r="5" fill="${HUE[r.name]}"/>${svgText(163, 18 + i * 23, r.label, 14.5, INK)}${svgText(380, 18 + i * 23, good(r) ? `${Math.hypot(...(d || [0, 0])).toFixed(1)} m away` : !r.enabled ? 'switched off' : r.status.toLowerCase(), 14.5, good(r) ? DIM : BAD, 'text-anchor="end"')}`; }); return frame(o); },
    (s) => { const R = (n) => s.sensors.find((q) => q.name === n)?.reading, rows = [['Heading', 'gyro', (r) => `${r.headingDeg.toFixed(1)}°`, `${(s.vote.heading.value ?? 0).toFixed(1)}°`], ['Wind', 'anemo', (r) => `${r.speedKn.toFixed(1)}`, `${s.vote.wind.speedKn.toFixed(1)} kn`], ['Roll', 'mru', (r) => `${deg(r.rollDeg, 2)}°`, `${deg(s.vote.mru.rollDeg, 2)}°`]]; return frame([1, 2, 3].map((i) => svgText(70 + i * 62, 14, `No. ${i}`, 13, DIM, 'text-anchor="end"')).join('') + svgText(380, 14, 'The DP uses', 13, DIM, 'text-anchor="end"') + rows.map(([n, id, f, used], j) => { const y = 46 + j * 32; return svgText(0, y, n, 15, INK) + [1, 2, 3].map((i) => { const r = R(id + i), ok = s.vote.sensors[id + i] === 'OK'; return svgText(70 + i * 62, y, r ? f(r) : '–', 15, ok ? OK : BAD, `text-anchor="end"${ok ? '' : ' text-decoration="line-through"'}`); }).join('') + svgText(380, y, used, 16, INK, 'text-anchor="end" font-weight="700"'); }).join('')); },
    () => { if (trace.length < 2) return frame(''); const T = trace.at(-1).t, mid = trace.reduce((n, q) => n + q.est, 0) / trace.length, X = (t) => 380 - ((T - t) / 60) * 380, Y = (v) => Math.max(4, Math.min(100, 52 - (v - mid) * 16)); let o = ''; for (const q of trace) for (const n in q.raw) o += `<rect x="${X(q.t).toFixed(1)}" y="${Y(q.raw[n]).toFixed(1)}" width="2.4" height="2.4" fill="${HUE[n]}"/>`; return frame(`${o}<polyline points="${trace.map((q) => `${X(q.t).toFixed(1)},${Y(q.est).toFixed(1)}`).join(' ')}" fill="none" stroke="#fff" stroke-width="2.6"/>${svgText(0, 116, 'North and south, last minute. Dots: readings. White: the DP.', 13, DIM)}`); },
    (s) => frame(bars(PART.map(([id, n, hue]) => [n, len(soft[id] || s.dp.parts[id]), hue]), Math.max(60, ...PART.map(([id]) => len(soft[id] || s.dp.parts[id]))), 't')),
    (s) => frame(bars(s.thrusters.map((q) => [q.label, Math.abs(q.thrust), q.status === 'OK' ? OK : BAD, `${Math.round((Math.abs(q.thrust) / q.max) * 100)}%`]).map((q, i) => [q[0], q[1] / s.thrusters[i].max, q[2], q[3]]), 1, '')),
    (s) => frame(bars([...FORCE.map(([id, n, hue]) => [n, len(soft[id] || s.force[id]), hue]), ['Thrusters, against them', len(soft.push || s.force.thrust), OK]], Math.max(60, len(soft.push || s.force.thrust), ...FORCE.map(([id]) => len(soft[id] || s.force[id]))), 't')),
  ];

  return {
    toggle, get open() { return open; }, pick,
    // called for every picture
    update(s) {
      const at = performance.now(), dt = Math.min(0.2, (at - last) / 1000); last = at;
      const p = trace.at(-1); if (p && s.t < p.t) trace.length = 0;
      if (!p || s.t - p.t >= 0.5) { trace.push({ t: s.t, est: s.est.north, raw: Object.fromEntries(s.refs.filter((r) => r.pos && good(r)).map((r) => [r.name, r.pos.north])) }); while (trace.length && s.t - trace[0].t > 60) trace.shift(); }
      if (!open) return;
      if (walk) { left -= dt; if (left <= 0) pick((step + 1) % STEPS.length); }
      const q = STEPS[step], off = q.dp && s.mode !== 'AUTO';
      layer.innerHTML = off ? '' : DRAW[step](s, dt);
      if (k++ % 12) return;
      cards.forEach((c, i) => { const t = STEPS[i].big(s); if (c.lastChild.innerHTML !== t) c.lastChild.innerHTML = t; c.classList.toggle('bad', STEPS[i].bad(s)); });
      now.textContent = off ? 'The DP is not holding her position now.' : q.now(s); dpOn.hidden = !off; code.hidden = off; pic.innerHTML = off ? '' : PICTURE[step](s);
    },
  };
}
