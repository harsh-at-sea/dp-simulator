// =============================================================
// thrusters.js — the four thrusters as moving 3D parts (Level 4).
//   bowTunnel1, bowTunnel2         : propeller inside the bow tunnel, grilles on both openings
//   sternAzimuthPort / Stbd        : steerable pod with a ducted propeller under the stern
// (The retractable bow azimuth was removed from the design on 18 Dec 2026.)
//
// Everything is built in SHIP AXES (x forward, y starboard, z DOWN).
//
// The rest of the program only talks to this file through:
//   setThrusterVisual(name, { rpmPercent, angleDeg, deployed })
//   getThrusterVisual(name)  -> { rpmPercent, angleDeg, targetAngleDeg }
//   update(dt)               -> spins propellers, turns pods (call every frame)
//   getEmitters()            -> where the prop wash comes out (for propWash.js)
//
// SPINNING: rpm = rpmPercent / 100 * maxRpm. Each frame the propeller turns by
//   angle = rpm / 60 * 2 * pi * dt   (radians). Negative rpm turns it backwards.
// TURNING (azimuths): the pod moves from its present angle towards the commanded
//   angle by the SHORTEST way round, never faster than slewRateDegPerS.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createShipFrame } from '../utils/coords.js';
import * as S from './hullShape.js';
import { createPropeller } from './propeller.js';
import { Batch, unitBar, V, vCylinder } from './parts.js';

const TH = CONFIG.thrusters;
const VIS = CONFIG.thrusterVisual;

// ---------- Materials ----------
function thrusterMaterials() {
  return {
    // Nickel-aluminium bronze, the usual propeller metal
    bronze: new THREE.MeshStandardMaterial({ color: 0xb98e4e, roughness: 0.3, metalness: 0.9, side: THREE.DoubleSide }),
    // Same red antifouling as the hull bottom
    paint: new THREE.MeshStandardMaterial({ color: 0x9b2a22, roughness: 0.75, metalness: 0.15, side: THREE.DoubleSide }),
    // Bare stainless steel band inside the duct (where the blade tips pass)
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide }),
    grille: new THREE.MeshStandardMaterial({ color: 0x5a2420, roughness: 0.7, metalness: 0.3 }),
  };
}

// A body of revolution along +X from a list of [radius, x] points
function lathe(points, segments, material) {
  const g = new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(Math.max(r, 0.001), x)), segments);
  g.rotateZ(-Math.PI / 2);                 // lathe axis Y -> +X
  return new THREE.Mesh(g, material);
}

// =============================================================
// Bow tunnel thruster
// =============================================================
function buildTunnelThruster(key, M, grille) {
  const t = TH[key], v = VIS.tunnel;
  const R = t.diameter / 2;
  const group = new THREE.Group();
  group.name = key;
  group.position.set(t.x, 0, t.z);

  // Everything that lies along the tunnel axis is built along +X, then turned 90 deg
  // so +X points to STARBOARD (ship +y).
  const axisGroup = new THREE.Group();
  axisGroup.rotation.z = Math.PI / 2;      // about ship z (down): x -> y
  group.add(axisGroup);

  const prop = createPropeller({
    diameter: v.propDiameter, blades: VIS.blades, hubRatio: v.hubRatio, pitchRatio: v.pitchRatio,
    skewDeg: v.skewDeg, bladeAreaRatio: v.bladeAreaRatio, material: M.bronze,
  });
  prop.name = key + 'Prop';
  prop.position.x = -v.propOffset;         // propeller on the port side of the gearbox
  axisGroup.add(prop);

  // Gearbox housing (torpedo shape) from the propeller hub across the tunnel centre
  const rHub = (v.propDiameter * v.hubRatio) / 2;
  const back = -v.propOffset + prop.userData.hubLength / 2;
  axisGroup.add(lathe([
    [rHub * 0.98, back], [rHub * 1.15, back + 0.25], [rHub * 1.15, back + 0.9],
    [rHub * 0.9, back + 1.15], [rHub * 0.45, back + 1.3], [0, back + 1.34],
  ], 28, M.paint));

  // Drive shaft housing from the gearbox up to the top of the tunnel (motor sits above, inside the ship)
  group.add(vCylinder(0.2, 0.24, R - 0.1, 0, 0, -R + 0.02, M.paint, 20));

  // Grille bars over both tunnel openings, following the curve of the hull side
  for (const side of [1, -1]) {
    for (let dx = -R + v.grilleBarSpacing / 2; dx < R; dx += v.grilleBarSpacing) {
      const x = t.x + dx;
      const h = Math.sqrt(Math.max(0, R * R - dx * dx)) + 0.04;   // bar runs a little past the rim
      const pts = [-h, 0, h].map((dz) => {
        const z = t.z + dz;
        return V(x, side * (S.halfBreadthAt(x, z) - 0.06), z);    // ship axes, 6 cm inside the opening
      });
      grille.bar(pts[0], pts[1], v.grilleBarRadius);
      grille.bar(pts[1], pts[2], v.grilleBarRadius);
    }
  }

  return {
    key, type: 'tunnel', group, prop,
    maxRpm: t.maxRpm,
    rpmPercent: 0, angleDeg: 0, targetAngleDeg: 0,
    // Wash leaves through the opening on the side AWAY from the thrust
    washPoint(sign) { return V(t.x, -sign * S.halfBreadthAt(t.x, t.z), t.z); },
    washDir(sign) { return V(0, -sign, 0); },
  };
}

