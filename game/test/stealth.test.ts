import { describe, expect, it } from 'vitest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import {
  add,
  dist,
  heading,
  sub,
  v,
  Vec2,
} from '../src/sim/math';
import {
  emptyInput,
  Player,
  Sim,
  SNEAK_WIDTH_BUSH,
  SNEAK_WIDTH_MOVING,
  SNEAK_WIDTH_STILL,
  SNEAK_WIDTH_TREE,
  SPOT_GRACE,
  SPOT_SECONDS,
} from '../src/sim/sim';
import { WALK_SPEED } from '../src/sim/skills';
import { Bush, World } from '../src/sim/world';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function run(sim: Sim, seconds: number, each?: () => void) {
  for (let t = 0; t < seconds; t += DT) {
    each?.();
    sim.step(DT);
  }
}

/** Open, dry ground: nothing to hide behind within r. */
function open(sim: Sim, p: Vec2, r: number) {
  const w = sim.world;
  return !w.blocked(p) && w.obstaclesNear(p, r).length === 0 && w.bushesNear(p, r + 2).length === 0;
}

/** A bush on dry land with open ground around it, and an open spot `away` meters from it. */
function lonelyBush(sim: Sim, away: number): { bush: Bush; far: Vec2 } {
  const w = sim.world;
  for (const bush of w.bushes) {
    if (w.blocked(bush.pos) || w.obstaclesNear(bush.pos, 4).length > 0 || w.bushesNear(bush.pos, 6).length > 1) continue;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const far = add(bush.pos, v(Math.sin(a) * away, Math.cos(a) * away));
      if (open(sim, far, 3)) return { bush, far };
    }
  }
  throw new Error('no lonely bush');
}

function arm(p: Player) {
  p.item = 'sword';
  p.quest = { kind: 'devil', until: 1e9, count: 0 };
}

