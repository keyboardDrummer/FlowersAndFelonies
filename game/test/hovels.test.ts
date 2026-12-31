/** Hovels: what they do for a town, how they come and go, and what bots do with them. */
import { describe, expect, it } from 'vitest';
import { MODELS } from '../src/buildings/models';
import { sanitizeInput } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import { bootSpec } from '../src/sim/boots';
import { HOVEL_SHOPS, HOVEL_WAIT } from '../src/sim/hovels';
import { streetDist } from '../src/sim/streets';
import { bestLevel } from '../src/sim/keepers';
import {
  add,
  dist,
  fromHeading,
  heading,
  onMap,
  Rng,
  scale,
  sub,
  v,
  Vec2,
} from '../src/sim/math';
import {
  BUILD_DIST,
  COINS_PER_HOVEL,
  HOVEL_COST,
  HOVEL_FAR,
  HOVEL_GAP,
  HOVEL_NEAR,
  HOVEL_UPKEEP,
  HOVEL_UPKEEP_EVERY,
  HOVELS_COUNT,
  HOVELS_HOME,
  HOVELS_PER_DUE,
  hovelSaves,
  isShop,
  SHACK_SHARE,
  shackRadius,
  SHOP_GRACE,
  SHOP_UPKEEP,
  SHOP_UPKEEP_EVERY,
  TOWN_BOOST,
  WEAPON_SHARE,
} from '../src/sim/shacks';
import {
  goodsCost,
  ownerCut,
  PRICE_MAX,
  priceMin,
} from '../src/sim/shops';
import {
  emptyInput,
  Player,
  PLAYER_RADIUS,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { WALL_RING } from '../src/sim/walls';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const DT = 1 / 30;
const skills = { sight: 4, sixthSense: 4, running: 4 };
const calm = new World(9, undefined, zoneOf('start'));
const war = new World(9, undefined, zoneOf('warzone'));

function quiet(world: World) {
  const sim = new Sim(world, 5, { storms: [], totems: { angel: 0, devil: 0 }, blooms: 0 } as never);
  for (const list of [sim.shacks, sim.fields, sim.ranges, sim.crowns, sim.golfCourses, sim.totems, sim.blooms, sim.flowers, sim.deer, sim.mushrooms, sim.curses] as unknown[][]) list.length = 0;
  return sim;
}
const round = (c: Vec2, turn: number, far: number) => onMap(add(c, scale(fromHeading(turn), far)));
/** Room for this many hovels around the shops here: two rings of them. */
function houses(sim: Sim, c: Vec2, n: number) {
  const spots: Vec2[] = [];
  for (const far of [12.5, 17.5])
    for (let k = 0; k < 90 && spots.length < n; k++) {
      const spot = round(c, (k / 90) * 2 * Math.PI, far);
      if (!sim.spotProblem(spot, 'hovel') && spots.every((s) => dist(s, spot) > HOVEL_GAP + 0.1)) spots.push(spot);
    }
  return spots;
}
/** Where a town has room for all hovels that count, and two more. */
function site(world: World): Vec2 {
  const sim = quiet(world);
  for (let k = 0; k < 3000; k++) {
    const c = sim.findTotemSpot();
    sim.shacks.length = 0;
    if (sim.spotProblem(c, 'town')) continue;
    sim.placeShack('town', c, 0);
    if (houses(sim, c, HOVELS_COUNT + 2).length === HOVELS_COUNT + 2) return c;
  }
  throw new Error('no room for a town');
}
const sites = new Map([calm, war].map((w) => [w, site(w)]));

/** Annville: Ann's square, with a cobbler of hers. */
function setup(world = calm) {
  const sim = quiet(world);
  const at = sites.get(world)!;
  const player = (name: string, pos: Vec2) => {
    const p = sim.addPlayer({ name, color: 0, skills, isHuman: true, pos });
    p.coins = 10000;
    return p;
  };
  const [ann, bea] = [player('Ann', round(at, 1, 4)), player('Bea', round(at, 2, 4))];
  const square = sim.placeShack('town', at, 0, ann, [], undefined, 'Annville');
  const shop = sim.placeShack('boots', round(at, 0, 7), 0, ann);
  return { sim, at, ann, bea, square, shop, player };
}
function press(sim: Sim, p: Player, input: Partial<PlayerInput>) {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
  p.input = emptyInput();
}
const { price } = bootSpec('runner')!;
/** What Ann earns when Bea buys boots, and what Bea pays. */
function sale({ sim, shop, bea }: ReturnType<typeof setup>) {
  const [earned, coins] = [shop.earned, bea.coins];
  bea.pos = round(shop.pos, 0, 2);
  bea.boots = 'plain';
  press(sim, bea, { boots: 'runner' });
  expect(bea.boots).toBe('runner');
  return [shop.earned - earned, coins - bea.coins];
}
const run = (sim: Sim, seconds: number, ai?: AIDirector, until: () => boolean = () => false) => {
  for (let t = 0; t < seconds && !until(); t += DT) {
    ai?.update(DT);
    sim.step(DT);
  }
};

describe('a hovel', () => {
  it('lets every shop of its town keep more of a sale, whoever built it, at the same price', () => {
    const s = setup();
    expect(sale(s)).toEqual([expect.closeTo(price * SHACK_SHARE * TOWN_BOOST), price]);
    // (Two more than count.)
    for (const [i, spot] of houses(s.sim, s.at, HOVELS_COUNT + 2).entries()) {
      s.sim.placeShack('hovel', spot, 0, s.bea);
      const n = Math.min(HOVELS_COUNT, i + 1);
      expect(s.sim.hovelsFor('Annville')).toBe(n);
      expect(sale(s)).toEqual([expect.closeTo(price * (SHACK_SHARE + hovelSaves(n)) * TOWN_BOOST), price]);
    }
    expect(s.sim.hovelsOf('Annville').length).toBe(HOVELS_COUNT + 2);
  });

  it('never makes an owner earn more than the customer pays', () => {
    for (const kind of ['boots', 'melee', 'ranged', 'fun'] as const) {
      expect(goodsCost(kind, HOVELS_COUNT)).toBeGreaterThan(0);
      for (const level of [priceMin(kind), 1, PRICE_MAX]) expect(ownerCut(kind, 100, level, HOVELS_COUNT) * TOWN_BOOST).toBeLessThan(100 * level);
    }
    expect(goodsCost('melee')).toBeCloseTo(1 - WEAPON_SHARE);
  });

  it('is built around the market square, within the usual walls, with room to walk around it', () => {
    const { sim, at, ann, shop } = setup();
    // (A piece of wall runs a little closer to the middle than its ends.)
    expect(HOVEL_FAR + shackRadius({ kind: 'hovel' }) + 1).toBeLessThan(WALL_RING);
    const [spot] = houses(sim, at, 1);
    const way = (d: number) => round(at, heading(sub(spot, at)), d);
    expect(sim.hovelSpotProblem(way(HOVEL_NEAR - 1))).toBe('the market square stays free');
    expect(sim.hovelSpotProblem(way(HOVEL_FAR + 1))).toBe(`it stands within ${HOVEL_FAR} m of a town square`);
    expect(sim.hovelSpotProblem(round(shop.pos, 0, HOVEL_GAP - 0.5))).toBe('leave room to walk between the buildings');
    ann.pos = add(spot, v(0, -BUILD_DIST));
    const build = sanitizeInput(emptyInput(), { ...emptyInput(), build: { kind: 'hovel', turn: 1 } }).build;
    press(sim, ann, { build, aim: 0, face: 0 });
    expect(sim.hovelsOf('Annville')).toMatchObject([{ kind: 'hovel', owner: ann.id, village: 'Annville', hp: 1 }]);
    expect(ann.coins).toBe(10000 - HOVEL_COST);
    expect(sim.hovelSpotProblem(way(12.5 + HOVEL_GAP - 0.5))).toBe('leave room to walk between the buildings');
    // Someone fits through between any two, with room to spare.
    expect(HOVEL_GAP - 2 * shackRadius({ kind: 'hovel' })).toBeGreaterThan(4 * PLAYER_RADIUS);
  });

  it('leaves four streets to the square free, so that a full town still gets several roads, and a ring of walls with gates in it', () => {
    for (const world of [calm, war]) {
      const { sim, at, ann } = setup(world);
      const town = sim.shacks.find((s) => s.kind === 'town')!;
      const side = (k: number) => town.turn + (k * Math.PI) / 2;
      /** The sides of the square on which a road from further out can arrive. */
      const open = () =>
        [0, 1, 2, 3].filter((k) =>
          [-0.4, -0.2, 0, 0.2, 0.4].some((a) =>
            [34, 40, 46].some((far) => {
              const road = sim.roadOptions(round(at, side(k) + a, far), 0).find((r) => r.to === town);
              return !!road && !road.problem;
            }),
          ),
        );
      expect(open().length).toBeGreaterThanOrEqual(3);
      for (const k of [0, 1, 2, 3]) expect(sim.hovelSpotProblem(round(at, side(k), 15))).toBe('the streets to the square stay free for roads');
      const spots = houses(sim, at, 60);
      expect(spots.length).toBeGreaterThanOrEqual(HOVELS_COUNT);
      for (const spot of spots) sim.placeShack('hovel', spot, 0, ann);
      // (Not always all four: around a tree a road may bend into the houses.)
      expect(open().length).toBeGreaterThanOrEqual(3);
      expect(sim.ringGaps(town).map((o) => sim.wallSpotProblem(o)).filter((x) => x?.includes('building'))).toEqual([]);
    }
  });

  it('leaves everyone a way in and out of a full town', () => {
    for (const world of [calm, war]) {
      const { sim, at, ann } = setup(world);
      const spots = houses(sim, at, 60);
      expect(spots.length).toBeGreaterThanOrEqual(HOVELS_COUNT);
      for (const spot of spots) sim.placeShack('hovel', spot, 0, ann);
      const ai = new AIDirector(sim, 3);
      const walkers = Array.from({ length: 6 }, (_, i) => {
        const p = sim.addPlayer({ name: `W${i}`, color: i, skills, pos: world.findLand(new Rng(i + 1), round(at, i * 1.05, 32), 0, 4) });
        const brain = ai.add(p, { ...BOT_TYPES.artist }) as unknown as { moveTo(input: PlayerInput, to: Vec2): void };
        return { p, brain, there: false };
      });
      for (let t = 0; t < 40; t += DT) {
        for (const w of walkers) {
          const input = emptyInput();
          w.there ||= dist(w.p.pos, at) < 4;
          if (!w.there) w.brain.moveTo(input, at);
          w.p.input = input;
        }
        sim.step(DT);
      }
      expect(walkers.filter((w) => w.there).length).toBe(walkers.length);
    }
  }, 60_000);

  it('does nothing without a town square, until there is a new one', () => {
    const s = setup();
    const { sim, at, bea, square } = s;
    const hovel = sim.placeShack('hovel', houses(sim, at, 1)[0], 0, bea);
    for (let i = 0; i < 3; i++) sim.hitShack(square, bea, 'sword');
    expect(sim.shacks).not.toContain(square);
    expect(hovel.village).toBeUndefined();
    expect(sale(s)[0]).toBeCloseTo(price * SHACK_SHARE);
    sim.placeShack('town', at, 0, bea, [], undefined, 'Beaton');
    expect([hovel.village, sim.hovelsFor('Beaton')]).toEqual(['Beaton', 1]);
  });

  it('comes down with one hit, for less than it cost, and not by lightning', () => {
    const { sim, at, ann, bea } = setup();
    const hovel = sim.placeShack('hovel', houses(sim, at, 1)[0], 0, ann);
    sim.lightning(hovel.pos);
    sim.hitShack(hovel, undefined);
    sim.hitShack(hovel, ann, 'sword');
    expect(sim.shacks).toContain(hovel);
    bea.quest = { kind: 'devil', until: Infinity, count: 0 };
    sim.hitShack(hovel, bea, 'sword');
    expect(sim.shacks).not.toContain(hovel);
    expect(bea.coins).toBe(10000 + COINS_PER_HOVEL);
    expect(COINS_PER_HOVEL).toBeLessThan(HOVEL_COST);
    expect(sim.hovelsFor('Annville')).toBe(0);
  });

  it('that makes goods for other towns takes a bit off the upkeep of every shop in its town', () => {
    const { sim, at, ann, bea, shop } = setup();
    houses(sim, at, HOVELS_COUNT).forEach((spot) => sim.placeShack('hovel', spot, 0, bea));
    // Without another town to trade with they have no such work.
    expect([sim.hovelsAtWork('Annville'), sim.duesFor(shop)]).toEqual([0, SHOP_UPKEEP]);
    let before = Infinity;
    for (const work of [HOVELS_HOME, 12, HOVELS_COUNT, 40]) {
      sim.hovelsWanted = () => work;
      expect(sim.hovelsAtWork('Annville')).toBe(Math.min(work, HOVELS_COUNT));
      expect(sim.duesFor(shop)).toBe(SHOP_UPKEEP - Math.floor(Math.min(work, HOVELS_COUNT) / HOVELS_PER_DUE));
      expect(sim.duesFor(shop)).toBeLessThanOrEqual(before);
      before = sim.duesFor(shop);
    }
    expect(before).toBeGreaterThan(0);
    const had = ann.coins;
    run(sim, SHOP_UPKEEP_EVERY + 1);
    expect(had - ann.coins).toBe(before);
    // A hovel's own upkeep stays what it is.
    expect(sim.duesFor(sim.hovelsOf('Annville')[0])).toBe(HOVEL_UPKEEP);
  });

  it('has a small upkeep, and falls apart when that is not paid', () => {
    const { sim, at, bea } = setup();
    const hovel = sim.placeShack('hovel', houses(sim, at, 1)[0], 0, bea);
    run(sim, HOVEL_UPKEEP_EVERY + 1);
    expect(bea.coins).toBe(10000 - HOVEL_UPKEEP);
    expect((HOVEL_UPKEEP * HOVELS_HOME) / HOVEL_UPKEEP_EVERY).toBeLessThan(SHOP_UPKEEP / SHOP_UPKEEP_EVERY);
    bea.coins = 0;
    run(sim, HOVEL_UPKEEP_EVERY + SHOP_GRACE + 2);
    expect(sim.shacks).not.toContain(hovel);
    expect(sim.events.some((e) => e.type === 'upkeepOut' && e.text.includes("Bea's hovel fell apart"))).toBe(true);
  });

  it('has a model of its own, of one state', () => {
    const { sim, at, ann } = setup();
    const hovel = sim.placeShack('hovel', at, 0, ann);
    expect(MODELS.hovel.whole!(hovel, 1).children.length).toBeGreaterThan(0);
  });
});

describe('bots and hovels', () => {
  /** A town with three shops and bots who live there. */
  function town(world: World, shops = HOVEL_SHOPS) {
    const s = setup(world);
    const { sim, at, ann } = s;
    sim.shacks.length = 0;
    ann.pos = round(at, 0, 100);
    ann.ghost = true;
    const ai = new AIDirector(sim, 3);
    const people = [0, 1, 2].map((i) => {
      const p = sim.addPlayer({ name: `Bot ${i}`, color: i, skills, pos: round(at, i * 2 + 1, 4) });
      p.coins = 5000;
      p.safeUntil = Infinity;
      // (No roads: those come first, and take the place of a hovel here and there.)
      const brain = ai.add(p, { ...BOT_TYPES.artist });
      brain.keeper.roads = false;
      Object.assign(brain, { wantsDuel: () => false });
      return p;
    });
    sim.placeShack('town', at, 0, people[0], [], undefined, 'Botville');
    for (let i = 0; i < shops; i++) sim.placeShack((['boots', 'melee', 'ranged'] as const)[i], round(at, i * 2, 7), 0, people[i]);
    return { ...s, ai, people };
  }

  it('build one of every kind of shop in a town with many hovels at work, also when there are enough elsewhere', () => {
    for (const work of [0, HOVELS_COUNT]) {
      const { sim, ai, at, people } = town(calm);
      sim.placeShack('fun', sim.findTotemSpot(), 0, people[0]);
      houses(sim, at, 9).forEach((spot) => sim.placeShack('hovel', spot, 0, people[0]));
      sim.hovelsWanted = () => work;
      const kinds = () => new Set(sim.shacks.filter((s) => s.village === 'Botville' && isShop(s.kind)).map((s) => s.kind));
      ai.hovels.on = false;
      run(sim, work ? 420 : 200, ai, () => kinds().size === 4);
      // (Without that work not the kind there is enough of. How many others it gets by then depends on the towns that start around it.)
      expect(kinds().has('fun')).toBe(!!work);
      if (work) expect(kinds().size).toBe(4);
    }
  });

  it('build as many as a town that does well has work for, but leave players the time to do it first', () => {
    const { sim, ai, at } = town(calm);
    ai.stables.on = false; // (Only by luck does the last one take longer then: how well they happen to fit.)
    run(sim, HOVEL_WAIT - 5, ai);
    expect(sim.hovelsFor('Botville')).toBe(0);
    run(sim, 420, ai, () => sim.hovelsFor('Botville') === HOVELS_HOME);
    expect(sim.hovelsFor('Botville')).toBe(HOVELS_HOME);
    for (const h of sim.hovelsOf('Botville')) expect(dist(h.pos, at)).toBeGreaterThan(11);
    // No more without other towns to trade with; with some, all that count.
    run(sim, 60, ai);
    expect(sim.hovelsFor('Botville')).toBe(HOVELS_HOME);
    sim.hovelsWanted = () => HOVELS_COUNT;
    run(sim, 420, ai, () => sim.hovelsFor('Botville') === HOVELS_COUNT);
    expect(sim.hovelsFor('Botville')).toBe(HOVELS_COUNT);
    sim.hovelsWanted = () => 0;
    sim.shacks.splice(0, sim.shacks.length, ...sim.shacks.filter((s) => s.kind !== 'hovel' || sim.hovelsOf('Botville').indexOf(s) < HOVELS_HOME));
    run(sim, HOVEL_WAIT + 5, ai);
    // One that is lost has to wait too.
    run(sim, 1, ai);
    const [gone] = sim.hovelsOf('Botville');
    sim.hitShack(gone, undefined, 'bow');
    run(sim, HOVEL_WAIT - 5, ai);
    expect(sim.hovelsOf('Botville').length).toBe(HOVELS_HOME - 1);
    run(sim, 120, ai, () => sim.hovelsFor('Botville') === HOVELS_HOME);
    expect(sim.hovelsOf('Botville').length).toBe(HOVELS_HOME);
  }, 120_000);

  it('turn a town square so that its shops do not stand in the streets, where roads arrive', () => {
    const { sim, at, ann } = setup();
    const ai = new AIDirector(sim, 3);
    const keeper = ai.add(sim.addPlayer({ name: 'Bo', color: 3, skills, pos: at }), { ...BOT_TYPES.artist }).keeper as unknown as { squareTurn(at: Vec2): number };
    for (const first of [0, 0.4, 0.8, 1.2]) {
      // (Two on a corner, and one across from them.)
      sim.shacks.length = 0;
      const shops = [first, first + 0.66, first + 0.33 + Math.PI].map((a) => sim.placeShack('melee', round(at, a, 7), a + Math.PI, ann));
      const turn = keeper.squareTurn(at);
      for (const s of shops) expect(streetDist(at, turn, s.pos)).toBeGreaterThan(2.5);
    }
  });

  it('build none for a town with few shops, or without coins to spare', () => {
    for (const poor of [true, false]) {
      const { sim, ai, people } = town(calm, poor ? HOVEL_SHOPS : HOVEL_SHOPS - 1);
      ai.hovels.update();
      sim.time += HOVEL_WAIT + 1;
      for (const s of sim.shacks) if (s.dueAt) s.dueAt = sim.time + 60;
      if (poor) for (const p of people) p.coins = 200;
      run(sim, 40, ai, () => sim.hovelsFor('Botville') > 0);
      expect(sim.hovelsFor('Botville')).toBe(0);
    }
  }, 60_000);

  it('count them when they set their prices', () => {
    const { sim, at, people } = town(calm);
    const earns = () => bestLevel(sim, 'boots', round(at, 0, 7), people[0].id, sim.shacks.find((s) => s.kind === 'boots')).earns;
    const customers = Array.from({ length: 8 }, (_, i) => sim.addPlayer({ name: `C${i}`, color: 0, skills, pos: round(at, i, 20) }));
    const before = earns();
    for (const spot of houses(sim, at, HOVELS_COUNT)) sim.placeShack('hovel', spot, 0, people[0]);
    expect(earns()).toBeGreaterThan(before * 1.1);
    expect(customers.length).toBe(8);
  });

  it('that raid a town take the hovels they come by first, and spare those of their own', () => {
    const { sim, ai, at, people } = town(war);
    ai.hovels.on = false;
    for (const p of people) p.ghost = true;
    const spots = houses(sim, at, HOVELS_COUNT);
    for (const spot of spots) sim.placeShack('hovel', spot, 0, people[0]);
    const raider = sim.addPlayer({ name: 'Dee', color: 3, skills, pos: round(at, heading(sub(spots.at(-1)!, at)), 42) });
    ai.add(raider, { ...BOT_TYPES['lone wolf'] });
    const wreck = () => (ai.brainFor(raider.id) as unknown as { shackToWreck(): { kind: string } | undefined }).shackToWreck();
    raider.carried = raider.item = 'sword';
    raider.quest = { kind: 'devil', until: sim.time + 120, count: 0, group: 'raid' };
    expect(wreck()?.kind).toBe('hovel');
    raider.village = 'Botville';
    expect(wreck()).toBeUndefined();
    raider.village = undefined;
    run(sim, 60, ai, () => sim.hovelsOf('Botville').length < HOVELS_COUNT);
    expect(sim.hovelsOf('Botville').length).toBe(HOVELS_COUNT - 1);
    expect(sim.shacks.filter((s) => s.kind !== 'hovel' && s.kind !== 'town').every((s) => s.hp === 3)).toBe(true);
  }, 60_000);

  it('defend the hovels of their town', () => {
    const { sim, ai, at, people } = town(war);
    ai.hovels.on = false;
    const [spot] = houses(sim, at, 1);
    sim.placeShack('hovel', spot, 0, people[0]);
    const way = heading(sub(spot, at));
    const [guard] = people;
    Object.assign(guard, { village: 'Botville', carried: 'sword', item: 'sword', pos: round(at, way, 10) });
    const brain = ai.brainFor(guard.id)! as unknown as { defends(): boolean; personality: { aggression: number } };
    brain.personality.aggression = 1;
    const devil = sim.addPlayer({ name: 'Dee', color: 3, skills, pos: round(at, way, 44) });
    devil.quest = { kind: 'devil', until: sim.time + 120, count: 0, group: 'raid' };
    sim.canSeePlayer = () => true;
    // Out of reach of the shops, but at the hovel.
    expect(sim.shacks.filter((s) => s.kind !== 'hovel').every((s) => dist(s.pos, devil.pos) > 35)).toBe(true);
    expect(brain.defends()).toBe(true);
  });
});

describe('the playtest with a raid', () => {
  it('brings a pack of devils to a town with hovels', () => {
    const sim = new Sim(new World(11), 5, { storms: [] });
    const test = startPlaytest('hovels', sim, { humanName: 'You', humanSkills: skills, humanTag: null });
    const { town: name } = sim.shacks.find((s) => s.kind === 'town')!;
    expect(sim.hovelsFor(name)).toBeGreaterThanOrEqual(12);
    let lost = 0;
    const hit = sim.hitShack.bind(sim);
    sim.hitShack = (s, ...rest) => {
      hit(s, ...rest);
      if (!sim.shacks.includes(s)) lost++;
    };
    const raided = () => lost > 0 || sim.events.some((e) => e.type === 'shackHit' || e.type === 'shackDown');
    // (The people of the town often beat off the first pack, and now and then the second.)
    for (let t = 0; t < 150 || (t < 300 && !raided()); t += DT) {
      test.step(DT);
      sim.step(DT);
    }
    expect(raided()).toBe(true);
    expect(sim.shacks.some((s) => s.kind === 'town')).toBe(true);
  }, 60_000);
});
