// =============================================================
// propeller.js — builds a ducted ("Kaplan" type) propeller from numbers.
//
// The propeller's own axes: shaft along +X. Turning it by a POSITIVE
// angle about +X (right-hand rule) screws it forward, so it pushes
// water towards -X and makes THRUST towards +X.
//
// How one blade is made:
//   1. Pick about 14 radii from the hub to the tip.
//   2. At each radius draw a curved section (like a thin wing profile):
//      round leading edge, thickest at 30 %, sharp trailing edge.
//   3. Twist: each section is tilted by the pitch angle
//         phi = atan( pitch / (2 * pi * r) )
//      so it is steep near the hub and flat near the tip. This is the
//      same twist as a screw thread: every part of the blade advances
//      one "pitch" per turn.
//   4. Skew: the sections slide back round the hub as r grows, so the
//      tips sweep back (quieter, less vibration on real propellers).
//   5. Each section is "wrapped" round a cylinder of radius r, then all
//      sections are joined into one smooth surface and the tip is closed.
// The blade is copied round the hub 4 times. The hub ends in a cone
// on the downstream side (the "propeller cap").
// =============================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const N_RADIAL = 14;     // sections from root to tip
const N_CHORD = 12;      // points along each side of a section

// Cosine spacing: more points near both ends (round nose, thin tail)
const cosSpace = (i, n) => 0.5 * (1 - Math.cos((Math.PI * i) / n));

// Thickness shape of a wing section (NACA 4-digit form), u = 0 at the leading edge, 1 at the trailing edge.
// Peaks at 0.5 (at u = 0.3), so tMax * thicknessShape(u) is the HALF thickness.
function thicknessShape(u) {
  return 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
}

// One blade as a BufferGeometry (blade centred on angle 0)
function bladeGeometry({ R, rHub, pitch, skewRad, chordMax, tRoot, tTip }) {
  const loop = 2 * N_CHORD;            // points round one section: back side LE->TE, face side TE->LE
  const pos = [];
  const centres = [];

  for (let j = 0; j <= N_RADIAL; j++) {
    const f = j / N_RADIAL;
    const xr = f;                                                   // 0 at the root, 1 at the tip
    const r = rHub * 0.92 + (R - rHub * 0.92) * xr;                 // root starts just inside the hub
    // Kaplan blade: narrow at the root, widest near the tip, tip corners rounded off
    let chord = chordMax * (0.62 + 0.38 * Math.sin((xr * Math.PI) / 2));
    chord *= 1 - 0.35 * Math.max(0, (xr - 0.9) / 0.1) ** 2;
    const tMax = tRoot + (tTip - tRoot) * xr;                       // absolute max thickness, m
    const camber = 0.02 * chord;
    const phi = Math.atan(pitch / (2 * Math.PI * r));               // pitch angle (the twist)
    const cphi = Math.cos(phi), sphi = Math.sin(phi);
    const skew = -skewRad * xr * xr;                                // tips sweep back (towards -angle)

    const section = [];
    // back (suction) side: leading edge -> trailing edge, then face side back again
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i < N_CHORD; i++) {
        const u = side === 0 ? cosSpace(i, N_CHORD) : cosSpace(N_CHORD - i, N_CHORD);
        const yt = tMax * thicknessShape(u);                         // half thickness (peaks at tMax / 2)
        const m = camber * 4 * u * (1 - u);                          // mean line
        const off = side === 0 ? m + yt : m - yt;                    // + = forward-facing (back) side
        const s = chord * (0.5 - u);                                 // + = towards the leading edge
        const along = s * cphi - off * sphi;                         // distance round the circle
        const axial = s * sphi + off * cphi;                         // distance along the shaft
        const th = skew + along / r;                                 // wrap onto the cylinder of radius r
        section.push([axial, r * Math.cos(th), r * Math.sin(th)]);
      }
    }
    const c = section.reduce((a, p) => [a[0] + p[0] / loop, a[1] + p[1] / loop, a[2] + p[2] / loop], [0, 0, 0]);
    centres.push(c);
    for (const p of section) pos.push(...p);
  }

  const idx = [];
  for (let j = 0; j < N_RADIAL; j++) {
    for (let i = 0; i < loop; i++) {
      const a = j * loop + i, b = j * loop + ((i + 1) % loop);
      const c = a + loop, d = b + loop;
      idx.push(a, b, c, b, d, c);
    }
  }
  // Close the tip with a fan round its centre
  const tipCentre = pos.length / 3;
  pos.push(...centres[N_RADIAL]);
  const t0 = N_RADIAL * loop;
  for (let i = 0; i < loop; i++) idx.push(t0 + i, t0 + ((i + 1) % loop), tipCentre);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Hub: a short cylinder, rounded at the front, ending in a cone at the back (-X)
function hubGeometry(rHub, length) {
  const pts = [];
  // Lathe profile in (radius, height); height becomes +X after the rotation below
  const back = -length * 0.5, front = length * 0.5;
  pts.push(new THREE.Vector2(0.001, back - rHub * 1.1));           // cone tip
  pts.push(new THREE.Vector2(rHub * 0.35, back - rHub * 0.75));
  pts.push(new THREE.Vector2(rHub * 0.75, back - rHub * 0.3));
  pts.push(new THREE.Vector2(rHub * 0.95, back));
  pts.push(new THREE.Vector2(rHub, back + 0.05));
  pts.push(new THREE.Vector2(rHub, front - 0.05));
  pts.push(new THREE.Vector2(rHub * 0.9, front));
  pts.push(new THREE.Vector2(0.001, front));
  const g = new THREE.LatheGeometry(pts, 32);
  g.rotateZ(-Math.PI / 2);                                         // lathe axis Y -> +X
  return g;
}

// ---------- Public: build a propeller group ----------
// opts: diameter, blades, hubRatio, pitchRatio, skewDeg, bladeAreaRatio, material
// Returns a Group (spin it about its local X axis).
export function createPropeller(opts) {
  const R = opts.diameter / 2;
  const rHub = (opts.diameter * opts.hubRatio) / 2;
  const Z = opts.blades;
  // Average chord from the blade area ratio: Z * chord * (R - rHub) = EAR * pi * R^2
  const chordAvg = (opts.bladeAreaRatio * Math.PI * R * R) / (Z * (R - rHub));
  const chordMax = chordAvg / 0.86;
  const blade = bladeGeometry({
    R, rHub,
    pitch: opts.pitchRatio * opts.diameter,
    skewRad: THREE.MathUtils.degToRad(opts.skewDeg),
    chordMax,
    tRoot: 0.045 * opts.diameter,     // m, blade thickness at the root (GUESS from class rules ~4-5 % of D)
    tTip: 0.012 * opts.diameter,      // m, at the tip (ducted props keep a thick tip)
  });

  const parts = [];
  for (let k = 0; k < Z; k++) {
    const b = blade.clone();
    b.rotateX((k / Z) * Math.PI * 2);
    parts.push(b);
  }
  const blades = new THREE.Mesh(mergeGeometries(parts), opts.material);
  blades.name = 'blades';

  // Hub length: covers the blade roots (they span about this much along the shaft)
  const hubLen = Math.max(0.5, rHub * 2.2);
  const hub = new THREE.Mesh(hubGeometry(rHub, hubLen), opts.hubMaterial || opts.material);
  hub.name = 'hub';

  const g = new THREE.Group();
  g.add(blades, hub);
  g.userData.hubLength = hubLen;
  return g;
}