describe('sneaking', () => {
  it('is slower than walking, and you cannot sprint while sneaking', () => {
    const sim = new Sim(world, 3);
    const start = world.findLand({ next: () => 0.5, range: (a: number, b: number) => (a + b) / 2 } as never, world.spawnPoint, 0, 1);
    const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: start });
    a.input = { ...emptyInput(), move: v(1, 0), sneak: true, sprint: true };
    run(sim, 1);
    expect(a.sneaking).toBe(true);
    expect(a.sprinting).toBe(false);
    expect(Math.hypot(a.vel.x, a.vel.z)).toBeLessThan(WALK_SPEED * 0.9);
  });

  it('a sneaker is hidden better standing still, in a bush or by a tree', () => {
    const sim = new Sim(world, 3);
    const { bush, far } = lonelyBush(sim, 9);
    const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: far });
    sim.step(DT);
    expect(a.hideWidth).toBeNull();
    a.input = { ...emptyInput(), move: v(0.01, 0), sneak: true };
    run(sim, 0.2);
    expect(a.hideWidth).toBe(SNEAK_WIDTH_MOVING);
    a.input = { ...emptyInput(), sneak: true };
    run(sim, 1);
    expect(a.hideWidth).toBe(SNEAK_WIDTH_STILL);
    a.pos = { ...bush.pos };
    run(sim, 1);
    expect(a.cover).toBe('bush');
    expect(a.hideWidth).toBe(SNEAK_WIDTH_BUSH);
    const tree = world.trees.find((t) => !world.blocked(add(t.pos, v(t.trunkRadius + 0.6, 0))) && world.bushesNear(t.pos, 5).length === 0)!;
    a.pos = add(tree.pos, v(tree.trunkRadius + 0.6, 0));
    run(sim, 1);
    expect(a.cover).toBe('tree');
    expect(a.hideWidth).toBe(SNEAK_WIDTH_TREE);
  });

  /** A sneaker A keeping still in the open, and a watcher B `d` m away, not looking at A. */
  function stillSneaker(d: number) {
    const sim = new Sim(world, 3);
    const { far } = lonelyBush(sim, 9);
    const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: far });
    const b = sim.addPlayer({ name: 'B', color: 0, skills: build, pos: add(far, v(0, d)) });
    b.facing = heading(sub(a.pos, b.pos)) + Math.PI;
    a.input = { ...emptyInput(), sneak: true };
    run(sim, SPOT_GRACE + 1);
    expect(a.hideWidth).toBe(SNEAK_WIDTH_STILL);
    expect(sim.canSeePlayer(b, a)).toBe(false);
    expect(sim.canSeePlayer(a, b)).toBe(true); // B is not sneaking
    /** Point B's view this many meters to the side of A. */
    const look = (side: number) => (b.facing = heading(sub(a.pos, b.pos)) + Math.atan2(side, dist(a.pos, b.pos)));
    return { sim, a, b, look };
  }

  it('a sneaker is spotted only by looking right at them, long enough', () => {
    const { sim, a, b, look } = stillSneaker(20);
    look(0.1);
    run(sim, SPOT_SECONDS - 0.2);
    expect(sim.canSeePlayer(b, a)).toBe(false);
    run(sim, 0.3);
    expect(sim.canSeePlayer(b, a)).toBe(true);
    // Looking away: still seen for a moment, then lost.
    look(5);
    run(sim, SPOT_GRACE - 0.2);
    expect(sim.canSeePlayer(b, a)).toBe(true);
    run(sim, 0.3);
    expect(sim.canSeePlayer(b, a)).toBe(false);
    // Looking a little too far to the side never finds them.
    look(SNEAK_WIDTH_STILL + 0.1);
    run(sim, SPOT_SECONDS + 1);
    expect(sim.canSeePlayer(b, a)).toBe(false);
    // Better Sight needs less precision.
    b.skills = { ...build, sight: 8 };
    run(sim, SPOT_SECONDS + 0.1);
    expect(sim.canSeePlayer(b, a)).toBe(true);
  });

  it('a quick look around finds nobody, and looking away starts the count over', () => {
    const { sim, a, b, look } = stillSneaker(10);
    const base = b.facing;
    run(sim, 6, () => (b.facing = base + sim.time * 2)); // turning round and round
    expect(sim.canSeePlayer(b, a)).toBe(false);
    look(0);
    run(sim, SPOT_SECONDS - 0.5);
    look(3);
    run(sim, 0.1);
    look(0);
    run(sim, SPOT_SECONDS - 0.5);
    expect(sim.canSeePlayer(b, a)).toBe(false);
  });

  it('close by, a glance is wide; far away it must be precise', () => {
    // 0.5 m to the side is within reach of a still sneaker 3 m off, at an angle of about 10 degrees...
    const near = stillSneaker(3);
    near.b.facing = heading(sub(near.a.pos, near.b.pos)) + 0.17;
    run(near.sim, SPOT_SECONDS + 0.1);
    expect(near.sim.canSeePlayer(near.b, near.a)).toBe(true);
    // ...but the same angle 30 m off misses by 5 m.
    const far = stillSneaker(30);
    far.b.facing = heading(sub(far.a.pos, far.b.pos)) + 0.17;
    run(far.sim, SPOT_SECONDS + 0.1);
    expect(far.sim.canSeePlayer(far.b, far.a)).toBe(false);
  });

  it('right next to you, a sneaker is spotted anywhere in view, but not in the blind spot behind', () => {
    const side = stillSneaker(1);
    side.b.facing = heading(sub(side.a.pos, side.b.pos)) + (100 * Math.PI) / 180;
    run(side.sim, SPOT_SECONDS + 0.1);
    expect(side.sim.canSeePlayer(side.b, side.a)).toBe(true);
    const behind = stillSneaker(1);
    behind.b.facing = heading(sub(behind.a.pos, behind.b.pos)) + (130 * Math.PI) / 180;
    run(behind.sim, SPOT_SECONDS + 1);
    expect(behind.sim.canSeePlayer(behind.b, behind.a)).toBe(false);
  });

  it('someone in view who starts sneaking stays seen while you keep looking', () => {
    const sim = new Sim(world, 3);
    const { far } = lonelyBush(sim, 9);
    const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: far });
    const b = sim.addPlayer({ name: 'B', color: 0, skills: build, pos: add(far, v(0, 8)) });
    b.facing = heading(sub(a.pos, b.pos));
    a.input = { ...emptyInput(), sneak: true };
    for (let t = 0; t < 2; t += DT) {
      sim.step(DT);
      expect(sim.canSeePlayer(b, a)).toBe(true);
    }
  });

  it('attacking gives a sneaker away', () => {
    const sim = new Sim(world, 3);
    const { far } = lonelyBush(sim, 9);
    const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: far });
    arm(a);
    a.input = { ...emptyInput(), sneak: true };
    run(sim, 1);
    expect(a.hideWidth).toBe(SNEAK_WIDTH_STILL);
    a.input = { ...emptyInput(), sneak: true, use: true };
    sim.step(DT);
    expect(a.action?.kind).toBe('swing');
    expect(a.hideWidth).toBeNull();
  });
});

