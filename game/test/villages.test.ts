import { describe, expect, it } from 'vitest';
import { AIDirector, enoughShacks } from '../src/sim/ai';
import { bootSpec } from '../src/sim/boots';
import {
  bestLevel,
  bestShop,
  SQUARE,
  squareOf,
} from '../src/sim/keepers';
import {
  add,
  dist,
  fromHeading,
  scale,
  v,
  Vec2,
  wrap,
} from '../src/sim/math';
import { populate, worldOptionsFor } from '../src/sim/roster';
import { VILLAGE_NAMES } from '../src/sim/villageNames';
import {
  isShop,
  Shack,
  SHACK_SHARE,
  ShackKind,
} from '../src/sim/shacks';
import { PRICE_MAX, priceMin, villages } from '../src/sim/shops';
import {
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const DT = 1 / 20;
const skills = { sight: 4, sixthSense: 4, running: 4 };

function setup() {
  const sim = new Sim(new World(5, undefined, zoneOf('start')), 6, { storms: 0 });
  sim.shacks.length = 0;
  const [a, b, c] = ['Ann', 'Ben', 'Cas'].map((name, i) => sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: v(i * 5, 0) }));
  return { sim, a, b, c };
}
const press = (sim: Sim, p: Player, input: Partial<PlayerInput>) => {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
};
const runner = bootSpec('runner')!.price;
const at = (p: Vec2, x: number, z = 0) => wrap(add(p, v(x, z)));

describe('prices', () => {
  it('are set by the owner, at their shop, and paid by who buys', () => {
    const { sim, a, b } = setup();
    const s = sim.placeShack('boots', v(40, 40), 0, a);
    b.pos = at(s.pos, 2);
    press(sim, b, { setPrice: 0.9 });
    expect(s.price).toBe(1);
    a.pos = v(0, 0);
    press(sim, a, { setPrice: 0.9 });
    expect(s.price).toBe(1);
    a.pos = at(s.pos, -2);
    press(sim, a, { setPrice: 1.2 });
    expect(s.price).toBe(1.2);

    const cost = Math.round(runner * 1.2);
    a.coins = 0;
    b.coins = cost - 1;
    press(sim, b, { boots: 'runner' });
    expect(b.boots).toBe('plain');
    b.coins = cost + 5;
    press(sim, b, { boots: 'runner' });
    expect(b.boots).toBe('runner');
    expect(b.coins).toBe(5);
    expect(s.sales).toBe(cost);
    // The owner keeps what is left when the goods are paid for: their usual share, and all they ask on top.
    expect(a.coins).toBe(Math.floor(runner * (SHACK_SHARE + 0.2)));
  });

  it('are never below what the goods cost, nor over the most', () => {
    const { sim, a } = setup();
    for (const kind of ['boots', 'melee', 'fun', 'ranged', 'vehicles'] as ShackKind[]) {
      sim.shacks.length = 0;
      const s = sim.placeShack(kind, v(40, 40), 0, a);
      a.pos = at(s.pos, 2);
      press(sim, a, { setPrice: 0 });
      expect(s.price).toBe(priceMin(kind));
      expect(s.price).toBeLessThan(1);
      press(sim, a, { setPrice: 99 });
      expect(s.price).toBe(PRICE_MAX);
    }
  });
});

