import { describe, expect, it } from 'vitest';
import { startPlaytest } from '../src/playtest';
import { dist } from '../src/sim/math';
import { emptyInput, Sim, STILL_SECONDS } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const DT = 1 / 30;

describe('every playtest', () => {
  it('is the same again in the same game, and another one in another', () => {
    const play = (seed: number) => {
      const sim = new Sim(new World(11), seed, { storms: [] });
      const test = startPlaytest('hovels', sim, { humanName: 'Me', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, humanTag: null });
      for (let t = 0; t < 20; t += DT) {
        test.step(DT);
        sim.step(DT);
      }
      return sim.players.map((p) => ({ name: p.name, pos: { ...p.pos }, coins: p.coins }));
    };
    const once = play(5);
    expect(play(5)).toEqual(once);
    expect(play(6)).not.toEqual(once);
  });
});

describe('crouching playtest', () => {
  it('puts you among bots that sneak around a small patch, moving, keeping still and now and then standing up', () => {
    const sim = new Sim(new World(11), 5, { blooms: 2, shootSpots: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 1 } });
    const test = startPlaytest('crouch', sim, { humanName: 'Me', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, humanTag: null });
    const bots = sim.players.filter((p) => p !== test.me);
    expect(bots.length).toBeGreaterThan(8);
    const start = new Map(bots.map((p) => [p.id, { ...p.pos }]));
    let lying = 0;
    let sneaking = 0;
    let upright = 0;
    for (let t = 0; t < 60; t += DT) {
      test.step(DT);
      sim.step(DT);
      for (const p of bots) {
        if (p.sneaking) sneaking++;
        else upright++;
        expect(dist(p.pos, test.me.pos)).toBeLessThan(50);
        if (p.stillFor > STILL_SECONDS) lying++;
      }
    }
    expect(lying).toBeGreaterThan(0);
    // Mostly sneaking, but each stands up for a while.
    expect(sneaking).toBeGreaterThan(upright * 1.5);
    expect(upright).toBeGreaterThan(0);
    expect(bots.filter((p) => dist(p.pos, start.get(p.id)!) > 2).length).toBeGreaterThan(bots.length / 2);
  });
});

describe('law playtest', () => {
  it('has a law totem next to you, and someone to kill twice', () => {
    const sim = new Sim(new World(11), 5);
    const { me, step } = startPlaytest('law', sim, { humanName: 'Me', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, humanTag: null });
    me.input = { ...emptyInput(), interact: true };
    for (let t = 0; t < 1; t += DT) {
      step(DT);
      sim.step(DT);
    }
    expect(me.quest?.kind).toBe('law');
    expect(sim.players.map((p) => p.crimes?.length ?? 0).sort().slice(-3)).toEqual([0, 1, 2]);
  });
});

describe('town walls playtest', () => {
  it('has a town with a gate and a gap that you can close', () => {
    const sim = new Sim(new World(11), 5);
    const test = startPlaytest('walls', sim, { humanName: 'Me', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, humanTag: null });
    const town = sim.shacks.find((s) => s.kind === 'town')!;
    expect(sim.walls.filter((w) => w.gate).length).toBe(1);
    expect(sim.walls.length).toBeGreaterThan(20);
    expect(sim.walledIn(town.pos)).toBe(false);
    for (const o of sim.ringGaps(town)) if (!sim.wallSpotProblem(o)) sim.placeWall(o, town.pos, test.me);
    expect(sim.walledIn(town.pos)).toBe(true);
    // Customers come in through the gate.
    for (let t = 0; t < 50; t += DT) {
      test.step(DT);
      sim.step(DT);
    }
    expect(sim.shacks.filter((s) => s.owner === test.me.id).reduce((sum, s) => sum + s.sales, 0)).toBeGreaterThan(0);
  });
});

describe('storm playtest', () => {
  it('brings a storm cloud over you', async () => {
    const { stormPos, STORMS } = await import('../src/sim/storm');
    const sim = new Sim(new World(11), 5);
    const test = startPlaytest('storm', sim, { humanName: 'Me', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, humanTag: null });
    expect(sim.storms.map((s) => s.kind)).toEqual(['big', 'light']);
    let over = false;
    for (let t = 0; t < 40 && !over; t += DT) {
      test.step(DT);
      sim.step(DT);
      over = dist(stormPos(sim.storms[0], sim.time), test.me.pos) < STORMS.big.radius;
    }
    expect(over).toBe(true);
  });
});

describe('fighting playtest', () => {
  it('sends devils at you, some of them sneaking, and brings everyone back to life', () => {
    const sim = new Sim(new World(11), 5);
    const test = startPlaytest('fight', sim, { humanName: 'Me', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, humanTag: null });
    let sneaked = false;
    let deaths = 0;
    let was = false;
    for (let t = 0; t < 120; t += DT) {
      test.step(DT);
      sim.step(DT);
      if (sim.players.some((p) => p !== test.me && p.sneaking)) sneaked = true;
      if (test.me.ghost && !was) deaths++;
      was = test.me.ghost;
    }
    expect(sneaked).toBe(true);
    expect(deaths).toBeGreaterThan(1);
  });
});

describe('wolf attack playtest', () => {
  it('has wolves come for the stable, and some are killed', () => {
    const sim = new Sim(new World(11, undefined, zoneOf('start')), 5);
    const test = startPlaytest('wolves', sim, { humanName: 'Me', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, humanTag: null });
    expect(sim.shacks.some((s) => s.kind === 'stable')).toBe(true);
    let came = 0;
    let killed = 0;
    for (let t = 0; t < 100; t += DT) {
      test.step(DT);
      sim.step(DT);
      came = Math.max(came, sim.wolves.length);
      killed += sim.events.filter((e) => e.type === 'wolf').length;
      sim.events.length = 0;
    }
    expect(came).toBe(8);
    expect(killed).toBeGreaterThan(0);
  });
});
