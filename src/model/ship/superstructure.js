import * as THREE from 'three';
import { shipPaints } from '../../utils/kit.js';
import { buildBow } from './bow.js';
import { buildHouse } from './house.js';
import { buildWheelhouse } from './wheelhouse.js';
import { buildBridgeInterior } from './bridgeInterior.js';
import { addMast } from './mast.js';

// Everything above the hull plating, built with the parts kit in kit.js (version 2.1, 23 Dec 2026):
//   bow.js             white cap over the bow, foremast, side windows, anchors
//   house.js           aft wall, deckhouses, green decks, stairs
//   wheelhouse.js      the eight-sided bridge seen from outside
//   bridgeInterior.js  the bridge from inside, with the DP desks and live screens
//   mast.js            bridge roof, mast house, main mast, radars, aerials, domes, funnel
export function createSuperstructure() {
  const group = new THREE.Group(), M = shipPaints();
  group.name = 'superstructure';
  group.add(buildBow(M), buildHouse(M), buildWheelhouse(M), buildBridgeInterior());
  addMast(group, M);
  return group;
}
