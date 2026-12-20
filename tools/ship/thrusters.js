import * as THREE from 'three';
import { CONFIG } from '../../src/config.js';
import { createPropeller } from '../../src/model/propeller.js';
import { TUNNELS, POD_SEATS, getHalfBreadthAt } from './hullShape.js';

// =============================================================================
// THRUSTERS for the new MV AEMA hull (Claude, 20 Dec 2026)
//
// Same design as the Level-4 thrusters (src/model/thrusters.js), placed at the new hull's
// markers:
//   tunnel1 / tunnel2  — bow tunnel thrusters: 4-blade propeller + gearbox inside the tunnel,
//                         drive shaft up to the motor room (the grilles are part of the hull)
//   podPort / podStbd   — stern azimuth thrusters: slewing ring, streamlined steering column,
//                         gearbox pod, ducted pusher propeller. The whole pod TURNS 360 deg.
//
// Model axes: Y up, -Z bow, +X starboard. The pods are built in SHIP axes (x fwd, y stbd,
// z down, like Level 4) inside a frame group that turns ship axes into model axes.
//
// API (group.userData):
//   setAngle(name, deg)   azimuth thrust direction, deg clockwise from the bow (0 = push ahead)
//   setRpm(name, percent) -100..100 (tunnels) / 0..100 (azimuths)
//   update(dt)            turns pods towards their angle (slew limit) and spins propellers
//   names: 'bowTunnel1', 'bowTunnel2', 'sternAzimuthPort', 'sternAzimuthStbd'
// Sizes from CONFIG.thrusterVisual (GUESSES, model values).
// =============================================================================

const VIS = CONFIG.thrusterVisual;
const TH = CONFIG.thrusters;

function mats() {
  return {
    bronze: new THREE.MeshStandardMaterial({ color: 0xb98e4e, roughness: 0.3, metalness: 0.9, side: THREE.DoubleSide }),
    paint: new THREE.MeshStandardMaterial({ color: 0x5a1c17, roughness: 0.75, metalness: 0.15, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide }),
  };
}

// Body of revolution along +X from [radius, x] points
function lathe(points, segments, material) {
  const g = new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(Math.max(r, 0.001), x)), segments);
  g.rotateZ(-Math.PI / 2);
  return new THREE.Mesh(g, material);
}

// Vertical cylinder in SHIP axes (z down): from zTop down by height
function vCyl(rTop, rBot, h, x, y, zTop, mat, seg = 24) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  g.rotateX(-Math.PI / 2);                    // +Y -> ship -z (up)
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, zTop + h / 2);
  return m;
}

// Group whose children use SHIP axes (x fwd, y stbd, z down)
function shipFrame() {
  const f = new THREE.Group();
  // columns: ship x -> model -Z, ship y -> model +X, ship z -> model -Y
  f.matrixAutoUpdate = false;
  f.matrix.set(
    0, 1, 0, 0,
    0, 0, -1, 0,
    -1, 0, 0, 0,
    0, 0, 0, 1,
  );
  return f;
}

// ---------------- tunnel thruster ----------------
function buildTunnel(key, t, M) {
  const v = VIS.tunnel;
  const g = new THREE.Group();
  g.name = key;
  g.position.set(0, t.y, t.z);                   // tunnel centre, model axes; tunnel axis = model X
  const prop = createPropeller({
    diameter: v.propDiameter, blades: VIS.blades, hubRatio: v.hubRatio, pitchRatio: v.pitchRatio,
    skewDeg: v.skewDeg, bladeAreaRatio: v.bladeAreaRatio, material: M.bronze,
  });
  prop.name = key + 'Prop';
  prop.position.x = -v.propOffset;               // on the port side of the gearbox (as Level 4)
  g.add(prop);
  // gearbox (torpedo) from the hub across the tunnel centre
  const rHub = (v.propDiameter * v.hubRatio) / 2;
  const back = -v.propOffset + prop.userData.hubLength / 2;
  g.add(lathe([
    [rHub * 0.98, back], [rHub * 1.15, back + 0.25], [rHub * 1.15, back + 0.9],
    [rHub * 0.9, back + 1.15], [rHub * 0.45, back + 1.3], [0, back + 1.34],
  ], 28, M.paint));
  // drive shaft housing up to the top of the tunnel (motor is inside the ship)
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, t.radius - 0.1, 20), M.paint);
  sh.position.set(0, (t.radius - 0.1) / 2 + 0.02, 0);
  g.add(sh);
  return {
    key, type: 'tunnel', group: g, prop, maxRpm: TH[key].maxRpm, spinAxis: 'x',
    rpmPercent: 0, angleDeg: 0, targetAngleDeg: 0,
  };
}

