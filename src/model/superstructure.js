// =============================================================
// superstructure.js — the accommodation block and the bridge.
//
// Built in SHIP AXES (x forward, y starboard, z DOWN; height h = z -h).
//
// How it is made:
//   1. Each accommodation deck ("tier") is a floor PLAN (outline seen from
//      above) that follows the hull's curve at the bow, extruded upwards.
//   2. Windows, portholes and doors are placed along the outline walls.
//   3. Outside stairs zig-zag up the aft face; handrails go round open decks.
//   4. The bridge has a low wall, a band of tinted glass (leaning out at the
//      front), a roof with a sun visor, bridge wings, and consoles inside
//      (forward conning position + aft DP station looking over the cargo deck).
// Repeated parts use InstancedMesh batches (see parts.js).
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import * as S from './hullShape.js';
import { materials, Batch, unitBar, unitBox, V, boxMesh, addRailing, addStairFlight, screenTexture, marker, grimeTexture } from './parts.js';

const SS = CONFIG.superstructure;
const BR = SS.bridge;

// Height above the waterline of tier i's floor (tier 0 = A deck); bridge deck = after the last tier
const floorH = (i) => SS.baseAboveWL + i * SS.tierHeight;
export const BRIDGE_DECK_H = floorH(SS.tiers.length);           // 13.2 m
export const BRIDGE_ROOF_H = BRIDGE_DECK_H + BR.height;          // 16.2 m

// Widest the accommodation may be at x (stays inside the hull with a walkway)
function edgeY(x, halfWidth) {
  const zd = S.deckZ(x);
  const hullInside = S.halfBreadthAt(x, zd) - CONFIG.hull.bulwarkThickness - SS.walkway;
  return Math.min(halfWidth, hullInside);
}

// ---------- Floor plan: list of [x, y] going round the outline ----------
function planOutline(aftX, fwdX, halfWidth, chamfer = 1.2) {
  const stbd = [];
  for (let x = aftX; x < fwdX - chamfer - 1e-6; x += 1.0) stbd.push([x, edgeY(x, halfWidth)]);
  const xc = fwdX - chamfer;
  stbd.push([xc, edgeY(xc, halfWidth)]);
  stbd.push([fwdX, edgeY(xc, halfWidth) - chamfer]);            // chamfered front corner
  const port = stbd.slice().reverse().map(([x, y]) => [x, -y]);
  return [...stbd, ...port];
}

// Outward normal (in x-y) of each outline edge, and the edge list
function edgesOf(outline) {
  const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length;
  const edges = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-3) continue;
    const t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let n = [t[1], -t[0]];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (n[0] * (mid[0] - cx) + n[1] * mid[1] < 0) n = [-n[0], -n[1]];
    edges.push({ a, b, len, t, n });
  }
  return edges;
}

// ---------- Extrude an outline from height h0 up to h1 (metres above WL) ----------
function extrudePlan(outline, h0, h1, mat) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: h1 - h0, bevelEnabled: false });
  g.translate(0, 0, -h1);          // extrusion runs along +z (down): put its top at height h1
  return new THREE.Mesh(g, mat);
}

// White wall paint with dirt streaks for one tier (Level 12 polish).
// ExtrudeGeometry gives side walls texture coordinates in metres:
// u = along the wall, v = 1 - (depth below the top). So one texture
// tile spans 8 m along the wall and exactly the wall height, top at the top.
function grimyWhite(M, height) {
  const mat = M.white.clone();
  mat.map = grimeTexture().clone();                     // shares the picture, has its own repeat
  mat.map.needsUpdate = true;
  mat.map.repeat.set(1 / 8, 1 / height);
  mat.map.offset.set(0, 1 - 1 / height);
  return mat;
}

// Push an outline outwards by d (for roof overhangs)
function grow(outline, d) {
  const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length;
  return outline.map(([x, y]) => {
    const dx = x - cx, len = Math.hypot(dx, y) || 1;
    return [x + (dx / len) * d, y + (y / len) * d];
  });
}

