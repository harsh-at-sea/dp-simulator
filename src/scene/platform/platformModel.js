// =============================================================
// platformModel.js — puts the oil rig together from its parts (version 2.1).
//   jacket.js          four legs, braces and the well conductors, down to the seabed
//   topsides.js        three decks full of equipment, stairs, name boards
//   derricks.js        two drilling towers
//   livingQuarters.js  accommodation at the west end
//   helideck.js, lifeboat.js, crane.js, flare.js, boatLanding.js
//   yard.js            paints and the standard machines the decks are filled with
// Axes: metres, y up, sea level y = 0, North = -z, East = +x. The south side
// (+z) is where the supply vessel works.
// =============================================================

import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { rigPaints } from './yard.js';
import { createJacket } from './jacket.js';
import { buildTopsides } from './topsides.js';
import { buildDerricks } from './derricks.js';
import { buildQuarters } from './livingQuarters.js';
import { createBoatLanding } from './boatLanding.js';
import { createLifeboat } from './lifeboat.js';
import { createHelideck } from './helideck.js';
import { createCrane } from './crane.js';
import { createFlare } from './flare.js';

export function createPlatformModel() {
  const root = new THREE.Group(); root.name = 'OffshoreOilPlatform';
  const mats = createMaterials(), M = rigPaints();
  const put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; root.add(o); return o; };
  for (const n of ['jacketYellow', 'safetyYellow']) mats[n].color.copy(M.yellow.color);     // one yellow for the whole rig
  root.add(createJacket(mats), buildTopsides(M), buildDerricks(M), buildQuarters(M), createBoatLanding(mats));
  put(createLifeboat(mats), -33.2, 11.6, 8.5, Math.PI / 2);                                   // two lifeboats under the living quarters
  put(createLifeboat(mats), -33.2, 11.6, -8, Math.PI / 2);
  put(createHelideck(mats), -35, 49, -10);
  put(createCrane(mats), 25, 35, 20);
  put(createFlare(mats), 27, 35, -22, Math.PI * 0.75);
  return root;
}
