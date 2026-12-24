import * as THREE from 'three';
import { buildMonument, disposeMonument, twinkle } from '../render/monuments';
import { monumentWear } from '../sim/monuments';
import type { BuildingModel } from './modelKit';

export const monumentModel: BuildingModel = {
  whole: (s, hp) => (s.monument ? buildMonument(s.monument, s.ownerName, hp) : new THREE.Group()),
  // It cracks now and then, not at every hit.
  state: (s) => (s.monument ? monumentWear(s.monument, s.hp) : 0),
  // No glints on one that is still to be built, or a heap of rubble.
  lifeless: ['glints'],
  animate: (group, shack, time) => twinkle(group, time + shack.id * 1.7),
  dispose: disposeMonument,
};
