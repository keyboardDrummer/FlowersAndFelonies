import { describe, expect, it } from 'vitest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import {
  add,
  dist,
  fromHeading,
  heading,
  norm,
  Rng,
  scale,
  sub,
  v,
  wrap,
} from '../src/sim/math';
import { NavGrid } from '../src/sim/nav';
import { populate, worldOptionsFor } from '../src/sim/roster';
import {
  ARROW_SPEED,
  BACKWARD_SPEED,
  Ball,
  BALL_CATCH_HEIGHT,
  BALL_DISPENSE_DELAY,
  BALL_FIELDS,
  BALL_GRAVITY,
  BALL_PASS_DIST,
  BALL_RESERVE,
  BALL_SCATTER_ANGLE,
  BALL_SCATTER_DIST,
  BALL_TOSS_DIST,
  BallField,
  ballMultiplier,
  Bloom,
  BLOOM_COUNT,
  BLOOM_FLOWERS,
  BLOOM_RADIUS,
  BLOOM_SPEED,
  bloomPos,
  BOW_DRAW,
  COINS_PER_DEVIL,
  COINS_PER_FLOWER,
  COINS_PER_PASS,
  DEVIL_QUEST_SECONDS,
  emptyInput,
  FLOWER_GROW_SECONDS,
  MAX_KILL_LOOT,
  MAX_STREAK_MULTIPLIER,
  PICK_TIME,
  Player,
  Sim,
  SWORD_FINISHER_RECOVER,
  SWORD_RECOVER,
  SWORD_WINDUP,
  Totem,
} from '../src/sim/sim';
import { TOWN_REACH } from '../src/sim/shacks';
import { isValidBuild } from '../src/sim/skills';
import { World } from '../src/sim/world';
import { ZONES } from '../src/sim/zones';
import { Weapon } from '../src/sim/weapons';

const world = new World(7);

const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function run(sim: Sim, seconds: number, each?: () => void) {
  for (let t = 0; t < seconds; t += DT) {
    each?.();
    sim.step(DT);
  }
}

function setup() {
  const sim = new Sim(world, 3);
  const c = sim.blooms[0].from;
  const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: v(c.x + 1, c.z) });
  const b = sim.addPlayer({ name: 'B', color: 0, skills: build, pos: v(c.x - 1.2, c.z + 0.5) });
  return { sim, a, b };
}

/** The flowers of one bloom that are growing. */
const growingIn = (sim: Sim, b: Bloom) => sim.growingFlowers().filter((f) => f.bloomId === b.id);

