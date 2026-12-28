// =============================================================
// cctv.js — the two camera pictures over the aft DP desk. They are not videos:
// the 3D world is drawn again, small, from two other places. One at a time and
// only a few times a second, and only while you stand on the bridge, so it costs
// almost nothing.
//   camera 1 : the cargo deck, from the back of the wheelhouse roof
//   camera 2 : the ship, from the rig
// =============================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nedToWorld } from '../utils/coords.js';

export function createCctv({ ship, renderer, scene, sea }) {
  const glass = [], P = CONFIG.platform, C = CONFIG.cctv; ship.traverse((o) => { if (o.name === 'camA' || o.name === 'camB') glass.push(o); }); glass.sort((a, b) => a.name.localeCompare(b.name));
  const views = glass.map((g, i) => {
    const rt = new THREE.WebGLRenderTarget(C.width, C.height, { type: THREE.HalfFloatType }); g.material = new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false }); g.material.color.setScalar(0.85);
    const cam = new THREE.PerspectiveCamera(i ? 24 : 62, C.width / C.height, 0.5, 6000); cam.layers.enable(1); return { g, rt, cam };
  });
  const a = new THREE.Vector3(); let wait = 0, turn = 0;
  return { count: views.length, update(dt) {
    wait -= dt; if (wait > 0 || !views.length) return false; wait = 1 / (C.picturesPerSecond * views.length); const v = views[turn]; turn = (turn + 1) % views.length;
    if (v === views[0]) { v.cam.position.copy(ship.localToWorld(a.set(0, 17.6, -6.5))); v.cam.up.set(0, 1, 0); v.cam.lookAt(ship.localToWorld(a.set(0, 1, 26))); }
    else { nedToWorld(P.north - P.deckNorthSouth / 2 - 1, P.east, 38, v.cam.position); v.cam.lookAt(a.copy(ship.position).setY(3)); }
    v.cam.updateMatrixWorld(); const old = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate, hide = glass.map((g) => [g, g.visible]); renderer.shadowMap.autoUpdate = false; for (const g of glass) g.visible = false;
    sea.lookFrom(v.cam); renderer.setRenderTarget(v.rt); renderer.clear(); renderer.render(scene, v.cam); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = sh; for (const [g, on] of hide) g.visible = on; return true;
  } };
}
