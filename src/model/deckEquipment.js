// =============================================================
// deckEquipment.js — equipment on the open decks:
//   cargo rails (tall rails that protect the bulwarks), the fast
//   rescue boat on its davit, the provision crane, liferaft canisters,
//   the stern light, and an optional deck cargo of containers and a
//   pipe stack (key C shows / hides it).
//
// Each item is its own function, so a more detailed version (for
// example one made with Gemini) can replace it later on its own.
// Built in SHIP AXES (x forward, y starboard, z DOWN).
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import * as S from './hullShape.js';
import { materials, Batch, unitBar, unitBox, V, boxMesh, vCylinder } from './parts.js';

const D = CONFIG.deck;
const H = CONFIG.hull;

// ---------- Cargo rails: posts every 2.5 m with three rails, both sides ----------
function addCargoRails(group, M) {
  const c = D.cargoRails;
  const posts = new Batch(unitBar(), M.offWhite, 'cargoRailPosts');
  const rails = new Batch(unitBar(), M.offWhite, 'cargoRails');
  const zDeck = -H.mainDeckAboveWL;
  for (const s of [1, -1]) {
    const tops = [];
    for (let x = c.fromX; x <= c.toX + 1e-6; x += c.postSpacing) {
      const y = s * (S.halfBreadthAt(x, zDeck) - H.bulwarkThickness - c.inset);
      posts.bar(V(x, y, zDeck), V(x, y, zDeck - c.height), 0.09);
      // Stay from the post to the bulwark top (takes the knocks from swinging cargo)
      posts.bar(V(x, y, zDeck - c.height * 0.55), V(x, s * (S.halfBreadthAt(x, S.topZ(x)) - 0.08), S.topZ(x)), 0.05);
      tops.push([x, y]);
    }
    for (const h of [0.9, 1.75, c.height]) {
      for (let i = 0; i < tops.length - 1; i++) {
        rails.bar(V(tops[i][0], tops[i][1], zDeck - h), V(tops[i + 1][0], tops[i + 1][1], zDeck - h), 0.06);
      }
    }
  }
  group.add(posts.build(), rails.build());
}

// ---------- Fast rescue boat on a single-arm davit (port side) ----------
function addRescueBoat(group, M) {
  const r = D.rescueBoat;
  const zDeck = -H.mainDeckAboveWL;
  const L = r.length, B = 2.5;
  const boat = new THREE.Group();
  boat.name = 'rescueBoat';

  // Hull: a plan with a pointed bow, extruded 0.8 m, sitting on a cradle
  const plan = new THREE.Shape();
  plan.moveTo(-L / 2, -B / 2 + 0.2);
  plan.lineTo(L * 0.15, -B / 2);
  plan.quadraticCurveTo(L * 0.45, -B / 2 + 0.1, L / 2, 0);
  plan.quadraticCurveTo(L * 0.45, B / 2 - 0.1, L * 0.15, B / 2);
  plan.lineTo(-L / 2, B / 2 - 0.2);
  plan.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(plan, { depth: 0.75, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3 });
  hullGeo.translate(0, 0, -0.75);
  const hull = new THREE.Mesh(hullGeo, M.orange);
  boat.add(hull);
  // Grey inflatable collar round the gunwale
  const collarPts = plan.getSpacedPoints(60).map((p) => V(p.x * 1.02, p.y * 1.06, -0.8));
  boat.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(collarPts, true), 120, 0.22, 10, true), M.darkGrey));
  // Console, seat, outboard engine
  boat.add(boxMesh(0.7, 0.8, 0.9, 0.3, 0, -1.25, M.white));
  boat.add(boxMesh(0.9, 0.7, 0.5, -0.9, 0, -1.05, M.darkGrey));
  boat.add(boxMesh(0.5, 0.45, 1.0, -L / 2 - 0.15, 0, -0.9, M.black));
  boat.position.set(r.x, r.y, zDeck - 0.55);
  group.add(boat);
  // Cradle under the boat
  for (const dx of [-1.6, 1.6]) group.add(boxMesh(0.25, 1.8, 0.55, r.x + dx, r.y, zDeck - 0.275, M.yellow));

  // Davit: pedestal + post + arm reaching over the boat, with the fall wire to the hook
  const dx = r.x, dy = -(S.halfBreadthAt(r.x, zDeck) - 0.9);
  group.add(vCylinder(0.35, 0.45, 0.8, dx, dy, zDeck - 0.8, M.yellow, 20));
  const arm = new Batch(unitBar(), M.yellow, 'rescueDavit');
  arm.bar(V(dx, dy, zDeck - 0.8), V(dx, dy, zDeck - 4.2), 0.18);
  arm.bar(V(dx, dy, zDeck - 4.2), V(dx, r.y, zDeck - 4.0), 0.13);
  arm.bar(V(dx, dy, zDeck - 3.0), V(dx, (dy + r.y) / 2, zDeck - 4.1), 0.07);
  group.add(arm.build());
  const fall = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.2, 6), M.black);
  fall.rotation.x = Math.PI / 2;
  fall.position.set(dx, r.y, zDeck - 2.9);
  group.add(fall);
}

