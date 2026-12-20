// =============================================================
// mergeStatic.js — speed-up: join the parts that never move into a few big meshes.
//
// Why: the graphics card is fast at drawing triangles, but every separate mesh
// costs the computer's processor one "draw call" per frame (and one more for
// shadows and one more for the sea reflection). The new ship and the platform
// were about 2,000 meshes = about 5,000 draw calls a frame, which held the
// frame rate to 30. Parts that never move (hull plates, rails, walls, consoles)
// look exactly the same when they are joined into one mesh per material.
//
// mergeStatic(root, { isDynamic }) :
//   - leaves alone anything that moves or that other code looks for by name
//     (isDynamic(object) returns true for those; their children are left too),
//   - leaves alone hidden meshes, instanced meshes and multi-material meshes,
//   - joins every other mesh into one mesh per (material, shadow settings),
//     placed under `root` in root's own coordinates.
// Returns { before, after } mesh counts.
// =============================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStatic(root, { isDynamic = () => false, name = 'merged' } = {}) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();
  const victims = [];
  let before = 0;

  (function walk(o) {
    if (o !== root && isDynamic(o)) return;               // this object and everything under it stay as they are
    if (o.isMesh) {
      before++;
      const m = o.material;
      const ok = o.visible && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(m) && m
        && o.geometry && o.geometry.attributes.position && !o.geometry.morphAttributes.position
        && !o.userData.isLabelled && !hiddenAbove(o, root);
      if (ok) {
        const g = o.geometry;
        const attrs = Object.keys(g.attributes).sort().join(',');
        const key = [m.uuid, attrs, g.index ? 'i' : 'n', o.castShadow, o.receiveShadow, o.renderOrder].join('|');
        if (!groups.has(key)) groups.set(key, { material: m, cast: o.castShadow, receive: o.receiveShadow, order: o.renderOrder, list: [] });
        const geo = g.clone();
        const mat = new THREE.Matrix4().multiplyMatrices(toRoot, o.matrixWorld);
        geo.applyMatrix4(mat);
        if (mat.determinant() < 0) flipWinding(geo);       // mirrored parts would otherwise turn inside-out
        groups.get(key).list.push(geo);
        victims.push(o);
      }
    }
    for (const c of [...o.children]) walk(c);
  })(root);

  // Only merge where it saves something (2+ meshes with the same material)
  let after = before;
  for (const grp of groups.values()) {
    if (grp.list.length < 2) { grp.list.forEach((g) => g.dispose()); grp.skip = true; continue; }
  }
  const merged = new THREE.Group();
  merged.name = name;
  for (const grp of groups.values()) {
    if (grp.skip) continue;
    const geo = mergeGeometries(grp.list, false);
    grp.list.forEach((g) => g.dispose());
    if (!geo) { grp.skip = true; continue; }
    const mesh = new THREE.Mesh(geo, grp.material);
    mesh.castShadow = grp.cast;
    mesh.receiveShadow = grp.receive;
    mesh.renderOrder = grp.order;
    merged.add(mesh);
    after -= grp.list.length - 1;
  }
  // Remove the originals that were merged
  for (const o of victims) {
    const key = [o.material.uuid, Object.keys(o.geometry.attributes).sort().join(','), o.geometry.index ? 'i' : 'n', o.castShadow, o.receiveShadow, o.renderOrder].join('|');
    const grp = groups.get(key);
    if (grp && !grp.skip) o.parent.remove(o);
  }
  root.add(merged);
  return { before, after };
}

function hiddenAbove(o, root) {
  for (let p = o.parent; p && p !== root; p = p.parent) if (!p.visible) return true;
  return false;
}

function flipWinding(geo) {
  if (geo.index) {
    const a = geo.index.array;
    for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
    geo.index.needsUpdate = true;
  } else {
    for (const attr of Object.values(geo.attributes)) {
      const n = attr.itemSize, arr = attr.array;
      for (let v = 0; v < attr.count; v += 3) for (let k = 0; k < n; k++) {
        const i1 = (v + 1) * n + k, i2 = (v + 2) * n + k;
        const t = arr[i1]; arr[i1] = arr[i2]; arr[i2] = t;
      }
      attr.needsUpdate = true;
    }
  }
}
