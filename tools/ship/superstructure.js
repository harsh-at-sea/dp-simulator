import * as THREE from 'three';
import { createAccommodation } from './accommodation.js';
import { createBridge } from './bridge.js';
import { addAccommodationDetails } from './accommodationDetails.js';

/**
 * Creates the 'superstructure' group with Reply 1 shape fixes and aft floodlight markers.
 */
export function createSuperstructure() {
  const group = new THREE.Group();
  group.name = 'superstructure';

  group.add(createAccommodation());
  group.add(createBridge());

  const floodlightPort = new THREE.Object3D();
  floodlightPort.name = 'floodlightPort';
  floodlightPort.position.set(-5.8, 13.0, -8.2);
  group.add(floodlightPort);

  const floodlightStbd = new THREE.Object3D();
  floodlightStbd.name = 'floodlightStbd';
  floodlightStbd.position.set(5.8, 13.0, -8.2);
  group.add(floodlightStbd);

  addAccommodationDetails(group); // Claude: wire Reply 2 details

  return group;
}