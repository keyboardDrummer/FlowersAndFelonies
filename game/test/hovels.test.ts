/** Hovels: what they do for a town, how they come and go, and what bots do with them. */
import { describe, expect, it } from 'vitest';
import { MODELS } from '../src/buildings/models';
import { sanitizeInput } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import { bootSpec } from '../src/sim/boots';
import { HOVEL_SHOPS, HOVEL_WAIT } from '../src/sim/hovels';
import { bestLevel } from '../src/sim/keepers';
import {
  add,
  dist,
  fromHeading,
  heading,
  scale,
  sub,
  v,
  Vec2,
  wrap,
} from '../src/sim/math';
import {
  BUILD_DIST,
  COINS_PER_HOVEL,
  HOVEL_COST,
  HOVEL_FAR,
  HOVEL_GAP,
  HOVEL_NEAR,
  HOVEL_SAVES,
  HOVEL_UPKEEP,
  HOVELS_COUNT,
  SHACK_SHARE,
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
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { WALL_FAR, WALL_RING } from '../src/sim/walls';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const DT = 1 / 30;
const skills = { sight: 4, sixthSense: 4, running: 4 };
const calm = new World(7, undefined, zoneOf('start'));
const war = new World(7, undefined, zoneOf('warzone'));

function quiet(world: World) {
  const sim = new Sim(world, 5, { storms: [], totems: { angel: 0, devil: 0 }, blooms: 0 } as never);
  for (const list of [sim.shacks, sim.fields, sim.ranges, sim.crowns, sim.golfCourses, sim.totems, sim.blooms, sim.flowers, sim.deer, sim.mushrooms, sim.curses] as unknown[][]) list.length = 0;
  return sim;
}
const round = (c: Vec2, turn: number, far: number) => wrap(add(c, scale(fromHeading(turn), far)));
/** Room for this many hovels around a square here, evenly spread. */
function outskirts(sim: Sim, c: Vec2, n: number) {
  const spots: Vec2[] = [];
  for (let k = 0; k < 48 && spots.length < n; k++) {
    const spot = round(c, (k / 48) * 2 * Math.PI, 29);
    if (!sim.spotProblem(spot, 'hovel') && spots.every((s) => dist(s, spot) > HOVEL_GAP + 1)) spots.push(spot);
  }
  return spots;
}
/** Where a town has room for seven hovels. */
function site(world: World): Vec2 {
  const sim = quiet(world);
  for (let k = 0; k < 3000; k++) {
    const c = sim.findTotemSpot();
    sim.shacks.length = 0;
    if (sim.spotProblem(c, 'town')) continue;
    sim.placeShack('town', c, 0);
    if (outskirts(sim, c, 7).length === 7) return c;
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
  const shop = sim.placeShack('boots', round(at, 0, 8), 0, ann);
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
    for (const [i, spot] of outskirts(s.sim, s.at, HOVELS_COUNT + 2).entries()) {
      s.sim.placeShack('hovel', spot, 0, s.bea);
      const n = Math.min(HOVELS_COUNT, i + 1);
      expect(s.sim.hovelsFor('Annville')).toBe(n);
      expect(sale(s)).toEqual([expect.closeTo(price * (SHACK_SHARE + n * HOVEL_SAVES) * TOWN_BOOST), price]);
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

  it('is built on the outskirts: outside the usual walls, but where a wider ring can go around it', () => {
    const { sim, at, ann } = setup();
    expect(HOVEL_NEAR).toBeGreaterThan(WALL_RING + 2);
    expect(HOVEL_FAR).toBeLessThan(WALL_FAR);
    const [spot, other] = outskirts(sim, at, 2);
    const way = (d: number) => add(at, scale(sub(spot, at), d / 29));
    expect(sim.hovelSpotProblem(way(HOVEL_NEAR - 1))).toBe('too close to the town square of Annville');
    expect(sim.hovelSpotProblem(way(HOVEL_FAR + 1))).toBe(`it stands ${HOVEL_NEAR} to ${HOVEL_FAR} m from a town square`);
    ann.pos = add(spot, v(0, -BUILD_DIST));
    const build = sanitizeInput(emptyInput(), { ...emptyInput(), build: { kind: 'hovel', turn: 1 } }).build;
    press(sim, ann, { build, aim: 0, face: 0 });
    expect(sim.hovelsOf('Annville')).toMatchObject([{ kind: 'hovel', owner: ann.id, village: 'Annville', hp: 1 }]);
    expect(ann.coins).toBe(10000 - HOVEL_COST);
    expect(sim.hovelSpotProblem(way(HOVEL_NEAR + 0.1))).toBe('too close to another hovel');
    expect(sim.hovelSpotProblem(other)).toBeNull();
  });

  it('does nothing without a town square, until there is a new one', () => {
    const s = setup();
    const { sim, at, bea, square } = s;
    const hovel = sim.placeShack('hovel', outskirts(sim, at, 1)[0], 0, bea);
    for (let i = 0; i < 3; i++) sim.hitShack(square, bea, 'sword');
    expect(sim.shacks).not.toContain(square);
    expect(hovel.village).toBeUndefined();
    expect(sale(s)[0]).toBeCloseTo(price * SHACK_SHARE);
    sim.placeShack('town', at, 0, bea, [], undefined, 'Beaton');
    expect([hovel.village, sim.hovelsFor('Beaton')]).toEqual(['Beaton', 1]);
  });

  it('comes down with one hit, for less than it cost, and not by lightning', () => {
    const { sim, at, ann, bea } = setup();
    const hovel = sim.placeShack('hovel', outskirts(sim, at, 1)[0], 0, ann);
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

  it('has a small upkeep, and falls apart when that is not paid', () => {
    const { sim, at, bea } = setup();
    const hovel = sim.placeShack('hovel', outskirts(sim, at, 1)[0], 0, bea);
    run(sim, SHOP_UPKEEP_EVERY + 1);
    expect(bea.coins).toBe(10000 - HOVEL_UPKEEP);
    expect(HOVEL_UPKEEP * HOVELS_COUNT).toBeLessThan(SHOP_UPKEEP);
    bea.coins = 0;
    run(sim, SHOP_UPKEEP_EVERY + SHOP_GRACE + 2);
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
      Object.assign(ai.add(p, { ...BOT_TYPES.artist }), { wantsDuel: () => false });
      return p;
    });
    sim.placeShack('town', at, 0, people[0], [], undefined, 'Botville');
    for (let i = 0; i < shops; i++) sim.placeShack((['boots', 'melee', 'ranged'] as const)[i], round(at, i * 2, 8), 0, people[i]);
    return { ...s, ai, people };
  }

  it('build five for a town that does well, but leave players the time to do it first', () => {
    const { sim, ai, at } = town(calm);
    run(sim, HOVEL_WAIT - 5, ai);
    expect(sim.hovelsFor('Botville')).toBe(0);
    run(sim, 240, ai, () => sim.hovelsFor('Botville') === HOVELS_COUNT);
    expect(sim.hovelsFor('Botville')).toBe(HOVELS_COUNT);
    for (const h of sim.hovelsOf('Botville')) expect(dist(h.pos, at)).toBeGreaterThan(HOVEL_NEAR);
    // One that is lost has to wait too.
    run(sim, 1, ai);
    const [gone] = sim.hovelsOf('Botville');
    sim.hitShack(gone, undefined, 'bow');
    run(sim, HOVEL_WAIT - 5, ai);
    expect(sim.hovelsOf('Botville').length).toBe(HOVELS_COUNT - 1);
    run(sim, 120, ai, () => sim.hovelsFor('Botville') === HOVELS_COUNT);
    expect(sim.hovelsOf('Botville').length).toBe(HOVELS_COUNT);
  }, 60_000);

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
    const earns = () => bestLevel(sim, 'boots', round(at, 0, 8), people[0].id, sim.shacks.find((s) => s.kind === 'boots')).earns;
    const customers = Array.from({ length: 8 }, (_, i) => sim.addPlayer({ name: `C${i}`, color: 0, skills, pos: round(at, i, 20) }));
    const before = earns();
    for (const spot of outskirts(sim, at, HOVELS_COUNT)) sim.placeShack('hovel', spot, 0, people[0]);
    expect(earns()).toBeGreaterThan(before * 1.1);
    expect(customers.length).toBe(8);
  });

  it('that raid a town take the hovels they come by first, and spare those of their own', () => {
    const { sim, ai, at, people } = town(war);
    ai.hovels.on = false;
    for (const p of people) p.ghost = true;
    const spots = outskirts(sim, at, HOVELS_COUNT);
    for (const spot of spots) sim.placeShack('hovel', spot, 0, people[0]);
    const raider = sim.addPlayer({ name: 'Dee', color: 3, skills, pos: round(at, heading(sub(spots[2], at)), 42) });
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
    const [spot] = outskirts(sim, at, 1);
    sim.placeShack('hovel', spot, 0, people[0]);
    const way = heading(sub(spot, at));
    const [guard] = people;
    Object.assign(guard, { village: 'Botville', carried: 'sword', item: 'sword', pos: round(at, way, 22) });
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
    expect(sim.hovelsFor(name)).toBeGreaterThanOrEqual(3);
    let lost = 0;
    const hit = sim.hitShack.bind(sim);
    sim.hitShack = (s, ...rest) => {
      hit(s, ...rest);
      if (!sim.shacks.includes(s)) lost++;
    };
    for (let t = 0; t < 150; t += DT) {
      test.step(DT);
      sim.step(DT);
    }
    expect(sim.events.some((e) => e.type === 'shackHit' || e.type === 'shackDown') || lost > 0).toBe(true);
    expect(sim.shacks.some((s) => s.kind === 'town')).toBe(true);
  }, 60_000);
});