// ---------- Windows / portholes / doors along the walls of one tier ----------
function addWallOpenings(batches, outline, floor, { round = false, skipAft = true }) {
  const zc = -(floor + 1.55);                         // window centre height
  for (const e of edgesOf(outline)) {
    if (skipAft && e.n[0] < -0.9) continue;           // aft face: stairs and doors, no windows
    if (e.len < 1.6) continue;
    const n = Math.max(1, Math.floor((e.len - 0.8) / 2.0));
    const T = V(e.t[0], e.t[1], 0), N = V(e.n[0], e.n[1], 0), UPV = V(0, 0, -1);
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      const p = V(e.a[0] + (e.b[0] - e.a[0]) * f, e.a[1] + (e.b[1] - e.a[1]) * f, zc);
      if (round) {
        // unit cylinder (radius 1) scaled to a 0.54 m rim and 0.42 m glass, axis along the wall normal
        batches.portFrame.box(p.clone().addScaledVector(N, 0.01), [0.27, 0.05, 0.27], T, N, UPV);
        batches.portGlass.box(p.clone().addScaledVector(N, 0.03), [0.21, 0.05, 0.21], T, N, UPV);
      } else {
        batches.winFrame.box(p.clone().addScaledVector(N, 0.01), [1.14, 0.88, 0.05], T, UPV, N);
        batches.winGlass.box(p.clone().addScaledVector(N, 0.03), [1.0, 0.74, 0.05], T, UPV, N);
      }
    }
  }
}

// A door on a wall facing aft (normal -x) at (x, y), floor height h
function addAftDoor(batches, x, y, floor) {
  const c = V(x - 0.03, y, -(floor + 1.0));
  batches.door.box(c, [0.92, 2.0, 0.06], V(0, 1, 0), V(0, 0, -1), V(-1, 0, 0));
  batches.handle.box(c.clone().add(V(-0.05, 0.32, 0)), [0.04, 0.14, 0.05]);
}

