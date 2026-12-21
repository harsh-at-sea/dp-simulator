import * as THREE from 'three';

// =============================================================================
// LIVE BRIDGE SCREENS (Claude, 20 Dec 2026)
//
// Draws DP / navigation pages onto the 3D screen meshes made by bridgeInterior.js, using one
// canvas + CanvasTexture per screen, redrawn a few times per second from a STATE object.
// The screens use an unlit material (MeshBasicMaterial), so they glow like real monitors.
//
//   const screens = createBridgeScreens(shipRoot);
//   screens.update(dt, state);          // call every frame; redraws at REDRAW_HZ
//
// STATE (all in SI, North/East metres, heading deg clockwise from North):
//   { time, mode: 'AUTO POS' | 'JOYSTICK' | 'MANUAL' | 'OFF',
//     est: { north, east, headingDeg }, setpoint: { north, east, headingDeg },
//     footprint: [[north, east], ...]  (last few minutes),
//     refs: [{ name, north, east, ok }], warnRadius, alarmRadius,
//     thrusters: [{ name, label, type: 'tunnel'|'azimuth', rpmPercent, angleDeg, cmdPercent, cmdAngleDeg, ok }],
//     wind: { fromDeg, speedKn }, current: { toDeg, speedKn }, waves: { hs, fromDeg },
//     loadPercent, caOk, alarms: [{ text, level: 'alarm'|'warning' }],
//     platform: { north, east } (for radar / ECDIS), speedKn, gyros: [deg..], dgps: [ok..] }
// In the simulator these come from dp / nav / env / thruster model; ship-fit.html feeds a demo.
// =============================================================================

const REDRAW_HZ = 4;
const W = 640, H = 384;               // canvas size (16:10-ish)
const COL = {
  bg: '#0b1218', panel: '#122029', grid: '#1f3644', text: '#cfe3ee', dim: '#6f8c9c',
  cyan: '#38bdf8', green: '#22c55e', amber: '#f59e0b', red: '#ef4444', white: '#f1f5f9', ship: '#e2e8f0',
};

function header(c, title, right, color = COL.cyan) {
  c.fillStyle = '#16303e'; c.fillRect(0, 0, W, 34);
  c.fillStyle = color; c.font = 'bold 18px sans-serif'; c.textAlign = 'left'; c.fillText(title, 12, 23);
  c.fillStyle = COL.text; c.textAlign = 'right'; c.fillText(right, W - 12, 23);
  c.textAlign = 'left';
}
const rad = (d) => (d * Math.PI) / 180;
const fmt = (v, n = 1) => (Number.isFinite(v) ? v.toFixed(n) : '--');
const wrap360 = (d) => ((d % 360) + 360) % 360;

// ship outline 80 x 18 m (bow up), in metres
const HULL = [[40, 0], [34, 7], [20, 9], [-38, 9], [-40, 7], [-40, -7], [-38, -9], [20, -9], [34, -7]];

