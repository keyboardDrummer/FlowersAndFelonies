import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { Guest, makeSnapshot } from '../src/net';
import { add, dist, v } from '../src/sim/math';
import { botProfiles } from '../src/sim/roster';
import { Sim, emptyInput } from '../src/sim/sim';
import { STORM_RADIUS, STORM_SPEED, STRIKE_RADIUS, STRIKE_WARNING, stormPos } from '../src/sim/storm';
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

describe('storms', () => {
  it('only the start zone has one', () => {
    expect(new Sim(new World(5, undefined, zoneOf('start')), 6).storms.length).toBe(1);
    expect(new Sim(new World(5, undefined, zoneOf('average')), 6).storms.length).toBe(0);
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
      if (s.strike) expect(dist(s.strike.pos, stormPos(s, sim.time))).toBeLessThanOrEqual(STORM_RADIUS + STORM_SPEED * STRIKE_WARNING + 0.01);
    }
    expect(STORM_SPEED).toBeLessThan(WALK_SPEED);
    expect(bolts).toBeGreaterThan(300 / 8);
    expect(bolts).toBeLessThan(300 / 2.5);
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

  it('aims at people and shacks under it', () => {
    const sim = new Sim(world, 8, { storms: 1 });
    const storm = sim.storms[0];
    let aimed = 0;
    let bolts = 0;
    let s = sim.placeShack('boots', stormPos(storm, 0), 0);
    for (let t = 0; t < 400; t += DT) {
      const had = storm.strike;
      sim.step(DT);
      if (!had && storm.strike) {
        bolts++;
        if (dist(storm.strike.pos, s.pos) < 0.01) aimed++;
      }
      // A fresh shack under the cloud each time one burns.
      if (!sim.shacks.includes(s)) s = sim.placeShack('boots', stormPos(storm, sim.time), 0);
      else if (dist(s.pos, stormPos(storm, sim.time)) > STORM_RADIUS - 3) {
        sim.shacks.splice(sim.shacks.indexOf(s), 1);
        s = sim.placeShack('boots', stormPos(storm, sim.time), 0);
      }
    }
    expect(aimed / bolts).toBeGreaterThan(0.5);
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

  it('how long a shack lasts in the start zone', () => {
    // Shacks spread over the start zone's map, nobody around: the minutes until the storm burns each down.
    const lives: number[] = [];
    for (let seed = 1; seed <= 4; seed++) {
      const sim = new Sim(new World(seed, undefined, zoneOf('start')), seed);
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
    if (env.TUNE) console.log(`shack life in the start zone: ${mean.toFixed(1)} min on average (${lives.map((l) => l.toFixed(0)).join(', ')})`);
    expect(mean).toBeGreaterThan(5);
    expect(mean).toBeLessThan(90);
  }, 60000);
});
