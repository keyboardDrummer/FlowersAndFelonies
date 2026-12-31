import { describe, expect, it } from 'vitest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import {
  add,
  dist,
  fromHeading,
  heading,
  onMap,
  scale,
  sub,
  v,
  Vec2,
  within,
} from '../src/sim/math';
import { Guest, makeSnapshot, sanitizeInput } from '../src/net';
import { NavGrid } from '../src/sim/nav';
import { Shack, WAYPOINT_COST } from '../src/sim/shacks';
import {
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import {
  GATE_COST,
  GATE_HP,
  sideOf,
  WALL_COST,
  WALL_GRACE,
  WALL_RING,
  WALL_UPKEEP_EVERY,
  wallDist,
  wallMiddle,
} from '../src/sim/walls';
import { World } from '../src/sim/world';

const DT = 1 / 30;
const skills = { sight: 4, sixthSense: 4, running: 4 };
const world = new World(7);
const EAST = Math.PI / 2;

/** Open, flat, dry land with room for a ring of walls. */
const site: Vec2 = (() => {
  const w = world;
  for (let z = -165; z < 165; z += 2)
    for (let x = -165; x < 165; x += 2) {
      const c = v(x, z);
      const around = (r: number) => Array.from({ length: 36 }, (_, i) => onMap(add(c, scale(fromHeading((i * Math.PI) / 18), r))));
      if (around(WALL_RING).some((p) => w.streamDistAt(p) < 6 || w.obstaclesNear(p, 2.1).length || Math.abs(w.terrainAt(p.x, p.z) - w.terrainAt(x, z)) > 5)) continue;
      if ([4, 9, 14, 18, 27].some((r) => around(r).some((p) => w.streamDistAt(p) < 5)) || w.obstaclesNear(c, 5).length || w.obstaclesNear(add(c, v(0, -8)), 3.5).length) continue; // (A shop stands there in some tests.)
      return c;
    }
  throw new Error('nowhere to build a town');
})();

/** Ann, who has a town square; and Bob, a stranger, outside. No games, storms or totems in the way. */
function setup() {
  const sim = new Sim(world, 5, { storms: [], keepUps: 0, pigeonShoots: 0, totems: { angel: 0, devil: 0 }, blooms: 0 } as never);
  for (const list of [sim.shacks, sim.fields, sim.ranges, sim.crowns, sim.golfCourses, sim.totems, sim.blooms, sim.flowers, sim.deer, sim.mushrooms] as unknown[][]) list.length = 0;
  const ann = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true, pos: add(site, v(0, 5)) });
  const bob = sim.addPlayer({ name: 'Bob', color: 1, skills, isHuman: true, pos: at(EAST, 34) });
  ann.coins = bob.coins = 10000;
  const town = sim.placeShack('town', site, 0, ann, [], undefined, 'Annville');
  return { sim, ann, bob, town };
}
const at = (h: number, r: number) => onMap(add(site, scale(fromHeading(h), r)));
/** Walls all around the square, with a gate in the piece at this heading (none: undefined). */
function ring(sim: Sim, town: Shack, owner: Player, gateAt: number | undefined = EAST) {
  for (const o of sim.ringGaps(town)) sim.placeWall({ a: o.a, b: o.b }, town.pos, owner);
  if (gateAt === undefined) return undefined;
  const i = nearest(sim, at(gateAt, WALL_RING));
  const { a, b } = sim.walls[i];
  sim.walls.splice(i, 1);
  return sim.placeWall({ a, b, gate: true }, town.pos, owner);
}
const nearest = (sim: Sim, p: Vec2) => sim.walls.reduce((k, w, i) => (wallDist(w, p) < wallDist(sim.walls[k], p) ? i : k), 0);
function press(sim: Sim, p: Player, input: Partial<PlayerInput>) {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
  p.input = emptyInput();
}
function walk(sim: Sim, p: Player, to: Vec2, seconds: number) {
  for (let t = 0; t < seconds && !within(p.pos, to, 0.5); t += DT) press(sim, p, { move: fromHeading(heading(sub(to, p.pos))) });
}
const inside = (p: Vec2) => dist(p, site) < WALL_RING - 0.3;

