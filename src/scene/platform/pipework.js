import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createMaterials } from './materials.js';

/**
 * Builds the topside pipeline network with logical start-to-end routes,
 * smooth TubeGeometry elbows at every bend, merged straight pipe runs,
 * and InstancedMesh flanges, pipe clamps/supports, and valve handwheels.
 *
 * Colour coding:
 *   - Light grey / silver: process & oil lines
 *   - Yellow:              gas & flare lines
 *   - Green:               cooling / seawater lines
 *   - Red:                 firewater lines
 *
 * Coordinates match the whole platform (metres, Y-up, origin at sea level).
 * Keeps clear of living quarters, derricks, stairs, helideck access, lifeboat,
 * and the South (+Z) cargo landing zone (z = +20..+25).
 *
 * Triangle count estimate: ~16,000–22,000 (well under the 50,000 budget).
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createPipework(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'TopsidesPipework';

  // Pipework colour-coded materials (MeshStandardMaterial only)
  const pipeMats = {
    grey: new THREE.MeshStandardMaterial({
      color: 0xaab2ba, // light grey / silver process & oil
      roughness: 0.42,
      metalness: 0.72,
    }),
    gasYellow: new THREE.MeshStandardMaterial({
      color: 0xe6b800, // yellow gas / flare line
      roughness: 0.44,
      metalness: 0.38,
    }),
    waterGreen: new THREE.MeshStandardMaterial({
      color: 0x2e8540, // green seawater / cooling water
      roughness: 0.48,
      metalness: 0.32,
    }),
    fireRed: new THREE.MeshStandardMaterial({
      color: 0xc92a2a, // red firewater
      roughness: 0.44,
      metalness: 0.35,
    }),
  };

  // Geometry buckets merged per material to minimize draw calls
  const geomBuckets = {
    grey: [],
    gasYellow: [],
    waterGreen: [],
    fireRed: [],
  };

  // InstancedMesh transform arrays for repeated fittings
  const flangeMatrices = [];
  const clampMatrices = [];
  const hangerMatrices = [];
  const valveMatrices = [];

  const Y_UP = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const tmpQuat = new THREE.Quaternion();

  // Ensures every geometry added to mergeGeometries is non-indexed with matching attributes
  function prepForMerge(geom) {
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return g;
  }

  function pushStraightPipe(p1, p2, radius, bucketName, radialSegs = 10) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.05) return;

    const geom = new THREE.CylinderGeometry(radius, radius, len, radialSegs, 1);
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    tmpQuat.setFromUnitVectors(Y_UP, dir.clone().normalize());

    const mat4 = new THREE.Matrix4().compose(mid, tmpQuat, new THREE.Vector3(1, 1, 1));
    geom.applyMatrix4(mat4);
    geomBuckets[bucketName].push(prepForMerge(geom));
  }

  function pushElbowBend(pIn, pCorner, pOut, radius, bucketName) {
    const curve = new THREE.QuadraticBezierCurve3(pIn, pCorner, pOut);
    const geom = new THREE.TubeGeometry(curve, 8, radius, 10, false);
    geomBuckets[bucketName].push(prepForMerge(geom));
  }

  function recordFlange(pos, dir, radius) {
    tmpQuat.setFromUnitVectors(Y_UP, dir.clone().normalize());
    dummy.position.copy(pos);
    dummy.quaternion.copy(tmpQuat);
    dummy.scale.set(radius * 1.48, 0.14, radius * 1.48);
    dummy.updateMatrix();
    flangeMatrices.push(dummy.matrix.clone());
  }

  function recordClamp(pos, dir, radius, addHangerBar = false) {
    tmpQuat.setFromUnitVectors(Y_UP, dir.clone().normalize());
    dummy.position.copy(pos);
    dummy.quaternion.copy(tmpQuat);
    dummy.scale.set(radius * 1.32, 0.22, radius * 1.32);
    dummy.updateMatrix();
    clampMatrices.push(dummy.matrix.clone());

    if (addHangerBar) {
      // Vertical hanger rod connecting under-deck pipe clamp up to deck beam soffit
      dummy.position.set(pos.x, pos.y + 0.55, pos.z);
      dummy.quaternion.identity();
      dummy.scale.set(0.06, 1.1, 0.06);
      dummy.updateMatrix();
      hangerMatrices.push(dummy.matrix.clone());
    }
  }

  function recordValve(pos, sideDir) {
    tmpQuat.setFromUnitVectors(Y_UP, sideDir.clone().normalize());
    dummy.position.copy(pos);
    dummy.quaternion.copy(tmpQuat);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    valveMatrices.push(dummy.matrix.clone());
  }

  /**
   * Builds a continuous pipe route with smooth elbows, straight merged segments,
   * flanges at joints, and pipe clamps/supports every 4–6 m.
   */
  function addPipeRoute(waypoints, radius, bucketName, options = {}) {
    const bendR = options.bendRadius ?? Math.min(0.85, Math.max(0.45, radius * 2.8));
    const clampSpacing = options.clampSpacing ?? 5.0; // GUESS
    const addHangers = Boolean(options.underDeck);
    const addValveAt = options.valveAt ?? [];

    const pts = waypoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    if (pts.length < 2) return;

    // Precompute shortened start/end points for each segment to make room for elbows
    const segStarts = [];
    const segEnds = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = a.distanceTo(b);
      const dir = new THREE.Vector3().subVectors(b, a).normalize();
      const trimStart = i === 0 ? 0 : Math.min(bendR, len * 0.4);
      const trimEnd = i === pts.length - 2 ? 0 : Math.min(bendR, len * 0.4);
      segStarts.push(a.clone().addScaledVector(dir, trimStart));
      segEnds.push(b.clone().addScaledVector(dir, -trimEnd));
    }

    // Build straight runs, clamps, flanges & valves
    for (let i = 0; i < segStarts.length; i++) {
      const s = segStarts[i];
      const e = segEnds[i];
      const len = s.distanceTo(e);
      const dir = new THREE.Vector3().subVectors(e, s).normalize();

      if (len > 0.06) {
        pushStraightPipe(s, e, radius, bucketName);

        // Flanges near segment ends / elbow joints
        if (len > 1.2) {
          recordFlange(s, dir, radius);
          recordFlange(e, dir, radius);
        }

        // Clamps / supports spaced every ~5 m
        if (len > 3.0) {
          const steps = Math.max(1, Math.floor(len / clampSpacing));
          for (let k = 1; k <= steps; k++) {
            const cp = new THREE.Vector3().lerpVectors(s, e, k / (steps + 1));
            recordClamp(cp, dir, radius, addHangers);
          }
        }

        // Optional valve handwheel near midpoint of specified segment index
        if (addValveAt.includes(i) && len > 2.0) {
          const vp = new THREE.Vector3().addVectors(s, e).multiplyScalar(0.5);
          const side = Math.abs(dir.y) > 0.8 ? new THREE.Vector3(1, 0, 0) : Y_UP;
          recordValve(vp.clone().addScaledVector(side, radius + 0.28), side);
        }
      }

      // Smooth curved elbow joining segment i to segment i + 1
      if (i < segStarts.length - 1) {
        pushElbowBend(segEnds[i], pts[i + 1], segStarts[i + 1], radius, bucketName);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 1. FLARE GAS LINE (0.60 m dia / r = 0.30, Yellow)
  //    Starts at pipe rack east end -> routed between Derrick A (x<=13.6) and
  //    Derrick B (x>=21.6) at x = 18.0 -> connects to flare boom root (27, 36.1, -22)
  // ---------------------------------------------------------------------------
  addPipeRoute([
    [14.0, 39.4,  5.6],
    [18.0, 39.4,  5.6],
    [18.0, 39.4, -22.0],
    [27.0, 39.4, -22.0],
    [27.0, 36.1, -22.0],
  ], 0.30, 'gasYellow', { bendRadius: 1.1, valveAt: [1, 2] }); // GUESS

  // ---------------------------------------------------------------------------
  // 2. TOP-DECK MAIN ROUTES: Pipe Rack East End -> East Column Drops
  // ---------------------------------------------------------------------------
  // Oil export line 1 (0.40 m dia)
  addPipeRoute([
    [14.0, 38.2, 4.55],
    [28.4, 38.2, 4.55],
    [28.4, 12.6, 4.55],
  ], 0.20, 'grey', { bendRadius: 0.75, valveAt: [0, 1] }); // GUESS

  // Oil export line 2 (0.36 m dia)
  addPipeRoute([
    [14.0, 38.2, 5.65],
    [28.4, 38.2, 5.65],
    [28.4, 22.6, 5.65],
  ], 0.18, 'grey', { bendRadius: 0.75, valveAt: [0] }); // GUESS

  // Produced gas header (0.36 m dia, Yellow)
  addPipeRoute([
    [14.0, 39.4, 6.65],
    [28.4, 39.4, 6.65],
    [28.4, 12.6, 6.65],
  ], 0.18, 'gasYellow', { bendRadius: 0.75, valveAt: [1] }); // GUESS

  // Cooling / seawater supply drop (0.32 m dia, Green)
  addPipeRoute([
    [12.0, 38.2, 8.0],
    [28.4, 38.2, 8.0],
    [28.4, 12.4, 8.0],
  ], 0.16, 'waterGreen', { bendRadius: 0.7, valveAt: [0] }); // GUESS

  // ---------------------------------------------------------------------------
  // 3. TOP-DECK WEST ROUTE & WEST VERTICAL DROPS (clears living quarters z<=3.5)
  // ---------------------------------------------------------------------------
  // Firewater header (0.28 m dia, Red)
  addPipeRoute([
    [-14.0, 38.2, 6.65],
    [-28.4, 38.2, 6.65],
    [-28.4, 38.2, 9.0],
    [-28.4, 22.8, 9.0],
  ], 0.14, 'fireRed', { bendRadius: 0.65, valveAt: [2] }); // GUESS

  // West utility condensate line (0.24 m dia, Grey)
  addPipeRoute([
    [-14.0, 38.2, 5.25],
    [-28.4, 38.2, 5.25],
    [-28.4, 38.2, 10.2],
    [-28.4, 12.6, 10.2],
  ], 0.12, 'grey', { bendRadius: 0.6 }); // GUESS

  // ---------------------------------------------------------------------------
  // 4. NORTH-EAST VERTICAL DROPS (clamped near x = 18.0, z = -23.6)
  // ---------------------------------------------------------------------------
  addPipeRoute([
    [18.0, 39.4, -22.0],
    [18.0, 39.4, -23.6],
    [18.0, 12.6, -23.6],
  ], 0.16, 'gasYellow', { bendRadius: 0.65, valveAt: [1] }); // GUESS

  addPipeRoute([
    [19.1, 35.0, -23.6],
    [19.1, 12.6, -23.6],
  ], 0.15, 'grey', { bendRadius: 0.6 }); // GUESS

  // ---------------------------------------------------------------------------
  // 5. UNDER-DECK HEADERS (Main Deck y = 22.6 & Cellar Deck y = 12.6)
  //    Hung from deck beams with trapeze hanger rods
  // ---------------------------------------------------------------------------
  // Under-main-deck E-W oil header (0.40 m dia)
  addPipeRoute([
    [28.4, 22.6, 5.65],
    [-18.0, 22.6, 5.65],
    [-18.0, 22.6, 0.0],
  ], 0.20, 'grey', { underDeck: true, bendRadius: 0.75, valveAt: [0] }); // GUESS

  // Under-main-deck red firewater ring main (z = 12.0, clear of south cargo edge)
  addPipeRoute([
    [-28.4, 22.8, 9.0],
    [-28.4, 22.8, 12.0],
    [ 28.0, 22.8, 12.0],
    [ 28.0, 22.8,  5.0],
  ], 0.14, 'fireRed', { underDeck: true, bendRadius: 0.65, valveAt: [1] }); // GUESS

  // Under-cellar-deck E-W export manifold (y = 12.6, connects East drops to risers)
  addPipeRoute([
    [28.4, 12.6, 4.55],
    [ 9.2, 12.6, 4.55],
    [-6.0, 12.6, 4.55],
  ], 0.26, 'grey', { underDeck: true, bendRadius: 0.8, valveAt: [0] }); // GUESS

  // Under-cellar-deck gas collection header (y = 12.6, Yellow)
  addPipeRoute([
    [28.4, 12.6, 6.65],
    [-2.4, 12.6, 6.65],
    [-2.4, 12.6, -3.0],
  ], 0.20, 'gasYellow', { underDeck: true, bendRadius: 0.7, valveAt: [0] }); // GUESS

  // Under-cellar-deck green seawater header (y = 12.4)
  addPipeRoute([
    [28.4, 12.4, 8.0],
    [ 7.5, 12.4, 8.0],
    [-6.0, 12.4, 8.0],
  ], 0.16, 'waterGreen', { underDeck: true, bendRadius: 0.65 }); // GUESS

  // ---------------------------------------------------------------------------
  // 6. RISER CONNECTIONS: Cellar Deck Underside (y = 12.6) -> Jacket Risers (y = 15.0)
  //    Matches exact riser coordinates from tools/platform/jacket.js
  // ---------------------------------------------------------------------------
  const riserTargets = [
    { x: -6.0, z: -3.0, headerZ: 4.55, y: 12.6, r: 0.18, mat: 'grey' },
    { x: -4.2, z: -3.0, headerZ: 4.55, y: 12.6, r: 0.18, mat: 'grey' },
    { x: -2.4, z: -3.0, headerZ: 6.65, y: 12.6, r: 0.18, mat: 'gasYellow' },
    { x: -6.0, z:  0.0, headerZ: 4.55, y: 12.6, r: 0.18, mat: 'grey' },
    { x: -4.2, z:  0.0, headerZ: 4.55, y: 12.6, r: 0.18, mat: 'grey' },
    { x: -2.4, z:  0.0, headerZ: 6.65, y: 12.6, r: 0.18, mat: 'gasYellow' },
    { x:  4.5, z: -5.0, headerZ: 4.55, y: 12.6, r: 0.16, mat: 'grey' },
    { x:  6.2, z: -5.0, headerZ: 4.55, y: 12.6, r: 0.16, mat: 'grey' },
    { x:  7.5, z:  8.0, headerZ: 8.0,  y: 12.4, r: 0.16, mat: 'waterGreen' },
    { x:  9.2, z:  8.0, headerZ: 4.55, y: 12.6, r: 0.16, mat: 'grey' },
  ];

  for (const rt of riserTargets) {
    if (Math.abs(rt.z - rt.headerZ) < 0.2) {
      addPipeRoute([
        [rt.x, rt.y, rt.z],
        [rt.x, 15.0, rt.z],
      ], rt.r, rt.mat, { bendRadius: 0.4 });
    } else {
      addPipeRoute([
        [rt.x, rt.y, rt.headerZ],
        [rt.x, rt.y, rt.z],
        [rt.x, 15.0, rt.z],
      ], rt.r, rt.mat, { underDeck: true, bendRadius: 0.55 });
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Merge Static Pipe Geometries per Material
  // ---------------------------------------------------------------------------
  for (const key of Object.keys(geomBuckets)) {
    const list = geomBuckets[key];
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    if (merged) {
      const mesh = new THREE.Mesh(merged, pipeMats[key]);
      mesh.name = `MergedPipes_${key}`;
      group.add(mesh);
    }
  }

  // ---------------------------------------------------------------------------
  // 8. Build InstancedMeshes for Flanges, Clamps, Hanger Rods & Valve Wheels
  // ---------------------------------------------------------------------------
  function addInstanced(geom, mat, matrices, name) {
    if (!matrices.length) return;
    const inst = new THREE.InstancedMesh(geom, mat, matrices.length);
    inst.name = name;
    matrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  addInstanced(new THREE.CylinderGeometry(1, 1, 1, 12), mats.steelDark, flangeMatrices, 'PipeFlanges');
  addInstanced(new THREE.CylinderGeometry(1, 1, 1, 10), mats.steelDark, clampMatrices, 'PipeClamps');
  addInstanced(new THREE.BoxGeometry(1, 1, 1), mats.steelMid, hangerMatrices, 'PipeHangers');
  addInstanced(new THREE.TorusGeometry(0.24, 0.045, 6, 12), pipeMats.fireRed, valveMatrices, 'PipeValves');

  return group;
}