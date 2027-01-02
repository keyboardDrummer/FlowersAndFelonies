import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import {
  dist,
  heading,
  Rng,
  sub,
  v,
} from '../src/sim/math';
import { populate } from '../src/sim/roster';
import {
  COINS_PER_PIGEON,
  emptyInput,
  FLOCK_GAP,
  FLOCK_MOVE_MIN,
  FLOCK_STAY,
  Pigeon,
  PIGEONS_PER_SHOOT,
  PIGEONS_PER_TREE,
  Player,
  ShootSpot,
  Sim,
  SKY_SECONDS,
  SLING_DRAW,
  SPOOK_RADIUS,
} from '../src/sim/sim';
import { BLOOM_RADIUS, bloomPos } from '../src/sim/rules/flowers';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function run(sim: Sim, seconds: number, each?: () => void) {
  for (let t = 0; t < seconds; t += DT) {
    each?.();
    sim.step(DT);
  }
}

/** A game with three hunt spots; the first flocks land on the first step. Two players stand by the first spot. */
function setup() {
  const sim = new Sim(world, 3, { blooms: 12, shootSpots: 3 });
  const r = sim.ranges[0];
  const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: v(r.arena.center.x + 1, r.arena.center.z) });
  const b = sim.addPlayer({ name: 'B', color: 0, skills: build, pos: v(r.arena.center.x - 1.2, r.arena.center.z + 0.5) });
  sim.step(DT);
  expect(r.game).not.toBeNull();
  run(sim, 0.4);
  return { sim, r, a, b };
}

/** The pigeons of a spot's flock that sit in a tree now. */
const perched = (sim: Sim, r: ShootSpot) => r.game!.pigeonIds.map((id) => sim.pigeon(id)!).filter((c) => c?.state === 'perched');

/** Presses the trigger once, keeps aiming for a while. */
function fire(sim: Sim, p: Player, aim: () => ReturnType<typeof emptyInput>, seconds: number) {
  let first = true;
  run(sim, seconds, () => {
    p.input = { ...aim(), use: first };
    first = false;
  });
  p.input = emptyInput();
}

/** Stands a player on open ground about d meters from a pigeon. */
function standNear(sim: Sim, p: Player, pg: Pigeon, d: number, from = 0) {
  for (let k = 0; k < 64; k++) {
    const a = from + (k / 64) * Math.PI * 2;
    const pos = v(pg.pos.x + Math.sin(a) * d, pg.pos.z + Math.cos(a) * d);
    if (!sim.world.blocked(pos) && sim.world.obstaclesNear(pos, 1).length === 0 && sim.clearShot(pos, pg.pos)) {
      p.pos = pos;
      p.vel = v(0, 0);
      return;
    }
  }
  throw new Error('no place to stand');
}

/** A perfectly aimed slingshot shot at a pigeon: the direction, distance and height of its perch. */
function aimAt(p: Player, pg: Pigeon) {
  return { ...emptyInput(), aim: heading(sub(pg.pos, p.pos)), aimDist: dist(p.pos, pg.pos), aimY: pg.y };
}