// ---------- Provision crane (small knuckle-boom crane on the forecastle) ----------
function addProvisionCrane(group, M) {
  const c = D.provisionCrane;
  const z0 = S.deckZ(c.x);
  const g = new THREE.Group();
  g.name = 'provisionCrane';
  g.add(vCylinder(0.35, 0.4, 1.4, c.x, c.y, z0 - 1.4, M.yellow, 20));          // pedestal
  g.add(boxMesh(1.0, 0.9, 0.7, c.x, c.y, z0 - 1.75, M.yellow));                // slewing house
  const b = new Batch(unitBar(), M.yellow, 'provisionCraneBoom');
  const knee = V(c.x - 2.2, c.y + 1.8, z0 - 5.0);                              // main boom up and inboard
  const tip = V(c.x - 4.8, c.y + 2.6, z0 - 4.0);                               // jib out over the cargo deck
  b.bar(V(c.x, c.y, z0 - 2.1), knee, 0.16);
  b.bar(knee, tip, 0.12);
  b.bar(V(c.x, c.y, z0 - 2.4), knee.clone().lerp(V(c.x, c.y, z0 - 2.1), 0.45), 0.08);  // hydraulic ram
  g.add(b.build());
  const hookWire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 6), M.black);
  hookWire.rotation.x = Math.PI / 2;
  hookWire.position.copy(tip).add(V(0, 0, 0.8));
  g.add(hookWire);
  g.add(boxMesh(0.2, 0.2, 0.3, tip.x, tip.y, tip.z + 1.7, M.darkGrey));      // hook block
  group.add(g);
}

// ---------- Liferaft canisters on cradles on the bulwark, both sides of the accommodation ----------
function addLiferafts(group, M) {
  const lr = D.liferafts;
  const can = new Batch(new THREE.CylinderGeometry(1, 1, 1, 20), M.white, 'liferaftCanisters');
  const cradle = new Batch(unitBox(), M.grey, 'liferaftCradles');
  for (const s of [1, -1]) {
    for (let k = 0; k < lr.count; k++) {
      const x = lr.x + k * 1.9;
      const zt = S.topZ(x);
      const y = s * (S.halfBreadthAt(x, zt) - 0.25);
      // canister lies along the ship, on a cradle on top of the bulwark
      can.box(V(x, y, zt - 0.4), [0.33, 1.4, 0.33], V(0, 1, 0), V(1, 0, 0), V(0, 0, 1));
      cradle.box(V(x, y, zt - 0.08), [1.5, 0.55, 0.16]);
    }
  }
  group.add(can.build(), cradle.build());
}