describe('building walls', () => {
  it('goes piece by piece around a town square, until the ring is closed', () => {
    const { sim, ann, town } = setup();
    let pieces = 0;
    for (let gaps = sim.ringGaps(town); gaps.length; gaps = sim.ringGaps(town)) {
      expect(++pieces).toBeLessThan(80);
      const m = wallMiddle(gaps[0]);
      ann.pos = onMap(add(m, scale(sub(site, m), 3 / WALL_RING)));
      const { order, problem } = sim.wallPlan(ann, m, false);
      expect(problem).toBeNull();
      const n = sim.walls.length;
      press(sim, ann, { wall: order! });
      expect(sim.walls.length).toBe(n + 1);
    }
    // The last one became a gate by itself: it would have shut her in.
    const gates = sim.walls.filter((w) => w.gate);
    expect(gates.length).toBe(1);
    expect(sim.walls[sim.walls.length - 1].gate).toBe(true);
    expect(ann.coins).toBe(10000 - (pieces - 1) * WALL_COST - GATE_COST);
    expect(sim.walledIn(site)).toBe(true);
    expect(sim.walledIn(at(0, 40))).toBe(false);
    // A ring is about 140 m.
    expect(sim.walls.reduce((sum, w) => sum + dist(w.a, w.b), 0)).toBeGreaterThan(130);
  });

  it('several players can build one ring, each with pieces of their own', () => {
    const { sim, ann, bob, town } = setup();
    const gaps = sim.ringGaps(town);
    [ann, bob].forEach((p, i) => {
      p.pos = wallMiddle(gaps[i * 8]);
      p.pos = onMap(add(p.pos, scale(sub(site, p.pos), 0.15)));
      press(sim, p, { wall: gaps[i * 8] });
    });
    expect(sim.walls.map((w) => w.owner)).toEqual([ann.id, bob.id]);
    // The rest still fits together.
    for (const o of sim.ringGaps(town)) sim.placeWall(o, site, ann);
    expect(sim.walledIn(site)).toBe(true);
  });

  it('only around a town square, for who can pay', () => {
    const { sim, ann, town } = setup();
    const [o] = sim.ringGaps(town);
    ann.pos = onMap(add(wallMiddle(o), scale(sub(site, wallMiddle(o)), 0.15)));
    ann.coins = WALL_COST - 1;
    expect(sim.wallProblem(ann, o)).toContain('coins');
    ann.coins = 1000;
    expect(sim.wallProblem(ann, o)).toBeNull();
    expect(sim.wallProblem(ann, { a: at(0, 10), b: at(0.3, 10) })).not.toBeNull();
    sim.shacks.length = 0;
    expect(sim.wallProblem(ann, o)).toContain('town square');
  });

  it('never without a gate', () => {
    const { sim, ann, town } = setup();
    const gaps = sim.ringGaps(town);
    for (const o of gaps.slice(1)) sim.placeWall({ a: o.a, b: o.b }, site, ann);
    ann.pos = onMap(add(wallMiddle(gaps[0]), scale(sub(site, wallMiddle(gaps[0])), 0.15)));
    const wall = { a: gaps[0].a, b: gaps[0].b };
    expect(sim.wallProblem(ann, wall)).toContain('leave a gate');
    expect(sim.wallProblem(ann, { ...wall, gate: true })).toBeNull();
  });

  it('can be taken down at once by whoever built it, and by the owner of the square', () => {
    const { sim, ann, bob, town } = setup();
    const [o, q] = sim.ringGaps(town);
    const [w, x] = [sim.placeWall(o, site, bob), sim.placeWall(q, site, ann)];
    ann.pos = bob.pos = onMap(add(o.b, scale(sub(site, o.b), 0.1)));
    press(sim, bob, { unwall: x.id });
    expect(sim.walls.length).toBe(2);
    press(sim, ann, { unwall: w.id });
    expect(sim.walls).toEqual([x]);
  });
});

