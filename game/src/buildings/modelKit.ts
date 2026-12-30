import * as THREE from 'three';
import type { Vec2 } from '../sim/math';
import type { MonumentLook } from '../render/monuments';
import type { Shack } from '../sim/shacks';
import type { Sim } from '../sim/sim';
import type { World } from '../sim/world';
import { Weapon } from '../sim/weapons';
import { weaponDisplay } from '../render/weapons';

/** Materials, and what a model is put together with. */

/** What shows on a building. */
export type BuildingLook = Pick<Shack, 'kind' | 'hp' | 'ownerName'> & { monument?: MonumentLook; id?: number };

/** How a building looks: see models.ts. */
export interface BuildingModel {
  /** Puts a shack together, its front (with the counter) to +z. Returns the sign that turns above the roof until the roof is gone. */
  build?(s: Site): THREE.Object3D;
  /** Or, for one that is not built up like a shack: all of it, with this many hits left. */
  whole?(s: BuildingLook, hp: number): THREE.Group;
  /** Which state its model shows, if that is not another one after every hit. */
  state?(s: Shack): number;
  /** Names of parts that one that is still to be built, or a heap of rubble, does not have. */
  lifeless?: string[];
  /** Lets go of what it keeps apart from its meshes. */
  dispose?(group: THREE.Object3D): void;
  /** Its footing, which reaches 1.4 m from the ground down, so on a slope it does not float (left out: a shack's). */
  base?(): THREE.BufferGeometry;
  /** How high the sign turns (left out: above a shack's roof). */
  signY?: number;
  /** How far it leans after a hit, against a shack. */
  lean?: number;
  /** Names of parts of `build` that move or change on their own. */
  loose?: string[];
  /** Something on top of the rest, around its middle. */
  extra?(): THREE.Object3D;
  /** More to show while it is being placed. */
  preview?(arrow: THREE.Object3D): THREE.Object3D[];
  /** Moves what moves, every frame. */
  animate?(group: THREE.Group, shack: Shack, time: number, sim: Sim): void;
  /** What lies on the ground under it, however that runs. */
  ground?(w: World, at: Vec2): THREE.Mesh;
}

const mats = new Map<number, THREE.Material>();
export const lambert = (color: number) => {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshLambertMaterial({ color })));
  return m;
};
export const WOOD = 0x8a5a2e;
export const DARK = 0x4a3020;
export const PLANK = 0xb07a40;
export const STONE = 0x8b8b90;
export const HOLE = 0x17100b;

/** What a builder needs: where to put things, and how damaged the shack is (0: as new, 1: hit once, 2: about to fall). */
export class Site {
  /** The building itself, which leans when damaged; the base stays level. */
  readonly house = new THREE.Group();
  constructor(
    readonly damage: number,
    readonly color: number,
  ) {}

  add<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.traverse((m) => (m.castShadow = true));
    this.house.add(o);
    return o;
  }

  box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    return this.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color)), x, y, z, rx, ry, rz);
  }

  cyl(top: number, bottom: number, h: number, sides: number, color: number, x: number, y: number, z: number) {
    return this.add(new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, sides), lambert(color)), x, y, z);
  }

  weapon(id: Weapon, x: number, y: number, z: number, ry: number, rz: number) {
    this.add(weaponDisplay(id), x, y, z, 0, ry, rz);
  }

  /**
   * A roof side of planks, `n` along z, sloping down from (x, y) by `slope`. The first hit tears out one
   * plank and loosens another; the second leaves only a few.
   */
  roofSide(side: number, w: number, x: number, y: number, depth: number, slope: number, n = 5) {
    const gone = [[], [3], [0, 2, 3]][this.damage];
    const pitch = depth / n;
    for (let i = 0; i < n; i++) {
      // The other side loses other planks.
      const k = side > 0 ? i : (i + 2) % n;
      if (gone.includes(k)) continue;
      const loose = this.damage > 0 && k === 1;
      this.box(w, 0.08, pitch * 0.97, i % 2 ? this.color : shade(this.color, 0.86), x * side, y - (loose ? 0.12 : 0), -depth / 2 + pitch * (i + 0.5), loose ? 0.12 : 0, loose ? 0.2 * side : 0, -slope * side - (loose ? 0.18 * side : 0));
    }
  }

  /** A beam under the roof, running down and outward in one direction, its middle r from the centre. */
  rafter(dir: number, r: number, y: number, length: number, slope: number) {
    const m = this.box(0.06, 0.06, length, DARK, Math.sin(dir) * r, y, Math.cos(dir) * r);
    m.rotation.set(slope, dir, 0, 'YXZ');
  }

  /** Holes knocked in a wall: dark, with splintered boards across. */
  hole(x: number, y: number, z: number, ry: number, size: number) {
    const g = new THREE.Group();
    const dark = new THREE.Mesh(new THREE.CircleGeometry(size, 7), lambert(HOLE));
    dark.position.z = 0.012;
    const board = new THREE.Mesh(new THREE.BoxGeometry(size * 2.3, 0.07, 0.03), lambert(PLANK));
    board.position.z = 0.03;
    board.rotation.z = 0.5;
    g.add(dark, board);
    this.add(g, x, y, z, 0, ry, 0);
  }

  /** Planks and splinters lying around the foot. */
  debris() {
    const n = [0, 4, 10][this.damage];
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + 0.7;
      const r = 1.15 + (i % 3) * 0.16;
      this.box(0.5 - (i % 3) * 0.1, 0.05, 0.14, i % 3 === 1 ? this.color : i % 2 ? PLANK : WOOD, Math.sin(a) * r, 0.06 + (i % 2) * 0.04, Math.cos(a) * r, 0.1, a * 1.7, 0.08);
    }
  }
}

export function shade(color: number, k: number) {
  return new THREE.Color(color).multiplyScalar(k).getHex();
}