describe('blooms', () => {
  it('flowers grow in blooms from the start, some of them hidden, with nothing to claim', () => {
    const sim = new Sim(world, 3);
    expect(sim.blooms).toHaveLength(BLOOM_COUNT);
    for (const b of sim.blooms) {
      const flowers = growingIn(sim, b);
      expect(flowers.length).toBeGreaterThan(BLOOM_FLOWERS * 0.8);
      for (const f of flowers) expect(dist(f.pos, bloomPos(b, sim.time))).toBeLessThanOrEqual(BLOOM_RADIUS);
    }
    expect(sim.growingFlowers().some((f) => f.hidden)).toBe(true);
    expect(sim.growingFlowers().some((f) => !f.hidden)).toBe(true);
  });

  it('whoever picks a flower earns coins, also next to each other', () => {
    const { sim, a, b } = setup();
    // The ones furthest ahead: the bloom leaves those at its back behind.
    const { to } = sim.blooms[0];
    const [f1, f2] = growingIn(sim, sim.blooms[0]).filter((f) => !f.hidden).sort((p, q) => dist(p.pos, to) - dist(q.pos, to));
    a.pos = { ...f1.pos };
    b.pos = { ...f2.pos };
    a.input = { ...emptyInput(), interact: true };
    b.input = { ...emptyInput(), interact: true };
    run(sim, PICK_TIME + 0.1);
    expect([f1.state, f2.state]).toEqual(['picked', 'picked']);
    expect([f1.by, f2.by]).toEqual([a.id, b.id]);
    expect([a.coins, b.coins]).toEqual([COINS_PER_FLOWER, COINS_PER_FLOWER]);
  });

  it('flowers only grow on ground the bloom has just reached, also where others were picked', () => {
    for (const seed of [1, 2, 3]) {
      const sim = new Sim(world, seed, { blooms: 1 });
      const b = sim.blooms[0];
      const seen = new Set(sim.flowers.map((f) => f.id));
      let grown = 0;
      run(sim, 120, () => {
        // Someone picks the whole bloom empty now and then: that makes no difference.
        if (Math.floor(sim.time / 20) !== Math.floor((sim.time - DT) / 20))
          for (const f of growingIn(sim, b)) Object.assign(f, { state: 'picked', endedAt: sim.time });
        const ahead = norm(sub(b.to, b.from));
        const was = sub(bloomPos(b, sim.time), scale(ahead, BLOOM_SPEED * (FLOWER_GROW_SECONDS + DT)));
        for (const f of sim.flowers) {
          if (seen.has(f.id)) continue;
          seen.add(f.id);
          grown++;
          expect(dist(f.pos, bloomPos(b, sim.time))).toBeLessThanOrEqual(BLOOM_RADIUS + 0.1);
          // (A bush counts as reached once its middle is a meter inside; its flower may be a little beside that.)
          expect(dist(f.pos, was)).toBeGreaterThan(BLOOM_RADIUS - (f.hidden ? 2 : 0.1));
        }
      });
      // One at a time, at a steady pace, save where there is no room.
      expect(grown).toBeLessThanOrEqual(120 / FLOWER_GROW_SECONDS + 1);
      expect(grown).toBeGreaterThan((120 / FLOWER_GROW_SECONDS) * 0.8);
    }
  });

  it('a bloom travels on, smoothly, and takes its flowers along', () => {
    const sim = new Sim(world, 3);
    const b = sim.blooms[0];
    const old = growingIn(sim, b);
    const start = bloomPos(b, 0);
    let at = start;
    let furthest = 0;
    // Long enough to reach a place and leave for the next.
    run(sim, 400, () => {
      const next = bloomPos(b, sim.time);
      expect(dist(at, next)).toBeLessThan(BLOOM_SPEED * DT * 1.5 + 1e-6);
      at = next;
      furthest = Math.max(furthest, dist(start, at));
    });
    expect(furthest).toBeGreaterThan(BLOOM_RADIUS * 2);
    expect(old.every((f) => f.state !== 'growing')).toBe(true);
    expect(growingIn(sim, b).length).toBeGreaterThan(BLOOM_FLOWERS / 2);
    // Flowers that are gone do not pile up.
    expect(sim.flowers.length).toBeLessThan(BLOOM_FLOWERS * BLOOM_COUNT * 1.5);
  });

  it('blooms repel each other: they never overlap, and keep traveling', () => {
    for (const seed of [1, 2, 3, 4]) {
      const sim = new Sim(world, seed);
      const went = sim.blooms.map(() => 0);
      let turns = 0;
      let closest = Infinity;
      let last = sim.blooms.map((b) => ({ at: bloomPos(b, sim.time), leftAt: b.leftAt }));
      run(sim, 900, () => {
        const now = sim.blooms.map((b) => ({ at: bloomPos(b, sim.time), leftAt: b.leftAt }));
        now.forEach((n, i) => {
          went[i] += dist(n.at, last[i].at);
          if (n.leftAt !== last[i].leftAt) turns++;
          for (let j = 0; j < i; j++) closest = Math.min(closest, dist(n.at, now[j].at));
        });
        last = now;
      });
      expect(closest).toBeGreaterThan(BLOOM_RADIUS * 2);
      for (const d of went) expect(d).toBeGreaterThan(900 * BLOOM_SPEED * 0.8);
      // They turn now and then (at most every 30 m, on average), rather than dither next to each other.
      expect(turns / sim.blooms.length).toBeLessThan((900 * BLOOM_SPEED) / 30);
    }
  });

  it('blooms keep away from the other games, in every zone, and still travel', () => {
    for (const z of ZONES) {
      // Averaged over some maps: on one in three, a bloom gets stuck between games for a while.
      let over = 0;
      let looks = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const sim = new Sim(new World(seed, undefined, z), seed + 1, worldOptionsFor(40));
        // (Read again each time: pigeon shoot spots move along with their flocks.)
        const games = () => [...sim.ranges, ...sim.fields].map((g) => g.arena);
        const went = sim.blooms.map(() => 0);
        let last = sim.blooms.map((b) => bloomPos(b, sim.time));
        run(sim, 600, () => {
          const now = sim.blooms.map((b) => bloomPos(b, sim.time));
          now.forEach((at, i) => {
            went[i] += dist(at, last[i]);
            looks++;
            if (games().some((a) => dist(at, a.center) < a.radius + BLOOM_RADIUS)) over++;
          });
          last = now;
        });
        for (const d of went) expect(d).toBeGreaterThan(600 * BLOOM_SPEED * 0.7);
      }
      // (Without the push, blooms overlap a game about half of the time, in the start zone three quarters of it. With it, about 5% there.)
      expect(over / looks, z.id).toBeLessThan(0.1);
    }
  }, 60000);

  it('a bloom does not grow more for a crowd, and is full again once it has moved on from the pickers', () => {
    const sim = new Sim(world, 3, { blooms: 1 });
    const b = sim.blooms[0];
    for (let i = 0; i < 6; i++) sim.addPlayer({ name: `P${i}`, color: 0, skills: build, pos: b.from });
    const ai = new AIDirector(sim, 3);
    for (const p of sim.players) ai.add(p, BOT_TYPES.hermit);
    run(sim, 30, () => {
      ai.update(DT);
      expect(growingIn(sim, b).length).toBeLessThanOrEqual(BLOOM_FLOWERS * 1.2);
    });
    expect(sim.players.reduce((n, p) => n + p.stats.picked, 0)).toBeGreaterThan(5);
    for (const p of sim.players) p.input = emptyInput();
    run(sim, (2 * BLOOM_RADIUS) / BLOOM_SPEED + 1);
    expect(growingIn(sim, b).length).toBeGreaterThan(BLOOM_FLOWERS * 0.7);
  });

  it('sprinting over an open flower tramples it', () => {
    const { sim, b } = setup();
    const f = growingIn(sim, sim.blooms[0]).find((x) => !x.hidden)!;
    b.pos = v(f.pos.x, f.pos.z - 3);
    b.input = { ...emptyInput(), move: v(0, 1), sprint: true };
    run(sim, 1.2);
    expect(f.state).toBe('trampled');
  });

  it('walking or sprinting backwards is a little slower', () => {
    for (const sprint of [false, true]) {
      const went = (face: number) => {
        const sim = new Sim(world, 3);
        const start = world.firstArena.center;
        const p = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: start });
        p.input = { ...emptyInput(), move: v(0, 1), sprint, face };
        run(sim, 1);
        expect(p.facing).toBe(face);
        return dist(start, p.pos);
      };
      const forward = went(0);
      const backward = went(Math.PI);
      // Not exact: the two walks cross slightly different slopes.
      expect(backward / forward).toBeGreaterThan(BACKWARD_SPEED - 0.02);
      expect(backward / forward).toBeLessThan(BACKWARD_SPEED + 0.02);
      expect(backward).toBeLessThan(forward);
    }
  });

  it('validates skill budgets', () => {
    expect(isValidBuild(build)).toBe(true);
    expect(isValidBuild({ sight: 8, sixthSense: 8, running: 0 })).toBe(false);
  });
});