// ---------------- pages ----------------
function pagePosition(c, s) {
  const sp = s.setpoint || s.est;
  const dN = s.est.north - sp.north, dE = s.est.east - sp.east;
  const dist = Math.hypot(dN, dE);
  header(c, `DP  ${s.mode}`, `POS ${fmt(dist)} m   HDG ${fmt(wrap360(s.est.headingDeg))}°`, s.caOk === false ? COL.amber : COL.cyan);
  // plot area (left square)
  const px = 10, py = 42, ps = H - 52, cx = px + ps / 2, cy = py + ps / 2;
  c.fillStyle = COL.panel; c.fillRect(px, py, ps, ps);
  const range = 60;                                                  // metres centre-to-edge, so the 80 m ship fits
  const k = (ps / 2) / range;
  c.strokeStyle = COL.grid; c.lineWidth = 1;
  for (const r of [range / 3, (2 * range) / 3, range]) { c.beginPath(); c.arc(cx, cy, r * k, 0, Math.PI * 2); c.stroke(); }
  c.beginPath(); c.moveTo(cx - ps / 2, cy); c.lineTo(cx + ps / 2, cy); c.moveTo(cx, cy - ps / 2); c.lineTo(cx, cy + ps / 2); c.stroke();
  // warning / alarm circles
  for (const [r, col] of [[s.warnRadius, COL.amber], [s.alarmRadius, COL.red]]) {
    if (!r) continue; c.setLineDash([6, 5]); c.strokeStyle = col; c.beginPath(); c.arc(cx, cy, r * k, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  }
  const toXY = (n, e) => [cx + (e - sp.east) * k, cy - (n - sp.north) * k];
  // footprint
  c.fillStyle = 'rgba(56,189,248,0.55)';
  for (const [n, e] of s.footprint || []) { const [x, y] = toXY(n, e); c.fillRect(x - 1, y - 1, 2, 2); }
  // references
  for (const r of s.refs || []) { const [x, y] = toXY(r.north, r.east); c.fillStyle = r.ok ? COL.green : COL.red; c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.fill(); }
  // setpoint cross
  c.strokeStyle = COL.cyan; c.lineWidth = 2; c.beginPath(); c.moveTo(cx - 8, cy); c.lineTo(cx + 8, cy); c.moveTo(cx, cy - 8); c.lineTo(cx, cy + 8); c.stroke();
  // ship outline at the estimated position and heading (to scale)
  const [sx, sy] = toXY(s.est.north, s.est.east);
  c.save(); c.translate(sx, sy); c.rotate(rad(s.est.headingDeg));
  c.strokeStyle = COL.ship; c.lineWidth = 1.5; c.fillStyle = 'rgba(226,232,240,0.12)';
  c.beginPath(); HULL.forEach(([a, b], i) => { const X = b * k, Y = -a * k; i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.fill(); c.stroke();
  c.restore();
  // north arrow + scale
  c.fillStyle = COL.text; c.font = 'bold 13px sans-serif'; c.fillText('N', px + 8, py + 18);
  c.fillStyle = COL.dim; c.font = '12px sans-serif'; c.fillText(`ring ${fmt(range / 3, 0)} m`, px + 8, py + ps - 8);
  // footprint zoom (inset): 10 m from centre to edge, warning/alarm circles and the last positions
  const zs = 104, zx = px + ps - zs - 6, zy = py + 6, zc = [zx + zs / 2, zy + zs / 2], zk = (zs / 2) / 10;
  c.fillStyle = '#0b1820'; c.fillRect(zx, zy, zs, zs); c.strokeStyle = COL.grid; c.strokeRect(zx, zy, zs, zs);
  for (const [r, col] of [[s.warnRadius, COL.amber], [s.alarmRadius, COL.red]]) {
    if (!r) continue; c.strokeStyle = col; c.beginPath(); c.arc(zc[0], zc[1], r * zk, 0, Math.PI * 2); c.stroke();
  }
  c.fillStyle = 'rgba(56,189,248,0.8)';
  for (const [n, e] of s.footprint || []) c.fillRect(zc[0] + (e - sp.east) * zk - 1, zc[1] - (n - sp.north) * zk - 1, 2, 2);
  c.fillStyle = COL.white; c.beginPath(); c.arc(zc[0] + dE * zk, zc[1] - dN * zk, 3.5, 0, Math.PI * 2); c.fill();
  c.fillStyle = COL.dim; c.fillText('10 m', zx + 4, zy + zs - 5);
  // readouts (right)
  const rx = px + ps + 16;
  const hdgErr = ((s.est.headingDeg - sp.headingDeg + 540) % 360) - 180;
  const lines = [
    ['North err', `${fmt(dN)} m`], ['East err', `${fmt(dE)} m`], ['Distance', `${fmt(dist)} m`],
    ['Heading', `${fmt(wrap360(s.est.headingDeg))}°`], ['Hdg set', `${fmt(wrap360(sp.headingDeg))}°`], ['Hdg err', `${fmt(hdgErr)}°`],
    ['Speed', `${fmt(s.speedKn ?? 0, 2)} kn`], ['Thrust', `${fmt(s.loadPercent ?? 0, 0)} %`],
  ];
  c.font = '14px sans-serif';
  lines.forEach(([a, b], i) => {
    c.fillStyle = COL.dim; c.fillText(a, rx, py + 22 + i * 30);
    c.fillStyle = COL.white; c.font = 'bold 16px sans-serif'; c.fillText(b, rx + 92, py + 22 + i * 30); c.font = '14px sans-serif';
  });
  c.fillStyle = s.caOk === false ? COL.amber : COL.green;
  c.fillRect(rx, H - 40, W - rx - 12, 28);
  c.fillStyle = '#04110a'; c.font = 'bold 14px sans-serif';
  c.fillText(s.caOk === false ? 'CONSEQUENCE: NOT OK' : 'CONSEQUENCE: OK', rx + 10, H - 21);
}

function dial(c, x, y, r, t) {
  c.strokeStyle = COL.grid; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
  for (let a = 0; a < 360; a += 30) { const q = rad(a); c.beginPath(); c.moveTo(x + Math.sin(q) * r * 0.86, y - Math.cos(q) * r * 0.86); c.lineTo(x + Math.sin(q) * r, y - Math.cos(q) * r); c.stroke(); }
  const pct = Math.abs(t.rpmPercent || 0) / 100;
  // thrust arc
  c.strokeStyle = t.ok === false ? COL.red : COL.green; c.lineWidth = 6;
  c.beginPath(); c.arc(x, y, r + 7, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2); c.stroke();
  // commanded angle (dashed) and actual angle (solid arrow)
  if (Number.isFinite(t.cmdAngleDeg)) {
    const q = rad(t.cmdAngleDeg); c.setLineDash([4, 4]); c.strokeStyle = COL.amber; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(q) * r * 0.9, y - Math.cos(q) * r * 0.9); c.stroke(); c.setLineDash([]);
  }
  const q = rad(t.angleDeg || 0);
  c.strokeStyle = COL.cyan; c.fillStyle = COL.cyan; c.lineWidth = 4;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(q) * r * 0.82, y - Math.cos(q) * r * 0.82); c.stroke();
  c.beginPath(); c.arc(x + Math.sin(q) * r * 0.82, y - Math.cos(q) * r * 0.82, 5, 0, Math.PI * 2); c.fill();
  c.fillStyle = COL.text; c.font = 'bold 14px sans-serif'; c.textAlign = 'center';
  c.fillText(t.label || t.name, x, y + r + 26);
  c.font = '13px sans-serif'; c.fillStyle = COL.white;
  c.fillText(`${fmt(t.rpmPercent || 0, 0)} %  ${fmt(wrap360(t.angleDeg || 0), 0)}°`, x, y + r + 44);
  c.textAlign = 'left';
}

function tunnelBar(c, x, y, w, h, t) {
  c.fillStyle = COL.panel; c.fillRect(x, y, w, h);
  c.strokeStyle = COL.grid; c.strokeRect(x, y, w, h);
  const mid = x + w / 2, v = Math.max(-1, Math.min(1, (t.rpmPercent || 0) / 100));
  c.fillStyle = t.ok === false ? COL.red : COL.green;
  if (v >= 0) c.fillRect(mid, y + 4, (w / 2 - 4) * v, h - 8); else c.fillRect(mid + (w / 2 - 4) * v, y + 4, -(w / 2 - 4) * v, h - 8);
  if (Number.isFinite(t.cmdPercent)) { c.fillStyle = COL.amber; c.fillRect(mid + (w / 2 - 4) * Math.max(-1, Math.min(1, t.cmdPercent / 100)) - 1, y, 3, h); }
  c.fillStyle = COL.white; c.fillRect(mid - 1, y, 2, h);
  c.fillStyle = COL.text; c.font = 'bold 14px sans-serif'; c.fillText(t.label || t.name, x, y - 8);
  c.textAlign = 'right'; c.fillStyle = COL.white; c.fillText(`${fmt(t.rpmPercent || 0, 0)} % ${v >= 0 ? 'STBD' : 'PORT'}`, x + w, y - 8); c.textAlign = 'left';
}

function pageThrusters(c, s) {
  header(c, 'THRUSTERS', `LOAD ${fmt(s.loadPercent ?? 0, 0)} %`);
  const az = (s.thrusters || []).filter((t) => t.type === 'azimuth');
  const tu = (s.thrusters || []).filter((t) => t.type === 'tunnel');
  tu.forEach((t, i) => tunnelBar(c, 30, 76 + i * 64, W - 60, 26, t));
  az.forEach((t, i) => dial(c, W * (0.28 + 0.44 * i), 270, 58, t));
  // ship silhouette between the dials
  c.strokeStyle = COL.dim; c.lineWidth = 1;
  c.beginPath(); HULL.forEach(([a, b], i) => { const X = W / 2 + b * 2.0, Y = 255 - a * 1.4; i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.stroke();
}

function compass(c, x, y, r, hdg) {
  c.strokeStyle = COL.grid; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
  c.fillStyle = COL.dim; c.font = 'bold 13px sans-serif'; c.textAlign = 'center';
  for (const [l, a] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) { const q = rad(a); c.fillText(l, x + Math.sin(q) * (r - 14), y - Math.cos(q) * (r - 14) + 5); }
  c.textAlign = 'left';
  const q = rad(hdg); c.strokeStyle = COL.white; c.lineWidth = 3;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(q) * r * 0.85, y - Math.cos(q) * r * 0.85); c.stroke();
}

function pageEnvironment(c, s) {
  header(c, 'ENVIRONMENT / SENSORS', `HDG ${fmt(wrap360(s.est.headingDeg))}°`);
  const x = 120, y = 210, r = 95;
  compass(c, x, y, r, s.est.headingDeg);
  // wind arrow (blowing FROM): draw an arrow from outside pointing in
  if (s.wind) {
    const q = rad(s.wind.fromDeg); c.strokeStyle = COL.cyan; c.fillStyle = COL.cyan; c.lineWidth = 4;
    const ax = x + Math.sin(q) * (r + 4), ay = y - Math.cos(q) * (r + 4), bx = x + Math.sin(q) * 30, by = y - Math.cos(q) * 30;
    c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
    c.beginPath(); c.arc(bx, by, 6, 0, Math.PI * 2); c.fill();
  }
  if (s.current) {
    const q = rad(s.current.toDeg); c.strokeStyle = COL.green; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(q) * 60, y - Math.cos(q) * 60); c.stroke();
  }
  const rows = [
    ['Wind', s.wind ? `${fmt(s.wind.speedKn)} kn from ${fmt(wrap360(s.wind.fromDeg), 0)}°` : '--'],
    ['Current', s.current ? `${fmt(s.current.speedKn, 2)} kn to ${fmt(wrap360(s.current.toDeg), 0)}°` : '--'],
    ['Waves Hs', s.waves ? `${fmt(s.waves.hs)} m` : '--'],
    ['Gyro 1/2/3', (s.gyros || []).map((g) => fmt(wrap360(g))).join(' / ') || '--'],
    ['DGPS 1/2', (s.dgps || []).map((ok) => (ok ? 'OK' : 'FAIL')).join(' / ') || '--'],
    ['Laser FB/CY', `${s.fanbeamOk === false ? 'FAIL' : 'OK'} / ${s.cyscanOk === false ? 'FAIL' : 'OK'}`],
    ['HPR (sound)', s.hprOk === false ? 'FAIL' : 'OK'],
  ];
  c.font = '15px sans-serif';
  rows.forEach(([a, b], i) => {
    c.fillStyle = COL.dim; c.fillText(a, 250, 70 + i * 40);
    c.fillStyle = /FAIL/.test(b) ? COL.red : COL.white; c.font = 'bold 16px sans-serif'; c.fillText(b, 370, 70 + i * 40); c.font = '15px sans-serif';
  });
}

function pageAlarms(c, s) {
  const list = s.alarms || [];
  header(c, 'ALARMS', list.length ? `${list.length} ACTIVE` : 'NONE', list.length ? COL.red : COL.green);
  if (!list.length) {
    c.fillStyle = COL.green; c.font = 'bold 22px sans-serif'; c.textAlign = 'center';
    c.fillText('NO ACTIVE ALARMS', W / 2, H / 2); c.textAlign = 'left'; return;
  }
  list.slice(0, 9).forEach((a, i) => {
    const y = 48 + i * 36;
    c.fillStyle = a.level === 'alarm' ? 'rgba(239,68,68,0.25)' : 'rgba(245,158,11,0.22)'; c.fillRect(10, y, W - 20, 30);
    c.fillStyle = a.level === 'alarm' ? COL.red : COL.amber; c.font = 'bold 15px sans-serif'; c.fillText(a.level === 'alarm' ? 'ALARM' : 'WARN', 20, y + 21);
    c.fillStyle = COL.white; c.font = '15px sans-serif'; c.fillText(a.text, 100, y + 21);
  });
}

function pageIjs(c, s) {
  header(c, 'INDEPENDENT JOYSTICK', s.mode === 'JOYSTICK' ? 'IN COMMAND' : 'STANDBY', s.mode === 'JOYSTICK' ? COL.green : COL.dim);
  (s.thrusters || []).forEach((t, i) => {
    const y = 64 + i * 72;
    c.fillStyle = COL.text; c.font = 'bold 15px sans-serif'; c.fillText(t.label || t.name, 20, y);
    c.fillStyle = COL.panel; c.fillRect(20, y + 10, W - 40, 26);
    c.fillStyle = t.ok === false ? COL.red : COL.cyan;
    c.fillRect(20, y + 10, (W - 40) * Math.min(1, Math.abs(t.rpmPercent || 0) / 100), 26);
    c.fillStyle = COL.white; c.font = '14px sans-serif'; c.textAlign = 'right';
    c.fillText(`${fmt(t.rpmPercent || 0, 0)} %${t.type === 'azimuth' ? `  ${fmt(wrap360(t.angleDeg || 0), 0)}°` : ''}`, W - 24, y + 29); c.textAlign = 'left';
  });
}

function pageRadar(c, s, phase) {
  c.fillStyle = '#020a06'; c.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2 + 8, R = H / 2 - 24;
  const rangeM = 1500;
  c.strokeStyle = '#0f3d22'; c.lineWidth = 1;
  for (const f of [1 / 3, 2 / 3, 1]) { c.beginPath(); c.arc(cx, cy, R * f, 0, Math.PI * 2); c.stroke(); }
  // heading-up: ship heading line straight up
  c.strokeStyle = '#7ee2a8'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx, cy - R); c.stroke();
  // sweep
  const q = phase * Math.PI * 2;
  const grad = c.createConicGradient ? c.createConicGradient(q - Math.PI / 2 - 0.6, cx, cy) : null;
  if (grad) { grad.addColorStop(0, 'rgba(34,197,94,0)'); grad.addColorStop(0.095, 'rgba(34,197,94,0.35)'); grad.addColorStop(0.1, 'rgba(34,197,94,0)'); c.fillStyle = grad; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill(); }
  c.strokeStyle = 'rgba(134,239,172,0.9)'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(q) * R, cy - Math.cos(q) * R); c.stroke();
  // platform echo (relative to heading)
  if (s.platform) {
    const dN = s.platform.north - s.est.north, dE = s.platform.east - s.est.east;
    const brg = Math.atan2(dE, dN) - rad(s.est.headingDeg), rng = Math.hypot(dN, dE);
    if (rng < rangeM) {
      const ex = cx + Math.sin(brg) * (rng / rangeM) * R, ey = cy - Math.cos(brg) * (rng / rangeM) * R;
      c.fillStyle = '#facc15'; c.fillRect(ex - 6, ey - 4, 12, 8);
    }
  }
  // sea clutter near the centre
  c.fillStyle = 'rgba(74,222,128,0.35)';
  for (let i = 0; i < 70; i++) { const a = (i * 2.4) % (Math.PI * 2), d = (8 + ((i * 37) % 40)) / 300 * R; c.fillRect(cx + Math.sin(a) * d * 3, cy - Math.cos(a) * d * 3, 2, 2); }
  c.fillStyle = '#86efac'; c.font = 'bold 15px monospace';
  c.fillText(`X-BAND  1.5 km   HDG ${fmt(wrap360(s.est.headingDeg))}°`, 12, 22);
  c.fillText(`SOG ${fmt(s.speedKn ?? 0, 1)} kn   H-UP`, 12, H - 12);
}

