import { describe, expect, it } from 'vitest';
import { add, v } from '../src/sim/math';
import {
  emptyInput,
  Player,
  Sim,
  TotemMemory,
} from '../src/sim/sim';
import {
  SEEK_ARRIVE,
  seekDuration,
  SENSE_COST,
  senseMax,
  totemSightRange,
} from '../src/sim/skills';
import { World } from '../src/sim/world';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

/**
 * One player at the spawn point, with the totems put at known places around them:
 * the nearest devil 60 m east, the nearest angel 40 m south, the nearest revival totem 50 m west, the rest far away.
 */
function setup() {
  const sim = new Sim(world, 5);
  const me = sim.addPlayer({ name: 'Me', color: 0, skills: build });
  const at = (dx: number, dz: number) => add(me.pos, v(dx, dz));
  const devils = sim.totems.filter((t) => t.kind === 'devil');
  const angels = sim.totems.filter((t) => t.kind === 'angel');
  const revives = sim.totems.filter((t) => t.kind === 'revive');
  devils.forEach((t, i) => (t.pos = at(60 + 30 * i, 0)));
  angels.forEach((t, i) => (t.pos = at(0, 40 + 30 * i)));
  // In a column 50 m west, so that even many of them do not wrap around the map back near you.
  revives.forEach((t, i) => (t.pos = at(-50, -15 * i)));
  const survivals = sim.totems.filter((t) => t.kind === 'survival');
  survivals.forEach((t, i) => (t.pos = at(-80 - 30 * i, -80)));
  return { sim, me, devils, angels, revives, survivals };
}

function press(sim: Sim, p: Player, input: Partial<Player['input']>) {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
  p.input = emptyInput();
}

describe('Sixth sense bar', () => {
  it('sensing costs part of the bar, which refills over time', () => {
    const { sim, me } = setup();
    const full = senseMax(me.skills);
    expect(me.senseEnergy).toBe(full);
    press(sim, me, { senseFriends: ['x'] });
    expect(me.senseEnergy).toBeCloseTo(full - SENSE_COST.friends, 1);
    // Until there is not enough left for another.
    while (me.senseEnergy >= SENSE_COST.friends) press(sim, me, { senseFriends: ['x'] });
    const left = me.senseEnergy;
    press(sim, me, { senseFriends: ['x'] });
    expect(me.senseEnergy).toBeGreaterThanOrEqual(left);
    // It refills, up to the top.
    for (let t = 0; t < 60; t += DT) sim.step(DT);
    expect(me.senseEnergy).toBe(full);
  });
});

describe('totem finding spell', () => {
  it('any totem is cheaper and leads to the nearest quest totem', () => {
    const { sim, me, angels } = setup();
    press(sim, me, { seek: 'any' });
    expect(me.senseEnergy).toBeCloseTo(senseMax(me.skills) - SENSE_COST.any, 1);
    expect(sim.seekTarget(me)).toBe(angels[0]);
    expect(me.seek!.until).toBeCloseTo(sim.time + seekDuration(me.skills), 0);
  });

  it('a specific kind costs more and leads to the nearest of that kind', () => {
    const { sim, me, devils } = setup();
    press(sim, me, { seek: 'devil' });
    expect(me.senseEnergy).toBeCloseTo(senseMax(me.skills) - SENSE_COST.kind, 1);
    expect(sim.seekTarget(me)).toBe(devils[0]);
  });

  it('can lead to a survival totem', () => {
    const { sim, me, survivals } = setup();
    press(sim, me, { seek: 'survival' });
    expect(me.senseEnergy).toBeCloseTo(senseMax(me.skills) - SENSE_COST.kind, 1);
    expect(sim.seekTarget(me)).toBe(survivals[0]);
  });

  it('cannot be cast without enough Sixth sense, and the living cannot seek revival totems', () => {
    const { sim, me } = setup();
    me.senseEnergy = SENSE_COST.kind - 1;
    press(sim, me, { seek: 'angel' });
    expect(me.seek).toBeNull();
    press(sim, me, { seek: 'revive' });
    expect(me.seek).toBeNull();
    press(sim, me, { seek: 'any' });
    expect(me.seek).not.toBeNull();
  });

  it('follows on to the next one when its totem is taken, and ends when you get there', () => {
    const { sim, me, devils } = setup();
    press(sim, me, { seek: 'devil' });
    expect(sim.seekTarget(me)).toBe(devils[0]);
    // Someone else takes it: it is gone for a while.
    devils[0].readyAt = sim.time + 30;
    sim.step(DT);
    expect(sim.seekTarget(me)).toBe(devils[1]);
    me.pos = add(devils[1].pos, v(SEEK_ARRIVE - 1, 0));
    sim.step(DT);
    expect(me.seek).toBeNull();
  });

  it('wears off', () => {
    const { sim, me } = setup();
    press(sim, me, { seek: 'any' });
    for (let t = 0; t < seekDuration(me.skills) + 1; t += DT) sim.step(DT);
    expect(me.seek).toBeNull();
  });

  it('Q finds no flower: alive and on no revenge, it does nothing', () => {
    const { sim, me } = setup();
    press(sim, me, { sense: true });
    expect(me.sense).toBeNull();
    expect(me.seek).toBeNull();
    expect(me.senseEnergy).toBe(senseMax(me.skills));
  });

  it('a ghost senses the way to a revival totem with Q', () => {
    const { sim, me, revives } = setup();
    me.ghost = true;
    press(sim, me, { sense: true });
    expect(me.sense).toBeNull(); // no flowers for ghosts
    expect(me.seek?.kind).toBe('revive');
    expect(sim.seekTarget(me)).toBe(revives[0]);
    expect(me.senseEnergy).toBeCloseTo(senseMax(me.skills) - SENSE_COST.revive, 1);
    // Coming back to life ends it.
    me.pos = add(revives[0].pos, v(1.5, 0));
    press(sim, me, { interact: true });
    expect(me.ghost).toBe(false);
    expect(me.seek).toBeNull();
  });
});

describe('finding totems', () => {
  it('you find the totems you come near, and forget one that has moved when you come back', () => {
    const { sim, me, devils } = setup();
    const memory = new TotemMemory();
    expect(memory.update(sim, me)).toEqual([]);
    expect(memory.known.size).toBe(0);
    const home = { ...me.pos };
    me.pos = add(devils[0].pos, v(-(totemSightRange(me.skills) - 2), 0));
    expect(memory.update(sim, me)).toEqual([devils[0]]);
    // Already found: not found again.
    expect(memory.update(sim, me)).toEqual([]);
    // Walk away; it is taken and moves meanwhile. You still remember it where it was.
    me.pos = home;
    const was = { ...devils[0].pos };
    devils[0].pos = add(home, v(0, -100));
    memory.update(sim, me);
    expect(memory.known.get(devils[0].id)?.pos).toEqual(was);
    // Back there, it is gone.
    me.pos = add(was, v(-5, 0));
    memory.update(sim, me);
    expect(memory.known.has(devils[0].id)).toBe(false);
  });
});
