import { describe, expect, it } from 'vitest';
import {
  emptyInput,
  JUMP_AIR_TIME,
  JUMP_EARLY,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';

const DT = 1 / 60;

function setup() {
  const sim = new Sim(new World(11), 2);
  const p = sim.addPlayer({ name: 'J', color: 0, skills: { sight: 4, sixthSense: 4, running: 4 }, pos: { x: 10, z: 10 } });
  const step = (jump = false) => {
    p.input = { ...emptyInput(), jump };
    sim.step(DT);
  };
  return { p, step };
}

/** Jumps, presses again this long before landing, and tells whether that gave a second jump. */
function pressBeforeLanding(early: number): boolean {
  const { p, step } = setup();
  step(true);
  const ticks = Math.round((JUMP_AIR_TIME - early) / DT);
  for (let i = 1; i < ticks; i++) step();
  expect(p.jumpY).toBeGreaterThan(0);
  step(true);
  for (let i = 0; i < Math.ceil(early / DT) + 4; i++) step();
  return p.jumpY > 0;
}

describe('jumping', () => {
  it('has nothing to do with stamina: it works without any, and costs none', () => {
    for (const stamina of [0, 1]) {
      const { p, step } = setup();
      const still = setup();
      p.stamina = still.p.stamina = stamina;
      step(true);
      still.step();
      expect(p.jumpY).toBeGreaterThan(0);
      expect(p.stamina).toBe(still.p.stamina);
      expect(p.exhausted).toBe(still.p.exhausted);
    }
  });

  it('pressed just before landing, you jump again on landing; pressed much earlier, you do not', () => {
    expect(pressBeforeLanding(JUMP_EARLY / 2)).toBe(true);
    expect(pressBeforeLanding(JUMP_EARLY + 0.15)).toBe(false);
  });
});
