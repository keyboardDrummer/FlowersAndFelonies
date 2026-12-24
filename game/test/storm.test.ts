import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { Guest, makeSnapshot } from '../src/net';
import {
  add,
  dist,
  v,
  Vec2,
} from '../src/sim/math';
import { botProfiles } from '../src/sim/roster';
import { emptyInput, Sim } from '../src/sim/sim';
import {
  BURN_RADIUS,
  GLASS_SECONDS,
  Storm,
  STORM_RADIUS,
  STORM_SPEED,
  stormPos,
  STRIKE_RADIUS,
  STRIKE_WARNING,
} from '../src/sim/storm';
import {
  ROD_COST,
  ROD_REACH,
  SHACK_COST,
  shackRadius,
} from '../src/sim/shacks';
import { Boot } from '../src/sim/boots';
import { sprintSpeed } from '../src/sim/skills';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';
import { WALK_SPEED } from '../src/sim/skills';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const world = new World(7);

/** A game with one storm, whose own bolts are held back: the test aims them. */
function setup() {
  const sim = new Sim(world, 3, { storms: 1 });
  const storm = sim.storms[0];
  storm.nextAt = Infinity;
  return { sim, storm };
}

const run = (sim: Sim, seconds: number) => {
  for (let t = 0; t < seconds; t += DT) sim.step(DT);
};

/** Holds a storm still over a spot (or sends it there at once). */
const park = (sim: Sim, s: Storm, at: Vec2) => {
  s.from = { ...at };
  s.to = { ...at };
  s.leftAt = sim.time;
  s.arrivesAt = Infinity;
};

