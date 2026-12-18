import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { createJacket } from './jacket.js';
import { createDecks } from './decks.js';
import { createStairsAndRailings } from './stairs.js';
import { createBoatLanding } from './boatLanding.js';
import { createLifeboat } from './lifeboat.js';
import { createDerricks } from './derricks.js';
import { createLivingQuarters } from './livingQuarters.js';
import { createHelideck } from './helideck.js';
import { createCrane } from './crane.js';
import { createFlare } from './flare.js';
import { createProcess } from './process.js';
import { createPipework } from './pipework.js';
import { createLowerDecks } from './lowerDecks.js';

// Re-export every completed part builder so each part can be previewed alone
export { createJacket } from './jacket.js';
export { createDecks } from './decks.js';
export { createStairsAndRailings } from './stairs.js';
export { createBoatLanding } from './boatLanding.js';
export { createLifeboat } from './lifeboat.js';
export { createDerricks } from './derricks.js';
export { createLivingQuarters } from './livingQuarters.js';
export { createHelideck } from './helideck.js';
export { createCrane } from './crane.js';
export { createFlare } from './flare.js';
export { createProcess } from './process.js';
export { createPipework } from './pipework.js';
export { createLowerDecks } from './lowerDecks.js';

/**
 * Assembles the complete offshore oil platform from all sub-part modules.
 * Coordinate convention: metres, Y-up, origin (0, 0, 0) at sea level (water y = 0).
 * North = -Z, South = +Z (clear for DP supply vessel), East = +X.
 *
 * Key world positions:
 *   - Living quarters: (-27, 35, -10), rotated +90 deg
 *   - Helideck:        (-35, 49, -10), pad x = -46..-24
 *   - Derricks:        ( 15, 35,  -4)
 *   - Lifeboat:        (-24, 10.6, -27.5)
 *   - Crane:           ( 25, 35,  20), boom facing South (+Z) over supply vessel
 *   - Flare boom:      ( 27, 35, -22), angled 30 deg up, pointing North-East (+X, -Z)
 *   - Process module:  (  0,  0,   0), placed on top (y=35), main (y=25), cellar (y=15) decks
 *   - Pipework:        (  0,  0,   0), routed across decks, columns, underside & jacket risers
 *   - Lower decks:     (  0,  0,   0), wellbay, manifold, dense racks, pig traps, skids & trays
 *
 * @returns {THREE.Group}
 */
export function createPlatformModel() {
  const root = new THREE.Group();
  root.name = 'OffshoreOilPlatform';

  const mats = createMaterials();

  // Step 1: Battered 4-leg steel jacket substructure
  root.add(createJacket(mats));

  // Step 2: 3-level topsides decks, zig-zag stairs/railings, and boat landing
  root.add(createDecks(mats));
  root.add(createStairsAndRailings(mats));
  root.add(createBoatLanding(mats));

  // Step 3: Lifeboat + overhead launching davit hanging under the lowest deck (NW edge)
  const lifeboat = createLifeboat(mats);
  lifeboat.position.set(-24.0, 10.6, -27.5); // GUESS
  lifeboat.rotation.y = 0;
  root.add(lifeboat);

  // Step 4: Two drilling derricks in the middle/east zone of the top deck (y = 35 m)
  const derricks = createDerricks(mats);
  derricks.position.set(15.0, 35.0, -4.0); // GUESS
  root.add(derricks);

  // Step 5: Living quarters on the WEST end + overhanging helideck on its roof
  const quarters = createLivingQuarters(mats);
  quarters.position.set(-27.0, 35.0, -10.0); // GUESS
  quarters.rotation.y = Math.PI / 2;
  root.add(quarters);

  const helideck = createHelideck(mats);
  helideck.position.set(-35.0, 35.0 + 14.0, -10.0); // GUESS
  root.add(helideck);

  // Step 6: Pedestal crane (SE corner pointing South) & Flare boom (NE corner pointing NE)
  const crane = createCrane(mats);
  crane.position.set(25.0, 35.0, 20.0); // GUESS
  crane.rotation.y = 0;
  root.add(crane);

  const flare = createFlare(mats);
  flare.position.set(27.0, 35.0, -22.0); // GUESS
  flare.rotation.y = Math.PI * 0.75;
  root.add(flare);

  // Step 7: Simplified process module (separators, scrubbers, pipe rack, bends, cable trays, skids)
  root.add(createProcess(mats));

  // Step 8: Topside pipeline network connecting process, decks, flare root & jacket risers
  root.add(createPipework(mats));

  // Step 9: Dense lower-deck equipment & pipework (wellbay, manifold, racks, pig traps, trays)
  root.add(createLowerDecks(mats));

  return root;
}