describe('going through', () => {
  it('walls stop the living, but not ghosts', () => {
    const { sim, ann, bob, town } = setup();
    ring(sim, town, ann);
    bob.pos = at(0, 27);
    walk(sim, bob, site, 6);
    expect(inside(bob.pos)).toBe(false);
    bob.ghost = true;
    bob.pos = at(0, 27);
    walk(sim, bob, site, 9);
    expect(inside(bob.pos)).toBe(true);
  });

  it('a gate stands open for everyone at first; closed, it opens for the people of the town only', () => {
    const { sim, ann, bob, town } = setup();
    const gate = ring(sim, town, ann)!;
    bob.pos = at(EAST, 27);
    walk(sim, bob, at(EAST, 16), 5);
    expect(inside(bob.pos)).toBe(true);
    ann.pos = at(EAST, 20);
    press(sim, ann, { turnGate: gate.id });
    expect(gate.open).toBe(false);
    // From inside it opens for everyone.
    walk(sim, bob, at(EAST, 30), 6);
    expect(inside(bob.pos)).toBe(false);
    ann.pos = add(site, v(0, 5));
    for (let i = 0; i < 30; i++) sim.step(DT);
    expect(gate.ajar).toBe(false);
    walk(sim, bob, site, 6);
    expect(inside(bob.pos)).toBe(false);
    bob.pos = at(0, 40);
    ann.pos = at(EAST, 30);
    walk(sim, ann, at(EAST, 15), 6);
    expect(inside(ann.pos)).toBe(true);
  });

  it('a stranger cannot open or close it', () => {
    const { sim, ann, bob, town } = setup();
    const gate = ring(sim, town, ann)!;
    bob.pos = at(EAST, 24);
    press(sim, bob, { turnGate: gate.id });
    expect(gate.open).toBe(true);
  });

  it('nobody stays in a wall or in a corner without a way out', () => {
    const { sim, ann, bob, town } = setup();
    ring(sim, town, ann);
    const p = wallMiddle(sim.walls[3]);
    bob.pos = { ...p };
    for (let i = 0; i < 30; i++) sim.step(DT);
    expect(wallDist(sim.walls[3], bob.pos)).toBeGreaterThan(0.6);
    expect(sim.wallNet.regions!.open.has(sim.wallNet.regionAt(bob.pos))).toBe(true);
  });

  it('swords, theft and arrows do not reach through; arrows over the top do', () => {
    const { sim, ann, bob, town } = setup();
    ring(sim, town, ann, undefined);
    const w = sim.walls[2];
    const m = wallMiddle(w);
    const out = scale(sub(m, site), 1 / dist(m, site));
    ann.pos = onMap(add(m, scale(out, -0.75)));
    bob.pos = onMap(add(m, scale(out, 0.75)));
    bob.item = bob.carried = 'sword';
    ann.safeUntil = 0;
    const h = heading(sub(ann.pos, bob.pos));
    ann.facing = h;
    expect(sim.atPockets(bob, ann)).toBe(false);
    for (let i = 0; i < 40; i++) press(sim, bob, { use: true, aim: h, face: h });
    expect(ann.ghost).toBe(false);
    expect(w.hp).toBeLessThan(sim.walls[3].hp);
    const top = world.terrainAt(m.x, m.z) + 3;
    const shot = (y: number) => sim.shotHitsWall({ pos: add(m, scale(out, -0.5)), y, owner: bob.id, weapon: 'bow' } as never, add(m, scale(out, 0.5)));
    expect(shot(top - 1)).toBe(true);
    expect(shot(top + 1)).toBe(false);
  });
});

describe('a gate by a tree', () => {
  it('fits when there is room to walk through its middle, and people can', () => {
    const w = new World(3);
    let tried = 0;
    for (let x = -140; x < 140 && tried < 12; x += 9) {
      const sim = new Sim(w, 5, { storms: [], keepUps: 0, pigeonShoots: 0, blooms: 0 } as never);
      for (const list of [sim.shacks, sim.fields, sim.ranges, sim.crowns, sim.golfCourses, sim.totems] as unknown[][]) list.length = 0;
      const c = w.findLand(sim.rng, v(x, x / 2), 0, 30);
      const ann = sim.addPlayer({ name: 'Ann', color: 0, skills, pos: c });
      const town = sim.placeShack('town', c, 0, ann);
      for (const o of sim.ringGaps(town)) {
        const m = wallMiddle(o);
        const beside = [o.a, o.b].some((q) => w.obstaclesNear(q, 0.6).length > 0);
        if (!beside || sim.wallSpotProblem({ ...o, gate: true })) continue;
        const out = scale(sub(m, c), 1 / dist(m, c));
        const g = sim.placeWall({ ...o, gate: true }, c, ann);
        const [p, q] = [onMap(add(m, scale(out, -1.2))), onMap(add(m, scale(out, 1.2)))];
        if (![p, q].some((s) => w.blocked(s) || w.obstaclesNear(s, 0.5).length)) {
          tried++;
          ann.pos = p;
          walk(sim, ann, q, 3);
          expect(dist(ann.pos, q)).toBeLessThan(0.6);
        }
        sim.walls.splice(sim.walls.indexOf(g), 1);
      }
    }
    expect(tried).toBeGreaterThan(5);
  });
});