// ---------- Bridge: glass band, mullions, header, roof, interior ----------
function buildBridge(group, M, bars, batches) {
  const outline = planOutline(BR.aftX, BR.fwdX, BR.halfWidth, 1.4);
  const deck = BRIDGE_DECK_H, sill = deck + BR.sillHeight, top = deck + BR.windowTop, roof = BRIDGE_ROOF_H;

  // Low wall (white both sides so it looks right from inside too)
  const wallMat = M.white.clone();
  wallMat.side = THREE.DoubleSide;
  group.add(extrudePlan(outline, deck, sill, wallMat));

  // Glass band: bottom on the sill, top leans outwards at the front (rake)
  const edges = edgesOf(outline);
  const nAt = outline.map((p, i) => {                      // averaged outward normal at each corner
    const e1 = edges[(i - 1 + edges.length) % edges.length], e2 = edges[i % edges.length];
    const nx = e1.n[0] + e2.n[0], ny = e1.n[1] + e2.n[1], l = Math.hypot(nx, ny) || 1;
    return [nx / l, ny / l];
  });
  const topXY = outline.map(([x, y], i) => {
    const rake = Math.max(0, nAt[i][0]) * BR.frontRake;    // only faces looking forward lean out
    return [x + nAt[i][0] * rake, y + nAt[i][1] * rake];
  });
  const pos = [], idx = [];
  outline.forEach(([x, y], i) => { pos.push(x, y, -sill, topXY[i][0], topXY[i][1], -top); });
  const nV = outline.length;
  for (let i = 0; i < nV; i++) {
    const j = (i + 1) % nV;
    idx.push(2 * i, 2 * j, 2 * i + 1, 2 * j, 2 * j + 1, 2 * i + 1);
  }
  const glassGeo = new THREE.BufferGeometry();
  glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  glassGeo.setIndex(idx);
  glassGeo.computeVertexNormals();
  const glass = new THREE.Mesh(glassGeo, M.glass);
  glass.name = 'bridgeGlass';
  glass.castShadow = false;
  group.add(glass);

  // Header strip above the glass (white), from the raked glass top to the roof
  const hp = [], hi = [];
  outline.forEach((p, i) => { hp.push(topXY[i][0], topXY[i][1], -top, topXY[i][0], topXY[i][1], -roof); });
  for (let i = 0; i < nV; i++) {
    const j = (i + 1) % nV;
    hi.push(2 * i, 2 * j, 2 * i + 1, 2 * j, 2 * j + 1, 2 * i + 1);
  }
  const headerGeo = new THREE.BufferGeometry();
  headerGeo.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
  headerGeo.setIndex(hi);
  headerGeo.computeVertexNormals();
  group.add(new THREE.Mesh(headerGeo, wallMat));

  // Window frames: mullions at every corner and about every 1.6 m, plus sill and head bars
  for (let i = 0; i < nV; i++) {
    const j = (i + 1) % nV;
    const b0 = V(outline[i][0], outline[i][1], -sill), b1 = V(outline[j][0], outline[j][1], -sill);
    const t0 = V(topXY[i][0], topXY[i][1], -top), t1 = V(topXY[j][0], topXY[j][1], -top);
    const n = Math.max(1, Math.round(b0.distanceTo(b1) / 1.6));
    for (let k = 0; k < n; k++) {
      const f = k / n;
      batches.mullion.bar(b0.clone().lerp(b1, f), t0.clone().lerp(t1, f), 0.045);
    }
    batches.mullion.bar(b0, b1, 0.05);
    batches.mullion.bar(t0, t1, 0.05);
  }

  // Roof with a sun visor overhang at the front and sides
  const roofMesh = extrudePlan(grow(topXY, 0.45), roof, roof + 0.28, M.white);
  roofMesh.name = 'bridgeRoof';
  group.add(roofMesh);
  // Handrail round the roof (people go up to service the mast and antennas)
  const roofEdge = grow(topXY, 0.25).map(([x, y]) => V(x, y, -(roof + 0.28)));
  addRailing(bars.rail, bars.post, roofEdge, { closed: true, height: 1.0 });

  // Bridge wings: open platforms either side, reaching out past the hull side
  for (const s of [1, -1]) {
    const yIn = edgeY(BR.wingAftX, BR.halfWidth) - 0.3;
    const yOut = BR.wingHalfWidth;
    const len = BR.fwdX - 0.6 - BR.wingAftX;
    const cx = BR.wingAftX + len / 2;
    group.add(boxMesh(len, yOut - yIn, 0.25, cx, s * (yIn + yOut) / 2, -(deck - 0.125), M.white));
    // Solid wing bulwark on the outer edge and the front, 1.1 m high
    group.add(boxMesh(len, 0.12, 1.1, cx, s * yOut, -(deck + 0.55), M.white));
    group.add(boxMesh(0.12, yOut - yIn, 1.1, BR.fwdX - 0.6, s * (yIn + yOut) / 2, -(deck + 0.55), M.white));
    addRailing(bars.rail, bars.post, [V(BR.wingAftX, s * yOut, -deck), V(BR.wingAftX, s * yIn, -deck)], { height: 1.1 });
    // Wing control console (for manoeuvring alongside)
    group.add(boxMesh(0.6, 0.8, 1.05, BR.fwdX - 1.2, s * (yOut - 0.6), -(deck + 0.52), M.darkGrey));
    // Sidelights: red to port, green to starboard
    const light = boxMesh(0.25, 0.25, 0.3, BR.fwdX - 0.7, s * (yOut + 0.05), -(deck + 1.4), s > 0 ? M.navGreen : M.navRed);
    light.name = s > 0 ? 'sidelightStbd' : 'sidelightPort';
    group.add(light);
  }

  // ---------- Inside the bridge ----------
  // Forward conning console with radar / ECDIS screens (facing aft, towards the officer)
  const cH = BR.consoleHeight;                               // console top above the bridge deck
  const fwdX = BR.fwdX - 1.1;
  group.add(boxMesh(0.9, 6.0, cH, fwdX, 0, -(deck + cH / 2), M.darkGrey));
  const fwdScreen = screenTexture('radar');
  // Screens sit low on the console and lean back, so the officer looks OVER them through the windows
  const lean = 0.35;   // rad, screen tilt back
  for (const y of [-2.0, 0, 2.0]) {
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.65), fwdScreen);
    scr.matrixAutoUpdate = false;
    scr.matrix.makeBasis(V(0, 1, 0), V(Math.sin(lean), 0, -Math.cos(lean)), V(-Math.cos(lean), 0, -Math.sin(lean)))
      .setPosition(fwdX - 0.1, y, -(deck + cH + 0.3));
    group.add(scr);
  }
  // Aft DP station: console along the aft windows, screens facing forward (DPO looks aft)
  const aftX = BR.aftX + 0.75;
  group.add(boxMesh(0.9, 5.4, cH, aftX, 0, -(deck + cH / 2), M.darkGrey));
  const dpScreen = screenTexture('dp');
  for (const y of [-1.6, 0, 1.6]) {
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), dpScreen);
    scr.matrixAutoUpdate = false;
    scr.matrix.makeBasis(V(0, -1, 0), V(-Math.sin(lean), 0, -Math.cos(lean)), V(Math.cos(lean), 0, -Math.sin(lean)))
      .setPosition(aftX + 0.1, y, -(deck + cH + 0.3));
    group.add(scr);
  }
  group.add(marker('dpConsole', aftX, 0, -(deck + 1.2), 'Aft DP station'));
  // Joystick box on the DP console
  group.add(boxMesh(0.35, 0.35, 0.12, aftX + 0.45, -0.9, -(deck + cH + 0.06), M.black));
  // Chairs (pedestal + seat + back)
  for (const [cx, cy, faceAft] of [[aftX + 1.4, -0.8, true], [aftX + 1.4, 0.8, true], [fwdX - 1.3, -0.8, false], [fwdX - 1.3, 0.8, false]]) {
    group.add(boxMesh(0.12, 0.12, 0.45, cx, cy, -(deck + 0.225), M.grey));
    group.add(boxMesh(0.55, 0.55, 0.12, cx, cy, -(deck + 0.5), M.black));
    group.add(boxMesh(0.1, 0.55, 0.65, cx + (faceAft ? 0.28 : -0.28), cy, -(deck + 0.88), M.black));
  }
  return outline;
}

