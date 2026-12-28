// =============================================================
// explain.js — "Guides": simple drawings in the 3D world that show what the DP
// is doing. No real ship has them; they are here for the visitor.
//
//   ring         a 50 m compass circle on the water round her spot
//   red band     the limit round the rig: 25 m from the deck edge. The DP refuses any order that brings her hull inside it
//   white line   the shortest distance from her hull to the rig, with the metres
//   red lines    the Fanbeam and CyScan lasers to their targets on the rig,
//                shown only while the DP really uses them
//   green jets   the water each thruster throws out. Longer = harder.
//                The ship is pushed the OTHER way.
//   yellow       the underwater robot (ROV) and a line up to the surface above it;
//                the ring round it is the circle it may move in before the ship follows
//   blue line    the sound beam of the HPR to the seabed (seen under water)
// =============================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { hullToRig } from '../utils/rig.js';
import { nedToWorld } from '../utils/coords.js';

const R = 50, N = 144, LIFT = 0.45, UP = new THREE.Vector3(0, 1, 0);
const paint = (o = {}) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, ...o });
function picture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

export function createExplain(scene, ship) {
  const g = new THREE.Group(); g.name = 'guides'; g.visible = false; scene.add(g); const mats = [], mat = (hex, o) => { const m = paint(o); m.userData.hue = new THREE.Color(hex); mats.push(m); return m; };
  // ---------- Ring: a flat band that rides on the waves ----------
  const strip = (count, material) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3)); b.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 4), 2)); const ix = []; for (let i = 0; i < count - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); b.setIndex(ix); for (let i = 0; i < count; i++) { b.attributes.uv.setXY(i * 2, 0, i / (count - 1)); b.attributes.uv.setXY(i * 2 + 1, 1, i / (count - 1)); } const m = new THREE.Mesh(b, material); m.frustumCulled = false; m.renderOrder = 5; m.layers.set(1); g.add(m); return m; };
  const ringTex = picture(64, 4096, (c) => { c.fillStyle = 'rgba(255,255,255,.95)'; c.fillRect(48, 0, 12, 4096); for (let d = 0; d < 36; d++) { const y = (d / 36) * 4096, w = d % 9 === 0 ? 14 : d % 3 === 0 ? 9 : 5, x = d % 3 === 0 ? 4 : 26; c.fillRect(x, y - w / 2, 48 - x, w); if (y === 0) c.fillRect(x, 4096 - w / 2, 48 - x, w); } });
  const ring = strip(N + 1, mat(0xffffff, { map: ringTex, opacity: 0.8 }));
  const letters = ['N', 'E', 'S', 'W'].map((t) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), mat(0xffffff, { opacity: 0.92, map: picture(128, 128, (c) => { c.fillStyle = '#fff'; c.font = '700 112px Barlow, "Segoe UI", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 64, 70); }) })); m.rotation.x = -Math.PI / 2; m.renderOrder = 5; m.layers.set(1); g.add(m); return m; });
  // ---------- Beams ----------
  const beam = (hex, r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8, 1, true), mat(hex, { opacity: 0.85, blending: THREE.AdditiveBlending })); m.renderOrder = 6; m.layers.set(1); g.add(m); return m; };
  const P = CONFIG.platform, S = CONFIG.sensors, target = (t) => nedToWorld(P.north + t.northOffset, P.east + t.eastOffset, t.up);
  const beams = [['fanbeam', beam(0xff2a1a, 0.09), target(CONFIG.fanbeamTarget)], ['cyscan', beam(0xff2a1a, 0.09), target(CONFIG.cyscanTarget)], ['hpr', beam(0x35c8ff, 0.12), nedToWorld(CONFIG.hprTransponder.north, CONFIG.hprTransponder.east, -100)]], a = new THREE.Vector3(), d = new THREE.Vector3();
  beams[2][2].y = 1 - CONFIG.environment.waterDepth;
  // ---------- Thruster jets ----------
  const jetTex = picture(128, 256, (c) => { const im = c.createImageData(128, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) { const v = y / 255, h = Math.abs(x / 127 - 0.5) * 2, edge = Math.max(0, 1 - h ** 2.2), len = Math.min(1, v * 14) * (1 - v) ** 1.1, streak = 0.78 + 0.22 * Math.sin(x * 0.55) * Math.sin(x * 0.21 + 1); im.data.set([255, 255, 255, 255 * edge * len * streak], (y * 128 + x) * 4); } c.putImageData(im, 0, 0); }); jetTex.flipY = false;
  const jets = {}, SEG = 9;
  // ---------- Rig limit on the water, and the shortest distance hull to rig ----------
  const LIM = CONFIG.follow.rigLimit, HX = P.deckEastWest / 2, HN = P.deckNorthSouth / 2, LN = 161, edge = strip(LN, mat(0xff4a33, { opacity: 0.75 })), path = [];
  { const per = 4 * (HX + HN) + 2 * Math.PI * LIM; for (let i = 0; i < LN; i++) { let d = (i / (LN - 1)) * per, done = false; for (const [cx, cn, a0, lx, ln, len] of [[HX, HN, 0, -1, 0, 2 * HX], [-HX, HN, 270, 0, -1, 2 * HN], [-HX, -HN, 180, 1, 0, 2 * HX], [HX, -HN, 90, 0, 1, 2 * HN]]) { if (done) break;      // corner by corner: straight side, then a quarter circle
      const q = (a0 * Math.PI) / 180, ox = Math.sin(q), on2 = Math.cos(q); if (d <= len) { path.push([P.east + cx + lx * d + ox * LIM, P.north + cn + ln * d + on2 * LIM, ox, on2]); done = true; } else { d -= len; const arc = (Math.PI / 2) * LIM; if (d <= arc) { const w = q - d / LIM, x = Math.sin(w), n = Math.cos(w); path.push([P.east + cx + lx * len + x * LIM, P.north + cn + ln * len + n * LIM, x, n]); done = true; } else d -= arc; } } if (!done) path.push(path[0]); } }
  const gap = strip(2, mat(0xffffff, { opacity: 0.9 })), board = document.createElement('canvas'); board.width = 256; board.height = 96; const bt = new THREE.CanvasTexture(board); bt.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: bt, transparent: true, depthTest: false, sizeAttenuation: false, fog: false, toneMapped: false }));      // the same size on the screen from near and far
  sign.renderOrder = 9; sign.layers.set(1); g.add(sign); let shown = '';
  function distance(gain, elevation) {
    const p = hullToRig(-ship.position.z, ship.position.x, (-ship.rotation.y * 180) / Math.PI), best = { d: Math.max(0.1, p.d), x1: p.pe, z1: -p.pn, x2: p.re, z2: -p.rn };
    const { d, x1, z1, x2, z2 } = best, nx = -(z2 - z1) / d, nz = (x2 - x1) / d, near = d < LIM, v = gap.geometry.attributes.position, y1 = elevation(x1, z1) + LIFT + 0.3, y2 = elevation(x2, z2) + LIFT + 0.3; v.setXYZ(0, x1 - nx * 0.6, y1, z1 - nz * 0.6); v.setXYZ(1, x1 + nx * 0.6, y1, z1 + nz * 0.6); v.setXYZ(2, x2 - nx * 0.6, y2, z2 - nz * 0.6); v.setXYZ(3, x2 + nx * 0.6, y2, z2 + nz * 0.6); v.needsUpdate = true;
    const w = `${d.toFixed(0)} m${near ? '!' : ''}`; if (w !== shown) { shown = w; const c = board.getContext('2d'); c.clearRect(0, 0, 256, 96); c.fillStyle = near ? '#a5200f' : 'rgba(8,20,27,.86)'; c.fillRect(20, 12, 216, 72); c.fillStyle = '#fff'; c.font = '700 54px Barlow, "Segoe UI", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(w, 128, 51); bt.needsUpdate = true; }
    sign.position.set((x1 + x2) / 2, 9, (z1 + z2) / 2); sign.scale.set(0.135, 0.05, 1); sign.material.color.setScalar(gain * 3.2); gap.visible = sign.visible = d < 400;
  }
  // ---------- ROV: a yellow box under water, a line to the surface, its watch circle on the water ----------
  const rovMat = mat(0xffc81e, { opacity: 0.95 }), rovBody = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 2.6), rovMat), rovLine = beam(0xffc81e, 0.12), rovRing = strip(49, mat(0xffc81e, { opacity: 0.85 })), rovDot = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), rovMat);
  rovDot.rotation.x = -Math.PI / 2; for (const m of [rovBody, rovDot]) { m.renderOrder = 5; m.layers.set(1); g.add(m); }
  let on = true;
  return {
    toggle(v = !on) { on = v; return on; }, get on() { return on; },
    // gain = lamp brightness for this exposure; elevation(x, z) = height of the sea there
    update(s, emitters, elevation, gain, hidden) {
      g.visible = on && !hidden; if (!g.visible) return;
      for (const m of mats) m.color.copy(m.userData.hue).multiplyScalar(gain * (m.blending === THREE.AdditiveBlending ? 3 : 1.6));
      const auto = s.mode === 'AUTO', cx = auto ? s.dp.setpoint.east : ship.position.x, cz = auto ? -s.dp.setpoint.north : ship.position.z, p = ring.geometry.attributes.position;
      for (let i = 0; i <= N; i++) { const q = (i / N) * 2 * Math.PI, x = Math.sin(q), z = -Math.cos(q), y = elevation(cx + x * R, cz + z * R) + LIFT; p.setXYZ(i * 2, cx + x * (R - 3.4), y, cz + z * (R - 3.4)); p.setXYZ(i * 2 + 1, cx + x * R, y, cz + z * R); } p.needsUpdate = true;
      letters.forEach((m, i) => { const q = (i * Math.PI) / 2, x = cx + Math.sin(q) * (R + 5.5), z = cz - Math.cos(q) * (R + 5.5); m.position.set(x, elevation(x, z) + LIFT + 0.3, z); });
      for (const [name, m, to] of beams) { const r = s.refs.find((q) => q.name === name); m.visible = !!r && r.weight > 0; if (!m.visible) continue; const c = S[name]; a.set(c.y, -c.z, -c.x); ship.localToWorld(a); d.subVectors(to, a); const L = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(UP, d.normalize()); }
      { const q = edge.geometry.attributes.position; path.forEach(([x, n, ox, on2], i) => { const y = elevation(x, -n) + LIFT; q.setXYZ(i * 2, x, y, -n); q.setXYZ(i * 2 + 1, x - ox * 0.9, y, -(n - on2 * 0.9)); }); q.needsUpdate = true; } distance(gain, elevation);
      const V = s.rov, show = !!V?.launched; rovBody.visible = rovLine.visible = rovDot.visible = show; rovRing.visible = show && V.following && !!V.centre;
      if (show) {
        const x = V.east, z = -V.north, y = elevation(x, z) + LIFT; rovBody.position.set(x, -V.depth, z); rovBody.rotation.y = (-V.headingDeg * Math.PI) / 180; rovDot.position.set(x, y + 0.1, z); rovLine.scale.set(1, V.depth + y, 1); rovLine.position.set(x, (y - V.depth) / 2, z); rovLine.quaternion.identity();
        if (rovRing.visible) { const q = rovRing.geometry.attributes.position; for (let i = 0; i <= 48; i++) { const a1 = (i / 48) * 2 * Math.PI, sx = Math.sin(a1), cz2 = Math.cos(a1), rx = V.centre.east + sx * V.radius, rz = -V.centre.north + cz2 * V.radius, ry = elevation(rx, rz) + LIFT; q.setXYZ(i * 2, rx, ry, rz); q.setXYZ(i * 2 + 1, rx - sx * 0.6, ry, rz - cz2 * 0.6); } q.needsUpdate = true; }
      }
      for (const e of emitters) {
        const t = s.thrusters.find((q) => q.name === e.key); if (!t) continue; const j = (jets[e.key] ||= strip(SEG, mat(0x3dff86, { map: jetTex, opacity: 0.8 }))), f = Math.min(1, Math.abs(t.thrust) / t.max); j.visible = f > 0.03 && e.strength > 0.01; if (!j.visible) continue;
        const L = 5 + f * 30, h = Math.hypot(e.dir.x, e.dir.z) || 1, dx = e.dir.x / h, dz = e.dir.z / h, q = j.geometry.attributes.position;
        for (let i = 0; i < SEG; i++) { const v = i / (SEG - 1), w = 1.1 + v * (2 + f * 2.4), x = e.pos.x + dx * L * v, z = e.pos.z + dz * L * v, y = elevation(x, z) + LIFT + 0.1; q.setXYZ(i * 2, x - dz * w, y, z + dx * w); q.setXYZ(i * 2 + 1, x + dz * w, y, z - dx * w); } q.needsUpdate = true;
      }
    },
  };
}
