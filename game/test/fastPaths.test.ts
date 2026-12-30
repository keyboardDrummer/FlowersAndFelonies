import { describe, expect, it } from 'vitest';
import { ById, settle } from '../src/sim/layout';
import {
  dist,
  hypot,
  mapSizeX,
  Rng,
  v,
  within,
} from '../src/sim/math';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';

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

  it('a game keeps to the edges of its own map, also when another world was made in between', () => {
    const world = new World(7);
    const small = new World(5, 130);
    expect(small.sizeX).not.toBe(world.sizeX);
    new Sim(world, 3);
    expect(mapSizeX()).toBe(world.sizeX);
  });

  it('finds things by id like looking through the whole list, whatever comes and goes', () => {
    const rng = new Rng(4);
    const byId = new ById<{ id: number }>();
    const list: { id: number }[] = [];
    let next = 1;
    for (let i = 0; i < 5000; i++) {
      if (rng.next() < 0.3) list.push({ id: next++ });
      else if (rng.next() < 0.3 && list.length) list.splice(rng.int(0, list.length), 1);
      else if (rng.next() < 0.02) list.reverse();
      const id = rng.int(-1, next + 1);
      expect(byId.in(list, id)).toBe(list.find((x) => x.id === id));
    }
  });

  it('settling an object leaves everything in it as it was', () => {
    const pos = v(1, 2);
    const make = () => ({ n: 0, part: 0.25, none: null, gone: undefined, text: 'a', yes: true, never: Infinity, pos, list: [1, 2] });
    const o = make();
    expect(settle(o)).toBe(o);
    expect(o).toStrictEqual(make());
    expect(o.pos).toBe(pos);
    expect(settle(Object.freeze({ n: 1 }))).toEqual({ n: 1 });
  });
});