// =============================================================
export function createSuperstructure() {
  const M = materials();
  const group = new THREE.Group();
  group.name = 'Superstructure';

  const bars = { rail: new Batch(unitBar(), M.rail, 'handrails'), post: new Batch(unitBar(), M.rail, 'railPosts') };
  const batches = {
    winFrame:  new Batch(unitBox(), M.frame, 'windowFrames'),
    winGlass:  new Batch(unitBox(), M.portGlass, 'windows'),
    portFrame: new Batch(new THREE.CylinderGeometry(1, 1, 1, 18), M.frame, 'portholeRims'),
    portGlass: new Batch(new THREE.CylinderGeometry(1, 1, 1, 18), M.portGlass, 'portholes'),
    door:      new Batch(unitBox(), M.darkGrey, 'doors'),
    handle:    new Batch(unitBox(), M.grey, 'doorHandles'),
    tread:     new Batch(unitBox(), M.grey, 'stairTreads'),
    mullion:   new Batch(unitBar(), M.frame, 'bridgeMullions'),
  };

  // ---------- 1. Accommodation tiers ----------
  const outlines = SS.tiers.map((t, i) => {
    const outline = planOutline(t.aftX, t.fwdX, t.halfWidth);
    const mesh = extrudePlan(outline, floorH(i), floorH(i + 1), grimyWhite(M, floorH(i + 1) - floorH(i)));
    mesh.name = t.name;
    group.add(mesh);
    // Thin darker band at each deck level (looks like the deck edge)
    group.add(extrudePlan(grow(outline, 0.04), floorH(i + 1) - 0.18, floorH(i + 1), M.offWhite));
    addWallOpenings(batches, outline, floorH(i), { round: i === 0 });
    return outline;
  });

  // ---------- 2. Doors on the aft faces ----------
  const aftA = SS.tiers[0].aftX, aftB = SS.tiers[1].aftX, aftC = SS.tiers[2].aftX;
  for (const s of [1, -1]) {
    addAftDoor(batches, aftA, s * 1.5, floorH(0));          // A deck doors onto the forecastle
    addAftDoor(batches, aftB, s * 7.1, floorH(1));          // B deck doors from the stair landing
    addAftDoor(batches, aftC, s * 2.7, floorH(2));          // C deck doors from the ledge
  }

  // ---------- 3. Outside stairs (zig-zag up the aft face, both sides) ----------
  const fc = SS.baseAboveWL;                                // forecastle deck height
  const h1 = floorH(1), h2 = floorH(2), h3 = floorH(3);
  for (const s of [1, -1]) {
    const y = (v) => s * v;
    // Cargo deck -> forecastle deck (runs forward)
    addStairFlight(bars.rail, batches.tread, V(5.0, y(6.8), -CONFIG.hull.mainDeckAboveWL), V(7.95, y(6.8), -fc), 0.8);
    // Forecastle -> B deck landing (against the A deck aft wall)
    addStairFlight(bars.rail, batches.tread, V(aftA - 0.4, y(3.2), -fc), V(aftA - 0.4, y(6.6), -h1), 0.8);
    group.add(boxMesh(1.6, 1.0, 0.08, aftA - 0.8, y(7.1), -h1 + 0.04, M.grey));          // landing L1
    // B deck landing -> C deck level (outer flight, coming back)
    addStairFlight(bars.rail, batches.tread, V(aftA - 1.2, y(6.6), -h1), V(aftA - 1.2, y(3.2), -h2), 0.8);
    group.add(boxMesh(1.6, 1.0, 0.08, aftA - 0.8, y(2.7), -h2 + 0.04, M.grey));          // landing L2
    // C deck ledge -> C deck roof (bridge level), along the C deck aft wall
    addStairFlight(bars.rail, batches.tread, V(aftC - 0.5, y(3.2), -h2), V(aftC - 0.5, y(6.6), -h3), 0.8);
    // Rails on the landings' outer edges
    addRailing(bars.rail, bars.post, [V(aftA - 1.6, y(6.6), -h1), V(aftA - 1.6, y(7.6), -h1), V(aftA, y(7.6), -h1)]);
    addRailing(bars.rail, bars.post, [V(aftA - 1.6, y(3.2), -h2), V(aftA - 1.6, y(2.2), -h2), V(aftA, y(2.2), -h2)]);
  }

  // ---------- 4. Handrails round open deck edges ----------
  // Ledge on top of B deck behind C deck (x aftB..aftC), with gaps where the stairs arrive
  for (const s of [1, -1]) {
    addRailing(bars.rail, bars.post, [V(aftB, s * 3.4, -h2), V(aftB, s * 7.6, -h2), V(aftC, s * 7.6, -h2)]);
    // C deck roof: aft and side edges round the open area behind the bridge
    addRailing(bars.rail, bars.post, [V(aftC, s * 7.4, -h3), V(aftC, s * 7.9, -h3), V(BR.aftX, s * 7.9, -h3)]);
  }
  addRailing(bars.rail, bars.post, [V(aftC, -6.0, -h3), V(aftC, 6.0, -h3)]);
  addRailing(bars.rail, bars.post, [V(aftB, -2.2, -h2), V(aftB, 2.2, -h2)]);

  // ---------- 5. Exhaust funnels (twin casings standing on the bridge roof, aft corners) ----------
  const F = SS.funnels;
  for (const s of [1, -1]) {
    const hBase = BRIDGE_ROOF_H + 0.28, hTop = F.topAboveWL;
    group.add(boxMesh(F.length, F.width, hTop - hBase, F.x, s * F.y, -(hBase + hTop) / 2, M.white));
    group.add(boxMesh(F.length + 0.06, F.width + 0.06, 0.6, F.x, s * F.y, -(hTop - 0.3), M.black)); // sooty top band
    for (const dx of [-0.5, 0.5]) {                          // exhaust pipes sticking out of the top
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.0, 16), M.darkGrey);
      pipe.rotation.x = -Math.PI / 2;
      pipe.position.set(F.x + dx, s * F.y, -(hTop + 0.4));
      group.add(pipe);
    }
  }

  // ---------- 6. Bridge ----------
  buildBridge(group, M, bars, batches);

  // ---------- Build all batches (one InstancedMesh each) ----------
  for (const b of [...Object.values(batches), bars.rail, bars.post]) group.add(b.build());
  return group;
}