describe('villages', () => {
  it('are shops of players close together, run by who has the most there', () => {
    const { sim, a, b } = setup();
    sim.placeShack('boots', v(40, 40), 0, a);
    expect(villages(sim.shacks)).toEqual([]);
    sim.placeShack('melee', v(50, 40), 0, b);
    sim.placeShack('fun', v(60, 40), 0, b);
    sim.placeShack('ranged', v(-60, 40), 0, a);
    sim.placeShack('rod', v(-55, 40), 0, a);
    const [one, ...more] = villages(sim.shacks);
    expect(more).toEqual([]);
    expect(one.shops.map((s) => s.kind)).toEqual(['boots', 'melee', 'fun']);
    expect(one.owner).toBe(b.id);
    expect(one.center).toEqual(v(50, 40));
  });

  it('have a name of their own, which stays as long as one of their shops stands', () => {
    const { sim, a, b } = setup();
    const lose = (x: Shack) => sim.shacks.splice(sim.shacks.indexOf(x), 1);
    const first = sim.placeShack('boots', v(40, 40), 0, a);
    expect(first.village).toBeUndefined();
    const second = sim.placeShack('melee', v(50, 40), 0, a);
    const [{ name }] = villages(sim.shacks);
    expect(VILLAGE_NAMES).toContain(name);
    // The first shop burns down, and someone else builds there.
    lose(first);
    sim.placeShack('fun', v(42, 40), 0, b);
    sim.placeShack('ranged', v(34, 40), 0, b);
    expect(villages(sim.shacks).map((x) => x.name)).toEqual([name]);
    lose(second);
    expect(villages(sim.shacks).map((x) => x.name)).toEqual([name]);
    // Every other village is called something else.
    for (let i = 0; i < 6; i++) for (const x of [0, 10]) sim.placeShack('boots', v(-100 + x, -100 + i * 32), 0, a);
    const names = villages(sim.shacks).map((x) => x.name);
    expect(names).toHaveLength(7);
    expect(new Set(names).size).toBe(7);
  });

  it('are found across the edge of the map', () => {
    const { sim, a } = setup();
    const edge = sim.world.halfSize;
    sim.placeShack('boots', v(edge - 4, 0), 0, a);
    sim.placeShack('melee', v(-edge + 5, 0), 0, a);
    expect(villages(sim.shacks)).toHaveLength(1);
  });
});

describe('bots and prices', () => {
  it('walk further for a cheaper shop, but not much further', () => {
    const { sim, a, b } = setup();
    const near = sim.placeShack('boots', v(20, 0), 0, a);
    const far = sim.placeShack('boots', v(-40, 0), 0, b);
    expect(bestShop(sim, v(0, 0), 'boots')!.shop).toBe(near);
    near.price = 1.15;
    expect(bestShop(sim, v(0, 0), 'boots')!.shop).toBe(far);
    far.pos = v(-75, 0);
    expect(bestShop(sim, v(0, 0), 'boots')!.shop).toBe(near);
    near.price = PRICE_MAX;
    far.price = PRICE_MAX;
    expect(bestShop(sim, v(0, 0), 'boots', 80)).toBeUndefined();
  });

  it('ask less with a rival close by, and more when the rival is their own', () => {
    const { sim, a, b } = setup();
    for (let i = 0; i < 30; i++) sim.addPlayer({ name: `p${i}`, color: 0, skills, pos: sim.world.findLand(sim.rng, v(0, 0), 0, 110) });
    const s = sim.placeShack('boots', v(20, 0), 0, a);
    const alone = bestLevel(sim, 'boots', s.pos, a.id, s).level;
    const rival = sim.placeShack('boots', v(-10, 0), 0, b);
    const contested = bestLevel(sim, 'boots', s.pos, a.id, s).level;
    rival.owner = a.id;
    const both = bestLevel(sim, 'boots', s.pos, a.id, s).level;
    expect(contested).toBeLessThan(alone);
    expect(both).toBeGreaterThan(contested);
  });
});

describe('roads', () => {
  it('are taken when that is quicker', () => {
    const { sim, a } = setup();
    // Somewhere without a river in the way.
    let road;
    for (let x = -100; x < 100 && !road; x += 9) {
      sim.shacks.length = 0;
      const one = sim.placeShack('waypoint', v(x, 20), 0, a);
      const plan = sim.roadOptions(at(one.pos, 0, 45), 0)[0];
      if (plan.problem) continue;
      sim.placeShack('waypoint', at(one.pos, 0, 45), 0, a, [one.id]);
      road = sim.roads.roads[0];
    }
    expect(road).toBeDefined();
    const [from, to] = [road!.from.pos, road!.to.pos];
    const way = sim.roads.route(from, to)!;
    expect(way.length).toBeLessThan(dist(from, to) - 3);
    expect(dist(way.points[0], from)).toBeLessThan(1);
    expect(dist(way.points.at(-1)!, to)).toBeLessThan(1);
    expect(sim.roads.route(from, at(from, 60, 0))).toBeNull();
  });
});