/** Two players face to face on open land, with the totems moved next to them. */
function duel(seed = 4) {
  const sim = new Sim(world, seed);
  // Open land that stays level for a bow shot straight ahead (+z).
  let spot = sim.findTotemSpot(world.spawnPoint);
  for (let i = 0; i < 50; i++) {
    const h = world.groundAt(spot);
    const level = [3, 6, 9, 12, 15].every((d) => Math.abs(world.groundAt(v(spot.x, spot.z + d)) - h) < 0.6);
    const open = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].every((d) => world.obstaclesNear(v(spot.x, spot.z + d), 1).length === 0);
    if (level && open) break;
    spot = sim.findTotemSpot(world.spawnPoint);
  }
  const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: spot });
  const b = sim.addPlayer({ name: 'B', color: 0, skills: build, pos: v(spot.x, spot.z + 1.8) });
  a.facing = 0; // toward +z, at B
  b.facing = Math.PI; // toward A
  const totem = (kind: Totem['kind']) => sim.totems.find((t) => t.kind === kind)!;
  return { sim, a, b, totem };
}

function giveQuest(sim: Sim, p: Player, kind: 'devil' | 'angel', weapon: Weapon = 'sword') {
  const t = sim.totems.find((x) => x.kind === kind)!;
  const keep = { ...p.pos };
  // Away from the others: a devil totem takes everyone who stands at it.
  p.pos = v(p.pos.x + 30, p.pos.z);
  t.pos = v(p.pos.x + 1.5, p.pos.z);
  p.input = { ...emptyInput(), interact: true };
  sim.step(DT);
  p.input = emptyInput();
  p.pos = keep;
  p.readyAt = 0; // skip the short pause after taking a quest
  p.carried = p.item = weapon; // as if bought at a weapon shack
}