function pageEcdis(c, s) {
  c.fillStyle = '#cfe7f5'; c.fillRect(0, 0, W, H);
  // depth contours
  c.strokeStyle = '#7fb3d5'; c.lineWidth = 1;
  for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(W * 0.3, H * 1.1, 200 + i * 70, 120 + i * 50, 0.2, 0, Math.PI * 2); c.stroke(); }
  c.fillStyle = '#1e3a5f'; c.font = '12px sans-serif'; c.fillText('100', 60, 300); c.fillText('120', 180, 230);
  const scale = 0.35;                          // px per metre
  const cx = W / 2, cy = H / 2;
  const toXY = (n, e) => [cx + (e - s.est.east) * scale, cy - (n - s.est.north) * scale];
  if (s.platform) {
    const [x, y] = toXY(s.platform.north, s.platform.east);
    c.strokeStyle = '#c026d3'; c.setLineDash([6, 4]); c.beginPath(); c.arc(x, y, 500 * scale, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#7c2d12'; c.fillRect(x - 8, y - 8, 16, 16);
    c.fillStyle = '#111'; c.font = 'bold 12px sans-serif'; c.fillText('PLATFORM  500 m zone', x + 12, y - 10);
  }
  // own ship (scaled outline) + heading line
  c.save(); c.translate(cx, cy); c.rotate(rad(s.est.headingDeg));
  c.fillStyle = '#111'; c.beginPath(); HULL.forEach(([a, b], i) => { const X = b * scale * 1.6, Y = -a * scale * 1.6; i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.fill();
  c.strokeStyle = '#111'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -40 * scale * 1.6); c.lineTo(0, -160); c.stroke();
  c.restore();
  c.fillStyle = 'rgba(15,23,42,0.85)'; c.fillRect(0, 0, W, 28);
  c.fillStyle = '#e2e8f0'; c.font = 'bold 14px sans-serif';
  c.fillText(`ECDIS   HDG ${fmt(wrap360(s.est.headingDeg))}°   SOG ${fmt(s.speedKn ?? 0, 1)} kn   N ${fmt(s.est.north, 0)}  E ${fmt(s.est.east, 0)}`, 10, 19);
}

const PAGES = {
  scrDpPosition: pagePosition, scrDpThrusters: pageThrusters, scrDp2Env: pageEnvironment,
  scrDp2Alarms: pageAlarms, scrIjs: pageIjs, scrRadarA: pageRadar, scrRadarB: pageRadar,
  scrEcdisA: pageEcdis, scrEcdisB: pagePosition,
};

export function createBridgeScreens(root) {
  const items = [];
  root.traverse((o) => {
    if (o.isMesh && PAGES[o.name]) {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      o.material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      items.push({ mesh: o, ctx: cv.getContext('2d'), tex, page: PAGES[o.name] });
    }
  });
  let acc = 1, phase = 0;
  return {
    count: items.length,
    update(dt, state) {
      phase = (phase + dt * 0.4) % 1;               // radar sweep: 24 rpm
      acc += dt;
      if (acc < 1 / REDRAW_HZ || !state) return;
      acc = 0;
      for (const it of items) {
        it.ctx.save();
        it.ctx.globalAlpha = 1; it.ctx.fillStyle = COL.bg; it.ctx.fillRect(0, 0, W, H);   // opaque background
        it.page(it.ctx, state, phase);
        it.ctx.restore();
        it.tex.needsUpdate = true;
      }
    },
  };
}
