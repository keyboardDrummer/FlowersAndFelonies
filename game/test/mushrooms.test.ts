import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { populate, worldOptionsFor } from '../src/sim/roster';
import {
  emptyInput,
  PICK_RANGE,
  PICK_TIME,
  Sim,
} from '../src/sim/sim';
import {
  COINS_PER_MUSHROOM,
  MUSHROOM_DELAY,
  MUSHROOM_PICK_TIME,
  MUSHROOM_SECONDS,
  mushroomSightRange,
} from '../src/sim/mushrooms';
import { dist } from '../src/sim/math';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const node = (globalThis as { process?: { env: Record<string, string | undefined>; stdout: { write(s: string): void } } }).process;
const env = node?.env ?? {};
const skills = { sight: 4, sixthSense: 4, running: 4 };
const game = (id: string, seed = 5, opts = {}) => new Sim(new World(seed, undefined, zoneOf(id)), seed + 1, { ...worldOptionsFor(40), ...opts });
const step = (sim: Sim, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) sim.step(1 / 60);
};

describe('mushrooms', () => {
  it('come up far from everyone, one at a time, up to the zone’s number', () => {
    const sim = game('start');
    const me = sim.addPlayer({ name: 'A', color: 0, skills, isHuman: true });
    sim.step(1 / 60);
    expect(sim.mushrooms.length).toBe(1);
    // Far beyond what anyone sees: on this map nobody is near.
    expect(dist(sim.mushrooms[0].pos, me.pos)).toBeGreaterThan(mushroomSightRange(skills));
    step(sim, MUSHROOM_DELAY * 3);
    expect(sim.mushrooms.filter((m) => m.state === 'growing').length).toBe(zoneOf('start').games.mushrooms);
  });

  it('holding E long enough picks it, for the zone’s pay; it rots if nobody does', () => {
    const sim = game('average');
    const me = sim.addPlayer({ name: 'A', color: 0, skills, isHuman: true });
    sim.step(1 / 60);
    const m = sim.mushrooms[0];
    me.pos = { x: m.pos.x + PICK_RANGE - 0.2, z: m.pos.z };
    me.input = { ...emptyInput(), interact: true };
    expect(MUSHROOM_PICK_TIME).toBeGreaterThan(PICK_TIME);
    step(sim, MUSHROOM_PICK_TIME - 0.2);
    expect(m.state).toBe('growing');
    expect(sim.pickFraction(me)).toBeGreaterThan(0.9);
    // Letting go means starting over.
    me.input = emptyInput();
    sim.step(1 / 60);
    me.input = { ...emptyInput(), interact: true };
    step(sim, MUSHROOM_PICK_TIME - 0.2);
    expect([m.state, me.coins]).toEqual(['growing', 0]);
    step(sim, 0.4);
    expect(m.state).toBe('picked');
    expect(me.coins).toBe(COINS_PER_MUSHROOM * 1.5);

    step(sim, MUSHROOM_DELAY + 1);
    const next = sim.mushrooms.find((x) => x.state === 'growing')!;
    step(sim, MUSHROOM_SECONDS);
    expect(next.state).toBe('rotten');
  });

  it('two can pick the same one: whoever finishes first has it, the other gets nothing', () => {
    const sim = game('start');
    const [a, b] = ['A', 'B'].map((name) => sim.addPlayer({ name, color: 0, skills, isHuman: true }));
    sim.step(1 / 60);
    const m = sim.mushrooms[0];
    a.pos = { x: m.pos.x + 1, z: m.pos.z };
    b.pos = { x: m.pos.x - 1, z: m.pos.z };
    b.input = { ...emptyInput(), interact: true };
    step(sim, 1);
    a.input = { ...emptyInput(), interact: true };
    step(sim, MUSHROOM_PICK_TIME);
    expect([m.state, m.by]).toEqual(['picked', b.id]);
    expect(a.coins).toBe(0);
    expect([a.pickTarget, a.pickProgress]).toEqual([null, 0]);
  });

  it('a bot that sees one and wants it races for it', () => {
    const sim = game('start', 5, { mushrooms: 1 });
    const ai = new AIDirector(sim, 3);
    populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 1 });
    // Most bots let most mushrooms be (MUSHROOM_WISH); this one wants them all.
    (ai.brains[0] as unknown as { wantsMushroom: () => boolean }).wantsMushroom = () => true;
    sim.step(1 / 60);
    const m = sim.mushrooms[0];
    const bot = sim.players.find((p) => !p.isHuman)!;
    bot.coins = 0; // (With its savings, it might go and build a shop instead.)
    bot.pos = { x: m.pos.x + 12, z: m.pos.z };
    for (let i = 0; i < 20 * 60 && m.state === 'growing'; i++) {
      ai.update(1 / 60);
      sim.step(1 / 60);
    }
    expect([m.state, m.by]).toEqual(['picked', bot.id]);
  });

  // With TUNE=1: how far from the nearest player they come up, and how many are found, with 40 bots.
  it.runIf(env.TUNE)('measure: a start zone with 40 bots', () => {
    for (const id of ['start', 'average', 'warzone']) {
      const sim = game(id);
      const ai = new AIDirector(sim, 7);
      populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 39 });
      const seen = new Map<number, number>();
      const fate = new Map<number, { state: string; after: number }>();
      for (let i = 0; i < Number(env.TUNE_MINUTES ?? 10) * 60 * 60; i++) {
        ai.update(1 / 60);
        sim.step(1 / 60);
        for (const m of sim.mushrooms) {
          if (!seen.has(m.id)) seen.set(m.id, Math.min(...sim.players.filter((p) => !p.ghost).map((p) => dist(p.pos, m.pos))));
          if (m.state !== 'growing' && !fate.has(m.id)) fate.set(m.id, { state: m.state, after: m.endedAt! - m.grewAt });
        }
      }
      const all = [...seen.values()];
      const picked = [...fate.values()].filter((f) => f.state === 'picked');
      const mean = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length));
      node?.stdout.write(id + ' ' + JSON.stringify({ spawned: all.length, picked: picked.length, rotten: fate.size - picked.length, meanNearest: mean(all), meanPickAfter: mean(picked.map((f) => f.after)), sight: mushroomSightRange(skills) }) + '\n');
    }
  }, 600000);
});
