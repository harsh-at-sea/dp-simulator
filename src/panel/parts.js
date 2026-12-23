// =============================================================
// parts.js — small building blocks of the control panel:
//   html elements, drawing helpers for the round gauges, and KEYS.
//
// Keys that change how the ship is steered must be pressed TWICE within four
// seconds, as on a real DP desk. The first press only arms the key (it turns
// amber). That is how accidents by elbow are avoided.
// =============================================================
import { click } from './sound.js';

export const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
export const deg3 = (x) => (Number.isFinite(x) ? String(Math.round(x + 720) % 360).padStart(3, '0') : '–');
export const hms = (t) => [t / 3600, (t / 60) % 60, t % 60].map((x) => String(Math.floor(x)).padStart(2, '0')).join(':');

// ---------- SVG helpers. Angles in degrees: 0 = up, clockwise ----------
export const pol = (cx, cy, r, d) => [cx + r * Math.sin((d * Math.PI) / 180), cy - r * Math.cos((d * Math.PI) / 180)];
const at = (cx, cy, r, d) => pol(cx, cy, r, d).map((v) => v.toFixed(1)).join(' ');
export const line = (x1, y1, x2, y2, stroke, w = 1) => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${w}"/>`;
export const circle = (x, y, r, fill = 'none', stroke = 'none', w = 1, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${more}/>`;
export const text = (x, y, t, size, fill, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" dominant-baseline="central" ${more}>${t}</text>`;
export const arcPath = (cx, cy, r, a, b) => { if (b < a) [a, b] = [b, a]; return `M${at(cx, cy, r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${at(cx, cy, r, b)}`; };
export const ticks = (cx, cy, r, len, step, stroke, w, from = 0, to = 360) => { let o = ''; for (let d = from; d < to - 0.01; d += step) o += line(...pol(cx, cy, r, d), ...pol(cx, cy, r - len, d), stroke, w); return o; };

// ---------- Keys ----------
export function createKeys() {
  const all = []; let armed = null, timer = 0; const listeners = [];
  const disarm = () => { armed?.classList.remove('arm'); armed = null; listeners.forEach((f) => f(null)); };
  // twice: needs a second press. lit(s): when its lamp is on. dead(s): when it cannot be used. label(s): text that changes.
  function key(label, { act, twice = false, lit, dead, live, cls = '', title = '' }) {
    const b = el('button', 'key ' + cls, `<span>${label}</span>`); b.type = 'button'; if (title) b.title = title;
    b.onclick = () => {
      click();
      if (twice && armed !== b) { disarm(); armed = b; b.classList.add('arm'); listeners.forEach((f) => f(b.textContent)); clearTimeout(timer); timer = setTimeout(disarm, 4000); return; }
      if (armed) disarm(); act();
    };
    all.push({ b, lit, dead, live }); return b;
  }
  return { key, onArm: (f) => listeners.push(f), update(s) { for (const { b, lit, dead, live } of all) { if (lit) b.classList.toggle('on', !!lit(s)); if (dead) b.disabled = !!dead(s); if (live) { const t = live(s); if (b.firstChild.innerHTML !== t) b.firstChild.innerHTML = t; } } } };
}