describe('totems, quests and combat', () => {
  it("the devil's totem gives a timed quest, then moves away; the weapon you carry stays in hand", () => {
    const { sim, a, totem } = duel();
    const t = totem('devil');
    const before = { ...t.pos };
    t.pos = v(a.pos.x + 1.5, a.pos.z);
    expect(a.item).toBe('slingshot'); // everyone starts with only the slingshot
    a.carried = a.item = 'bow';
    a.input = { ...emptyInput(), interact: true };
    sim.step(DT);
    expect(a.quest?.kind).toBe('devil');
    expect(a.item).toBe('bow');
    expect(t.readyAt).toBeGreaterThan(sim.time);
    expect(dist(t.pos, a.pos)).toBeGreaterThan(5);
    expect(before).toBeTruthy();
    a.input = emptyInput();
    run(sim, DEVIL_QUEST_SECONDS + 0.5);
    expect(a.quest).toBeNull();
    expect(a.item).toBe('bow');
  });

  it('a sword swing is telegraphed, then kills: the victim becomes a ghost', () => {
    const { sim, a, b } = duel();
    b.coins = 5000;
    giveQuest(sim, a, 'devil', 'sword');
    a.input = { ...emptyInput(), use: true, aim: 0 };
    sim.step(DT);
    expect(a.action?.kind).toBe('swing');
    expect(b.ghost).toBe(false);
    run(sim, SWORD_WINDUP + 0.05);
    expect(b.ghost).toBe(true);
    expect(a.coins).toBe(MAX_KILL_LOOT);
    expect(b.coins).toBe(5000 - MAX_KILL_LOOT);
    expect(a.quest?.count).toBe(1);
    // Ghosts cannot pick flowers or be hit again.
    expect(sim.canBeHit(b)).toBe(false);
  });

  it('a kill without a quest makes a ghost, but pays nothing; the ghost comes back with only the slingshot', () => {
    const { sim, a, b } = duel();
    expect(a.item).toBe('slingshot');
    expect(b.item).toBe('slingshot');
    a.carried = a.item = 'sword';
    b.carried = b.item = 'bow';
    a.input = { ...emptyInput(), use: true, aim: 0 };
    sim.step(DT);
    a.input = emptyInput();
    run(sim, SWORD_WINDUP + 0.05);
    expect(b.ghost).toBe(true);
    expect(b.item).toBeNull();
    expect(a.coins).toBe(0);
  });

  it('an angel is paid for killing a devil, and only a devil', () => {
    const { sim, a, b } = duel();
    giveQuest(sim, a, 'angel', 'sword');
    a.input = { ...emptyInput(), use: true, aim: 0 };
    sim.step(DT);
    a.input = emptyInput();
    run(sim, SWORD_WINDUP + 0.05);
    expect(b.ghost).toBe(true);
    expect(a.coins).toBe(0); // b was no devil

    const d = duel(9);
    giveQuest(d.sim, d.a, 'angel', 'sword');
    giveQuest(d.sim, d.b, 'devil');
    d.b.coins = COINS_PER_DEVIL;
    d.a.input = { ...emptyInput(), use: true, aim: 0 };
    d.sim.step(DT);
    d.a.input = emptyInput();
    run(d.sim, SWORD_WINDUP + 0.05);
    expect(d.b.ghost).toBe(true);
    expect(d.a.coins).toBe(COINS_PER_DEVIL);
    expect(d.a.quest?.count).toBe(1);
  });

  it('arrows arc to come down at the aimed distance', () => {
    const { sim, a, b } = duel();
    giveQuest(sim, a, 'devil', 'bow');
    b.pos = v(a.pos.x, a.pos.z + 12);
    a.input = { ...emptyInput(), use: true, aim: 0, aimDist: 12 };
    run(sim, BOW_DRAW + 0.05);
    expect(sim.arrows.length).toBe(1);
    const arrow = sim.arrows[0];
    // It climbs faster than the straight line to the target would: an arc.
    const endY = world.groundAt(b.pos) + 1.1;
    const remaining = (12 - arrow.traveled) / ARROW_SPEED;
    expect(arrow.vy).toBeGreaterThan((endY - arrow.y) / remaining + 1);
    run(sim, 0.2 + 12 / ARROW_SPEED);
    expect(b.ghost).toBe(true);

    // Aimed much further: it sails over the head of someone close by.
    const far = duel(5);
    giveQuest(far.sim, far.a, 'devil', 'bow');
    far.b.pos = v(far.a.pos.x, far.a.pos.z + 12);
    far.a.input = { ...emptyInput(), use: true, aim: 0, aimDist: 40 };
    run(far.sim, BOW_DRAW + 0.05 + 14 / ARROW_SPEED);
    expect(far.b.ghost).toBe(false);
  });

  it('the sword chains a slash, a backhand and an overhead finisher', () => {
    const { sim, a, b } = duel();
    giveQuest(sim, a, 'devil', 'sword');
    b.pos = v(a.pos.x + 30, a.pos.z); // nobody to hit: just the combo
    const steps: number[] = [];
    for (let i = 0; i < 4; i++) {
      a.input = { ...emptyInput(), use: true, aim: 0 };
      sim.step(DT);
      steps.push(a.action?.step ?? -1);
      a.input = emptyInput();
      run(sim, (a.action ? a.action.end - sim.time : 0) + SWORD_RECOVER + DT);
      if (i === 2) run(sim, SWORD_FINISHER_RECOVER);
    }
    expect(steps).toEqual([0, 1, 2, 0]);
  });

  it('a ghost comes back at a revival totem, which then moves elsewhere', () => {
    const { sim, a, b } = duel();
    giveQuest(sim, a, 'devil', 'sword');
    a.input = { ...emptyInput(), use: true, aim: 0 };
    run(sim, SWORD_WINDUP + 0.1);
    expect(b.ghost).toBe(true);
    // Ghosts cannot take quests: only revenge, and this one has none to take.
    b.revengeOn = null;
    const devil = sim.totems.find((t) => t.kind === 'devil')!;
    devil.pos = v(b.pos.x - 1.5, b.pos.z);
    devil.readyAt = 0;
    b.input = { ...emptyInput(), interact: true };
    sim.step(DT);
    expect(b.quest).toBeNull();
    expect(b.ghost).toBe(true);
    const t = sim.totems.find((x) => x.kind === 'revive')!;
    t.pos = v(b.pos.x + 1.5, b.pos.z);
    const at = { ...t.pos };
    sim.step(DT);
    expect(b.ghost).toBe(false);
    expect(b.item).toBe('slingshot'); // the weapon was lost with the death
    expect(b.carried).toBeNull();
    expect(dist(t.pos, at)).toBeGreaterThan(5);
    expect(t.readyAt).toBeGreaterThan(sim.time);
    // Just revived: safe for a moment.
    expect(sim.canBeHit(b)).toBe(false);
  });
});

describe('landscape', () => {
  it('has streams with bridges, boulders, trees and bushes', () => {
    expect(world.streams.length).toBe(2);
    expect(world.bridges.length).toBeGreaterThan(3);
    expect(world.boulders.length).toBeGreaterThan(50);
    expect(world.trees.length).toBeGreaterThan(200);
    expect(world.bushes.length).toBeGreaterThan(300);
  });

  it('water blocks walking except on bridges, and paths use the bridges', () => {
    const b = world.bridges[0];
    expect(world.isWater(b.center)).toBe(true);
    expect(world.blocked(b.center)).toBe(false);
    const nav = new NavGrid(world);
    const a = { x: b.center.x - b.dir.x * 12, z: b.center.z - b.dir.z * 12 };
    const c = { x: b.center.x + b.dir.x * 12, z: b.center.z + b.dir.z * 12 };
    const path = nav.findPath(a, c);
    expect(path).not.toBeNull();
    // Every leg of the path stays out of the water.
    let prev = a;
    for (const p of path!) {
      for (let t = 0; t <= 1; t += 0.05) {
        const q = { x: prev.x + (p.x - prev.x) * t, z: prev.z + (p.z - prev.z) * t };
        expect(world.blocked(q)).toBe(false);
      }
      prev = p;
    }
  });
});

