import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mergeStatic } from '../src/render/merge';
import { buildShack } from '../src/render/shacks';
import { SHACK_HP, ShackKind } from '../src/sim/shacks';

const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((m) => m instanceof THREE.Mesh && out.push(m));
  return out;
};
const box = (color: number, x: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color }));
  m.position.x = x;
  return m;
};

describe('merging the fixed pieces of a model', () => {
  it('makes one mesh of pieces in different colours, in their places', () => {
    const root = new THREE.Group();
    const arm = new THREE.Group();
    arm.position.y = 5;
    arm.add(box(0xff0000, 3));
    root.position.set(100, 0, 0); // where the model stands does not matter
    root.add(box(0x00ff00, -3), arm);
    mergeStatic(root);
    const [m, ...rest] = meshes(root);
    expect(rest).toEqual([]);
    m.geometry.computeBoundingBox();
    expect(m.geometry.boundingBox).toEqual(new THREE.Box3(new THREE.Vector3(-3.5, -0.5, -0.5), new THREE.Vector3(3.5, 5.5, 0.5)));
    const c = m.geometry.attributes.color;
    expect([c.getX(0), c.getY(0)]).toEqual([0, 1]);
    expect([c.getX(24), c.getY(24)]).toEqual([1, 0]);
  });

  it('leaves alone what is kept, see-through, or casts a shadow of its own kind', () => {
    const root = new THREE.Group();
    const kept = box(1, 0);
    const glass = box(2, 0);
    (glass.material as THREE.MeshLambertMaterial).transparent = true;
    const caster = box(3, 0);
    caster.castShadow = true;
    root.add(kept, glass, caster, box(4, 1), box(5, 2));
    mergeStatic(root, [kept]);
    expect(meshes(root)).toHaveLength(4);
    for (const m of [kept, glass, caster]) expect(m.parent).toBe(root);
  });

  it('keeps shacks to a few meshes, with the parts the game looks for', () => {
    for (const kind of ['melee', 'ranged', 'boots', 'vehicles', 'fun', 'rod', 'waypoint', 'teleporter'] as Exclude<ShackKind, 'monument'>[]) {
      for (let hp = 1; hp <= SHACK_HP; hp++) {
        const shack = buildShack(kind, hp);
        expect(meshes(shack).length, `${kind} ${hp}`).toBeLessThanOrEqual(8);
        expect(!!shack.getObjectByName('sign'), `${kind} ${hp}`).toBe(hp > 1);
        expect(!!shack.getObjectByName('charge')).toBe(kind === 'rod');
        if (kind === 'fun') expect(!!shack.getObjectByName('display')).toBe(hp > 1);
      }
    }
  });
});
