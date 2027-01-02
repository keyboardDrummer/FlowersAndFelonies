import { describe, expect, it } from 'vitest';
import { makeSnapshot, sanitizeInput } from '../src/net';
import { RoadPlan } from '../src/roadPlan';
import { startPlaytest } from '../src/playtest';
import { toWire } from '../src/sync';
import {
  add,
  dist,
  onMap,
  Rng,
  scale,
  v,
  Vec2,
} from '../src/sim/math';
import {
  planRoad,
  ROAD_HALF_WIDTH,
  ROAD_MAX,
  ROAD_SPEED,
  roadCost,
  RoadNet,
} from '../src/sim/roads';
import {
  BUILD_DIST,
  BuildOrder,
  COINS_PER_WAYPOINT,
  ROCK_COMES_BACK,
  Shack,
  shackBody,
  TELEPORT_SECONDS,
  TELEPORTER_COST,
  WAYPOINT_COST,
} from '../src/sim/shacks';
import { BIKE_TOP } from '../src/sim/bike';
import { LEAGUE_TOP, SKATE_FADE, SKATE_RAMP } from '../src/sim/boots';
import { emptyInput, Player, Sim } from '../src/sim/sim';
import { sprintSpeed, WALK_SPEED } from '../src/sim/skills';
import { World } from '../src/sim/world';
import { landBlocks, NavGrid } from '../src/sim/nav';

const world = new World(10);
const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;
const quiet = { blooms: 0, shootSpots: 0, crowns: 0 };

function run(sim: Sim, p: Player, seconds: number, input: Partial<Player['input']>) {
  for (let t = 0; t < seconds - 1e-6; t += DT) {
    p.input = { ...emptyInput(), ...input };
    sim.step(DT);
  }
  p.input = emptyInput();
}

/** Two open spots this far apart (east-west) that a straight road can join. */
function openPair(sim: Sim, d: number): [Vec2, Vec2] {
  for (let i = 0; i < 4000; i++) {
    const a = sim.findTotemSpot();
    const b = onMap(add(a, v(d, 0)));
    if ([a, b].some((p) => world.obstaclesNear(p, 3).length || world.streamDistAt(p) < 6)) continue;
    const r = planRoad(world, { pos: a, turn: 0 }, { pos: b, turn: 0 });
    if (!r.problem && r.length < d + 1) return [a, b];
  }
  throw new Error('no open ground');
}

function setup(d = 25) {
  const sim = new Sim(world, 5, quiet);
  const a = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true });
  const b = sim.addPlayer({ name: 'Bea', color: 0, skills, isHuman: true, pos: v(150, 150) });
  const [from, to] = openPair(sim, d);
  a.coins = 5000;
  /** a builds at a spot, from the south of it. */
  const build = (kind: Shack['kind'], at: Vec2, order: { turn?: number; links?: number[]; gate?: number } = {}) => {
    const n = sim.shacks.length;
    a.pos = add(at, v(0, -BUILD_DIST));
    run(sim, a, DT, { build: { kind, turn: 0, ...order }, aim: 0, face: 0 });
    return sim.shacks[n] as Shack | undefined;
  };
  return { sim, a, b, from, to, build };
}

