import * as THREE from 'three';
import { pavingMesh } from '../render/roads';
import { POST_HEIGHT, WAYPOINT_RADIUS } from './waypoint';
import { roadNodeModel } from './waypoint.model';
import {
  BuildingModel,
  Site,
} from './modelKit';

/** A teleporter's stone: a dark obelisk with bright runes, which breaks off at the second hit. A crystal turns on top. */
function teleporter(s: Site): THREE.Object3D {
  const d = s.damage;
  const h = POST_HEIGHT - [0.45, 0.45, 1.2][d];
  s.cyl(0.13, 0.24, h, 4, 0x3a4256, 0, h / 2, 0);
  for (let i = 0; i < [5, 3, 1][d]; i++) s.box(0.34 - i * 0.03, 0.05, 0.34 - i * 0.03, s.color, 0, 0.35 + i * 0.36, 0, 0, Math.PI / 4);
  const sign = new THREE.Group();
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), new THREE.MeshLambertMaterial({ color: s.color, emissive: 0x1a7fa8 }));
  crystal.scale.y = 1.5;
  sign.add(crystal);
  return sign;
}

/** The light on a teleporter that is linked to another (the game shows and moves it). */
function portal(): THREE.Object3D {
  const light = (r: number, h: number, sides: number, opacity: number) => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, h, sides, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x3fd0ff, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    m.position.y = h / 2;
    return m;
  };
  const g = new THREE.Group();
  g.name = 'portal';
  g.add(light(WAYPOINT_RADIUS * 0.95, 1.1, 20, 0.16), light(WAYPOINT_RADIUS * 0.65, 2.3, 6, 0.2));
  g.visible = false;
  return g;
}

export const teleporterModel: BuildingModel = {
  ...roadNodeModel,
  build: teleporter,
  extra: portal,
  ground: (w, at) => pavingMesh(w, at, true),
  // One that goes somewhere has a column of light on it.
  animate(group, shack, time, sim) {
    const light = group.getObjectByName('portal');
    if (!light) return;
    light.visible = !!sim.gateOf(shack);
    light.scale.set(1, 1 + 0.08 * Math.sin(time * 2.1), 1);
    light.rotation.y = time * 0.7;
  },
};