describe('the map wraps around', () => {
  const H = world.halfSize;
  /** A row (z) where the land at the east and west edges is dry, open and fairly flat. */
  function seamRow() {
    for (let z = -H + 5; z < H - 5; z += 1) {
      const pts = [-H + 0.5, -H + 3, -H + 8, H - 0.5, H - 3, H - 8].map((x) => v(x, z));
      if (pts.some((p) => world.blocked(p) || world.obstaclesNear(p, 1.5).length > 0)) continue;
      const hs = pts.map((p) => world.groundAt(p));
      if (Math.max(...hs) - Math.min(...hs) < 1) return z;
    }
    throw new Error('no open land at the seam');
  }

  it('has no seam in the landscape', () => {
    for (let k = -H; k < H; k += 7.3) {
      expect(Math.abs(world.terrainAt(H - 0.001, k) - world.terrainAt(-H, k))).toBeLessThan(0.05);
      expect(Math.abs(world.terrainAt(k, H - 0.001) - world.terrainAt(k, -H))).toBeLessThan(0.05);
      expect(world.isWater(v(H - 0.001, k))).toBe(world.isWater(v(-H, k)));
    }
    // Distances and directions take the short way across the edge.
    expect(dist(v(H - 1, 0), v(-H + 1, 0))).toBeCloseTo(2);
  });

  it('walking off the east edge brings you back in from the west', () => {
    const sim = new Sim(world, 3);
    const z = seamRow();
    const p = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: v(H - 2, z) });
    p.input = { ...emptyInput(), move: v(1, 0) };
    run(sim, 1.5);
    expect(p.pos.x).toBeLessThan(-H + 6);
    expect(p.pos.x).toBeGreaterThanOrEqual(-H);
  });

  it('a sword reaches someone just across the edge, and an arrow flies over it', () => {
    const z = seamRow();
    const sim = new Sim(world, 4);
    const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: v(H - 0.9, z) });
    const b = sim.addPlayer({ name: 'B', color: 0, skills: build, pos: v(-H + 0.9, z) });
    a.facing = Math.PI / 2; // east, toward B on the far side of the edge
    giveQuest(sim, a, 'devil', 'sword');
    a.input = { ...emptyInput(), use: true, aim: Math.PI / 2 };
    sim.step(DT);
    run(sim, SWORD_WINDUP + 0.05);
    expect(b.ghost).toBe(true);

    const s2 = new Sim(world, 4);
    const archer = s2.addPlayer({ name: 'A', color: 0, skills: build, pos: v(H - 6, z) });
    const target = s2.addPlayer({ name: 'B', color: 0, skills: build, pos: v(-H + 4, z) });
    giveQuest(s2, archer, 'devil', 'bow');
    archer.input = { ...emptyInput(), use: true, aim: Math.PI / 2, aimDist: 10 };
    run(s2, BOW_DRAW + 0.05 + 10 / ARROW_SPEED + 0.3);
    expect(target.ghost).toBe(true);
  });

  it('bots find their way across the edge', () => {
    const z = seamRow();
    const nav = new NavGrid(world);
    const path = nav.findPath(v(H - 8, z), v(-H + 8, z));
    expect(path).not.toBeNull();
    let len = 0;
    let prev = v(H - 8, z);
    for (const p of path!) {
      len += dist(prev, p);
      prev = p;
    }
    expect(len).toBeLessThan(40); // the short way, not 300 m back across the map
  });
});