describe('pigeon shoot', () => {
  it('has a few big hunt spots among trees, on any map', () => {
    for (const seed of [7, 11, 123, 4242, 99]) {
      const sim = new Sim(new World(seed), seed);
      expect(sim.ranges.length).toBeGreaterThanOrEqual(2);
      for (const r of sim.ranges) {
        expect(r.arena.radius).toBeGreaterThan(30);
        expect(sim.world.treesNear(r.arena.center, r.arena.radius - 2).length).toBeGreaterThanOrEqual(14);
      }
    }
  });

  it('a flock lands by itself, with no totem to start it: pigeons close together in the tree crowns', () => {
    const { sim, r, a } = setup();
    const pigeons = perched(sim, r);
    expect(pigeons.length).toBe(PIGEONS_PER_SHOOT);
    for (const c of pigeons) expect(c.y).toBeGreaterThan(sim.world.groundAt(c.pos) + 2.5);
    // Spread out: at most a couple a tree (more only where the spot has too few trees).
    const perTree = new Map<number, number>();
    for (const c of pigeons) perTree.set(c.tree, (perTree.get(c.tree) ?? 0) + 1);
    expect(Math.max(...perTree.values())).toBeLessThanOrEqual(Math.max(PIGEONS_PER_TREE, Math.ceil(PIGEONS_PER_SHOOT / r.game!.trees.length)));
    expect(a.item).toBe('slingshot');
    // E does nothing at the spot: there is nothing to start.
    a.input = { ...emptyInput(), interact: true };
    sim.step(DT);
    expect(r.game!.scatters).toBe(0);
  });

  it('an aimed stone hits a perched pigeon, and the shot scatters those around it into the sky (not the whole flock)', () => {
    const { sim, r, a } = setup();
    const pg = perched(sim, r)[0];
    standNear(sim, a, pg, 10);
    fire(sim, a, () => aimAt(a, pg), SLING_DRAW + 1);
    // (It, or one sitting right next to it.)
    expect(a.coins).toBe(COINS_PER_PIGEON);
    expect(r.game!.hits[a.id]).toBe(1);
    expect(r.game!.scatters).toBe(1);
    expect(sim.inSky(r.game!)).toBe(true);
    // Those that sat near the one hit (it, or one right next to it) are up; those further off still sit.
    const all = r.game!.pigeonIds.map((id) => sim.pigeon(id)!);
    const hit = all.find((c) => c.state === 'hit')!;
    for (const c of all) {
      if (c.state === 'hit') continue;
      if (c.state === 'perched') expect(dist(c.pos, hit.pos)).toBeGreaterThan(SPOOK_RADIUS - 2);
      else expect(dist(c.from.pos, hit.pos)).toBeLessThanOrEqual(SPOOK_RADIUS + 2);
    }
  });

  it('a stone that goes wide leaves them be; a near miss scatters the flock', () => {
    const { sim, r, a } = setup();
    // (The highest one: no others above it.)
    const pg = perched(sim, r).reduce((x, y) => (y.y > x.y ? y : x));
    standNear(sim, a, pg, 10);
    // Four meters over its head: nothing happens.
    fire(sim, a, () => ({ ...aimAt(a, pg), aimY: pg.y + 4 }), SLING_DRAW + 1);
    expect(r.game!.scatters).toBe(0);
    expect(perched(sim, r)).toHaveLength(PIGEONS_PER_SHOOT);
    // Just over its head: the whole flock goes up (the stone may still catch one taking off next to it).
    a.readyAt = 0;
    fire(sim, a, () => ({ ...aimAt(a, pg), aimY: pg.y + 1.6 }), SLING_DRAW + 1);
    expect(r.game!.scatters).toBe(1);
    expect(r.game!.hit).toBeLessThanOrEqual(1);
    expect(sim.inSky(r.game!)).toBe(true);
  });

  it('alone, one pigeon per scatter: a second shot finds them out of reach; then they land again', () => {
    const { sim, r, a } = setup();
    const [first] = perched(sim, r);
    // One that sits close to it, so it goes up with it.
    const second = perched(sim, r).find((c) => c !== first && dist(c.pos, first.pos) < SPOOK_RADIUS / 2)!;
    standNear(sim, a, first, 10);
    fire(sim, a, () => aimAt(a, first), SLING_DRAW + 0.6);
    expect(r.game!.hits[a.id]).toBe(1);
    // In the sky: a stone aimed at where the second one sat does nothing.
    const where = { pos: { ...second.from.pos }, y: second.from.y };
    a.readyAt = 0;
    fire(sim, a, () => ({ ...emptyInput(), aim: heading(sub(where.pos, a.pos)), aimDist: dist(a.pos, where.pos), aimY: where.y }), SLING_DRAW + 0.8);
    expect(second.state).toBe('sky');
    expect(a.coins).toBe(COINS_PER_PIGEON);
    run(sim, SKY_SECONDS + 6);
    expect(perched(sim, r).length).toBe(PIGEONS_PER_SHOOT - 1);
  });

  it('a volley: shots let go together each hit a pigeon', () => {
    const { sim, r, a, b } = setup();
    const ca = perched(sim, r)[0];
    const cb = perched(sim, r).find((c) => c.tree !== ca.tree)!;
    standNear(sim, a, ca, 10);
    standNear(sim, b, cb, 10, Math.PI);
    let first = true;
    run(sim, SLING_DRAW + 1, () => {
      a.input = { ...aimAt(a, ca), use: first };
      b.input = { ...aimAt(b, cb), use: first };
      first = false;
    });
    expect(a.coins).toBe(COINS_PER_PIGEON);
    expect(b.coins).toBe(COINS_PER_PIGEON);
    expect(r.game!.scatters).toBeGreaterThanOrEqual(1);
  });

  it('a shot let go too late misses: its pigeon went up with the first one', () => {
    const { sim, r, a, b } = setup();
    const ca = perched(sim, r)[0];
    // One that sits close to the first, so it goes up with it.
    const cb = perched(sim, r).find((c) => c !== ca && dist(c.pos, ca.pos) < SPOOK_RADIUS / 2)!;
    standNear(sim, a, ca, 10);
    standNear(sim, b, cb, 10, Math.PI);
    let t = 0;
    run(sim, SLING_DRAW + 1.5, () => {
      a.input = { ...aimAt(a, ca), use: t === 0 };
      b.input = { ...aimAt(b, cb), use: Math.abs(t - 0.5) < DT / 2 };
      t += DT;
    });
    expect(a.coins).toBe(COINS_PER_PIGEON);
    // Its pigeon went up with the first one: out of reach. (The stone may still find one sitting further off.)
    expect(cb.state).toBe('sky');
  });

  it('stones kill no players, but stun them', () => {
    const { sim, a, b } = setup();
    b.pos = v(a.pos.x, a.pos.z + 8);
    fire(sim, a, () => ({ ...emptyInput(), aim: heading(sub(b.pos, a.pos)), aimDist: 8 }), 0.9);
    expect(sim.events.some((e) => e.type === 'sling')).toBe(true);
    expect(sim.events.some((e) => e.type === 'stun')).toBe(true);
    expect(b.ghost).toBe(false);
  });

  it('sprinting near the flock scatters it', () => {
    const { sim, r, a } = setup();
    const pg = perched(sim, r)[0];
    standNear(sim, a, pg, 6);
    run(sim, 0.5, () => (a.input = { ...emptyInput(), move: v(1, 0), sprint: true }));
    a.input = emptyInput();
    expect(sim.inSky(r.game!)).toBe(true);
    expect(sim.events.some((e) => e.type === 'flush')).toBe(true);
  });

  it('standing still under the trees does not startle them', () => {
    const { sim, r, a } = setup();
    const pg = perched(sim, r)[0];
    standNear(sim, a, pg, 3);
    run(sim, 3);
    expect(pg.state).toBe('perched');
  });

  it('with a melee weapon you cannot hunt: a sword does not reach them', () => {
    const { sim, r, a } = setup();
    a.carried = a.item = 'sword';
    expect(sim.canShootPigeons(a)).toBe(false);
    a.carried = a.item = 'shield';
    expect(sim.canShootPigeons(a)).toBe(false);
    a.carried = a.item = 'bow';
    expect(sim.canShootPigeons(a)).toBe(true);
    a.carried = a.item = 'sword';
    const pg = perched(sim, r)[0];
    standNear(sim, a, pg, 1.5);
    fire(sim, a, () => aimAt(a, pg), 1);
    expect(pg.state).not.toBe('hit');
  });

  it('left alone, a flock flies off after a few minutes; a new one lands far away a little later', () => {
    const { sim, r } = setup();
    const before = { ...r.arena.center };
    const id = r.game!.id;
    r.game!.timeLeft = 1;
    run(sim, 1.5);
    expect(r.game!.leaving).toBe(true);
    run(sim, 8);
    expect(r.game).toBeNull();
    expect(sim.results.at(-1)!.sport).toBe('pigeons');
    expect(dist(before, r.arena.center)).toBeGreaterThanOrEqual(FLOCK_MOVE_MIN - 1);
    run(sim, FLOCK_GAP + 1);
    expect(r.game).not.toBeNull();
    expect(r.game!.id).not.toBe(id);
    expect(r.game!.timeLeft).toBeGreaterThan(FLOCK_STAY * 0.7);
  });

  it('a flock scattered over and over stays (only time sends it off)', () => {
    const { sim, r, a } = setup();
    const id = r.game!.id;
    for (let i = 0; i < 15; i++) {
      // A near miss: just over a pigeon's head.
      const pg = perched(sim, r)[0];
      standNear(sim, a, pg, 10);
      a.readyAt = 0;
      fire(sim, a, () => ({ ...aimAt(a, pg), aimY: pg.y + 1.2 }), SLING_DRAW + 0.8);
      run(sim, SKY_SECONDS + 4);
    }
    expect(r.game!.id).toBe(id);
    expect(r.game!.scatters).toBeGreaterThanOrEqual(15);
    expect(r.game!.leaving).toBe(false);
  });

  it('wiped out, a new flock lands elsewhere', () => {
    const { sim, r } = setup();
    const before = { ...r.arena.center };
    for (const c of sim.livePigeons().filter((c) => c.gameId === r.game!.id)) c.state = 'hit';
    sim.step(DT);
    expect(r.game).toBeNull();
    expect(sim.results.at(-1)!.reason).toBe('cleared');
    expect(dist(before, r.arena.center)).toBeGreaterThanOrEqual(FLOCK_MOVE_MIN - 1);
    run(sim, FLOCK_GAP + 1);
    expect(r.game).not.toBeNull();
  });

  it('Sight decides how far away a pigeon among the leaves can be seen', () => {
    const { sim, r } = setup();
    const pg = perched(sim, r)[0];
    const keen = sim.addPlayer({ name: 'K', color: 0, skills: { sight: 8, sixthSense: 2, running: 2 }, pos: v(pg.pos.x + 30, pg.pos.z) });
    const dim = sim.addPlayer({ name: 'D', color: 0, skills: { sight: 0, sixthSense: 6, running: 6 }, pos: v(pg.pos.x + 30, pg.pos.z) });
    expect(sim.canSeePigeon(keen, pg)).toBe(true);
    expect(sim.canSeePigeon(dim, pg)).toBe(false);
  });
});

