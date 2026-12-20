import { describe, expect, it } from 'vitest';
import { add, dist, v } from '../src/sim/math';
import { Player, Sim, emptyInput } from '../src/sim/sim';
import { SKATE_START, SKATE_TOP, WINDED_SPEED, bootSpec } from '../src/sim/boots';
import { WALK_SPEED, sprintSpeed, staminaMax } from '../src/sim/skills';
import { World } from '../src/sim/world';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;
/** Level, open ground with nothing in the way for a while toward +z (and a little toward +x). */
const OPEN = (() => {
  const s0 = world.spawnPoint;
  const clear = (c: { x: number; z: number }) => {
    for (let z = -2; z <= 45; z += 0.5)
      for (const x of [0, 3]) {
        const q = v(c.x + x, c.z + z);
        if (world.blocked(q) || world.obstaclesNear(q, 1.2).length || Math.abs(world.groundAt(q) - world.groundAt(c)) > 0.6) return false;
      }
    return true;
  };
  for (let r = 0; r < 200; r += 4)
    for (let a = 0; a < 16; a++) {
      const c = v(s0.x + r * Math.cos((a / 8) * Math.PI), s0.z + r * Math.sin((a / 8) * Math.PI));
      if (clear(c)) return c;
    }
  throw new Error('no open ground');
})();

function setup() {
  const sim = new Sim(world, 5);
  const a = sim.addPlayer({ name: 'Ann', color: 0, skills: build, isHuman: true, pos: OPEN });
  return { sim, a };
}

/** Holds this input for t seconds. */
function hold(sim: Sim, p: Player, input: Partial<Player['input']>, t: number) {
  for (let i = 0; i < Math.round(t / DT); i++) {
    p.input = { ...emptyInput(), ...input };
    sim.step(DT);
  }
  p.input = emptyInput();
}

const north = v(0, 1);

describe('boots', () => {
  it('everyone starts in runner boots: stamina comes back only while standing still', () => {
    const { sim, a } = setup();
    expect(a.boots).toBe('runner');
    hold(sim, a, { move: north, sprint: true }, 2);
    const after = a.stamina;
    expect(after).toBeLessThan(staminaMax(build) - 1.5);
    hold(sim, a, { move: north }, 2);
    expect(a.stamina).toBeCloseTo(after, 5); // walking: nothing back
    hold(sim, a, {}, 1);
    expect(a.stamina).toBeGreaterThan(after + 0.5); // standing still: it comes back
    // Runner boots never slow you.
    hold(sim, a, { move: north }, 1);
    expect(Math.hypot(a.vel.x, a.vel.z)).toBeGreaterThan(WALK_SPEED - 0.3);
  });

  it('sprint boots: refill while moving, slowed until full, and a sprint gets you no further than walking', () => {
    const { sim, a } = setup();
    a.boots = 'sprint';
    const max = staminaMax(build);
    const start = { ...a.pos };
    hold(sim, a, { move: north, sprint: true }, 2.5);
    expect(sim.isWinded(a)).toBe(false); // sprinting is not slowed
    hold(sim, a, { move: north }, 0.5);
    expect(sim.isWinded(a)).toBe(true);
    expect(Math.hypot(a.vel.x, a.vel.z)).toBeLessThan(WALK_SPEED * WINDED_SPEED + 0.1);
    // Walk on until the bar is full: all in all, about as far as walking the whole time.
    let t = 3;
    while (a.stamina < max && t < 60) {
      hold(sim, a, { move: north }, DT);
      t += DT;
    }
    expect(a.stamina).toBe(max);
    expect(sim.isWinded(a)).toBe(false);
    const walked = WALK_SPEED * t;
    expect(dist(start, a.pos)).toBeLessThan(walked + 0.6);
    expect(dist(start, a.pos)).toBeGreaterThan(walked - 1.5);
    // ...but sooner: after the sprint you were ahead.
    expect(sprintSpeed(build)).toBeGreaterThan(WALK_SPEED);
  });

  it('skates: speed builds going straight, and a turn loses it', () => {
    const { sim, a } = setup();
    a.boots = 'skates';
    hold(sim, a, { move: north, sprint: true }, 0.5);
    expect(a.sprinting).toBe(false); // no sprinting on skates
    expect(Math.hypot(a.vel.x, a.vel.z)).toBeLessThan(WALK_SPEED); // slower than walking at first
    hold(sim, a, { move: north }, 5);
    const top = Math.hypot(a.vel.x, a.vel.z);
    expect(top).toBeGreaterThan(sprintSpeed(build));
    expect(top).toBeLessThan(WALK_SPEED * SKATE_TOP + 0.1);
    expect(sim.isRushing(a)).toBe(true); // tramples and startles like a sprinter
    // A right-angle turn: back to slower than walking.
    hold(sim, a, { move: v(1, 0) }, 0.5);
    expect(a.glide).toBeLessThan(0.15);
    expect(Math.hypot(a.vel.x, a.vel.z)).toBeLessThan(WALK_SPEED);
    expect(Math.hypot(a.vel.x, a.vel.z)).toBeGreaterThan(WALK_SPEED * SKATE_START - 0.3);
  });

  it('are bought at a cobbler, next to a weapon, and lost on death', () => {
    const { sim, a } = setup();
    const shack = sim.placeShack('boots', sim.findTotemSpot(), 0);
    a.pos = add(shack.pos, v(2, 0));
    a.coins = 100;
    a.carried = a.item = 'sword';
    hold(sim, a, { boots: 'sprint' }, DT);
    expect(a.boots).toBe('sprint');
    expect(a.coins).toBe(100 - bootSpec('sprint')!.price);
    expect(a.carried).toBe('sword'); // worn, not carried
    hold(sim, a, { boots: 'runner' }, DT); // runner boots are free
    expect(a.boots).toBe('runner');
    expect(a.coins).toBe(100 - bootSpec('sprint')!.price);
    hold(sim, a, { boots: 'skates' }, DT);
    expect(a.boots).toBe('skates');
    // Away from a shack nothing is sold.
    a.pos = add(shack.pos, v(30, 0));
    hold(sim, a, { boots: 'sprint' }, DT);
    expect(a.boots).toBe('skates');
    (sim as unknown as { kill(q: Player, by: Player | undefined, how: string): void }).kill(a, undefined, 'sword');
    expect(a.boots).toBe('runner');
  });
});