// =============================================================
// Stern azimuth thruster (pod + nozzle + propeller, turns 360 deg)
// =============================================================
function buildAzimuth(key, mount, M) {
  const v = VIS.azimuth;
  const group = new THREE.Group();
  group.name = key;
  group.position.set(mount.x, mount.y, mount.z);    // underside of the steel seat on the hull bottom

  // Fixed slewing ring under the seat
  group.add(vCylinder(1.0, 1.0, 0.22, 0, 0, 0, M.steel, 40));

  // Everything below turns with the pod. Pod local +X = direction of thrust.
  const pivot = new THREE.Group();
  pivot.name = key + 'Pod';
  group.add(pivot);

  const depth = v.propCentreBelowWL - mount.z;      // shaft centre below the ring, m
  const D = v.propDiameter, Ri = D / 2 + 0.025;     // duct inner radius (25 mm tip gap)

  // 1. Steering column: streamlined (oval) leg from the ring down into the gearbox housing
  const legH = depth + 0.05;
  const legGeo = new THREE.CylinderGeometry(1, 1, legH, 40);
  legGeo.rotateX(-Math.PI / 2);                     // axis along ship z
  legGeo.scale(v.strutChord / 2, v.strutThickness / 2, 1);
  const leg = new THREE.Mesh(legGeo, M.paint);
  leg.position.set(0.1, 0, 0.18 + legH / 2);
  pivot.add(leg);
  // Small fairing cap where the leg meets the ring
  pivot.add(vCylinder(0.62, 0.55, 0.2, 0.05, 0, 0.12, M.paint, 32));

  // 2. Propeller (pusher: behind the column, at the back of the pod)
  const prop = createPropeller({
    diameter: D, blades: VIS.blades, hubRatio: v.hubRatio, pitchRatio: v.pitchRatio,
    skewDeg: v.skewDeg, bladeAreaRatio: v.bladeAreaRatio, material: M.bronze,
  });
  prop.name = key + 'Prop';
  prop.position.set(-v.propAftOfColumn, 0, depth);
  pivot.add(prop);

  // 3. Gearbox housing (torpedo) from the hub forward past the column
  const rHub = (D * v.hubRatio) / 2;
  const back = -v.propAftOfColumn + prop.userData.hubLength / 2;
  const front = back + v.podLength;
  const pod = lathe([
    [rHub * 0.98, back], [v.podRadius * 0.85, back + 0.5], [v.podRadius, back + 1.0],
    [v.podRadius, front - 0.7], [v.podRadius * 0.85, front - 0.3], [v.podRadius * 0.5, front - 0.07], [0, front],
  ], 36, M.paint);
  pod.position.z = depth;
  pivot.add(pod);

  // 4. Nozzle (duct): a ring with a thick, rounded front lip and a thin trailing edge.
  //    Profile is [radius, x] round the wall section, front (inlet) at +X.
  const L = v.nozzleLength, T = v.nozzleThickness;
  const nozzle = lathe([
    [Ri + 0.03, -L / 2],                               // trailing edge (thin)
    [Ri, -0.25 * L], [Ri, 0.1 * L],                    // straight part round the blade tips
    [Ri + 0.05 * D, 0.32 * L], [Ri + 0.1 * D, 0.45 * L],
    [Ri + 0.15 * D, 0.5 * L],                          // inlet lip
    [Ri + T, 0.42 * L], [Ri + T, 0.22 * L],            // outside, thickest near the front
    [Ri + 0.09, -0.4 * L], [Ri + 0.05, -L / 2],        // tapers back to the trailing edge
    [Ri + 0.03, -L / 2],
  ], 64, M.paint);
  nozzle.position.set(-v.propAftOfColumn, 0, depth);
  nozzle.name = key + 'Nozzle';
  pivot.add(nozzle);
  // Stainless band inside the duct where the blade tips pass
  const band = lathe([[Ri - 0.005, -0.22 * L], [Ri - 0.005, 0.08 * L]], 64, M.steel);
  band.position.copy(nozzle.position);
  pivot.add(band);

  // 5. Nozzle supports: the column runs down into the duct top, and a fin joins the pod to the duct bottom
  const xs = -v.propAftOfColumn + 0.5;                  // just ahead of the blades
  const strutTop = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, Ri - v.podRadius * 0.7 + 0.1), M.paint);
  strutTop.position.set(xs, 0, depth - (Ri + v.podRadius * 0.7) / 2);
  const strutBot = strutTop.clone();
  strutBot.position.z = depth + (Ri + v.podRadius * 0.7) / 2;
  pivot.add(strutTop, strutBot);

  return {
    key, type: 'azimuth', group, pivot, prop,
    maxRpm: TH[key].maxRpm,
    rpmPercent: 0, angleDeg: 0, targetAngleDeg: 0,
    washPoint() { return V(-v.propAftOfColumn - 0.6, 0, depth); },   // just behind the propeller (pod axes)
    washDir() { return V(-1, 0, 0); },
  };
}

