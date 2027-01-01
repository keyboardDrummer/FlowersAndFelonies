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
  MUSHROOM_COINS_MAX,
  MUSHROOM_COINS_MIN,
  MUSHROOM_DELAY,
  MUSHROOM_PICK_TIME,
  MUSHROOM_SECONDS,
  MUSHROOM_TREE_GAP,
  mushroomCoins,
  mushroomNoticeRange,
  mushroomSightRange,
} from '../src/sim/mushrooms';
import { dist } from '../src/sim/math';
import { sightRange } from '../src/sim/skills';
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
  it('come up close to trees, out of everyone’s sight, one at a time, up to the zone’s number', () => {
    for (const id of ['goldwood', 'average', 'warzone']) {
      const sim = game(id);
      const me = sim.addPlayer({ name: 'A', color: 0, skills, isHuman: true });
      sim.step(1 / 60);
      expect(sim.mushrooms.length).toBe(1);
      const seen = new Set<number>();
      for (let t = 0; t < MUSHROOM_SECONDS * 3; t += 1 / 20) {
        sim.step(1 / 20);
        for (const m of sim.mushrooms) {
          if (seen.has(m.id)) continue;
          seen.add(m.id);
          expect(dist(m.pos, me.pos)).toBeGreaterThan(mushroomSightRange(skills));
          expect(sim.world.trees.some((x) => dist(x.pos, m.pos) <= x.trunkRadius + MUSHROOM_TREE_GAP)).toBe(true);
          expect(sim.world.blocked(m.pos)).toBe(false);
        }
        if (Math.abs(t - MUSHROOM_DELAY * 7.5) < 0.02) expect(sim.mushrooms.filter((m) => m.state === 'growing').length).toBe(zoneOf(id).games.mushrooms);
      }
      expect(seen.size).toBeGreaterThan(8);
    }
  });

  it('are harder to spot than flowers, and are only told about from close by', () => {
    const sim = game('goldwood');
    const me = sim.addPlayer({ name: 'A', color: 0, skills, isHuman: true });
    sim.step(1 / 60);
    const m = sim.mushrooms[0];
    const from = (d: number) => {
      me.pos = { x: m.pos.x + d, z: m.pos.z };
      return [sim.canSeeMushroom(me, m), sim.noticesMushroom(me, m)];
    };
    expect(mushroomSightRange(skills)).toBeLessThan(sightRange(skills) / 2);
    expect(from(mushroomSightRange(skills) + 0.5)).toEqual([false, false]);
    expect(from(mushroomSightRange(skills) - 0.5)).toEqual([true, false]);
    expect(from(mushroomNoticeRange(skills) - 0.5)).toEqual([true, true]);
  });

  it('ripen faster and faster: most of what they are worth comes at the end', () => {
    expect([mushroomCoins(0), mushroomCoins(1)]).toEqual([MUSHROOM_COINS_MIN, MUSHROOM_COINS_MAX]);
    expect(mushroomCoins(0.5)).toBeLessThan((MUSHROOM_COINS_MIN + MUSHROOM_COINS_MAX) / 2);
    expect(mushroomCoins(1) - mushroomCoins(0.9)).toBeGreaterThan(mushroomCoins(0.2) - mushroomCoins(0.1));
  });

  it('holding E long enough picks it, for what it is worth by then, times the zone’s pay', () => {
    const sim = game('average');
    const me = sim.addPlayer({ name: 'A', color: 0, skills, isHuman: true });
    sim.step(1 / 60);
    const m = sim.mushrooms[0];
    step(sim, MUSHROOM_SECONDS / 2);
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
    expect(me.coins).toBe(Math.round(mushroomCoins((m.endedAt! - m.grewAt) / MUSHROOM_SECONDS) * 1.5));
    expect(me.coins).toBeGreaterThan(mushroomCoins(0.5) * 1.5);
  });

  it('burst when they are ripe, and whoever was still picking gets nothing', () => {
    const sim = game('goldwood');
    const me = sim.addPlayer({ name: 'A', color: 0, skills, isHuman: true });
    sim.step(1 / 60);
    const m = sim.mushrooms[0];
    step(sim, MUSHROOM_SECONDS - 3);
    me.pos = { x: m.pos.x + 1, z: m.pos.z };
    me.input = { ...emptyInput(), interact: true };
    step(sim, 4);
    expect([m.state, m.by, me.coins, me.pickTarget]).toEqual(['burst', null, 0, null]);
    expect(sim.events.some((e) => e.type === 'mushroomBurst' && e.involves.includes(me.id))).toBe(true);
  });

  it('two can pick the same one: whoever finishes first has it, the other gets nothing', () => {
    const sim = game('goldwood');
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

  describe('a bot that wants one', () => {
    const withBot = () => {
      const sim = game('goldwood', 5, { mushrooms: 1, blooms: 0, shootSpots: 0, ballFields: 0, crowns: 0, herds: 0, golf: 0, storms: [] });
      const ai = new AIDirector(sim, 3);
      populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 1 });
      const brain = ai.brains[0];
      // Most bots let most mushrooms be (MUSHROOM_WISH); this one wants them all.
      (brain.forager as unknown as { wish: number }).wish = 1;
      sim.step(1 / 60);
      const m = sim.mushrooms[0];
      const bot = brain.player;
      bot.coins = 0; // (With its savings, it might go and build a shop instead.)
      bot.pos = { x: m.pos.x + 8, z: m.pos.z };
      return { sim, ai, m, bot, human: sim.players.find((p) => p.isHuman)! };
    };
    const play = (sim: Sim, ai: AIDirector, seconds: number, until: () => boolean) => {
      for (let i = 0; i < seconds * 60 && !until(); i++) {
        ai.update(1 / 60);
        sim.step(1 / 60);
      }
    };

    it('lets it ripen, and is back in time to pick it', () => {
      const { sim, ai, m, bot } = withBot();
      play(sim, ai, MUSHROOM_SECONDS + 1, () => m.state !== 'growing');
      expect([m.state, m.by]).toEqual(['picked', bot.id]);
      expect(m.endedAt! - m.grewAt).toBeGreaterThan(MUSHROOM_SECONDS * 0.4);
    });

    it('picks it right away when someone else is close to it', () => {
      const { sim, ai, m, bot, human } = withBot();
      human.pos = { x: m.pos.x, z: m.pos.z + 3 };
      play(sim, ai, 25, () => m.state !== 'growing');
      expect([m.state, m.by]).toEqual(['picked', bot.id]);
    });
  });

  // With TUNE=1: how far from the nearest player they come up, and how many are found, with 40 bots.
  it.runIf(env.TUNE)('measure: a start zone with 40 bots', () => {
    for (const id of (env.TUNE_ZONE ?? 'start,average,warzone').split(',')) {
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
      node?.stdout.write(id + ' ' + JSON.stringify({ spawned: all.length, picked: picked.length, burst: fate.size - picked.length, meanNearest: mean(all), meanPickAfter: mean(picked.map((f) => f.after)), pickedInFirstThird: picked.filter((f) => f.after < MUSHROOM_SECONDS / 3).length, meanCoins: mean(picked.map((f) => mushroomCoins(f.after / MUSHROOM_SECONDS))) }) + '\n');
    }
  }, 600000);
});