describe('AI players', () => {
  it('bots find the blooms by themselves and pick flowers, also together', () => {
    // Three games, since who happens to meet whom is a matter of chance.
    let picked = 0;
    let shared = 0;
    for (const seed of [5, 6, 7]) {
      const sim = new Sim(world, seed);
      const ai = new AIDirector(sim, 11);
      populate(sim, ai, { humanName: 'Remy', humanSkills: build, bots: 6 });
      run(sim, 400, () => {
        ai.update(DT);
        const pickers = sim.players.filter((p) => p.pickTarget !== null).map((p) => sim.bloomOf(p)?.id);
        if (new Set(pickers).size < pickers.length) shared += DT;
      });
      picked += sim.players.reduce((n, p) => n + p.stats.picked, 0);
    }
    expect(picked / 3).toBeGreaterThan(40);
    expect(shared).toBeGreaterThan(0);
  }, 120000);

  it('a bot that sees someone picking knows where the flowers are, and not otherwise', () => {
    const sim = new Sim(world, 3, { blooms: 1 });
    const f = sim.growingFlowers().find((x) => !x.hidden)!;
    const ai = new AIDirector(sim, 11);
    const picker = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: f.pos });
    const blind = { sight: 0, sixthSense: 0, running: 0 };
    // Far enough not to see any flower itself.
    const bot = sim.addPlayer({ name: 'B', color: 0, skills: blind, pos: { ...f.pos } });
    for (let k = 0; k < 64; k++) {
      const pos = wrap(add(f.pos, scale(fromHeading((k / 64) * Math.PI * 2), 33)));
      if (!sim.growingFlowers().some((x) => sim.canSee({ ...bot, pos }, x)) && !world.blocked(pos)) bot.pos = pos;
    }
    expect(sim.growingFlowers().some((x) => sim.canSee(bot, x))).toBe(false);
    const brain = ai.add(bot, BOT_TYPES.hermit);
    const look = () => {
      bot.facing = heading(sub(f.pos, bot.pos));
      for (let i = 0; i < 15; i++) brain.update(DT);
    };
    look();
    expect(brain.clue).toBeNull();
    picker.pickTarget = f.id;
    look();
    expect(dist(brain.clue!.pos, picker.pos)).toBeLessThan(0.1);
  });

  it('bots never idle: they take quests, fight, and come back from the dead', () => {
    // Three games: how many quests, kills and flowers one game has is largely luck (on 12 of 32 seeds, bots take
    // three quests or fewer), so those are averaged.
    const seeds = [5, 6, 7];
    const total = { quest: 0, kill: 0, picked: 0 };
    for (const seed of seeds) {
      const sim = new Sim(new World(7), seed);
      const ai = new AIDirector(sim, 11);
      const human = populate(sim, ai, { humanName: 'Remy', humanSkills: build, bots: 6 });
      const seen: Record<string, number> = {};
      const log = sim.log.bind(sim);
      sim.log = (type, ...rest) => {
        // (Someone who takes a law totem is after a killer too, but was no ghost.)
        const what = type === 'revenge' && rest[0].includes('swore revenge') ? 'sworn' : type;
        seen[what] = (seen[what] ?? 0) + 1;
        log(type, ...rest);
      };
      // How long each bot has been standing idle (not moving, picking, fighting or hiding).
      const idle = new Map<number, number>();
      let longestIdle = 0;
      const ghostTime = new Map<number, number>();
      let longestGhost = 0;
      run(sim, 900, () => {
        ai.update(DT);
        human.pos = v(150, 150); // out of the way
        for (const p of sim.players) {
          if (p.isHuman) continue;
          // Waiting for the ball at a keep-up field, hiding, keeping still for a ritual, waiting for a
          // survival to start, guarding your survival group or staring at a bush someone may hide in
          // is playing, not idling.
          const brain = ai.brainFor(p.id);
          const mode = brain?.mode;
          const staring = brain?.search?.staring != null; // a devil staring at a hiding place
          // (Or watching a scattered flock of pigeons circle, waiting for it to land.)
          const flockUp =
            mode === 'shoot' &&
            sim.ranges.some(
              (r) =>
                !!r.game &&
                dist(p.pos, r.arena.center) < r.arena.radius + 20 &&
                r.game.pigeonIds.some((id) => {
                  const c = sim.pigeon(id);
                  return c?.state === 'sky' || (c?.state === 'flying' && !c.leaving);
                }),
            );
          // (Or waiting for the human they just invited to hunt deer with them.)
          const invited = mode === 'herd' && brain?.team?.phase === 'gather' && brain.team.invited.size > 0;
          const waiting = staring || flockUp || invited || mode === 'ball' || mode === 'survive' || (mode === 'totem' && !!sim.gatheringNear(p));
          const still = Math.hypot(p.vel.x, p.vel.z) < 0.3 && p.pickTarget === null && !p.action && !waiting && !p.sneaking && !p.ritual;
          const t = still ? (idle.get(p.id) ?? 0) + DT : 0;
          idle.set(p.id, t);
          longestIdle = Math.max(longestIdle, t);
          const g = p.ghost ? (ghostTime.get(p.id) ?? 0) + DT : 0;
          ghostTime.set(p.id, g);
          longestGhost = Math.max(longestGhost, g);
        }
      });
      // Bots always head somewhere to earn coins. (A devil with a crossbow stands still for 3.4 s to reload.)
      expect(longestIdle).toBeLessThan(4);
      const bots = sim.players.filter((p) => !p.isHuman);
      total.quest += seen.quest ?? 0;
      total.kill += seen.kill ?? 0;
      total.picked += bots.reduce((n, p) => n + p.stats.picked, 0);
      // Every ghost came back, at a revival totem or for revenge at a judge totem, except those still on the way.
      const ghosts = sim.players.filter((p) => p.ghost).length;
      expect((seen.revive ?? 0) + (seen.sworn ?? 0)).toBe((seen.kill ?? 0) - ghosts);
      // (60 s was right at the edge: some seeds already took 59.9 s before bots started hiding.)
      expect(longestGhost).toBeLessThan(75);
    }
    // (Over 12 other seeds it is about 2.7 a game.)
    expect(total.quest / seeds.length).toBeGreaterThan(1.5);
    expect(total.kill / seeds.length).toBeGreaterThan(2);
    // Fighting does not crowd out the sport. (About 300 a game on average, but it swings a lot between seeds.)
    expect(total.picked / seeds.length).toBeGreaterThan(150);
  }, 90000);

});