describe('storms', () => {
  it('the start zone has two, the average zone one, the warzone none', () => {
    expect(new Sim(new World(5, undefined, zoneOf('start')), 6).storms.length).toBe(2);
    expect(new Sim(new World(5, undefined, zoneOf('average')), 6).storms.length).toBe(1);
    expect(new Sim(new World(5, undefined, zoneOf('warzone')), 6).storms.length).toBe(0);
    expect(new Sim(world, 6).storms.length).toBe(0);
  });

  it('drifts over the map slower than walking, and keeps striking', () => {
    const sim = new Sim(world, 4, { storms: 1 });
    const s = sim.storms[0];
    let at = stormPos(s, sim.time);
    let bolts = 0;
    let seen = 0;
    for (let t = 0; t < 300; t += DT) {
      sim.step(DT);
      const now = stormPos(s, sim.time);
      expect(dist(at, now)).toBeLessThanOrEqual(STORM_SPEED * DT + 1e-6);
      at = now;
      for (const e of sim.events) if (e.seq > seen && e.type === 'lightning') bolts++;
      seen = sim.events.at(-1)?.seq ?? seen;
      if (s.strike) expect(dist(s.strike.pos, stormPos(s, sim.time))).toBeLessThanOrEqual(STORM_RADIUS + (STORM_SPEED + sprintSpeed(skills)) * STRIKE_WARNING + 0.01);
    }
    expect(STORM_SPEED).toBeLessThan(WALK_SPEED);
    expect(bolts).toBeGreaterThan(300 / 4);
    expect(bolts).toBeLessThan(300 / 1.8);
  });

  it('a bolt kills the living on its mark, not ghosts, and not who stepped away', () => {
    const { sim, storm } = setup();
    const c = stormPos(storm, sim.time);
    const ann = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true, pos: { ...c } });
    const ben = sim.addPlayer({ name: 'Ben', color: 0, skills, isHuman: true, pos: add(c, v(1, 0)) });
    const cat = sim.addPlayer({ name: 'Cat', color: 0, skills, isHuman: true, pos: add(c, v(-1, 0)) });
    ben.ghost = true;
    // Just revived is no shelter from lightning.
    ann.safeUntil = sim.time + 10;
    storm.strike = { pos: { ...c }, at: sim.time + STRIKE_WARNING };
    // Cat runs off at once.
    for (let t = 0; t < STRIKE_WARNING + 0.1; t += DT) {
      cat.input = { ...emptyInput(), move: v(-1, 0) };
      sim.step(DT);
    }
    expect(dist(cat.pos, c)).toBeGreaterThan(STRIKE_RADIUS);
    expect(ann.ghost).toBe(true);
    expect(ann.revengeOn).toBeNull();
    expect(cat.ghost).toBe(false);
    expect(ann.stats.deaths).toBe(1);
    expect(ben.stats.deaths).toBe(0);
    expect(sim.events.some((e) => e.type === 'kill' && e.text.startsWith('Lightning struck Ann'))).toBe(true);
    expect(storm.strike).toBeNull();
  });

  it('a bolt burns a shack down at once', () => {
    const { sim, storm } = setup();
    const c = stormPos(storm, sim.time);
    const s = sim.placeShack('melee', add(c, v(1, 0)), 0);
    storm.strike = { pos: { ...c }, at: sim.time + 0.05 };
    run(sim, 0.2);
    expect(sim.shacks).not.toContain(s);
    expect(sim.events.some((e) => e.type === 'shackDown' && e.text.startsWith('Lightning burned down'))).toBe(true);
  });

  it('aims at people now and then, never at buildings: more of them around a shop do not draw the bolts away', () => {
    const count = (others: number) => {
      const sim = new Sim(world, 8, { storms: 1 });
      const storm = sim.storms[0];
      let near = 0;
      let bolts = 0;
      for (let t = 0; t < 4000; t += 0.1) {
        const had = storm.strike;
        // The shop stays under the storm, 8 m from its middle, with waypoints on the other side of the cloud.
        sim.shacks.length = 0;
        const c = stormPos(storm, sim.time);
        const shop = sim.placeShack('boots', add(c, v(8, 0)), 0);
        for (let i = 0; i < others; i++) sim.placeShack('waypoint', add(c, v(-12, i * 4 - 8)), 0);
        sim.step(0.1);
        if (had || !storm.strike) continue;
        bolts++;
        if (dist(storm.strike.pos, shop.pos) < BURN_RADIUS + shackRadius(shop)) near++;
      }
      return near / bolts;
    };
    const [alone, among] = [count(0), count(5)];
    // As often as its share of the ground under the cloud.
    const share = ((BURN_RADIUS + 1.3) / STORM_RADIUS) ** 2;
    expect(Math.abs(alone - share)).toBeLessThan(0.05);
    expect(Math.abs(among - alone)).toBeLessThan(0.05);
  });

  it('a lightning rod takes the bolts meant for the shacks around it, and kills whoever stands by it', () => {
    const sim = new Sim(world, 11, { storms: 1 });
    const storm = sim.storms[0];
    const c = stormPos(storm, sim.time);
    park(sim, storm, c);
    const rod = sim.placeShack('rod', add(c, v(5, 0)), 0);
    const guarded = [sim.placeShack('melee', c, 0), sim.placeShack('ranged', add(c, v(10, 4)), 0), sim.placeShack('boots', add(c, v(5, -8)), 0)];
    const lone = sim.placeShack('melee', add(c, v(-12, 0)), 0);
    const ann = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true, pos: add(rod.pos, v(1, 0)) });
    ann.safeUntil = 0;
    let onRod = 0;
    for (let t = 0; t < 120; t += DT) {
      const had = storm.strike;
      sim.step(DT);
      ann.input = emptyInput();
      if (!had && storm.strike) {
        if (dist(storm.strike.pos, rod.pos) < 0.01) onRod++;
        for (const g of guarded) expect(dist(storm.strike.pos, g.pos)).toBeGreaterThan(0.01);
      }
    }
    expect(onRod).toBeGreaterThan(3);
    for (const g of guarded) expect(sim.shacks).toContain(g);
    expect(sim.shacks).toContain(rod);
    expect(rod.spent).toBe(true);
    // The rod does not reach the shack on its own.
    expect(sim.shacks).not.toContain(lone);
    expect(ann.stats.deaths).toBeGreaterThan(0);
  });

  it('a bolt that lands right by a guarded shack does it no harm', () => {
    const { sim, storm } = setup();
    const c = stormPos(storm, sim.time);
    const s = sim.placeShack('melee', c, 0);
    sim.placeShack('rod', add(c, v(ROD_REACH - 1, 0)), 0);
    storm.strike = { pos: { ...c }, at: sim.time + 0.05 };
    run(sim, 0.2);
    expect(sim.shacks).toContain(s);
  });

  it('a lightning rod is good for one storm: gone once it has passed, and then the shacks burn again', () => {
    const { sim, storm } = setup();
    const c = stormPos(storm, sim.time);
    const far = add(c, v(STORM_RADIUS + ROD_REACH + 30, 0));
    park(sim, storm, far);
    const rod = sim.placeShack('rod', c, 0);
    const shack = sim.placeShack('boots', add(c, v(6, 0)), 0);
    run(sim, 1);
    // No storm near yet: the rod waits.
    expect(rod.spent).toBeFalsy();
    park(sim, storm, add(c, v(STORM_RADIUS + ROD_REACH - 2, 0)));
    run(sim, 1);
    expect(rod.spent).toBe(true);
    expect(sim.shacks).toContain(rod);
    park(sim, storm, far);
    run(sim, 0.1);
    expect(sim.shacks).not.toContain(rod);
    expect(sim.events.some((e) => e.type === 'rodSpent')).toBe(true);
    // The next storm burns the shack.
    park(sim, storm, shack.pos);
    storm.strike = { pos: { ...shack.pos }, at: sim.time + 0.05 };
    run(sim, 0.2);
    expect(sim.shacks).not.toContain(shack);
  });

  it('a lightning rod costs one and a half shacks, and may stand close to the shacks it guards', () => {
    const sim = new Sim(world, 12);
    sim.shacks.splice(0);
    const at = sim.findTotemSpot();
    const p = sim.addPlayer({ name: 'Bob', color: 0, skills, isHuman: true, pos: at });
    p.coins = 10000;
    const facing = Array.from({ length: 32 }, (_, i) => (i * Math.PI) / 16).find((f) => !sim.buildProblem(p, f, 'rod')) ?? 0;
    expect(sim.buildProblem(p, facing, 'rod')).toBeNull();
    expect(ROD_COST).toBe(SHACK_COST * 1.5);
    const spot = sim.buildSpot(p, facing);
    // A shack 5 m away: too close for another shack, not for a rod.
    sim.placeShack('melee', add(spot, v(0, 5)), 0);
    expect(sim.buildProblem(p, facing, 'melee')).toBe('too close to another shack');
    expect(sim.buildProblem(p, facing, 'rod')).toBeNull();
    p.coins = ROD_COST - 1;
    expect(sim.buildProblem(p, facing, 'rod')).toBe(`it costs ${ROD_COST} coins`);
    p.coins = ROD_COST + 10;
    p.input = { ...emptyInput(), build: { kind: 'rod', turn: 0 }, aim: facing };
    sim.step(DT);
    expect(p.coins).toBe(10);
    expect(sim.shacks.filter((s) => s.kind === 'rod').length).toBe(1);
    // Nothing is sold at a rod.
    p.pos = { ...sim.shacks.find((s) => s.kind === 'rod')!.pos };
    p.pos.x += 1;
    expect(sim.shackAt(p)?.kind ?? 'none').not.toBe('rod');
  });

  it('guests see a spent lightning rod', () => {
    const sim = new Sim(world, 9, { storms: 1 });
    const storm = sim.storms[0];
    park(sim, storm, stormPos(storm, sim.time));
    const rod = sim.placeShack('rod', stormPos(storm, sim.time), 0);
    run(sim, 1);
    const mirror = new Sim(world);
    new Guest().apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    expect(mirror.shacks.find((s) => s.id === rod.id)?.spent).toBe(true);
  });

  it('bots run from a mark', () => {
    let lived = 0;
    const n = 12;
    for (let i = 0; i < n; i++) {
      const { sim, storm } = setup();
      const ai = new AIDirector(sim, i + 1);
      const b = botProfiles(n)[i];
      const c = stormPos(storm, sim.time);
      const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: add(c, v(0.5, 0.3)) });
      p.safeUntil = 0;
      ai.add(p, b.personality);
      storm.strike = { pos: { ...c }, at: sim.time + STRIKE_WARNING };
      for (let t = 0; t < STRIKE_WARNING + 0.2; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
      if (!p.ghost) lived++;
    }
    expect(lived).toBeGreaterThan(n / 2);
  });

  it('guests get the storm', () => {
    const sim = new Sim(world, 9, { storms: 1 });
    run(sim, 30);
    const mirror = new Sim(world);
    new Guest().apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    expect(mirror.storms).toEqual(sim.storms);
    expect(stormPos(mirror.storms[0], sim.time + 5)).toEqual(stormPos(sim.storms[0], sim.time + 5));
  });

  it.each(['start', 'average'] as const)('how long a shack lasts in the %s zone', (id) => {
    // Shacks spread over the zone's map, nobody around: the minutes until a storm burns each down.
    const lives: number[] = [];
    for (let seed = 1; seed <= 4; seed++) {
      const sim = new Sim(new World(seed, undefined, zoneOf(id)), seed);
      sim.shacks.splice(0);
      const built = new Map<number, number>();
      for (let k = 0; k < 6; k++) built.set(sim.placeShack('melee', sim.findTotemSpot(), 0).id, 0);
      for (let t = 0; t < 3 * 3600 && built.size; t += 0.25) {
        sim.step(0.25);
        for (const [id, at] of built) {
          if (sim.shacks.some((s) => s.id === id)) continue;
          lives.push((sim.time - at) / 60);
          built.delete(id);
        }
      }
      for (const [, at] of built) lives.push((sim.time - at) / 60);
    }
    const mean = lives.reduce((a, b) => a + b, 0) / lives.length;
    if (env.TUNE) console.log(`shack life in the ${id} zone: ${mean.toFixed(1)} min on average (${lives.map((l) => l.toFixed(0)).join(', ')})`);
    expect(mean).toBeGreaterThan(5);
    expect(mean).toBeLessThan(90);
  }, 60000);

  it('what a storm that comes by costs a cluster of three shacks without a rod', () => {
    // Three shacks of different kinds close together, nobody around: per storm that comes within a rod's reach of
    // their middle, how many burn. A rod pays for itself when that is worth more than it costs.
    let passes = 0;
    let burned = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const sim = new Sim(new World(seed, undefined, zoneOf('start')), seed, { storms: 1 });
      sim.shacks.splice(0);
      const mid = sim.findTotemSpot();
      const storm = sim.storms[0];
      const place = () => (['melee', 'ranged', 'boots'] as const).map((k, i) => sim.placeShack(k, add(mid, v(5 * Math.cos((i * 2 * Math.PI) / 3), 5 * Math.sin((i * 2 * Math.PI) / 3))), 0));
      let cluster = place();
      let near = false;
      for (let t = 0; t < 3 * 3600; t += 0.25) {
        sim.step(0.25);
        const now = dist(stormPos(storm, sim.time), mid) <= STORM_RADIUS + ROD_REACH;
        if (near && !now) {
          passes++;
          burned += cluster.filter((s) => !sim.shacks.includes(s)).length;
          for (const s of cluster) if (sim.shacks.includes(s)) sim.shacks.splice(sim.shacks.indexOf(s), 1);
          cluster = place();
        }
        near = now;
      }
    }
    const each = burned / Math.max(1, passes);
    if (env.TUNE) console.log(`storm passes over a cluster of 3: ${passes}, shacks burned per pass: ${each.toFixed(2)} (${(each * SHACK_COST).toFixed(0)} coins against a rod's ${ROD_COST})`);
    expect(passes).toBeGreaterThan(5);
    expect(each).toBeGreaterThan(0);
  }, 120000);

  /** Someone stands on a fresh mark under the cloud and, after a quick reaction, sprints straight out. Did they live? */
  function escapes(boots: Boot, reaction: number, under = true) {
    const { sim, storm } = setup();
    const c = stormPos(storm, sim.time);
    const at = under ? add(c, v(3, 0)) : add(c, v(STORM_RADIUS + 8, 0));
    const p = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true, pos: { ...at } });
    p.safeUntil = 0;
    p.boots = boots;
    p.bootsUntil = 1e9;
    // Gone from under it while the bolt waits? Hold the storm still.
    storm.from = { ...c };
    storm.to = { ...c };
    storm.arrivesAt = Infinity;
    storm.strike = { pos: { ...p.pos }, at: sim.time + STRIKE_WARNING };
    for (let t = 0; t < STRIKE_WARNING + 0.1; t += DT) {
      p.input = t < reaction ? emptyInput() : { ...emptyInput(), move: v(0, 1), sprint: true };
      sim.step(DT);
    }
    return !p.ghost;
  }

  it('on the wet ground under it only sprint boots get out of a circle in time', () => {
    // A wide circle with time to see it: sprint boots get out even after a good half second.
    expect(escapes('sprint', 0.45)).toBe(true);
    expect(escapes('runner', 0.35)).toBe(false);
    expect(escapes('quiet', 0.35)).toBe(false);
    // On dry ground runner boots make it.
    expect(escapes('runner', 0.25, false)).toBe(true);
    // Too slow, and even sprint boots do not save you.
    expect(escapes('sprint', 0.7)).toBe(false);
  });

  it('a bolt aimed at someone walking lands ahead of them', () => {
    const sim = new Sim(world, 3, { storms: 1 });
    const storm = sim.storms[0];
    const c = stormPos(storm, sim.time);
    const p = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true, pos: add(c, v(0, -6)) });
    p.safeUntil = 0;
    let checked = 0;
    for (let t = 0; t < 120 && checked < 3; t += DT) {
      // Back and forth under the cloud, always walking.
      const to = stormPos(storm, sim.time);
      p.input = { ...emptyInput(), move: v(0, p.pos.z < to.z - 5 ? 1 : p.pos.z > to.z + 5 ? -1 : p.vel.z >= 0 ? 1 : -1) };
      const had = storm.strike;
      const from = { ...p.pos };
      const vel = { ...p.vel };
      sim.step(DT);
      if (!had && storm.strike && dist(storm.strike.pos, from) > 1) {
        // Where they were going: about as far ahead as they walk until it lands.
        const ahead = add(from, v(vel.x * STRIKE_WARNING, vel.z * STRIKE_WARNING));
        if (dist(storm.strike.pos, ahead) < 0.5) checked++;
      }
      if (p.ghost) break;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('a bolt leaves glass that pays whoever walks over it, and crumbles if nobody does', () => {
    const { sim, storm } = setup();
    const c = stormPos(storm, sim.time);
    const p = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true, pos: add(c, v(8, 0)) });
    p.safeUntil = 0;
    p.boots = 'sprint';
    p.bootsUntil = 1e9;
    const mark = add(c, v(2, 0));
    storm.strike = { pos: { ...mark }, at: sim.time + 0.05 };
    run(sim, 0.2);
    storm.nextAt = Infinity;
    expect(sim.glass.length).toBe(1);
    const coins = p.coins;
    for (let t = 0; t < 3 && sim.glass.length; t += DT) {
      p.input = { ...emptyInput(), move: v(-1, 0) };
      sim.step(DT);
    }
    expect(sim.glass.length).toBe(0);
    expect(p.coins).toBe(coins + sim.pay.glass);
    expect(sim.events.some((e) => e.type === 'glass')).toBe(true);
    // Another one, left alone.
    storm.strike = { pos: add(c, v(-8, 0)), at: sim.time + 0.05 };
    run(sim, 0.2);
    expect(sim.glass.length).toBe(1);
    const { id } = sim.glass[0];
    // (The storm aims its own bolts again after one lands: those leave glass of their own.)
    run(sim, GLASS_SECONDS);
    expect(sim.glass.some((g) => g.id === id)).toBe(false);
  });

  it('guests get the glass', () => {
    const { sim, storm } = setup();
    storm.strike = { pos: stormPos(storm, sim.time), at: sim.time + 0.05 };
    run(sim, 0.2);
    const mirror = new Sim(world);
    new Guest().apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    expect(mirror.glass).toEqual(sim.glass);
  });

  it('bots in sprint boots farm the glass, others walk out from under the cloud', () => {
    const { sim, storm } = setup();
    const ai = new AIDirector(sim, 5);
    const [a, b] = botProfiles(2);
    const c = stormPos(storm, sim.time);
    const farmer = sim.addPlayer({ name: a.name, color: a.color, skills: a.skills, pos: add(c, v(8, 0)) });
    const walker = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: add(c, v(-4, 0)) });
    farmer.boots = 'sprint';
    farmer.bootsUntil = 1e9;
    ai.add(farmer, a.personality);
    ai.add(walker, b.personality);
    sim.glass.push({ id: 99, pos: add(c, v(0, 6)), until: sim.time + GLASS_SECONDS });
    const coins = farmer.coins;
    let paid: number | null = null; // by the time the glass is gone (afterwards it may well earn something else)
    for (let t = 0; t < 8; t += DT) {
      ai.update(DT);
      sim.step(DT);
      if (paid === null && !sim.glass.some((g) => g.id === 99)) paid = farmer.coins - coins;
    }
    expect(paid).toBe(sim.pay.glass);
    expect(sim.stormOver(walker.pos)).toBeUndefined();
  });
});
