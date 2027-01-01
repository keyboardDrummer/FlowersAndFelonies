import * as THREE from 'three';
import type { MonumentLook } from '../render/monuments';
import { extraRoom, shackHp } from '../sim/shacks';
import { mergeStatic } from '../render/merge';
import { bowyerModel } from './bowyer.model';
import { SHACK_HP } from './building';
import { challengeTotemModel } from './challengeTotem.model';
import { cobblerModel } from './cobbler.model';
import { revivalTotemModel } from './revivalTotem.model';
import { mapTableModel } from './mapTable.model';
import { hovelModel } from './hovel.model';
import { ShackKind, shackSpec } from './index';
import { marketModel } from './market.model';
import {
  BuildingLook,
  BuildingModel,
  lambert,
  Site,
  STONE,
} from './modelKit';
import { monumentModel } from './monument.model';
import { smithyModel } from './smithy.model';
import { stableModel } from './stable.model';
import { teleporterModel } from './teleporter.model';
import { townSquareModel } from './townSquare.model';
import { vehicleShopModel } from './vehicleShop.model';
import { watchtowerModel } from './watchtower.model';
import { waypointModel } from './waypoint.model';

/**
 * The buildings as small three.js models, each telling by its outline and roof colour what it is for. Every hit leaves
 * them in a visibly worse state.
 */
export const MODELS: Record<ShackKind, BuildingModel> = {
  boots: cobblerModel,
  challenge: challengeTotemModel,
  crystal: mapTableModel,
  reviver: revivalTotemModel,
  fun: marketModel,
  hovel: hovelModel,
  melee: smithyModel,
  monument: monumentModel,
  ranged: bowyerModel,
  stable: stableModel,
  teleporter: teleporterModel,
  town: townSquareModel,
  vehicles: vehicleShopModel,
  watchtower: watchtowerModel,
  waypoint: waypointModel,
};

/** Any building in the state it is in, its front to +z. */
export function buildBuilding(s: BuildingLook, hp = Math.ceil(s.hp)): THREE.Group {
  return MODELS[s.kind].whole?.(s, hp) ?? buildShack(s.kind, hp);
}

/** The same for one that nothing glints on: still to be built, or fallen. */
export function buildLifeless(s: BuildingLook, hp = Math.ceil(s.hp)): THREE.Group {
  const group = buildBuilding(s, hp);
  for (const name of MODELS[s.kind].lifeless ?? []) group.getObjectByName(name)?.removeFromParent();
  return group;
}

/** A shack with this many hits left, its front to +z. The part named 'sign' turns above the roof; it is gone once the roof is. */
export function buildShack(kind: ShackKind, hp: number = SHACK_HP): THREE.Group {
  const damage = Math.max(0, Math.min(2, SHACK_HP - hp));
  const s = new Site(damage, shackSpec(kind).color);
  const model = MODELS[kind];
  const root = new THREE.Group();
  // Footings that reach into the ground, so a shack on a slope does not float.
  const base = new THREE.Mesh(
    model.base?.() ?? new THREE.BoxGeometry(2.05, 1.4, 1.9),
    lambert(STONE),
  );
  base.position.y = -0.63;
  base.receiveShadow = true;
  root.add(base);
  const sign = model.build!(s);
  s.debris();
  s.house.position.y = 0.06;
  // It leans more with every hit.
  const lean = MODELS[kind].lean ?? 1;
  s.house.rotation.set([0, -0.02, -0.06][damage] * lean, 0, [0, 0.07, 0.17][damage] * lean);
  root.add(s.house);
  // What moves or changes on its own stays a part of its own.
  mergeStatic(root, (model.loose ?? []).flatMap((name) => root.getObjectByName(name) ?? []));
  if (damage < 2) {
    if (damage === 1) sign.rotation.z = 0.35;
    const turner = new THREE.Group();
    turner.name = 'sign';
    turner.position.y = model.signY ?? 3.05;
    turner.add(sign);
    mergeStatic(turner);
    root.add(turner);
  }
  const { post } = shackSpec(kind);
  if (post) {
    // All of it stands beside the middle (see shackBody).
    for (const part of root.children) {
      part.position.x += Math.sin(post.angle) * post.dist;
      part.position.z += Math.cos(post.angle) * post.dist;
    }
  }
  if (model.extra) root.add(model.extra());
  return root;
}

export const PREVIEW = {
  ok: new THREE.MeshBasicMaterial({ color: 0x58e07a, transparent: true, opacity: 0.4, depthWrite: false }),
  no: new THREE.MeshBasicMaterial({ color: 0xff4a3d, transparent: true, opacity: 0.4, depthWrite: false }),
};

/** A see-through shack, to show where one would be built: green when it can be, red when it cannot. */
export function shackPreview(kind: ShackKind, monument?: MonumentLook): { group: THREE.Group; paint(ok: boolean): void } {
  const what = { kind, monument, ownerName: '' };
  const group = buildLifeless({ ...what, hp: shackHp(what) });
  // An arrow on the ground in front tells which side is the front.
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 3));
  arrow.rotation.x = Math.PI / 2;
  arrow.position.set(0, 0.2, 1.8 + extraRoom(what));
  group.add(arrow);
  for (const o of MODELS[kind].preview?.(arrow) ?? []) group.add(o);
  let shown: boolean | null = null;
  return {
    group,
    paint(ok) {
      if (ok === shown) return;
      shown = ok;
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.material = ok ? PREVIEW.ok : PREVIEW.no;
        o.castShadow = o.receiveShadow = false;
      });
    },
  };
}
