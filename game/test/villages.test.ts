import { describe, expect, it } from 'vitest';
import { AIDirector, type BotBrain, enoughShacks } from '../src/sim/ai';
import { HovelLead } from '../src/sim/hovels';
import { StableLead } from '../src/sim/stables';
import { bootSpec } from '../src/sim/boots';
import {
  bestLevel,
  bestShop,
  Keeper,
  SQUARE,
  squareOf,
} from '../src/sim/keepers';
import {
  add,
  dist,
  onMap,
  Rng,
  sub,
  v,
  Vec2,
} from '../src/sim/math';
import { populate, worldOptionsFor } from '../src/sim/roster';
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
  const sim = new Sim(new World(5, undefined, zoneOf('start')), 6, { storms: [] });
  sim.shacks.length = 0;
  const [a, b, c] = ['Ann', 'Ben', 'Cas'].map((name, i) => sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: v(i * 5, 0) }));
  return { sim, a, b, c };
}
const press = (sim: Sim, p: Player, input: Partial<PlayerInput>) => {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
};
const runner = bootSpec('runner')!.price;
const at = (p: Vec2, x: number, z = 0) => onMap(add(p, v(x, z)));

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
    sim.placeShack('waypoint', v(-55, 40), 0, a);
    const [one, ...more] = villages(sim.shacks);
    expect(more).toEqual([]);
    expect(one.shops.map((s) => s.kind)).toEqual(['boots', 'melee', 'fun']);
    expect(one.owner).toBe(b.id);
    expect(one.center).toEqual(v(50, 40));
  });

  it('have the name of their town square, and none without one', () => {
    const { sim, a, b } = setup();
    const boots = sim.placeShack('boots', v(40, 40), 0, a);
    sim.placeShack('melee', v(50, 40), 0, b);
    expect(villages(sim.shacks).map((x) => x.name)).toEqual([undefined]);
    expect(boots.village).toBeUndefined();
    sim.placeShack('town', v(45, 46), 0, a, [], undefined, 'Annville');
    expect(villages(sim.shacks).map((x) => x.name)).toEqual(['Annville']);
    // Shops built later are in it too, but none out of its reach.
    expect(sim.placeShack('fun', v(45, 54), 0, b).village).toBe('Annville');
    expect(sim.placeShack('ranged', v(45, 68), 0, b).village).toBeUndefined();
    expect(villages(sim.shacks)[0]).toMatchObject({ center: v(45, 46), shops: [{ kind: 'boots' }, { kind: 'melee' }, { kind: 'fun' }] });
  });

  it('are not found across the edges of the map: it ends there', () => {
    const { sim, a } = setup();
    const edge = sim.world.halfSize;
    sim.placeShack('boots', v(edge - 4, 0), 0, a);
    sim.placeShack('melee', v(-edge + 5, 0), 0, a);
    expect(villages(sim.shacks)).toEqual([]);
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

describe('towns', () => {
  it('look the same whatever games are played there at the moment', () => {
    const { sim, a } = setup();
    sim.totems.length = sim.golfCourses.length = sim.fields.length = sim.ranges.length = sim.crowns.length = 0;
    const keeper = new Keeper({ sim, player: a } as BotBrain, new Rng(1));
    const slots = (c: Vec2) => (keeper as unknown as { slots(square: Vec2): Vec2[] }).slots(c);
    let square = v(0, 0);
    while (slots(square).length < 8) square = sim.world.findLand(sim.rng, v(0, 0), 20, 100);
    const free = slots(square);
    const other = new Sim(sim.world, 7, { storms: [] });
    for (const list of ['fields', 'ranges', 'crowns'] as const) {
      const game = other[list][0];
      if ('arena' in game) game.arena.center = { ...free[0] };
      else game.known.pos = { ...free[0] };
      (sim[list] as unknown[]).push(game);
      expect(slots(square)).toEqual(free);
    }
  });

  /** Two towns of two shops each, this far apart, and the keepers of the shops, who only look after those. */
  function towns(apart: number) {
    const world = new World(4, undefined, zoneOf('start'));
    const sim = new Sim(world, 5, { ...worldOptionsFor(40), storms: [] });
    const clear = (c: Vec2) => !sim.spotProblem(c, 'town') && [-1, 1].every((k) => !sim.spotProblem(at(c, k * SQUARE, 0), 'melee'));
    let square: Vec2 | undefined;
    for (let x = -120; x < 120 && !square; x += 5) for (let z = -120; z < 120 && !square; z += 5) if (clear(v(x, z)) && clear(at(v(x, z), apart, 0))) square = v(x, z);
    const owners = ['Ann', 'Bea'].map((name) => sim.addPlayer({ name, color: 0, skills }));
    const squares = [square!, at(square!, apart, 0)];
    const hubs = squares.map((c, i) => {
      const hub = sim.placeShack('town', c, 0, owners[i]);
      sim.placeShack('boots', at(c, -SQUARE, 0), Math.PI / 2, owners[i]);
      sim.placeShack('melee', at(c, SQUARE, 0), -Math.PI / 2, owners[i]);
      return hub;
    });
    const keepers = owners.map((player, i) => new Keeper({ sim, player, hovelLead: () => new HovelLead({ sim } as AIDirector), stableLead: () => new StableLead({ sim } as AIDirector) } as BotBrain, new Rng(i + 1)));
    const play = (seconds: number) => {
      for (let t = 0; t < seconds; t += DT) {
        for (const k of keepers) {
          const me = owners[keepers.indexOf(k)];
          me.input = emptyInput();
          k.look([], 1e9);
          const to = k.wants(true, false) ? k.work(me.input) : null;
          if (to) me.pos = { ...to };
        }
        sim.step(DT);
      }
    };
    return { sim, hubs, owners, play };
  }

  it('get a web of roads, furthest towards the other town, until they are joined', () => {
    const { sim, hubs, owners, play } = towns(110);
    // Only Ann has coins to spare.
    [owners[0].coins, owners[1].coins] = [9000, 550];
    expect(sim.roads.joined(hubs[0].id).has(hubs[1].id)).toBe(false);
    play(400);
    const joined = sim.roads.joined(hubs[0].id);
    expect(joined.has(hubs[1].id)).toBe(true);
    // One web, that stops at some point: roads go around, so there are more of them than it takes to join all, and few end somewhere.
    const points = sim.shacks.filter((s) => joined.has(s.id));
    expect(points.length).toBeGreaterThan(8);
    expect(points.length).toBeLessThan(30);
    const roads = (s: Shack) => sim.roads.roads.filter((r) => r.from === s || r.to === s).length;
    expect(sim.roads.roads.length).toBeGreaterThan(points.length + 2);
    expect(points.filter((s) => roads(s) === 1).length).toBeLessThan(points.length / 3);
    expect(points.some((s) => roads(s) > 2)).toBe(true);
    // On all sides of the town, but further to the side of the other one.
    const reach = (x: number, z: number) => Math.max(...points.map((s) => sub(s.pos, hubs[0].pos)).map((d) => d.x * x + d.z * z));
    for (const [x, z] of [[-1, 0], [0, 1], [0, -1]]) {
      expect(reach(x, z)).toBeGreaterThan(20);
      expect(reach(1, 0)).toBeGreaterThan(reach(x, z) + 20);
    }
  });

  it('are not joined by keepers who need their coins', () => {
    const { sim, hubs, owners, play } = towns(110);
    for (const p of owners) p.coins = 300;
    play(60);
    expect(sim.roads.joined(hubs[0].id).size).toBe(1);
  });
});

describe('a start zone of bots', () => {
  it('grows a village around a square, with the shops looking out on it', () => {
    // (In about one world in six the first two shops that happen to stand close have squares of their own.)
    const sim = new Sim(new World(1, undefined, zoneOf('start')), 2, worldOptionsFor(40));
    const ai = new AIDirector(sim, 3);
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

  it('and other zones have shops enough for several villages', () => {
    const enough = (zone: string) => (['boots', 'melee', 'ranged', 'fun'] as ShackKind[]).map((kind) => enoughShacks(kind, 40, zoneOf(zone)));
    expect(enough('start')).toEqual([3, 3, 3, 2]);
    expect(enough('average')).toEqual([4, 4, 3, 2]);
    expect(enough('warzone')).toEqual([4, 4, 4, 2]);
    expect(enough('plain')).toEqual([3, 2, 2, 1]);
  });

  it('give up on a shop when a human was first', () => {
    const sim = new Sim(new World(7, undefined, zoneOf('start')), 5, worldOptionsFor(40));
    const ai = new AIDirector(sim, 9);
    populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 39 });
    sim.storms.length = 0;
    // On its way to build a market, of the two there should be.
    const off = () => ai.brains.find((b) => b.building === 'fun');
    for (let t = 0; t < 200 && !off(); t += DT) {
      for (const p of sim.players.slice(1)) p.coins = 5000;
      ai.update(DT);
      sim.step(DT);
    }
    expect(off()).toBeDefined();
    while (sim.shacks.filter((s) => s.kind === 'fun' && s.owner >= 0).length < 2) sim.placeShack('fun', sim.findTotemSpot(), 0, sim.players[0]);
    for (let t = 0; t < 60; t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
    expect(off()).toBeUndefined();
    expect(sim.shacks.filter((s) => s.kind === 'fun' && s.owner >= 0)).toHaveLength(2);
  }, 60_000);
});
