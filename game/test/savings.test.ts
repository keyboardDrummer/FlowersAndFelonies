import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { Rng } from '../src/sim/math';
import {
  addBot,
  populate,
  SAVINGS,
  worldOptionsFor,
} from '../src/sim/roster';
import { isShop } from '../src/sim/shacks';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

function start(seed: number, bots = 39) {
  const sim = new Sim(new World(seed, undefined, zoneOf('start')), seed + 1, worldOptionsFor(bots));
  const ai = new AIDirector(sim, seed + 2);
  const human = populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots });
  return { sim, ai, human, rich: sim.players.filter((p) => p.coins > 0) };
}

describe('savings at the start of a game', () => {
  it('go to a few random bots, not to the human', () => {
    const games = [1, 2, 3, 4, 5, 6].map((seed) => start(seed));
    for (const { human, rich } of games) {
      expect(human.coins).toBe(0);
      expect(rich.length).toBeGreaterThan(0);
      expect(rich.length).toBeLessThan(20);
      for (const p of rich) {
        expect(p.coins).toBeGreaterThanOrEqual(SAVINGS.min);
        expect(p.coins).toBeLessThanOrEqual(SAVINGS.max);
      }
    }
    // Others each game.
    expect(new Set(games.map((g) => g.rich.map((p) => p.name).join())).size).toBeGreaterThan(3);
  });

  it('go to at least one bot, if there are any, and to none that come later', () => {
    for (let seed = 1; seed <= 10; seed++) expect(start(seed, 2).rich.length).toBeGreaterThan(0);
    expect(start(1, 0).rich).toHaveLength(0);
    const { sim, ai } = start(1);
    expect(addBot(sim, ai, new Rng(1)).coins).toBe(0);
  });

  it('get the first shop built within minutes', () => {
    const { sim, ai } = start(4);
    const shop = () => sim.shacks.some((s) => s.owner >= 0 && isShop(s.kind));
    for (let t = 0; t < 120 && !shop(); t += 1 / 20) {
      ai.update(1 / 20);
      sim.step(1 / 20);
    }
    expect(shop()).toBe(true);
  }, 60_000);
});
