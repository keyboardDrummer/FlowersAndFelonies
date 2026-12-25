import { describe, expect, it } from 'vitest';
import {
  dist,
  hypot,
  Rng,
  v,
  within,
  wrapPeriodX,
} from '../src/sim/math';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

// The shortcuts in the simulation must give exactly what the plain way gives, or seeded games play out differently.
describe('shortcuts', () => {
  it('hypot gives the same numbers as Math.hypot, to the last digit', () => {
    const rng = new Rng(1);
    let off = 0;
    for (let i = 0; i < 200000; i++) {
      const size = 10 ** rng.range(-6, 3);
      const x = rng.range(-size, size);
      const z = rng.range(-320, 320) * (i % 3 ? 1 : 1e-5);
      if (hypot(x, z) !== Math.hypot(x, z)) off++;
    }
    expect(off).toBe(0);
    expect([hypot(0, 0), hypot(0, -2), hypot(3, 4)]).toEqual([0, 2, 5]);
  });

  it('what is near a spot is the same as checking everything on the map, across its edges too', () => {
    const world = new World(7);
    const rng = new Rng(2);
    const H = world.halfSize;
    for (let i = 0; i < 300; i++) {
      const p = i % 3 ? v(rng.range(-H, H), rng.range(-H, H)) : v(H - rng.range(0, 3), rng.range(-H, H));
      const r = rng.pick([0.15, 2, 5, 14, 24]);
      expect(world.treesNear(p, r)).toEqual(world.trees.filter((t) => dist(t.pos, p) <= r));
      expect(new Set(world.bushesNear(p, r))).toEqual(new Set(world.bushes.filter((b) => dist(b.pos, p) <= r)));
      const solid = [...world.trees.map((t) => ({ pos: t.pos, radius: t.trunkRadius })), ...world.boulders];
      expect(world.obstaclesNear(p, r).length).toBe(solid.filter((o) => dist(o.pos, p) <= r + o.radius).length);
      const q = v(rng.range(-H, H), rng.range(-H, H));
      expect(within(p, q, r * 8)).toBe(dist(p, q) <= r * 8);
    }
  });

  it('a game wraps around its own map, also when another world was made in between', () => {
    const world = new World(7);
    const small = new World(5, undefined, zoneOf('start'));
    expect(small.sizeX).not.toBe(world.sizeX);
    new Sim(world, 3);
    expect(wrapPeriodX()).toBe(world.sizeX);
  });
});