// =============================================================
// Build all four, plus the API
// =============================================================
export function createThrusters(hullMounts) {
  const M = thrusterMaterials();
  const frame = createShipFrame();
  frame.name = 'Thrusters';

  const grille = new Batch(unitBar(), M.grille, 'tunnelGrilles');
  const list = [
    buildTunnelThruster('bowTunnel1', M, grille),
    buildTunnelThruster('bowTunnel2', M, grille),
    buildAzimuth('sternAzimuthPort', hullMounts.sternAzimuthPort, M),
    buildAzimuth('sternAzimuthStbd', hullMounts.sternAzimuthStbd, M),
  ];
  for (const t of list) frame.add(t.group);
  frame.add(grille.build());
  const byName = Object.fromEntries(list.map((t) => [t.key, t]));

  // ---------- API used by the rest of the program ----------
  function setThrusterVisual(name, { rpmPercent, angleDeg, deployed } = {}) {
    const t = byName[name];
    if (!t) { console.warn(`setThrusterVisual: no thruster called "${name}"`); return; }
    if (rpmPercent !== undefined) {
      const min = t.type === 'tunnel' ? -100 : 0;        // tunnels run both ways; azimuths turn instead
      t.rpmPercent = THREE.MathUtils.clamp(rpmPercent, min, 100);
    }
    if (angleDeg !== undefined && t.type === 'azimuth') t.targetAngleDeg = ((angleDeg % 360) + 360) % 360;
    void deployed;   // kept so older calls still work: there is no retractable thruster on this ship
  }

  function getThrusterVisual(name) {
    const t = byName[name];
    return t ? { rpmPercent: t.rpmPercent, angleDeg: t.angleDeg, targetAngleDeg: t.targetAngleDeg } : null;
  }

  // ---------- Every frame ----------
  function update(dt) {
    const maxStep = VIS.slewRateDegPerS * dt;
    for (const t of list) {
      // Spin: radians per second from rpm, capped per frame so it never looks like it turns backwards
      const rpm = (t.rpmPercent / 100) * t.maxRpm;
      const dTheta = THREE.MathUtils.clamp((rpm / 60) * 2 * Math.PI * dt, -VIS.maxSpinRadPerFrame, VIS.maxSpinRadPerFrame);
      t.prop.rotation.x = (t.prop.rotation.x + dTheta) % (Math.PI * 2);

      // Turn: shortest way round, limited to the slew rate
      if (t.type === 'azimuth') {
        const diff = ((t.targetAngleDeg - t.angleDeg + 540) % 360) - 180;   // -180..180
        t.angleDeg = (t.angleDeg + THREE.MathUtils.clamp(diff, -maxStep, maxStep) + 360) % 360;
        t.pivot.rotation.z = THREE.MathUtils.degToRad(t.angleDeg);         // about ship z (down) = clockwise from above
      }
    }
  }

  // ---------- Where the wash comes out, in WORLD coordinates ----------
  const emitters = list.map((t) => ({ key: t.key, type: t.type, pos: new THREE.Vector3(), dir: new THREE.Vector3(), strength: 0 }));
  const tmp = new THREE.Vector3();
  function getEmitters() {
    list.forEach((t, i) => {
      const e = emitters[i];
      e.strength = Math.abs(t.rpmPercent) / 100;
      if (e.strength < 0.01) return;
      const sign = Math.sign(t.rpmPercent);
      const parent = t.type === 'azimuth' ? t.pivot : t.group.parent;   // azimuth: pod axes; tunnel: ship axes
      e.pos.copy(t.washPoint(sign));
      tmp.copy(e.pos).add(t.washDir(sign));
      parent.localToWorld(e.pos);
      parent.localToWorld(tmp);
      e.dir.subVectors(tmp, e.pos).normalize();
    });
    return emitters;
  }

  return { group: frame, names: list.map((t) => t.key), setThrusterVisual, getThrusterVisual, update, getEmitters };
}