// ---------------- azimuth thruster (ship axes inside a frame) ----------------
function buildAzimuth(key, seat, M) {
  const v = VIS.azimuth;
  const frame = shipFrame();
  const group = new THREE.Group();
  group.name = key;
  // underside of the seat: model (x, seatY - 0.12, z) -> ship (x = -z, y = x, z = -(y))
  const mz = -(seat.seatY - 0.12);
  group.position.set(-seat.z, seat.x, mz);
  frame.add(group);

  group.add(vCyl(1.0, 1.0, 0.22, 0, 0, 0, M.steel, 40));      // fixed slewing ring

  const pivot = new THREE.Group();                            // turns about ship z (down)
  pivot.name = key + 'Pod';
  group.add(pivot);

  const depth = v.propCentreBelowWL - mz;
  const D = v.propDiameter, Ri = D / 2 + 0.025;

  // steering column (streamlined)
  const legH = depth + 0.05;
  const legGeo = new THREE.CylinderGeometry(1, 1, legH, 40);
  legGeo.rotateX(-Math.PI / 2);
  legGeo.scale(v.strutChord / 2, v.strutThickness / 2, 1);
  const leg = new THREE.Mesh(legGeo, M.paint);
  leg.position.set(0.1, 0, 0.18 + legH / 2);
  pivot.add(leg);
  pivot.add(vCyl(0.62, 0.55, 0.2, 0.05, 0, 0.12, M.paint, 32));

  // propeller (pusher, behind the column)
  const prop = createPropeller({
    diameter: D, blades: VIS.blades, hubRatio: v.hubRatio, pitchRatio: v.pitchRatio,
    skewDeg: v.skewDeg, bladeAreaRatio: v.bladeAreaRatio, material: M.bronze,
  });
  prop.name = key + 'Prop';
  prop.position.set(-v.propAftOfColumn, 0, depth);
  pivot.add(prop);

  // gearbox pod
  const rHub = (D * v.hubRatio) / 2;
  const back = -v.propAftOfColumn + prop.userData.hubLength / 2;
  const front = back + v.podLength;
  const pod = lathe([
    [rHub * 0.98, back], [v.podRadius * 0.85, back + 0.5], [v.podRadius, back + 1.0],
    [v.podRadius, front - 0.7], [v.podRadius * 0.85, front - 0.3], [v.podRadius * 0.5, front - 0.07], [0, front],
  ], 36, M.paint);
  pod.position.z = depth;
  pivot.add(pod);

  // nozzle (duct)
  const L = v.nozzleLength, T = v.nozzleThickness;
  const nozzle = lathe([
    [Ri + 0.03, -L / 2], [Ri, -0.25 * L], [Ri, 0.1 * L],
    [Ri + 0.05 * D, 0.32 * L], [Ri + 0.1 * D, 0.45 * L], [Ri + 0.15 * D, 0.5 * L],
    [Ri + T, 0.42 * L], [Ri + T, 0.22 * L], [Ri + 0.09, -0.4 * L], [Ri + 0.05, -L / 2], [Ri + 0.03, -L / 2],
  ], 64, M.paint);
  nozzle.position.set(-v.propAftOfColumn, 0, depth);
  pivot.add(nozzle);
  const band = lathe([[Ri - 0.005, -0.22 * L], [Ri - 0.005, 0.08 * L]], 64, M.steel);
  band.position.copy(nozzle.position);
  pivot.add(band);

  // nozzle supports
  const xs = -v.propAftOfColumn + 0.5;
  const strutTop = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, Ri - v.podRadius * 0.7 + 0.1), M.paint);
  strutTop.position.set(xs, 0, depth - (Ri + v.podRadius * 0.7) / 2);
  const strutBot = strutTop.clone();
  strutBot.position.z = depth + (Ri + v.podRadius * 0.7) / 2;
  pivot.add(strutTop, strutBot);

  return {
    key, type: 'azimuth', group: frame, pivot, prop, maxRpm: TH[key].maxRpm, spinAxis: 'x',
    rpmPercent: 0, angleDeg: 0, targetAngleDeg: 0,
  };
}

export function createThrusters() {
  const M = mats();
  const root = new THREE.Group();
  root.name = 'thrusters';
  const units = {};
  const byTunnel = { tunnel1: 'bowTunnel1', tunnel2: 'bowTunnel2' };
  for (const t of TUNNELS) {
    const u = buildTunnel(byTunnel[t.name], t, M);
    units[u.key] = u;
    root.add(u.group);
  }
  const byPod = { podPort: 'sternAzimuthPort', podStbd: 'sternAzimuthStbd' };
  for (const s of POD_SEATS) {
    const u = buildAzimuth(byPod[s.name], s, M);
    units[u.key] = u;
    root.add(u.group);
  }

  root.userData.units = units;
  root.userData.setAngle = (name, deg) => { if (units[name]) units[name].targetAngleDeg = deg; };
  root.userData.setRpm = (name, pct) => { if (units[name]) units[name].rpmPercent = pct; };
  root.userData.update = (dt) => {
    const maxStep = VIS.slewRateDegPerS * dt;
    for (const u of Object.values(units)) {
      if (u.type === 'azimuth') {
        let diff = ((u.targetAngleDeg - u.angleDeg + 540) % 360) - 180;   // shortest way round
        diff = Math.max(-maxStep, Math.min(maxStep, diff));
        u.angleDeg = (u.angleDeg + diff + 360) % 360;
        // ship axes: angle clockwise from the bow seen from ABOVE = positive about ship +z (down)
        u.pivot.rotation.z = THREE.MathUtils.degToRad(u.angleDeg);
      }
      const rad = (u.rpmPercent / 100) * u.maxRpm / 60 * Math.PI * 2 * dt;
      u.prop.rotation.x += Math.max(-VIS.maxSpinRadPerFrame, Math.min(VIS.maxSpinRadPerFrame, rad));
    }
  };
  return root;
}