describe('roads', () => {
  it('cost a fixed price per waypoint, and more the longer they are', () => {
    const { sim, a, from, to, build } = setup();
    const first = build('waypoint', from)!;
    expect(a.coins).toBe(5000 - WAYPOINT_COST);
    const second = build('waypoint', to, { links: [first.id] })!;
    expect(second.links).toEqual([first.id]);
    expect(sim.roads.roads).toHaveLength(1);
    const { length } = sim.roads.roads[0];
    expect(length).toBeGreaterThan(24);
    expect(a.coins).toBe(5000 - 2 * WAYPOINT_COST - roadCost(length));
    expect(roadCost(50)).toBeGreaterThan(roadCost(25));
  });

  it('cannot be built without the coins, to a waypoint that is gone, or too far', () => {
    const { sim, a, from, to, build } = setup();
    const first = build('waypoint', from)!;
    a.coins = WAYPOINT_COST + 5;
    expect(build('waypoint', to, { links: [first.id] })).toBeUndefined();
    expect(a.coins).toBe(WAYPOINT_COST + 5);
    a.coins = 1000;
    expect(build('waypoint', to, { links: [999] })).toBeUndefined();
    expect(sim.roadOptions(add(from, v(ROAD_MAX + 5, 0)), 0)).toHaveLength(0);
  });

  it('make the living faster, but not ghosts or sneakers, and only while they are there', () => {
    const { sim, a, from, to, build } = setup();
    const first = build('waypoint', from)!;
    build('waypoint', to, { links: [first.id] });
    const start = add(from, v(4, 0));
    const speed = (input: Partial<Player['input']> = {}) => {
      a.pos = { ...start };
      a.vel = v(0, 0);
      run(sim, a, 1, { move: v(1, 0), face: Math.PI / 2, ...input });
      return Math.hypot(a.vel.x, a.vel.z);
    };
    const fast = [speed(), speed({ sneak: true })];
    a.ghost = true;
    const ghost = speed();
    a.ghost = false;
    sim.shacks.splice(0);
    const slow = [speed(), speed({ sneak: true })];
    a.ghost = true;
    expect(ghost).toBeCloseTo(speed(), 3);
    expect(fast[0] / slow[0]).toBeCloseTo(ROAD_SPEED, 1);
    expect(fast[0]).toBeGreaterThan(WALK_SPEED);
    expect(fast[1]).toBeCloseTo(slow[1], 3);
  });

  it('are what skates are for: fast on one, also turning, and slow again off it', () => {
    const { sim, a, from, to, build } = setup(40);
    const first = build('waypoint', from)!;
    build('waypoint', to, { links: [first.id] });
    a.boots = 'skates';
    a.bootsUntil = 1e9;
    a.pos = add(from, v(4, 0));
    a.vel = v(0, 0);
    const speed = () => Math.hypot(a.vel.x, a.vel.z);
    run(sim, a, SKATE_RAMP + 1, { move: v(1, 0), face: Math.PI / 2 });
    expect(sim.roads.on(a.pos)).toBe(true);
    expect(a.glide).toBe(1);
    expect(speed()).toBeGreaterThan(sprintSpeed(skills) * ROAD_SPEED);
    // Faster than seven-league boots on that road, but not than a bike.
    expect(speed()).toBeGreaterThan(WALK_SPEED * LEAGUE_TOP * ROAD_SPEED);
    expect(speed()).toBeLessThan(BIKE_TOP * ROAD_SPEED);
    expect(sim.isRushing(a)).toBe(true);
    // Turning right around costs no speed.
    run(sim, a, 1, { move: v(-1, 0), face: -Math.PI / 2 });
    expect(a.glide).toBe(1);
    expect(speed()).toBeGreaterThan(sprintSpeed(skills) * ROAD_SPEED);
    // No road: back to slower than walking.
    sim.shacks.splice(0);
    run(sim, a, SKATE_FADE + 0.5, { move: v(1, 0), face: Math.PI / 2 });
    expect(a.glide).toBe(0);
    expect(speed()).toBeLessThan(WALK_SPEED);
  });

  it('go when a player brings a waypoint down, but lightning does them no harm', () => {
    const { sim, a, b, from, to, build } = setup();
    const first = build('waypoint', from)!;
    const second = build('waypoint', to, { links: [first.id] })!;
    b.carried = b.item = 'axe';
    b.quest = { kind: 'devil', until: sim.time + 100, count: 0 };
    a.pos = add(from, v(-30, 30));
    const coins = b.coins;
    const post = shackBody(second).pos;
    for (let i = 0; i < 3; i++) {
      b.pos = add(post, v(0, -1.6));
      b.readyAt = 0;
      run(sim, b, 1.5, { use: true, aim: 0, face: 0 });
      b.action = null;
    }
    expect(sim.shacks).not.toContain(second);
    expect(sim.roads.roads).toHaveLength(0);
    expect(b.coins).toBe(coins + COINS_PER_WAYPOINT);
    expect(sim.shacks).toContain(first);
    (sim as unknown as { lightning(p: Vec2): void }).lightning(first.pos);
    expect(sim.shacks).toContain(first);
  });

  it('never run through water or trunks, and cross rivers only over bridges', () => {
    const rng = new Rng(3);
    let built = 0;
    let bridged = 0;
    let rivers = 0;
    let bent = 0;
    for (let i = 0; i < 500; i++) {
      const a = world.findLand(rng, v(0, 0), 0, 150);
      const b = world.findLand(rng, a, 15, 55);
      const r = planRoad(world, { pos: a, turn: rng.range(0, 6) }, { pos: b, turn: rng.range(0, 6) });
      if (r.problem?.includes('river')) rivers++;
      if (r.problem) continue;
      built++;
      if (r.length > dist(a, b) * 1.05) bent++;
      expect(dist(onMap(r.points[0]), a)).toBeLessThan(0.01);
      expect(dist(onMap(r.points.at(-1)!), b)).toBeLessThan(0.01);
      let crossed = false;
      for (const p of r.points) {
        expect(world.blocked(onMap(p))).toBe(false);
        expect(world.obstaclesNear(onMap(p), 0.4, true).filter((o) => !world.isBoulder(o.pos))).toHaveLength(0);
        if (world.isWater(onMap(p))) crossed = true;
      }
      if (crossed) bridged++;
    }
    expect(built).toBeGreaterThan(100);
    expect(rivers).toBeGreaterThan(20);
    expect(bridged).toBeGreaterThan(5);
    expect(bent).toBeGreaterThan(20);
  });

  it('clear the boulders and bushes they touch, until they are gone again', () => {
    const own = new World(7);
    const nav = new NavGrid(own);
    const blockedCells = () => landBlocks(own).reduce((n, x) => n + x, 0);
    const before = landBlocks(own).slice();
    const rng = new Rng(4);
    const sim = new Sim(own, 5, quiet);
    const p = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true });
    p.coins = 5000;
    let rocks = 0;
    for (const rock of own.boulders) {
      if (rocks >= 5) break;
      if (rock.radius < 1) continue;
      // A road from right beside the boulder: it cannot bend around that.
      const a = add(rock.pos, v(rock.radius + 1, 0));
      const b = own.findLand(rng, a, 20, 40);
      if (own.blocked(a) || planRoad(own, { pos: a, turn: 0 }, { pos: b, turn: 0 }).problem) continue;
      rocks++;
      const first = sim.placeShack('waypoint', a, 0);
      sim.placeShack('waypoint', b, 0, undefined, [first.id]);
      sim.step(DT);
      const [road] = sim.roads.roads;
      // Nothing is left on it but at most trees along the edge, and nothing else is gone.
      for (const at of road.points) {
        expect(own.obstaclesNear(at, ROAD_HALF_WIDTH - 0.05).filter((o) => own.isBoulder(o.pos))).toHaveLength(0);
        expect(own.bushesNear(at, 2.5).filter((x) => dist(x.pos, at) < ROAD_HALF_WIDTH + x.radius - 0.05)).toHaveLength(0);
      }
      expect(own.cleared.has(rock.pos)).toBe(true);
      for (const pos of own.cleared) expect(Math.min(...road.points.map((q) => dist(q, pos)))).toBeLessThan(6);
      // One can walk there, bots know it, and nothing can be built on it.
      const middle = add(rock.pos, v(0.1, 0)); // (right in the middle, a boulder that comes back has no side to push you out of)
      if (!own.obstaclesNear(middle, 1).length) {
        expect(nav.isBlocked(middle)).toBe(false);
        p.pos = { ...middle };
        sim.step(DT);
        expect(dist(p.pos, middle)).toBeLessThan(0.1);
      }
      expect(sim.hovelSpotProblem(middle)).not.toBeNull();
      // Where a road runs does not depend on what is cleared.
      expect(planRoad(own, first, { pos: b, turn: 0 }).points).toEqual(planRoad(new World(7), first, { pos: b, turn: 0 }).points);
      const fewer = blockedCells();
      sim.shacks.splice(0);
      sim.step(DT);
      expect(own.cleared.size).toBe(0);
      expect(blockedCells()).toBeGreaterThan(fewer);
      expect(landBlocks(own)).toEqual(before);
      expect(own.obstaclesNear(rock.pos, 0).length).toBeGreaterThan(0);
      if (dist(p.pos, middle) < 3) expect(dist(p.pos, middle)).toBeGreaterThan(rock.radius);
    }
    expect(rocks).toBe(5);
  });

  it('keep the spot of a boulder they cleared free of buildings', () => {
    const own = new World(7);
    const sim = new Sim(own, 5, quiet);
    const why = new Set<string | null>();
    for (const rock of own.boulders) {
      const a = add(rock.pos, v(rock.radius + 1, 0));
      sim.shacks.splice(0);
      sim.placeShack('waypoint', a, 0);
      sim.step(DT);
      const at = add(rock.pos, v(-rock.radius - 0.5, 0));
      why.add(sim.spotProblem(at, 'melee'));
    }
    expect(why).toContain(ROCK_COMES_BACK);
  });

  it('curve with the turn of the waypoint', () => {
    const sim = new Sim(world, 5, quiet);
    const [a, b] = openPair(sim, 30);
    const middle = (turn: number) => {
      const { points } = planRoad(world, { pos: a, turn }, { pos: b, turn });
      return Math.max(...points.map((p) => Math.abs(p.z - a.z)));
    };
    expect(middle(0.6)).toBeGreaterThan(middle(0) + 1);
  });

  it('run the same on a guest', () => {
    const sim = new Sim(world, 5, quiet);
    let first: Shack | undefined;
    for (let z = -150; z < 150 && !first; z += 3) {
      const [a, b] = [v(50.123, z + 0.456), v(70.789, z + 0.321)];
      if (planRoad(world, { pos: a, turn: 1.234 }, { pos: b, turn: 0 }).problem) continue;
      first = sim.placeShack('waypoint', a, 1.23456);
      sim.placeShack('waypoint', b, 0.98765, undefined, [first.id]);
    }
    const [road] = sim.roads.roads;
    const copy = toWire(makeSnapshot(sim)) as unknown as { shacks: Shack[] };
    expect(new RoadNet(world).update(copy.shacks).roads[0].points).toEqual(road.points);
    expect(sim.roads.on(road.points[Math.floor(road.points.length / 2)], 1)).toBe(true);
  });

  it('keep other buildings off them', () => {
    const { sim, a, from, to, build } = setup();
    build('waypoint', to, { links: [build('waypoint', from)!.id] });
    a.pos = add(add(from, v(12, 0)), v(0, -BUILD_DIST));
    expect(sim.buildProblem(a, 0, 'melee')).toBe('a road is in the way');
  });

  it('and monuments stay out of each other\'s way, by the size of the monument', () => {
    const { sim, a, from, to, build } = setup();
    const look = { pose: 'thinker', finish: 'stone', text: '' } as const;
    const beside = add(scale(add(from, to), 0.5), v(0, 3.2));
    for (const [size, problem] of [[3, null], [12, 'a building is in the way']] as const) {
      const s = sim.placeShack('monument', beside, 0, a, [], { size, ...look });
      expect(planRoad(world, { pos: from, turn: 0 }, { pos: to, turn: 0 }, sim.shacks).problem, `${size} m`).toBe(problem);
      sim.shacks.splice(sim.shacks.indexOf(s), 1);
    }
    build('waypoint', to, { links: [build('waypoint', from)!.id] });
    a.coins = 100000;
    // A small one stands well off the road here; a big one reaches it.
    a.pos = add(add(from, v(12, 0)), v(0, -7));
    expect(sim.buildProblem(a, 0, 'monument', [], { size: 3 })).not.toBe('a road is in the way');
    expect(sim.buildProblem(a, 0, 'monument', [], { size: 12 })).toBe('a road is in the way');
  });

  it('are planned to the nearest waypoint, unless you choose otherwise', () => {
    const { sim, from, to, build } = setup(40);
    const first = build('waypoint', from)!;
    const second = build('waypoint', to)!;
    const plan = new RoadPlan(sim);
    const at = add(from, v(12, 0));
    plan.update(at, 0, 1);
    expect(plan.chosen().map((r) => r.to.id)).toEqual([first.id]);
    plan.toggle(2);
    expect(plan.chosen().map((r) => r.to.id)).toEqual([first.id, second.id]);
    plan.toggle(1);
    expect(plan.chosen().map((r) => r.to.id)).toEqual([second.id]);
    plan.reset();
    expect(plan.chosen()).toEqual([]);
  });

  it('orders from other browsers are cleaned', () => {
    const order = { kind: 'waypoint', turn: 'x', links: [1, 'a', 2.5, 3], gate: 4 };
    expect(sanitizeInput(emptyInput(), { ...emptyInput(), build: order as unknown as BuildOrder }).build).toEqual({ kind: 'waypoint', turn: 0, links: [1, 3] });
    expect(sanitizeInput(emptyInput(), { ...emptyInput(), build: { kind: 'melee', turn: 1, links: [1] } }).build).toEqual({ kind: 'melee', turn: 1 });
  });
});