describe('keep-up', () => {
  function field() {
    // A game whose first field has no tree where the passes come down.
    const sim = new Sim(world, 1);
    const f = sim.fields[0];
    const c = f.arena.center;
    const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: v(c.x + 1, c.z) });
    const b = sim.addPlayer({ name: 'B', color: 0, skills: build, pos: v(c.x + 1, c.z + 50) });
    return { sim, f, c, a, b };
  }

  /** Seconds until a ball is down at catching height where it is headed. */
  function timeLeft(sim: Sim, ball: Ball) {
    const ty = sim.world.groundAt(ball.target) + BALL_CATCH_HEIGHT;
    if (ball.vy >= 0) return Infinity;
    return (ball.vy + Math.sqrt(ball.vy * ball.vy + 2 * BALL_GRAVITY * (ball.y - ty))) / BALL_GRAVITY;
  }

  /**
   * Puts a player where the ball comes down, facing a heading, jumps into it on time, and runs
   * until it is touched or dropped. With jump false the player just stands there.
   */
  function jumpInto(sim: Sim, f: BallField, ball: Ball, p: Player, face: number, jump = true) {
    const flight = () => `${ball.lastTouch}:${ball.streak}`;
    const key = flight();
    p.pos = { ...ball.target };
    let jumped = false;
    for (let i = 0; i < 300 && f.balls.includes(ball) && flight() === key; i++) {
      const go = jump && !jumped && timeLeft(sim, ball) <= 0.3;
      if (go) jumped = true;
      p.input = { ...emptyInput(), face, jump: go };
      sim.step(DT);
    }
    p.input = emptyInput();
  }

  /** A asks the post for a ball and jumps into it to serve it toward heading 0 (+z). */
  function serve(sim: Sim, f: BallField, a: Player): Ball {
    a.input = { ...emptyInput(), interact: true, face: 0 };
    sim.step(DT);
    const ball = f.balls.at(-1)!;
    jumpInto(sim, f, ball, a, 0);
    expect(ball.lastTouch).toBe(a.id);
    return ball;
  }

  it('has keep-up fields on open ground, each with a full reserve of balls', () => {
    const sim = new Sim(world, 3);
    expect(sim.fields.length).toBe(BALL_FIELDS);
    for (const f of sim.fields) {
      expect(sim.world.blocked(f.arena.center)).toBe(false);
      expect(f.reserve).toBe(BALL_RESERVE);
      expect(f.balls).toEqual([]);
    }
  });

  it('a post does not keep anyone from building, and makes way once its balls are down', () => {
    const { sim, f, a, c } = field();
    const post = { ...c };
    serve(sim, f, a);
    a.pos = v(c.x + 30, c.z);
    sim.totems.length = sim.golfCourses.length = 0;
    expect(sim.spotProblem(post, 'melee')).toBeNull();
    sim.placeShack('melee', v(post.x + 5, post.z), 0, a);
    sim.step(DT);
    // The ball in the air is played out, but there are no more.
    expect(f.balls.length).toBe(1);
    expect(f.arena.center).toEqual(post);
    a.pos = v(post.x + 1, post.z);
    expect(sim.servable(a)).toBeUndefined();
    for (let i = 0; i < 100 && f.balls.length; i++) sim.step(DT);
    sim.step(DT);
    expect(dist(f.arena.center, post)).toBeGreaterThan(TOWN_REACH - 5);
    expect(f.reserve).toBe(BALL_RESERVE);
    expect(sim.events.some((e) => e.type === 'post' && /made way/.test(e.text))).toBe(true);
  });

  it('posts settle away from shops and town squares', () => {
    const { sim, a } = field();
    const rng = new Rng(3);
    for (let i = 0; i < 12; i++) sim.placeShack(i % 3 ? 'melee' : 'town', sim.world.findLand(rng, v(0, 0), 0, 120), 0, a);
    sim.fields.length = sim.ranges.length = sim.crowns.length = 0;
    for (let i = 0; i < 40; i++) {
      const at = sim.findFieldSite(rng)!.center;
      expect(Math.min(...sim.shacks.filter((s) => s.owner >= 0).map((s) => dist(s.pos, at)))).toBeGreaterThan(TOWN_REACH);
    }
  });

  it('the post tosses a ball up in front of you; standing, nobody touches it', () => {
    const { sim, f, a } = field();
    a.input = { ...emptyInput(), interact: true, face: 0 };
    sim.step(DT);
    expect(f.balls.length).toBe(1);
    expect(f.reserve).toBe(BALL_RESERVE - 1);
    const ball = f.balls[0];
    expect(ball.lastTouch).toBe(-1);
    expect(dist(ball.target, v(a.pos.x, a.pos.z + BALL_TOSS_DIST))).toBeLessThan(0.1);
    jumpInto(sim, f, ball, a, 0, false);
    expect(f.balls.length).toBe(0); // it came down on A's head and fell to the ground
    expect(sim.events.at(-1)?.type).toBe('drop');
  });

  it('jumping into a fresh ball serves it a pass away where you face, for no coins yet', () => {
    const { sim, f, a } = field();
    const from = { ...f.arena.center };
    const ball = serve(sim, f, a);
    expect(a.coins).toBe(0);
    expect(ball.streak).toBe(0);
    // About a pass away, scattered a little in distance and direction (heading 0 points along +z).
    const d = dist(ball.target, a.pos);
    expect(d).toBeGreaterThanOrEqual(BALL_PASS_DIST * (1 - BALL_SCATTER_DIST) - 0.3);
    expect(d).toBeLessThanOrEqual(BALL_PASS_DIST * (1 + BALL_SCATTER_DIST) + 0.3);
    const off = Math.atan2(ball.target.x - a.pos.x, ball.target.z - a.pos.z);
    expect(Math.abs(off)).toBeLessThanOrEqual(BALL_SCATTER_ANGLE + 0.05);
    // The server cannot touch it again, even jumping.
    jumpInto(sim, f, ball, a, 0);
    expect(f.balls.length).toBe(0);
    expect(dist(f.arena.center, from)).toBe(0);
  });

  it('a catch pays passer and catcher the same: x1, x2, then capped at x3', () => {
    const { sim, f, a, b } = field();
    const ball = serve(sim, f, a);
    const paid: number[] = [];
    let before = 0;
    // A and B pass it back and forth: each faces back the way the ball came.
    for (let i = 0; i < 5; i++) {
      const catcher = i % 2 === 0 ? b : a;
      const back = Math.atan2(-ball.vel.x, -ball.vel.z);
      jumpInto(sim, f, ball, catcher, back);
      expect(f.balls).toContain(ball);
      paid.push(a.coins + b.coins - before);
      before = a.coins + b.coins;
    }
    // Both get the same each catch, so the pair earns twice the pass value.
    expect(paid).toEqual([1, 2, 3, 3, 3].map((m) => 2 * m * COINS_PER_PASS));
    expect(a.coins).toBe(b.coins);
    expect(ballMultiplier(10)).toBe(MAX_STREAK_MULTIPLIER);
  });

  it('one ball per jump: of two balls coming down together, a jump touches only one', () => {
    const { sim, f, a } = field();
    a.input = { ...emptyInput(), interact: true, face: 0 };
    sim.step(DT);
    const one = f.balls[0];
    const two: Ball = { ...one, id: 999, pos: { ...one.pos }, vel: { ...one.vel }, target: { ...one.target }, earned: {} };
    two.y -= 0.05; // just below the first
    f.balls.push(two);
    jumpInto(sim, f, one, a, 0);
    run(sim, 2);
    const touched = [one, two].filter((x) => x.lastTouch === a.id);
    expect(touched.length).toBe(1);
  });

  it('the post hands out balls with a short delay, and moves when its reserve is used up', () => {
    const { sim, f, a } = field();
    a.input = { ...emptyInput(), interact: true, face: 0 };
    sim.step(DT);
    expect(f.balls.length).toBe(1);
    run(sim, BALL_DISPENSE_DELAY - 0.1, () => (a.input = { ...emptyInput(), interact: true, face: 0 }));
    expect(f.balls.length).toBe(1); // not yet
    run(sim, 0.2, () => (a.input = { ...emptyInput(), interact: true, face: 0 }));
    expect(f.balls.length).toBe(2); // two in the air at once
    expect(f.reserve).toBe(BALL_RESERVE - 2);
    // A drop loses only that ball.
    a.input = emptyInput();
    a.pos = v(a.pos.x + 30, a.pos.z);
    const first = f.balls[0];
    while (f.balls.includes(first)) sim.step(DT);
    expect(f.balls.length).toBe(1);
    // The last ball of the reserve: once it is down, the post moves elsewhere with a full reserve.
    const from = { ...f.arena.center };
    f.reserve = 1;
    run(sim, BALL_DISPENSE_DELAY);
    a.pos = v(from.x + 1, from.z);
    a.input = { ...emptyInput(), interact: true, face: 0 };
    sim.step(DT);
    a.input = emptyInput();
    expect(f.reserve).toBe(0);
    run(sim, 3);
    expect(f.balls.length).toBe(0);
    expect(dist(f.arena.center, from)).toBeGreaterThan(30);
    expect(f.reserve).toBe(BALL_RESERVE);
    expect(sim.events.some((e) => e.type === 'post')).toBe(true);
    expect(sim.world.blocked(f.arena.center)).toBe(false);
  });

  it('a bystander can intercept: anyone but the last toucher may catch', () => {
    const { sim, f, a, b } = field();
    const c = sim.addPlayer({ name: 'C', color: 0, skills: build, pos: v(0, 0) });
    const ball = serve(sim, f, a);
    a.pos = v(a.pos.x + 40, a.pos.z); // out of the way: B passes to whoever is there
    jumpInto(sim, f, ball, b, Math.PI);
    jumpInto(sim, f, ball, c, 0); // C was never in the rally, and still keeps it going
    expect(ball.streak).toBe(2);
    expect(c.coins).toBe(2 * COINS_PER_PASS);
    expect(b.coins).toBe(COINS_PER_PASS + 2 * COINS_PER_PASS);
  });

  it('bots serve on their own: an idle human, even at the post, does not hold them up', () => {
    const sim = new Sim(world, 3);
    const ai = new AIDirector(sim, 21);
    const human = populate(sim, ai, { humanName: 'Remy', humanSkills: build, bots: 4 });
    const f = sim.fields[0];
    const c = f.arena.center;
    // Bots start on their waiting spots around the post, and play keep-up there.
    for (const p of sim.players) {
      if (p.isHuman) continue;
      p.pos = { x: c.x + Math.sin(p.id * 2.39996) * 6, z: c.z + Math.cos(p.id * 2.39996) * 6 };
      ai.brainFor(p.id)!.goal = { kind: 'ball', field: f };
    }
    let servedBy: number | null = null;
    run(sim, 15, () => {
      human.pos = v(c.x + 1.5, c.z); // right at the post, idle: the bots do not wait for it
      ai.update(DT);
      for (const b of f.balls) if (b.lastTouch >= 0 && servedBy === null) servedBy = b.lastTouch;
    });
    expect(servedBy).not.toBeNull();
    expect(servedBy).not.toBe(human.id);
  });

  it('bots jump to keep balls up and pass them around, several at once in a crowd', () => {
    const sim = new Sim(world, 3);
    const ai = new AIDirector(sim, 21);
    const human = populate(sim, ai, { humanName: 'Remy', humanSkills: build, bots: 6 });
    human.pos = v(150, 150);
    const f = sim.fields[0];
    const bots = sim.players.filter((p) => !p.isHuman);
    for (const p of bots) p.pos = sim.world.findLand(new Rng(p.id), f.arena.center, 3, 8);
    let catches = 0;
    let longest = 0;
    let most = 0;
    const seen = new Map<number, number>();
    run(sim, 120, () => {
      for (const p of bots) ai.brainFor(p.id)!.goal = { kind: 'ball', field: f };
      ai.update(DT);
      for (const g of sim.fields) {
        if (g === f) most = Math.max(most, g.balls.length);
        for (const b of g.balls) {
          if (b.streak > (seen.get(b.id) ?? 0)) catches++;
          longest = Math.max(longest, b.streak);
          seen.set(b.id, b.streak);
        }
      }
    });
    console.log(`keep-up: ${catches} catches, longest rally ${longest}, at most ${most} balls at once`);
    expect(catches).toBeGreaterThan(10);
    expect(longest).toBeGreaterThanOrEqual(3);
    expect(most).toBeGreaterThanOrEqual(2);
  });
});
