import * as THREE from 'three';
import { createMaterials } from './materials.js';

/**
 * Builds perimeter handrails (two-rail + kick plate + InstancedMesh posts),
 * multi-flight exterior zig-zag steel stair towers with landings & support
 * posts, and vertical caged safety ladders.
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createStairsAndRailings(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'StairsAndRailings';

  const hw = 30; // matches 60 m East-West deck width // GUESS
  const hd = 25; // matches 50 m North-South deck depth // GUESS
  const yLevels = [15, 25, 35];

  const Y_UP = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();

  const postMatrices = [];
  const railMatrices = [];
  const kickMatrices = [];
  const treadMatrices = [];
  const rungMatrices = [];

  function addRailingRun(p1, p2, height = 1.15) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.25) return;

    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const yaw = Math.atan2(dir.x, dir.z);
    const quat = new THREE.Quaternion().setFromUnitVectors(Y_UP, dir.clone().normalize());

    for (const hFrac of [1.0, 0.52]) {
      dummy.position.set(mid.x, mid.y + height * hFrac, mid.z);
      dummy.quaternion.copy(quat);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      railMatrices.push(dummy.matrix.clone());
    }

    dummy.position.set(mid.x, mid.y + 0.08, mid.z);
    dummy.quaternion.setFromEuler(new THREE.Euler(0, yaw, 0));
    dummy.scale.set(1, 1, len);
    dummy.updateMatrix();
    kickMatrices.push(dummy.matrix.clone());

    const numPosts = Math.max(2, Math.round(len / 2.2) + 1);
    for (let i = 0; i < numPosts; i++) {
      const t = i / (numPosts - 1);
      dummy.position.set(
        THREE.MathUtils.lerp(p1.x, p2.x, t),
        THREE.MathUtils.lerp(p1.y, p2.y, t) + height / 2,
        THREE.MathUtils.lerp(p1.z, p2.z, t)
      );
      dummy.quaternion.identity();
      dummy.scale.set(1, height, 1);
      dummy.updateMatrix();
      postMatrices.push(dummy.matrix.clone());
    }
  }

  function addStairFlight(start, end, width = 1.28) {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.5) return;

    const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(width / 2);
    const yaw = Math.atan2(dir.x, dir.z);
    const quat = new THREE.Quaternion().setFromUnitVectors(Y_UP, dir.clone().normalize());

    for (const side of [-1, 1]) {
      const offset = right.clone().multiplyScalar(side);
      const s1 = start.clone().add(offset);
      const s2 = end.clone().add(offset);
      const mid = s1.clone().add(s2).multiplyScalar(0.5);

      dummy.position.copy(mid);
      dummy.quaternion.copy(quat);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      railMatrices.push(dummy.matrix.clone());

      dummy.position.copy(mid).add(new THREE.Vector3(0, 1.0, 0));
      dummy.quaternion.copy(quat);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      railMatrices.push(dummy.matrix.clone());

      const posts = Math.max(2, Math.round(len / 2.2) + 1);
      for (let i = 0; i < posts; i++) {
        const bp = new THREE.Vector3().lerpVectors(s1, s2, i / (posts - 1));
        dummy.position.set(bp.x, bp.y + 0.5, bp.z);
        dummy.quaternion.identity();
        dummy.scale.set(1, 1.0, 1);
        dummy.updateMatrix();
        postMatrices.push(dummy.matrix.clone());
      }
    }

    const steps = Math.max(4, Math.round(Math.abs(dir.y) / 0.28));
    for (let i = 1; i < steps; i++) {
      const p = new THREE.Vector3().lerpVectors(start, end, i / steps);
      dummy.position.copy(p);
      dummy.quaternion.setFromEuler(new THREE.Euler(0, yaw, 0));
      dummy.scale.set(width, 1, 1);
      dummy.updateMatrix();
      treadMatrices.push(dummy.matrix.clone());
    }
  }

  // Adds a vertical zig-zag stair tower along X = towerX, switching back between zA and zB
  function addZigZagTower(towerX, zA, zB, outerSideSign) {
    const landingGeom = new THREE.BoxGeometry(2.6, 0.24, 2.8);
    const outerX = towerX + outerSideSign * 1.25;

    // 4 vertical corner posts spanning y = 15..35
    for (const lz of [zA - 1.2, zB + 1.2]) {
      dummy.position.set(outerX, 25.0, lz);
      dummy.quaternion.identity();
      dummy.scale.set(2.2, 20.5, 2.2);
      dummy.updateMatrix();
      postMatrices.push(dummy.matrix.clone());
    }

    // Intermediate landings at y = 20 and y = 30
    for (const ly of [20.0, 30.0]) {
      const landing = new THREE.Mesh(landingGeom, mats.deckPlate);
      landing.position.set(towerX, ly, zB);
      group.add(landing);
      addRailingRun(new THREE.Vector3(outerX, ly + 0.12, zB - 1.35), new THREE.Vector3(outerX, ly + 0.12, zB + 1.35));
      addRailingRun(new THREE.Vector3(towerX - 1.2, ly + 0.12, zB + 1.35), new THREE.Vector3(towerX + 1.2, ly + 0.12, zB + 1.35));
    }

    // 4 zig-zagging flights: 15 -> 20 -> 25 -> 30 -> 35
    addStairFlight(new THREE.Vector3(towerX, 15.0, zA), new THREE.Vector3(towerX, 20.0, zB - 1.2), 1.3);
    addStairFlight(new THREE.Vector3(towerX, 20.0, zB - 1.2), new THREE.Vector3(towerX, 25.0, zA), 1.3);
    addStairFlight(new THREE.Vector3(towerX, 25.0, zA), new THREE.Vector3(towerX, 30.0, zB - 1.2), 1.3);
    addStairFlight(new THREE.Vector3(towerX, 30.0, zB - 1.2), new THREE.Vector3(towerX, 35.0, zA), 1.3);
  }

  function addCagedLadder(x, z, yBot, yTop, facingDir = new THREE.Vector3(0, 0, 1)) {
    const height = yTop - yBot;
    const width = 0.52;
    const right = new THREE.Vector3(-facingDir.z, 0, facingDir.x).normalize();

    for (const s of [-1, 1]) {
      dummy.position.set(x + right.x * s * (width / 2), yBot + height / 2, z + right.z * s * (width / 2));
      dummy.quaternion.identity();
      dummy.scale.set(1, height, 1);
      dummy.updateMatrix();
      postMatrices.push(dummy.matrix.clone());
    }

    const yaw = Math.atan2(facingDir.x, facingDir.z);
    const numRungs = Math.floor(height / 0.35);
    for (let i = 1; i < numRungs; i++) {
      dummy.position.set(x, yBot + i * 0.35, z);
      dummy.quaternion.setFromEuler(new THREE.Euler(0, yaw, 0));
      dummy.scale.set(width, 1, 1);
      dummy.updateMatrix();
      rungMatrices.push(dummy.matrix.clone());
    }

    const hoopGeom = new THREE.TorusGeometry(0.45, 0.025, 6, 14, Math.PI * 1.45);
    for (let hy = yBot + 2.2; hy < yTop - 0.5; hy += 1.4) {
      const hoop = new THREE.Mesh(hoopGeom, mats.safetyYellow);
      hoop.position.set(x + facingDir.x * 0.38, hy, z + facingDir.z * 0.38);
      hoop.rotation.x = Math.PI / 2;
      hoop.rotation.z = yaw - Math.PI * 0.72;
      group.add(hoop);
    }
  }

  // 1. Perimeter handrails on all 3 decks
  const rimX = hw - 0.18;
  const rimZ = hd - 0.18;
  for (const y of yLevels) {
    addRailingRun(new THREE.Vector3(-rimX, y, -rimZ), new THREE.Vector3( rimX, y, -rimZ));
    addRailingRun(new THREE.Vector3( rimX, y, -rimZ), new THREE.Vector3( rimX, y,  rimZ));
    addRailingRun(new THREE.Vector3(-rimX, y,  rimZ), new THREE.Vector3(-rimX, y, -rimZ));
    addRailingRun(new THREE.Vector3(-rimX, y,  rimZ), new THREE.Vector3( rimX, y,  rimZ));
  }

  // 2. Three exterior zig-zag stair towers (West-mid, West-north, East-mid)
  addZigZagTower(-hw - 1.35, -4.0,  5.0, -1);
  addZigZagTower(-hw - 1.35, -20.0, -11.0, -1);
  addZigZagTower( hw + 1.35,  2.0, 11.0,  1);

  // 3. North-side vertical caged ladders between decks
  addCagedLadder(-14, -hd - 0.35, 15, 35, new THREE.Vector3(0, 0, -1));
  addCagedLadder( 14, -hd - 0.35, 15, 35, new THREE.Vector3(0, 0, -1));

  // Build InstancedMeshes
  function addInstanced(geom, mat, matrices) {
    if (!matrices.length) return;
    const inst = new THREE.InstancedMesh(geom, mat, matrices.length);
    matrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  addInstanced(new THREE.CylinderGeometry(0.032, 0.032, 1.0, 6), mats.safetyYellow, postMatrices);
  addInstanced(new THREE.CylinderGeometry(0.038, 0.038, 1.0, 6), mats.safetyYellow, railMatrices);
  addInstanced(new THREE.BoxGeometry(0.05, 0.16, 1.0), mats.safetyYellow, kickMatrices);
  addInstanced(new THREE.BoxGeometry(1.0, 0.05, 0.30), mats.deckPlate, treadMatrices);
  addInstanced(new THREE.BoxGeometry(1.0, 0.035, 0.035), mats.steelDark, rungMatrices);

  return group;
}