describe('teleporters', () => {
  it('cost a lot, and take anyone who holds E to the one they are linked to, and back', () => {
    const { sim, a, b, from, to, build } = setup();
    const first = build('teleporter', from)!;
    expect(a.coins).toBe(5000 - TELEPORTER_COST);
    b.pos = { ...from };
    run(sim, b, TELEPORT_SECONDS + 0.3, { interact: true });
    expect(dist(b.pos, from)).toBeLessThan(1);
    const second = build('teleporter', to, { gate: first.id })!;
    expect(sim.gateOf(first)).toBe(second);
    a.pos = add(from, v(-20, 20));
    run(sim, b, DT, {});
    run(sim, b, TELEPORT_SECONDS / 2, { interact: true });
    expect(dist(b.pos, from)).toBeLessThan(1);
    // Holding on does not take you straight back.
    run(sim, b, TELEPORT_SECONDS * 3, { interact: true });
    expect(dist(b.pos, to)).toBeLessThan(1);
    run(sim, b, DT, {});
    run(sim, b, TELEPORT_SECONDS + 0.1, { interact: true });
    expect(dist(b.pos, from)).toBeLessThan(1);
  });

  it('have one link; when an end falls, a new one can take its place', () => {
    const { sim, a, from, to, build } = setup();
    const first = build('teleporter', from)!;
    const second = build('teleporter', to, { gate: first.id })!;
    expect(sim.freeGates(a)).toEqual([]);
    const third = add(from, v(0, 12));
    a.coins = 5000;
    a.pos = add(third, v(0, -BUILD_DIST));
    run(sim, a, DT, { build: { kind: 'teleporter', turn: 0, gate: first.id }, aim: 0 });
    expect(a.coins).toBe(5000);
    sim.shacks.splice(sim.shacks.indexOf(first), 1);
    expect(sim.gateOf(second)).toBeUndefined();
    expect(sim.freeGates(a)).toEqual([second]);
    const next = sim.placeShack('teleporter', first.pos, 0, a);
    next.gate = second.id;
    expect(sim.gateOf(second)).toBe(next);
  });

  it('can have roads too', () => {
    const { sim, from, to, build } = setup();
    const first = build('waypoint', from)!;
    expect(build('teleporter', to, { links: [first.id] })?.links).toEqual([first.id]);
    expect(sim.roads.roads).toHaveLength(1);
  });

  it('are there in the playtest, with a road', () => {
    for (let seed = 1; seed < 5; seed++) {
      const sim = new Sim(new World(seed), 5, quiet);
      const { me } = startPlaytest('roads', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
      expect(sim.roads.roads.length).toBeGreaterThan(0);
      const gate = sim.shacks.find((s) => s.kind === 'teleporter')!;
      expect(dist(sim.gateOf(gate)!.pos, me.pos)).toBeGreaterThan(80);
    }
  });
});
