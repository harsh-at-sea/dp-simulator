// =============================================================
// plot.js — the position plot: the DPO's main picture, seen from above.
//
// It shows where the DP BELIEVES the ship is (the estimate), her spot (blue
// cross) with the warning and alarm circles, the track of the last ten minutes,
// the rig with its 45 m limit line, each position reference as a small letter,
// the wind and the current. Click on it = propose a new position.
// =============================================================
import { CONFIG } from '../config.js';
import { el } from './parts.js';

const D = Math.PI / 180, P = CONFIG.platform, RANGES = [15, 30, 60, 110, 200];              // metres from the middle to the edge
export const REF_MARK = { dgps1: 'D1', dgps2: 'D2', fanbeam: 'F', cyscan: 'C', hpr: 'H' }, RIG_LIMIT = 45;
// Shortest distance from a point to the rig's deck edge
export const rigDistance = (n, e) => Math.hypot(Math.max(0, Math.abs(n - P.north) - P.deckNorthSouth / 2), Math.max(0, Math.abs(e - P.east) - P.deckEastWest / 2));

export function createPlot(box, { onPick, scale = () => 1, start = 2 }) {
  const canvas = el('canvas', 'plot'), tools = el('div', 'tools'); box.append(canvas, tools);
  const g = canvas.getContext('2d'), pic = new Image(); pic.src = new URL('../../assets/ship-top.png', import.meta.url); let range = start, view = null, mark = null, trail = [], lastT = -1;
  const css = getComputedStyle(box), col = (n) => css.getPropertyValue('--' + n).trim();
  for (const [t, d, title] of [['+', -1, 'Closer'], ['−', 1, 'Wider']]) { const b = el('button', 'tool', t); b.title = title; b.onclick = () => zoom(d); tools.append(b); }
  const zoom = (d) => { range = Math.min(RANGES.length - 1, Math.max(0, range + d)); };
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.sign(e.deltaY)); }, { passive: false });
  canvas.onclick = (e) => { if (!view) return; const r = canvas.getBoundingClientRect(), f = view.W / r.width; onPick(view.n - ((e.clientY - r.top) * f - view.H / 2) / view.k, view.e + ((e.clientX - r.left) * f - view.W / 2) / view.k); };

  function track(s) { if (s.t < lastT) trail = []; if (s.t - lastT >= 1 || s.t < lastT) { lastT = s.t; if (s.est.valid) trail.push([s.est.north, s.est.east]); if (trail.length > 600) trail.shift(); } }
  function draw(s) {
    const W = canvas.clientWidth, H = canvas.clientHeight, dpr = (window.devicePixelRatio || 1) * scale(); if (!W) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const auto = s.mode === 'AUTO', est = s.est, sp = s.dp.setpoint, c = auto ? sp : est, half = Math.min(W, H) / 2, R = RANGES[range], k = (half - 6) / R, x0 = W / 2, y0 = H / 2; view = { n: c.north, e: c.east, k, W, H };
    const X = (e) => x0 + (e - c.east) * k, Y = (n) => y0 - (n - c.north) * k, font = (size, w = 500) => { g.font = `${w} ${size}px Barlow, "Segoe UI", Arial`; };
    const circle = (x, y, r, stroke, w = 1) => { g.strokeStyle = stroke; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }, label = (t, x, y, colour) => { g.lineWidth = 3; g.strokeStyle = col('lcd'); g.strokeText(t, x, y); g.fillStyle = colour; g.fillText(t, x, y); };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    // rig and its limit line
    const box = (m) => { const a = (P.deckEastWest / 2) * k, b = (P.deckNorthSouth / 2) * k, q = m * k; g.beginPath(); g.roundRect(X(P.east) - a - q, Y(P.north) - b - q, 2 * (a + q), 2 * (b + q), q); };
    box(RIG_LIMIT); g.fillStyle = 'rgba(255,91,69,.07)'; g.fill(); g.setLineDash([7, 5]); g.lineWidth = 1.3; g.strokeStyle = col('bad'); g.stroke(); g.setLineDash([]); box(0); g.fillStyle = '#c98f16'; g.fill();
    // rings and compass letters
    for (const q of [0.5, 1]) circle(x0, y0, (half - 6) * q, col('grid')); font(12); for (const q of [0.5, 1]) label(`${R * q} m`, x0 + (half - 6) * q * 0.707, y0 + (half - 6) * q * 0.707, col('dim'));
    font(15, 600); [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]].forEach(([t, a, b]) => label(t, x0 + a * (half - 18), y0 + b * (half - 18), col('text')));
    // track, ship picture, heading line
    g.strokeStyle = col('trail'); g.lineWidth = 1.4; g.beginPath(); trail.forEach(([n, e], i) => (i ? g.lineTo(X(e), Y(n)) : g.moveTo(X(e), Y(n)))); g.stroke();
    const sx = X(est.east), sy = Y(est.north), h = est.headingDeg * D; g.save(); g.translate(sx, sy); g.rotate(h); if (!est.valid) g.globalAlpha = 0.4; if (pic.complete && pic.naturalWidth) g.drawImage(pic, -19.8 * k, -44 * k, 39.6 * k, 88 * k); g.restore();
    g.strokeStyle = col('text'); g.lineWidth = 1.2; g.beginPath(); g.moveTo(sx + Math.sin(h) * 43 * k, sy - Math.cos(h) * 43 * k); g.lineTo(sx + Math.sin(h) * 58 * k, sy - Math.cos(h) * 58 * k); g.stroke();
    if (auto) {
      const x = X(sp.east), y = Y(sp.north), t = s.dp.target; circle(x, y, s.radii.warn * k, col('warn'), 1.8); circle(x, y, s.radii.alarm * k, col('bad'), 1.8);
      if (Math.hypot(t.north - sp.north, t.east - sp.east) > 0.5) { g.strokeStyle = col('set'); g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X(t.east), Y(t.north)); g.lineTo(x, y); g.stroke(); g.setLineDash([]); }
      g.strokeStyle = col('set'); g.lineWidth = 2.6; g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.moveTo(x, y - 9); g.lineTo(x, y + 9); g.stroke();
    }
    if (s.rov?.launched && s.rov.seen) { const q = s.rov.seen, c0 = s.rov.centre, x = X(q.east), y = Y(q.north); if (c0) { g.setLineDash([3, 3]); circle(X(c0.east), Y(c0.north), s.rov.radius * k, col('set'), 1.4); g.setLineDash([]); } g.fillStyle = '#ffd24a'; g.fillRect(x - 5, y - 4, 10, 8); font(13, 600); label('ROV', x + 21, y, '#ffd24a'); }
    if (auto && s.dp.toGo.metres > 1) { font(14, 600); const q = s.dp.toGo.seconds; label(`${s.dp.toGo.metres.toFixed(0)} m, ${Math.floor(q / 60)}:${String(Math.floor(q % 60)).padStart(2, '0')}`, X(sp.east), Y(sp.north) + 24, col('set')); }
    // references: dots where each one says the ship is (only useful from close by)
    if (R <= 30) { font(12, 600); for (const r of s.refs) if (r.pos) { const x = X(r.pos.east), y = Y(r.pos.north); g.fillStyle = col(r.weight > 0 ? 'ok' : 'bad'); g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); label(REF_MARK[r.name], x + 12, y - 7, col(r.weight > 0 ? 'ok' : 'bad')); } }
    if (mark) { const x = X(mark.e), y = Y(mark.n); g.strokeStyle = col('warn'); g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(sx, sy); g.lineTo(x, y); g.stroke(); g.setLineDash([]); circle(x, y, 9, col('warn'), 2.4); }
    // wind (white) and current (blue): the arrows show which way they push
    const arrow = (from, r, colour, t, side) => { const a = from * D, x = x0 + Math.sin(a) * r, y = y0 - Math.cos(a) * r; g.save(); g.translate(x, y); g.rotate(a + Math.PI); g.fillStyle = g.strokeStyle = colour; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 17); g.lineTo(0, -4); g.stroke(); g.beginPath(); g.moveTo(0, -17); g.lineTo(9, -1); g.lineTo(-9, -1); g.fill(); g.restore(); font(13, 600); label(t, Math.max(28, Math.min(W - 28, x + side * 34)), y, colour); };
    const wd = est.headingDeg + s.vote.wind.fromDeg; if (s.vote.wind.speedKn > 1) arrow(wd, half - 44, '#ffffff', `${s.vote.wind.speedKn.toFixed(0)} kn`, 1);
    if (est.valid && est.current.speedKn > 0.15) arrow(est.current.toDeg, half - 48, col('set'), `${est.current.speedKn.toFixed(1)} kn`, -1);
  }
  return { draw, track, setMark: (m) => { mark = m; }, trail: () => trail };
}