// ---------- Stern light (white, on a short post at the transom) ----------
function addSternLight(group, M) {
  const x = H.transomX + 0.4;
  const zd = S.deckZ(x);
  group.add(vCylinder(0.05, 0.05, 1.6, x, 4.6, zd - 1.6, M.grey, 8));
  const light = boxMesh(0.22, 0.22, 0.28, x, 4.6, zd - 1.75, M.navWhite);
  light.name = 'sternLight';
  group.add(light);
}

// ---------- Deck cargo: containers and a pipe stack (key C toggles) ----------
function corrugationTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 8) {                      // vertical ribs of the container walls
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, 0, 3, 64);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x + 3, 0, 2, 64);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDeckCargo(M) {
  const g = new THREE.Group();
  g.name = 'deckCargo';
  const zDeck = -H.mainDeckAboveWL;
  const rib = corrugationTexture();

  // 20 ft offshore containers: 6.06 x 2.44 x 2.59 m (real ISO size)
  const colours = [0x2457a6, 0xb3261e, 0xe8e8e2, 0x2e7d32, 0xef7d00, 0x6d4c41, 0x2457a6];
  const spots = [ // [x, y, tier]
    [-14.0, -3.0, 0], [-14.0, -0.3, 0], [-14.0, 2.4, 0],
    [-7.4, -3.0, 0], [-7.4, -0.3, 0], [-7.4, 2.4, 0], [-14.0, -0.3, 1],
  ];
  spots.forEach(([x, y, tier], i) => {
    const mat = new THREE.MeshStandardMaterial({ color: colours[i % colours.length], map: rib, roughness: 0.65, metalness: 0.3 });
    const box = boxMesh(6.06, 2.44, 2.59, x, y, zDeck - 2.59 / 2 - tier * 2.59, mat);
    box.name = 'container' + (i + 1);
    g.add(box);
  });

  // Pipe stack: 12 m pipes, 0.5 m diameter, 3 layers, held by stanchions
  const pipeGeo = new THREE.CylinderGeometry(0.25, 0.25, 12, 14, 1, true);
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x6a3d2a, roughness: 0.8, metalness: 0.4, side: THREE.DoubleSide });
  const pipes = new Batch(pipeGeo, pipeMat, 'pipeStack');
  const xc = -28.5;
  for (let layer = 0; layer < 3; layer++) {
    const n = 20 - layer;                                   // each layer sits in the gaps of the one below
    for (let k = 0; k < n; k++) {
      const y = (k - (n - 1) / 2) * 0.52;
      const z = zDeck - 0.25 - layer * 0.45;
      pipes.box(V(xc, y, z), [1, 1, 1], V(0, 1, 0), V(1, 0, 0), V(0, 0, -1)); // cylinder axis (Y) -> ship x
    }
  }
  g.add(pipes.build());
  const stanchions = new Batch(unitBar(), M.yellow, 'pipeStanchions');
  for (const s of [1, -1]) for (const dx of [-5, -1.7, 1.7, 5]) {
    stanchions.bar(V(xc + dx, s * 5.5, zDeck), V(xc + dx, s * 5.5, zDeck - 1.9), 0.08);
  }
  g.add(stanchions.build());
  // Wooden dunnage under the pipes
  for (const dx of [-4.5, -1.5, 1.5, 4.5]) g.add(boxMesh(0.25, 11.2, 0.12, xc + dx, 0, zDeck - 0.06, M.offWhite));
  return g;
}

// =============================================================
export function createDeckEquipment() {
  const M = materials();
  const group = new THREE.Group();
  group.name = 'DeckEquipment';
  addCargoRails(group, M);
  addRescueBoat(group, M);
  addProvisionCrane(group, M);
  addLiferafts(group, M);
  addSternLight(group, M);
  const cargo = createDeckCargo(M);
  cargo.visible = D.cargoVisibleAtStart;
  group.add(cargo);
  return { group, toggleCargo: () => { cargo.visible = !cargo.visible; return cargo.visible; } };
}
