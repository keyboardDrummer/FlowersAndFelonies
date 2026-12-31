/** Bots that build walls around their towns, and mind the gates (sim/mason.ts). */
import { describe, expect, it } from 'vitest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import {
  MasonLead,
  PLAYERS_FIRST,
  WALL_SHOPS,
  withGates,
} from '../src/sim/mason';
import {
  add,
  dist,
  fromHeading,
  onMap,
  scale,
  sub,
  v,
  Vec2,
} from '../src/sim/math';
import { Player, Sim } from '../src/sim/sim';
import { wallMiddle } from '../src/sim/walls';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const DT = 1 / 60;
const skills = { sight: 4, sixthSense: 4, running: 4 };
const KINDS = ['boots', 'melee', 'ranged'] as const;

function quiet(world: World) {
  const sim = new Sim(world, 5, { storms: [], keepUps: 0, pigeonShoots: 0, totems: { angel: 0, devil: 0 }, blooms: 0 } as never);
  for (const list of [sim.shacks, sim.fields, sim.ranges, sim.crowns, sim.golfCourses, sim.totems, sim.blooms, sim.flowers, sim.deer, sim.mushrooms, sim.curses] as unknown[][]) list.length = 0;
  return sim;
}

// (As big as Frozen Hell was. Elsewhere the bots may hide from the devil at the gates instead of closing them.)
const war = new World(5, undefined, { ...zoneOf('warzone'), halfSize: 200 });
/** Where a ring fits. */
const site: Vec2 = (() => {
  const sim = quiet(war);
  const ann = sim.addPlayer({ name: 'Ann', color: 0, skills });
  for (let z = -150; z < 150; z += 7)
    for (let x = -150; x < 150; x += 7) {
      const c = v(x, z);
      if (war.isWater(c) || war.obstaclesNear(c, 4).length || [0, 2, 4].some((h) => war.isWater(add(c, scale(fromHeading(h), 8))) || war.obstaclesNear(add(c, scale(fromHeading(h), 8)), 3).length)) continue;
      sim.shacks.length = 0;
      const t = sim.placeShack('town', c, 0, ann);
      const gaps = sim.ringGaps(t);
      if (gaps.every((o) => !sim.wallSpotProblem(o)) && sim.wallNet.wouldEnclose(withGates(sim, c, gaps), c)) return c;
    }
  throw new Error('nowhere to build a town');
})();