describe('breaking walls', () => {
  it('works with every blade, whose lunge stops at the wall and hurts nobody behind it', () => {
    for (const weapon of ['sword', 'axe', 'spear', 'swordShield'] as const) {
      const { sim, ann, bob, town } = setup();
      const gate = ring(sim, town, ann)!;
      gate.open = false;
      bob.pos = at(EAST, WALL_RING + 1.2);
      bob.item = bob.carried = weapon;
      for (let t = 0; t < 6; t += DT) {
        ann.pos = at(EAST, WALL_RING - 4);
        press(sim, bob, { use: !bob.action, aim: -EAST, face: -EAST });
      }
      expect(ann.ghost).toBe(false);
      expect(gate.hp).toBeLessThan(GATE_HP - 2);
    }
  });

  it('the gate is the weakest spot, takes a lone attacker a while, and pays nothing', () => {
    const { sim, ann, bob, town } = setup();
    const gate = ring(sim, town, ann)!;
    gate.open = false;
    bob.pos = at(EAST, WALL_RING + 1.3);
    bob.item = bob.carried = 'sword';
    ann.pos = at(-EAST, 10);
    const coins = bob.coins;
    let t = 0;
    for (; sim.walls.includes(gate) && t < 120; t += DT) press(sim, bob, { use: !bob.action, aim: -EAST, face: -EAST });
    expect(t).toBeGreaterThan(12);
    expect(t).toBeLessThan(40);
    expect(bob.coins).toBe(coins);
    walk(sim, bob, site, 8);
    expect(inside(bob.pos)).toBe(true);
  });

  it('they fall apart when nobody pays, piece by piece, and cost one coin each now and then', () => {
    const { sim, ann, town } = setup();
    ring(sim, town, ann);
    const n = sim.walls.length;
    const before = ann.coins;
    sim.time = sim.walls[0].dueAt;
    sim.step(DT);
    expect(before - ann.coins).toBe(n);
    ann.coins = 0;
    sim.time += WALL_UPKEEP_EVERY;
    sim.step(DT);
    expect(sim.walls.length).toBe(n);
    expect(sim.events.filter((e) => e.type === 'upkeepLow').length).toBe(1);
    sim.time += WALL_GRACE + 1;
    sim.step(DT);
    expect(sim.walls.length).toBe(0);
  });
});

describe('roads', () => {
  it('go through a gate, or cannot be built', () => {
    const { sim, ann, town } = setup();
    ring(sim, town, ann);
    const spot = at(-EAST, 40);
    const road = () => sim.roadOptions(spot, EAST).find((r) => r.to === town)!;
    expect(road().problem).toContain('gate');
    const i = nearest(sim, at(-EAST, WALL_RING));
    const { a, b } = sim.walls[i];
    sim.walls.splice(i, 1);
    const gate = sim.placeWall({ a, b, gate: true }, site, ann);
    expect(road().problem).toBeFalsy();
    const { points } = road();
    // (To the closest spot on its line.)
    const off = Math.min(...points.slice(1).map((q, k) => wallDist({ a: points[k], b: q }, wallMiddle(gate))));
    expect(off).toBeLessThan(1.15);
    // Built, it still does when the walls are gone.
    const way = sim.placeShack('waypoint', spot, EAST, ann, [town.id]);
    way.via = { [town.id]: road().via };
    expect(WAYPOINT_COST).toBeGreaterThan(0);
    sim.step(DT);
    expect(sim.roads.on(wallMiddle(gate), 0)).toBe(true);
  });

  it('get a gate where they cross the ring', () => {
    const { sim, ann, town } = setup();
    sim.placeShack('waypoint', at(-EAST, 40), EAST, ann, [town.id]);
    sim.step(DT);
    const gates = sim.ringGaps(town).filter((o) => o.gate);
    expect(gates.length).toBe(1);
    expect(sim.roads.on(wallMiddle(gates[0]), 0)).toBe(true);
  });
});

