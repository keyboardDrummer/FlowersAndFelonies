import {
  afterEach,
  describe,
  expect,
  it,
} from 'vitest';
import { AIDirector } from '../src/sim/ai';
import {
  dist,
  Rng,
  v,
  Vec2,
  within,
} from '../src/sim/math';
import { MONUMENT_MAX, monumentRadius } from '../src/sim/monuments';
import { Places, REGION } from '../src/sim/nearby';
import type { NavGrid } from '../src/sim/nav';
import { populate } from '../src/sim/roster';
import { emptyInput, PlayerInput } from '../src/sim/rules';
import { MAX_BODY } from '../src/sim/shacks';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { MIXED, zoneOf } from '../src/sim/zones';

// Finding what is close by without going through everything on the map (see sim/nearby.ts).
describe('what is near', () => {
  afterEach(() => {
    Places.check = false;
  });

  it('is the same as going through the whole list, in its order, while things move, come and go', () => {
    const { sizeX, sizeZ } = new World(3, undefined, MIXED);
    const rng = new Rng(4);
    const spot = () => v(rng.range(-sizeX / 2, sizeX / 2), rng.range(-sizeZ / 2, sizeZ / 2));
    const things: { pos: Vec2; r: number }[] = Array.from({ length: 200 }, () => ({ pos: spot(), r: rng.range(0, 30) }));
    const places = new Places(() => things, (x) => x.pos, sizeX, sizeZ, (x) => x.r);
    let found = 0;
    for (let round = 0; round < 60; round++) {
      places.open(2);
      for (let i = 0; i < 40; i++) {
        // (Often right at the edge of the map, where it goes on at the other side.)
        const p = i % 3 ? spot() : v(sizeX / 2 - rng.range(-2, 2), rng.range(-sizeZ / 2, sizeZ / 2));
        const r = rng.pick([0.5, 3, 16, 40, 100, REGION, Infinity]);
        const near = places.within(p, r);
        expect(near).toEqual(things.filter((x) => within(x.pos, p, r)));
        expect(places.around(p, 4)).toEqual(things.filter((x) => within(x.pos, p, x.r + 4)));
        found += near.length;
        // Everything moves a little (not told), one thing a lot (told); one more or one less.
        if (i === 10) for (const x of things) x.pos = v(x.pos.x + rng.range(-1.4, 1.4), x.pos.z + rng.range(-1.4, 1.4));
        if (i === 20) {
          rng.pick(things).pos = spot();
          places.moved();
        }
        if (i === 30) rng.next() < 0.5 ? things.push({ pos: spot(), r: 1 }) : things.splice(rng.int(0, things.length - 1), 1);
      }
      places.close();
      things[0].pos = spot();
      expect(places.within(things[0].pos, 1)).toContain(things[0]);
    }
    expect(found).toBeGreaterThan(1000);
  });

  it('covers a whole zone, and every building', () => {
    const { sizeX, sizeZ } = new World(3, undefined, zoneOf('start'));
    expect(REGION).toBeGreaterThan(Math.hypot(sizeX, sizeZ) / 2);
    expect(MAX_BODY).toBeGreaterThanOrEqual(monumentRadius(MONUMENT_MAX));
  });

  // Whatever jumps from one place to another in a game must tell it: every answer is compared with going through everything.
  it.each(['start', 'average', 'warzone', 'mixed'])('is right all through a game (%s)', (id) => {
    Places.check = true;
    const zone = zoneOf(id);
    const sim = new Sim(new World(8, undefined, zone), 9);
    const ai = new AIDirector(sim, 10);
    populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: id === 'mixed' ? 159 : 39 });
    for (let i = 0; i < (id === 'mixed' ? 20 : 80) * 30; i++) {
      ai.update(1 / 30);
      sim.step(1 / 30);
    }
    expect(sim.time).toBeGreaterThan(19);
  }, 120000);

  it('a bot finds its way to the other end of a big world, planning no further than a zone', () => {
    const world = new World(8, undefined, MIXED);
    const sim = new Sim(world, 9);
    const ai = new AIDirector(sim, 10);
    const p = sim.addPlayer({ name: 'Walker', color: 0, isHuman: false, skills: { sight: 4, sixthSense: 4, running: 4 } });
    const brain = ai.add(p, { aggression: 0.5, teamwork: 0.5, creativity: 0 }) as unknown as { moveTo(input: PlayerInput, goal: Vec2, sprint: boolean): void; checkStuck(): void; nav: NavGrid };
    const rng = new Rng(11);
    p.pos = world.findLand(rng, v(-500, 0), 0, 20);
    const goal = world.findLand(rng, v(100, 60), 0, 20);
    sim.storms.length = 0; // (Lightning could kill it.)
    let furthest = 0;
    let failed = 0;
    const find = brain.nav.findPath.bind(brain.nav);
    brain.nav.findPath = (a, b, ...rest) => {
      furthest = Math.max(furthest, dist(a, b));
      const path = find(a, b, ...rest);
      if (!path) failed++;
      return path;
    };
    for (let i = 0; dist(p.pos, goal) > 3 && sim.time < 400; i++) {
      if (i % 6 === 0) brain.checkStuck();
      const input = emptyInput();
      brain.moveTo(input, goal, false);
      p.input = input;
      sim.step(1 / 30);
    }
    expect(dist(p.pos, goal)).toBeLessThanOrEqual(3);
    expect(failed).toBe(0);
    expect(furthest).toBeLessThanOrEqual(REGION);
  }, 120000);
});