describe('pigeon shoot AI', () => {
  it('a bot does not wait forever for someone in its line of fire', () => {
    const { sim, r, a: human, b } = setup();
    human.isHuman = true;
    human.pos = v(150, 150);
    // One pigeon left: there is no other to turn to.
    run(sim, 10);
    const pg = perched(sim, r)[0];
    r.game!.pigeonIds = [pg.id];
    standNear(sim, b, pg, 10);
    const brain = new AIDirector(sim, 4).add(b, { aggression: 0, teamwork: 0, creativity: 0 });
    brain.goal = { kind: 'shoot', spot: r, gameId: r.game!.id };
    // Someone stands right behind the pigeon, seen from the bot, and stays there.
    const d = sub(pg.pos, b.pos);
    const parked = v(pg.pos.x + d.x * 0.4, pg.pos.z + d.z * 0.4);
    let still = 0;
    let longest = 0;
    let shots = 0;
    run(sim, 60, () => {
      human.pos = { ...parked };
      brain.update(DT);
      if (b.input.use) shots++;
      still = b.action || Math.hypot(b.vel.x, b.vel.z) > 0.3 || sim.pigeon(pg.id)?.state !== 'perched' ? 0 : still + DT;
      longest = Math.max(longest, still);
    });
    expect(longest).toBeLessThan(4);
    expect(shots).toBeGreaterThan(0); // from where nobody is in the way
  });

  it('bots hunt pigeons', () => {
    let hits = 0;
    const hunters = new Set<number>();
    for (const seed of [5, 6]) {
      const sim = new Sim(new World(seed), seed, { blooms: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 2 } });
      const ai = new AIDirector(sim, seed);
      const human = populate(sim, ai, { humanName: 'Remy', humanSkills: build, bots: 6 });
      for (const p of sim.players) {
        p.pos = sim.world.findLand(new Rng(p.id), sim.ranges[p.id % sim.ranges.length].arena.center, 5, 30);
      }
      run(sim, 300, () => {
        ai.update(DT);
        human.pos = v(150, 150);
        for (const p of sim.players) if (ai.brainFor(p.id)?.shooting) hunters.add(p.id + seed * 100);
      });
      hits += sim.players.reduce((n, p) => n + p.stats.pigeons, 0);
    }
    // (Few like it since they were trained on coins: 3 to 5 of these 12, over 20 other seeds.)
    expect(hunters.size).toBeGreaterThan(2);
    expect(hits).toBeGreaterThan(10);
  });

  it('bots wait for the pigeons to sit in a tree: they hardly shoot at the sky, and rarely hit one in flight', () => {
    let skyShots = 0;
    let flyingHits = 0;
    let hits = 0;
    for (const seed of [5, 6]) {
      const sim = new Sim(new World(seed), seed, { blooms: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 2 } });
      const ai = new AIDirector(sim, seed);
      const human = populate(sim, ai, { humanName: 'Remy', humanSkills: build, bots: 6 });
      for (const p of sim.players) {
        p.pos = sim.world.findLand(new Rng(p.id), sim.ranges[p.id % sim.ranges.length].arena.center, 5, 30);
      }
      const log = sim.log.bind(sim);
      sim.log = (type, text, kind, involves, ...rest) => {
        if (type === 'sling') {
          // A stone let go at a pigeon that is up in the sky, and not with the shot that scattered it.
          // (Only stones at pigeons: a bot may sling at a player it fights.)
          const by = sim.player(involves[0]);
          const hunting = !!by && ai.brainFor(by.id)?.mode === 'shoot';
          const r = hunting && sim.ranges.find((x) => x.game && dist(by.pos, x.arena.center) < x.arena.radius + 15);
          const aimed = r && by ? ai.brainFor(by.id)?.targetPigeon : null;
          const t = aimed != null ? sim.pigeon(aimed) : undefined;
          if (r && r.game && t?.state === 'sky' && sim.time > r.game.scatterAt + 0.3) skyShots++;
        }
        if (type === 'pigeon') {
          hits++;
          if (text.includes('flying')) flyingHits++;
        }
        log(type, text, kind, involves, ...rest);
      };
      run(sim, 300, () => {
        ai.update(DT);
        human.pos = v(150, 150);
      });
    }
    expect(hits).toBeGreaterThan(10);
    expect(skyShots).toBeLessThanOrEqual(2);
    expect(flyingHits).toBeLessThanOrEqual(Math.max(1, hits * 0.1));
  });

  it('team players shoot in volleys: several pigeons come down in one scatter', () => {
    // Four team players (socialites) at one flock, with nothing else to do.
    const sim = new Sim(world, 3, { blooms: 1, shootSpots: 1, ballFields: 0, crowns: 0, mushrooms: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 0 } });
    const ai = new AIDirector(sim, 3);
    sim.step(DT);
    const r = sim.ranges[0];
    for (let i = 0; i < 4; i++) {
      const p = sim.addPlayer({ name: `G${i}`, color: 0, skills: build, pos: sim.world.findLand(new Rng(i), r.arena.center, 3, 15) });
      const brain = ai.add(p, { aggression: 0, teamwork: 1, creativity: 0 }) as unknown as { goal: unknown; goalTimer: number };
      // Set on hunting this flock (choosing it is not what this is about).
      brain.goal = { kind: 'shoot', spot: r, gameId: null };
      brain.goalTimer = 1e9;
    }
    // Hits per scatter.
    const perScatter = new Map<number, number>();
    const log = sim.log.bind(sim);
    sim.log = (type, ...rest) => {
      if (type === 'pigeon' && r.game) perScatter.set(r.game.scatters, (perScatter.get(r.game.scatters) ?? 0) + 1);
      log(type, ...rest);
    };
    run(sim, 150, () => ai.update(DT));
    const volleys = [...perScatter.values()].filter((n) => n >= 2).length;
    expect(volleys).toBeGreaterThanOrEqual(2);
  });
});

describe('where a flock settles', () => {
  // Of a few places it took the one furthest from the blooms: on the shore 70% of the time in the Meadows, and 98% elsewhere.
  it.each(['start', 'average', 'warzone'] as const)('is no more often by the sea than the land is, and clear of the blooms (%s)', (zone) => {
    const near = { flocks: 0, land: 0 };
    let n = 0;
    for (const seed of [1, 2, 3, 4]) {
      const sim = new Sim(new World(seed, undefined, zoneOf(zone)), seed + 1, { storms: [] });
      const w = sim.world;
      for (let k = 0; k < 40; k++) {
        const r = sim.ranges[k % sim.ranges.length];
        sim.moveRange(r);
        const at = r.arena.center;
        expect(w.inlandAt(at)).toBeGreaterThanOrEqual(r.arena.radius);
        for (const b of sim.blooms) expect(dist(bloomPos(b, sim.time), at)).toBeGreaterThan(r.arena.radius + BLOOM_RADIUS);
        n++;
        if (w.inlandAt(at) < 60) near.flocks++;
        if (w.inlandAt(w.pointIn(sim.rng, undefined)) < 60) near.land++;
      }
    }
    expect(near.flocks / n).toBeLessThan(near.land / n + 0.1);
  });
});