/** Bob is a bot now, that has a shop inside the ring to go to: it wants boots. */
function shopper(sim: Sim, ann: Player, bob: Player) {
  sim.players.splice(sim.players.indexOf(bob), 1);
  const bot = sim.addPlayer({ name: 'Bot', color: 1, skills, pos: at(-EAST, 32) });
  bot.coins = 1000;
  const ai = new AIDirector(sim, 3);
  ai.add(bot, { ...BOT_TYPES['lone wolf'] });
  const shop = sim.placeShack('boots', add(site, v(0, -8)), 0, ann);
  return { bot, ai, shop };
}

describe('bots and walls', () => {
  const run = (sim: Sim, ai: AIDirector, seconds: number, until: () => boolean = () => false) => {
    let t = 0;
    for (; t < seconds && !until(); t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
    return t;
  };

  it('a bot reaches a shop inside a ring, through the gate on the other side', () => {
    const { sim, ann, bob, town } = setup();
    ring(sim, town, ann);
    const { bot, ai } = shopper(sim, ann, bob);
    run(sim, ai, 60, () => bot.boots !== 'plain');
    expect(bot.boots).not.toBe('plain');
  });

  it('a stranger does not walk against a closed gate', () => {
    const { sim, ann, bob, town } = setup();
    ring(sim, town, ann)!.open = false;
    const { bot, ai } = shopper(sim, ann, bob);
    let close = 0;
    const spots = new Set<string>();
    run(sim, ai, 90, () => {
      if (sim.wallNear(bot.pos, 1.2)) close += DT;
      spots.add(`${Math.round(bot.pos.x / 6)},${Math.round(bot.pos.z / 6)}`);
      return false;
    });
    expect(inside(bot.pos)).toBe(false);
    expect(bot.boots).toBe('plain');
    expect(close).toBeLessThan(10);
    // It has something else to do.
    expect(spots.size).toBeGreaterThan(8);
  });

  it('a stranger who is inside when the gate closes gets out', () => {
    const { sim, ann, bob, town } = setup();
    const gate = ring(sim, town, ann)!;
    const { bot, ai } = shopper(sim, ann, bob);
    bot.pos = add(site, v(-6, 3));
    bot.coins = 0;
    gate.open = false;
    run(sim, ai, 120, () => !inside(bot.pos));
    expect(inside(bot.pos)).toBe(false);
  });

  it('a gap opens a new route', () => {
    const { sim, ann, bob, town } = setup();
    ring(sim, town, ann)!.open = false;
    const nav = new NavGrid(world, () => sim.wallNet);
    const length = (path: Vec2[] | null, from: Vec2) => path && [from, ...path].reduce((sum, p, i, all) => (i ? sum + dist(p, all[i - 1]) : 0), 0);
    const from = at(-EAST, 30);
    bob.pos = from;
    expect(sim.canGetTo(bob, site)).toBe(false);
    expect(nav.findPath(from, site, sim.shutFor(bob))).toBeNull();
    const all = new Set<number>();
    expect(length(nav.findPath(from, site, all), from)!).toBeGreaterThan(70); // (all the way around, to the gate)
    sim.walls.splice(nearest(sim, at(-EAST, WALL_RING)), 1);
    sim.step(DT);
    expect(sim.canGetTo(bob, site)).toBe(true);
    expect(length(nav.findPath(from, site, sim.shutFor(bob)), from)!).toBeLessThan(45);
  });

  it('a devil before a gate that it cannot stand right in front of still knows what to do', () => {
    const { sim, ann, bob, town } = setup();
    const gate = ring(sim, town, ann)!;
    gate.open = false;
    const { bot, ai } = shopper(sim, ann, bob);
    bot.boots = 'runner';
    bot.item = bot.carried = 'sword';
    bot.quest = { kind: 'devil', until: sim.time + 300, count: 0 };
    // It takes the spots before the gate for places it cannot get to.
    const can = sim.canGetTo.bind(sim);
    sim.canGetTo = (p, to) => can(p, to) && wallDist(gate, to) > 2.2;
    expect(() => run(sim, ai, 60)).not.toThrow();
  });

  it('a devil after a shop breaks the closed gate', () => {
    const { sim, ann, bob, town } = setup();
    const gate = ring(sim, town, ann)!;
    gate.open = false;
    const { bot, ai, shop } = shopper(sim, ann, bob);
    bot.boots = 'runner';
    bot.item = bot.carried = 'sword';
    bot.quest = { kind: 'devil', until: sim.time + 300, count: 0 };
    run(sim, ai, 150, () => !sim.walls.includes(gate) || !sim.shacks.includes(shop));
    expect(sim.walls.includes(gate)).toBe(false);
  });
});

describe('what crosses a town', () => {
  it('deer stay outside, and a herd that gets shut in is gone', () => {
    const { sim, ann, town } = setup();
    ring(sim, town, ann);
    const m = at(0, WALL_RING);
    const from = at(0, WALL_RING + 1.2);
    expect(sideOf(sim.wallNet.near(m, 1)[0], sim.alongWalls(from, at(0, WALL_RING - 0.6), 0.75))).toBeLessThan(0);
    sim.addHerd(1, site);
    expect(sim.deer.some((d) => inside(d.pos))).toBe(true);
    // (Checked whenever a piece comes or goes.)
    const [w] = sim.walls.splice(5, 1);
    sim.step(DT);
    sim.placeWall({ a: w.a, b: w.b }, site, ann);
    sim.step(DT);
    expect(sim.deer.some((d) => inside(d.pos))).toBe(false);
  });

  it('a golf ball bounces off, and one that stops in a town closed to its owner is lost', () => {
    const { sim, ann, bob, town } = setup();
    const gate = ring(sim, town, ann)!;
    gate.open = false;
    const ball = (pos: Vec2, vel: Vec2) => ({ id: 1, course: 1, owner: bob.id, pos, y: world.groundAt(pos), vel, vy: 0, from: at(0, 40), strokes: 1, state: 'moving', hitAt: 0 }) as never as Parameters<Sim['stepGolfBall']>[0];
    const b = ball(at(0, WALL_RING + 2), scale(fromHeading(Math.PI), 9));
    for (let i = 0; i < 90 && b.state === 'moving'; i++) sim.stepGolfBall(b, null, DT);
    expect(inside(b.pos)).toBe(false);
    const over = ball(at(0, 15), v(0.01, 0));
    let end: string | undefined;
    for (let i = 0; i < 90 && !end; i++) end = sim.stepGolfBall(over, null, DT).end;
    expect(end).toBe('lost');
    gate.open = true;
    sim.turnGate(ann, -1);
    sim.time += 1;
    end = undefined;
    const fine = ball(at(0, 15), v(0.01, 0));
    for (let i = 0; i < 90 && !end; i++) end = sim.stepGolfBall(fine, null, DT).end;
    expect(end).toBe('still');
  });

  it('nobody climbs a watchtower through a wall, or comes down on the other side', () => {
    const { sim, ann, bob, town } = setup();
    ring(sim, town, ann);
    const tower = sim.placeShack('watchtower', at(1, WALL_RING - 2), 0, ann);
    bob.pos = at(1, WALL_RING + 0.7);
    expect(sim.climbable(bob)).toBeUndefined();
    bob.pos = at(1, WALL_RING - 4);
    expect(sim.climbable(bob)?.tower).toBe(tower);
    expect(inside(sim.landing(tower.pos))).toBe(true);
  });

  it('new totems never appear inside', () => {
    const { sim, ann, town } = setup();
    ring(sim, town, ann);
    for (let i = 0; i < 60; i++) expect(inside(sim.findTotemSpot(add(site, v(0, 25))))).toBe(false);
  });
});

describe('guests', () => {
  it('see the walls, and what they send is checked', () => {
    const { sim, ann, bob, town } = setup();
    const gate = ring(sim, town, ann)!;
    const guest = new Guest();
    const mirror = new Sim(world, 5, { storms: [] });
    const send = () => guest.apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    send();
    expect(mirror.walls.length).toBe(sim.walls.length);
    expect(mirror.gateBy({ ...bob, pos: at(EAST, 24) } as Player)?.open).toBe(true);
    gate.open = false;
    sim.step(DT);
    send();
    expect(mirror.gateBy({ ...bob, pos: at(EAST, 24) } as Player)?.open).toBe(false);
    const clean = (x: unknown) => sanitizeInput(emptyInput(), { ...emptyInput(), wall: x } as PlayerInput).wall;
    expect(clean({ a: v(1, 2), b: v(4, 2) })).toMatchObject({ a: v(1, 2), b: v(4, 2) });
    for (const bad of [null, 5, {}, { a: v(1, 2) }, { a: v(1, 2), b: { x: 'y', z: 1 } }, { a: v(NaN, 1), b: v(1, 1) }]) expect(clean(bad)).toBeUndefined();
  });
});