describe('devils hunting sneakers', () => {
  it('a devil that loses sight of someone searches the cover nearby and finds them', () => {
    const sim = new Sim(world, 3, { blooms: 1, shootSpots: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 1 } });
    const { bush, far } = lonelyBush(sim, 9);
    const ai = new AIDirector(sim, 4);
    const prey = sim.addPlayer({ name: 'Prey', color: 0, skills: build, pos: far, isHuman: true });
    const devil = sim.addPlayer({ name: 'Devil', color: 0, skills: build, pos: add(far, v(0.01, 16)) });
    prey.coins = 500; // worth hunting
    while (sim.world.blocked(devil.pos)) devil.pos = add(devil.pos, v(1, 0));
    arm(devil);
    const brain = ai.add(devil, BOT_TYPES['lone wolf']);
    // The devil sees the prey standing in the open.
    run(sim, 0.5, () => ai.update(DT));
    expect(brain.sightings.has(prey.id)).toBe(true);
    // The prey slips into the bush and keeps still.
    prey.pos = { ...bush.pos };
    prey.input = { ...emptyInput(), sneak: true };
    sim.step(DT);
    // The devil glanced away just then, so it did not keep its eyes on the prey.
    delete devil.watching[prey.id];
    delete devil.spotted[prey.id];
    run(sim, 1, () => ai.update(DT));
    expect(prey.hideWidth).toBe(SNEAK_WIDTH_BUSH);
    expect(sim.canSeePlayer(devil, prey)).toBe(false);
    let searched = false;
    let found = -1;
    run(sim, 25, () => {
      ai.update(DT);
      if (brain.search) searched = true;
      if (found < 0 && sim.canSeePlayer(devil, prey)) found = sim.time;
    });
    expect(searched).toBe(true);
    expect(found).toBeGreaterThan(0);
    expect(prey.ghost).toBe(true);
  });

  it('a devil gives up on someone who got away, and does not see through cover from afar', () => {
    const sim = new Sim(world, 3, { blooms: 1, shootSpots: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 1 } });
    const { far } = lonelyBush(sim, 9);
    const ai = new AIDirector(sim, 4);
    const prey = sim.addPlayer({ name: 'Prey', color: 0, skills: build, pos: far, isHuman: true });
    const devil = sim.addPlayer({ name: 'Devil', color: 0, skills: build, pos: add(far, v(0.01, 16)) });
    prey.coins = 500; // worth hunting
    while (sim.world.blocked(devil.pos)) devil.pos = add(devil.pos, v(1, 0));
    arm(devil);
    const brain = ai.add(devil, BOT_TYPES['lone wolf']);
    run(sim, 0.5, () => ai.update(DT));
    // The prey vanishes far away (well out of any search), sneaking and still.
    const hideout = sim.world.findLand({ next: Math.random, range: (a: number, b: number) => a + (b - a) * Math.random() } as never, far, 150, 160);
    prey.pos = hideout;
    prey.input = { ...emptyInput(), sneak: true };
    sim.step(DT);
    delete devil.watching[prey.id]; // it did not see where they went
    delete devil.spotted[prey.id];
    run(sim, 35, () => {
      ai.update(DT);
      prey.pos = hideout;
    });
    expect(prey.ghost).toBe(false);
    expect(brain.sightings.has(prey.id)).toBe(false);
    expect(brain.search).toBeNull();
    expect(dist(devil.pos, hideout)).toBeGreaterThan(20);
  });

  it('a cautious bot sneaks into a bush when it spots someone armed', () => {
    const sim = new Sim(world, 3, { blooms: 1, shootSpots: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 1 } });
    const { bush, far } = lonelyBush(sim, 5);
    const ai = new AIDirector(sim, 4);
    const bot = sim.addPlayer({ name: 'Bot', color: 0, skills: build, pos: far });
    const brain = ai.add(bot, { ...BOT_TYPES.hermit, caution: 1 });
    // A devil stands still some way off, on the other side of the bot from the bush.
    const devil = sim.addPlayer({ name: 'Devil', color: 0, skills: build, pos: add(far, scaleTo(sub2(far, bush.pos), 14)), isHuman: true });
    arm(devil);
    let hid = false;
    run(sim, 8, () => {
      ai.update(DT);
      devil.input = emptyInput();
      if (brain.mode === 'hide') hid = true;
    });
    expect(hid).toBe(true);
    expect(bot.sneaking).toBe(true);
    expect(bot.cover).toBe('bush');
    expect(sim.canSeePlayer(devil, bot)).toBe(false);
  });
});

const sub2 = (a: Vec2, b: Vec2) => v(a.x - b.x, a.z - b.z);
const scaleTo = (a: Vec2, l: number) => {
  const n = Math.hypot(a.x, a.z) || 1;
  return v((a.x / n) * l, (a.z / n) * l);
};