/** A town in Frozen Hell with shops, and bots who live there. */
function setup({ shops = WALL_SHOPS, bots = 3, coins = 3000, world = war, at = site } = {}) {
  const sim = quiet(world);
  sim.addPlayer({ name: 'Far', color: 5, skills, isHuman: true, pos: onMap(add(at, v(100, 100))) }).ghost = true;
  const ai = new AIDirector(sim, 3);
  const people = Array.from({ length: bots }, (_, i) => {
    const p = sim.addPlayer({ name: `Bot ${i}`, color: i, skills, pos: onMap(add(at, scale(fromHeading(i * 2 + 1), 5))) });
    p.coins = coins;
    p.safeUntil = Infinity;
    // (No duels: those would keep them busy.)
    Object.assign(ai.add(p, { ...BOT_TYPES.artist }), { wantsDuel: () => false });
    return p;
  });
  // (They build none in a game, for now.)
  ai.masons.on = true;
  // (And here they lay no roads and build no more shops: those take them away from home.)
  for (const b of ai.brains) {
    b.keeper.roads = false;
    b.shortages = () => [];
  }
  const town = sim.placeShack('town', at, 0, people[0], [], undefined, 'Annville');
  for (let i = 0; i < shops; i++) sim.placeShack(KINDS[i], onMap(add(at, scale(fromHeading(i * 2), 8))), 0, people[i % bots]);
  // Nothing burns or falls apart meanwhile.
  const run = (seconds: number, until: () => boolean = () => false) => {
    let t = 0;
    for (; t < seconds && !until(); t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
    return t;
  };
  return { sim, ai, people, town, run };
}

const closed = (sim: Sim) => sim.walledIn(site);

describe('bots that build walls', () => {
  it('leave players the time to do it first, and then close the ring together, with gates', () => {
    const { sim, town, people, run } = setup();
    run(PLAYERS_FIRST - 10);
    expect(sim.walls.length).toBe(0);
    // (They are all at home when the time comes.)
    people.forEach((p, i) => (p.pos = onMap(add(site, scale(fromHeading(i * 2 + 1), 13)))));
    const t = run(420, () => sim.walls.length > 0 && !sim.ringGaps(town).some((o) => !sim.wallSpotProblem(o)));
    expect(t).toBeLessThan(400);
    expect(closed(sim)).toBe(true);
    const gates = sim.walls.filter((w) => w.gate);
    expect(gates.length).toBeGreaterThanOrEqual(3);
    expect(gates.every((g) => g.open)).toBe(true);
    expect(new Set(sim.walls.map((w) => w.owner)).size).toBeGreaterThan(1);
    // Everyone can still get in and out.
    expect(sim.canGetTo(people[0], add(site, v(60, 0)))).toBe(true);
  });

  it('build none around a town with few shops, without the coins for all of it, or outside Frozen Hell', () => {
    const calm = new World(5);
    const spot = calm.findLand(new Sim(calm, 1).rng, v(0, 0), 0, 60);
    for (const c of [{ shops: WALL_SHOPS - 1 }, { coins: 300 }, { world: calm, at: spot }]) {
      const { sim, ai, run } = setup(c);
      for (const t of sim.shacks) if (t.kind === 'town') (ai.masons as unknown as { since: Map<number, number> }).since.set(t.id, -PLAYERS_FIRST);
      run(40);
      expect(sim.walls.length).toBe(0);
    }
  });

  it('wait again when a player builds or takes down a piece', () => {
    const { sim, ai, town, run } = setup();
    const me = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true, pos: site });
    me.coins = 10000;
    run(PLAYERS_FIRST - 20);
    const o = sim.ringGaps(town)[0];
    me.pos = onMap(add(wallMiddle(o), scale(sub(site, wallMiddle(o)), 0.15)));
    expect(sim.wallProblem(me, o)).toBeNull();
    sim.buildWall(me, o);
    expect(sim.walls.length).toBe(1);
    run(60);
    expect(sim.walls.length).toBe(1);
    expect(ai.masons.sites.size).toBe(0);
  });

  it('close the gates when a devil comes, and open them again when it is gone', () => {
    const { sim, ai, town, people, run } = setup();
    ai.masons.on = false;
    for (const o of withGates(sim, site, sim.ringGaps(town))) sim.placeWall(o, site, people[0]);
    const gates = sim.walls.filter((w) => w.gate);
    run(8);
    expect(gates.every((g) => g.open)).toBe(true);
    const devil: Player = sim.addPlayer({ name: 'Dee', color: 3, skills, isHuman: true, pos: onMap(add(wallMiddle(gates[0]), scale({ x: wallMiddle(gates[0]).x - site.x, z: wallMiddle(gates[0]).z - site.z }, 0.3))) });
    devil.quest = { kind: 'devil', until: sim.time + 900, count: 0 } as Player['quest'];
    devil.safeUntil = Infinity;
    sim.canSeePlayer = () => true;
    expect(run(60, () => gates.every((g) => !g.open))).toBeLessThan(59);
    devil.quest = null;
    expect(run(90, () => gates.every((g) => g.open))).toBeLessThan(89);
    expect(dist(people[0].pos, site)).toBeLessThan(150);
  });

  it('leave a piece to others when they die on their way to it', () => {
    const { sim, ai, town, run, people } = setup({ bots: 2, coins: 6000 });
    run(PLAYERS_FIRST + 200, () => (ai.masons.sites.get(town.id)?.taken.size ?? 0) > 0);
    const [id] = [...ai.masons.sites.get(town.id)!.taken.keys()];
    const gone = people.find((p) => p.id === id)!;
    sim.player(id)!.ghost = true;
    // (The other one is at home.)
    people.find((p) => p !== gone)!.pos = onMap(add(site, v(0, 13)));
    run(420, () => !sim.ringGaps(town).some((o) => !sim.wallSpotProblem(o)));
    expect(gone.ghost).toBe(true);
    expect(closed(sim)).toBe(true);
  });

  it('are led once for all of them', () => {
    const { ai } = setup();
    expect(ai.masons).toBeInstanceOf(MasonLead);
    expect(ai.brains.every((b) => b.masonLead() === ai.masons)).toBe(true);
  });
});