describe('a start zone of bots', () => {
  it('grows a village around a square, with the shops looking out on it', () => {
    const sim = new Sim(new World(4, undefined, zoneOf('start')), 5, worldOptionsFor(40));
    const ai = new AIDirector(sim, 6);
    populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 39 });
    for (const p of sim.players) p.coins = 500;
    let found = villages(sim.shacks);
    for (let t = 0; t < 240 && !found.length; t += DT) {
      ai.update(DT);
      sim.step(DT);
      found = villages(sim.shacks);
    }
    expect(found.length).toBeGreaterThan(0);
    const [first, second] = found[0].shops;
    expect(dist(squareOf(first), squareOf(second))).toBeLessThan(3);
    // Never two of a kind close together.
    const shops = sim.shacks.filter((s) => isShop(s.kind) && s.owner >= 0);
    for (const s of shops) for (const x of shops) if (s !== x && s.kind === x.kind) expect(dist(s.pos, x.pos)).toBeGreaterThan(70);
  });

  it('has room for three villages: three smithies and bowyers, where other zones have two', () => {
    const enough = (zone: string) => (['boots', 'melee', 'ranged', 'fun'] as ShackKind[]).map((kind) => enoughShacks(kind, 40, zoneOf(zone)));
    expect(enough('start')).toEqual([3, 3, 3, 1]);
    for (const zone of ['average', 'warzone']) expect(enough(zone)).toEqual([3, 2, 2, 1]);
  });

  it('sooner makes a village of a shop that stands alone than a bigger one of two', () => {
    const sim = new Sim(new World(4, undefined, zoneOf('start')), 5, { ...worldOptionsFor(40), storms: 0 });
    const ai = new AIDirector(sim, 6);
    const owner = populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 39 });
    sim.shacks.length = 0;
    // Two squares with room all around, equally far from everyone.
    const roomy = (c: Vec2) => Array.from({ length: 12 }, (_, i) => add(c, scale(fromHeading((i * Math.PI) / 6), SQUARE))).every((p) => !sim.inArena(p) && !sim.spotProblem(p, 'melee'));
    const places = Array.from({ length: 4000 }, (_, i) => v(50 + (i % 20) * 2, Math.floor(i / 20) - 100));
    const c = places.find((c) => roomy(c) && roomy(v(-c.x, c.z)))!;
    expect(c).toBeDefined();
    const [small, big] = [v(-c.x, c.z), c];
    sim.players.forEach((p, i) => (p.pos = v(0, i * 6 - 120)));
    for (const q of [small, big]) sim.placeShack('boots', at(q, 0, -SQUARE), 0, owner);
    sim.placeShack('fun', at(big, 0, SQUARE), Math.PI, owner);
    let toSmall = 0;
    let toBig = 0;
    for (const { keeper, player } of ai.brains) {
      player.coins = 5000;
      sim.time += 10;
      keeper.look(['ranged'], 1);
      if (!keeper.errand) continue;
      if (dist(keeper.errand.at, small) < 12) toSmall++;
      if (dist(keeper.errand.at, big) < 12) toBig++;
    }
    expect(toSmall).toBeGreaterThan(2 * toBig);
    expect(toSmall).toBeGreaterThan(10);
  });

  it('give up on a shop when a human was first', () => {
    const sim = new Sim(new World(7, undefined, zoneOf('start')), 5, worldOptionsFor(40));
    const ai = new AIDirector(sim, 9);
    populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 39 });
    sim.storms.length = 0;
    // On its way to build the market, the only one there should be.
    const off = () => ai.brains.find((b) => b.building === 'fun');
    for (let t = 0; t < 200 && !off(); t += DT) {
      for (const p of sim.players.slice(1)) p.coins = 5000;
      ai.update(DT);
      sim.step(DT);
    }
    expect(off()).toBeDefined();
    sim.placeShack('fun', sim.findTotemSpot(), 0, sim.players[0]);
    for (let t = 0; t < 60; t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
    expect(off()).toBeUndefined();
    expect(sim.shacks.filter((s) => s.kind === 'fun' && s.owner >= 0)).toHaveLength(1);
  }, 60_000);
});
