import * as THREE from 'three';
import { pavingMesh } from '../render/roads';
import { POST_HEIGHT, WAYPOINT_RADIUS } from './waypoint';
import {
  BuildingModel,
  lambert,
  PLANK,
  Site,
  WOOD,
} from './modelKit';

/** What a waypoint and a teleporter have in common: a post, and on being placed its paving and the ways a road can leave. */
export const roadNodeModel = {
  base: () => new THREE.CylinderGeometry(0.24, 0.3, 1.4, 7),
  signY: POST_HEIGHT,
  preview(arrow: THREE.Object3D) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(WAYPOINT_RADIUS - 0.2, WAYPOINT_RADIUS, 32));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.2;
    const ways = [1, 2, 3].map((i) => {
      const way = new THREE.Group();
      way.add(arrow.clone());
      way.rotation.y = (i * Math.PI) / 2;
      return way;
    });
    return [ring, ...ways];
  },
};

/** A waypoint's signpost: a wooden post with boards that point along its four ways. A cross in its colour turns on top. */
function waypoint(s: Site): THREE.Object3D {
  const d = s.damage;
  const h = POST_HEIGHT - [0.25, 0.3, 0.9][d];
  s.cyl(0.07, 0.09, h, 7, WOOD, 0, h / 2, 0);
  for (let i = 0; i < 4 - [0, 1, 3][d]; i++) {
    // The post stands between two of the ways: each board points along one.
    const y = h - 0.25 - i * 0.24;
    const board = new THREE.Shape([[-0.12, -0.09], [0.5, -0.09], [0.66, 0], [0.5, 0.09], [-0.12, 0.09]].map(([x, z]) => new THREE.Vector2(x, z)));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(board, { depth: 0.05, bevelEnabled: false }), lambert(i % 2 ? PLANK : s.color));
    m.position.z = 0.06;
    const arm = new THREE.Group();
    arm.add(m);
    s.add(arm, 0, y, 0, 0, (i * Math.PI) / 2, d === 1 && i === 2 ? -0.5 : 0);
  }
  const sign = new THREE.Group();
  for (const turn of [0, Math.PI / 2]) {
    const bar = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), lambert(s.color));
    bar.scale.set(1, 0.35, 0.35);
    bar.rotation.y = turn;
    sign.add(bar);
  }
  return sign;
}

export const waypointModel: BuildingModel = {
  ...roadNodeModel,
  build: waypoint,
  ground: (w, at) => pavingMesh(w, at, false),
};
