import * as THREE from 'three';
import { createAccommodation } from './accommodation.js';
import { createBridge } from './bridge.js';
import { addAccommodationDetails } from './accommodationDetails.js';
import { addBridgeDetails } from './bridgeDetails.js';
import { addMonkeyIsland } from './monkeyIsland.js';

/**
 * Creates the 'superstructure' group with accommodation, deckhouse,
 * wheelhouse/bridge, floodlight markers, and accommodation/bridge/monkey-island details.
 */
export function createSuperstructure() {
  const group = new THREE.Group();
  group.name = 'superstructure';

  const floodlightPort = new THREE.Object3D();
  floodlightPort.name = 'floodlightPort';
  floodlightPort.position.set(-5.8, 13.0, -8.2);
  group.add(floodlightPort);

  const floodlightStbd = new THREE.Object3D();
  floodlightStbd.name = 'floodlightStbd';
  floodlightStbd.position.set(5.8, 13.0, -8.2);
  group.add(floodlightStbd);

  group.add(createAccommodation());
  group.add(createBridge());
  addAccommodationDetails(group);
  addBridgeDetails(group);
  addMonkeyIsland(group);

  return group;
}