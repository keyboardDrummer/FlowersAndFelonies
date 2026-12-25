import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { StormViews } from '../src/render/storm';
import { Rng } from '../src/sim/math';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';

describe('the circle where lightning will strike', () => {
  const world = new World(7);
  const sim = new Sim(world, 3, { storms: ['big'] });
  const storm = sim.storms[0];
  const scene = new THREE.Scene();
  const views = new StormViews(scene);
  /** The two meshes of the circle, when a bolt is coming down at `pos`. */
  const markAt = (pos: { x: number; z: number }) => {
    storm.strike = { ...storm.strike, pos, at: sim.time + 1 };
    views.update([storm], sim.time, 0.03, (p) => p, (p) => world.groundAt(p), (p) => world.surfaceAt(p));
    const mark = views.movers()[1].object as THREE.Group;
    return mark.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  };

  it('is hidden by what stands in front of it', () => {
    for (const m of markAt({ x: 0, z: 0 })) expect(m.material.depthTest).toBe(true);
  });

  it('lies over the ground and the water, not in it', () => {
    const rng = new Rng(5);
    let points = 0;
    let buried = 0;
    for (let k = 0; k < 200; k++) {
      const at = { x: rng.range(-world.halfSize, world.halfSize), z: rng.range(-world.halfSize, world.halfSize) };
      const base = world.surfaceAt(at);
      for (const m of markAt(at)) {
        const pos = m.geometry.getAttribute('position');
        const idx = m.geometry.index!;
        for (let i = 0; i < idx.count; i += 3) {
          const c = new THREE.Vector3();
          for (let j = 0; j < 3; j++) c.add(new THREE.Vector3().fromBufferAttribute(pos, idx.getX(i + j)));
          c.divideScalar(3);
          points++;
          if (base + c.y < world.surfaceAt({ x: at.x + c.x, z: at.z + c.z })) buried++;
        }
      }
    }
    expect(buried / points).toBeLessThan(0.01);
  });
});
