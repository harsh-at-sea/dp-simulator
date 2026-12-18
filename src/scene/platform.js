// =============================================================
// platform.js — puts the detailed offshore platform into the scene.
//
// The platform model itself is built in the folder src/scene/platform/,
// one file per part (jacket, decks, stairs, lifeboat, derricks,
// living quarters, helideck, crane, flare, process, pipework ...).
// platformModel.js in that folder assembles all the parts.
//
// The model uses the same axes as our world: metres, Y up,
// origin at the platform centre at sea level, North = -Z, East = +X.
// So here we only move it to its position from config.js.
// =============================================================

import { CONFIG } from '../config.js';
import { nedToWorld, headingToRotationY } from '../utils/coords.js';
import { createPlatformModel } from './platform/platformModel.js';

export function createPlatform(scene) {
  const c = CONFIG.platform;

  const platform = createPlatformModel();
  platform.name = 'Platform';

  // Place it North/East of the origin and turn it to its heading
  nedToWorld(c.north, c.east, 0, platform.position);
  platform.rotation.y = headingToRotationY(c.headingDeg);

  scene.add(platform);
  return platform;
}
