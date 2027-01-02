import { describe, expect, it } from 'vitest';
import { lookOf } from '../src/render/zoneLooks';
import { MUSHROOM_DELAY, MUSHROOM_SECONDS } from '../src/sim/mushrooms';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import {
  GRID,
  PLAYS,
  RISKS,
  ZONES,
} from '../src/sim/zones';

describe('the nine zones', () => {
  it('are every combination of how players relate and how much they can lose, each once', () => {
    expect(ZONES).toHaveLength(9);
    for (const play of PLAYS) for (const risk of RISKS) expect(ZONES.filter((z) => z.play === play && z.risk === risk)).toHaveLength(1);
    expect(new Set(GRID).size).toBe(9);
  });

  it('where it is safe nothing takes what you have: no storms, thieves, coin magnets, devils or nobles', () => {
    for (const z of ZONES.filter((x) => x.risk === 'safe')) {
      const sim = new Sim(new World(5, undefined, z), 6);
      expect([sim.storms.length, sim.crowns.length, sim.curses.length]).toEqual([0, 0, 0]);
      expect(sim.totems.filter((t) => ['devil', 'angel', 'thief', 'survival'].includes(t.kind))).toEqual([]);
      expect([z.multiplier.competitiveDangerous, !!z.war]).toEqual([0, false]);
    }
    for (const z of ZONES.filter((x) => x.risk !== 'safe')) expect(z.storms?.length).toBeGreaterThan(0);
  });

  it('cooperative zones have only games to play together or alone, and competitive ones none to play together', () => {
    for (const z of ZONES) {
      const { ballFields = 0, herds = 0, droves = 0, bulls = 0, wolves = 0, golf = 0, mushrooms = 0, crowns = 0 } = z.games;
      const [together, against] = [ballFields + herds + droves + bulls + Math.sign(wolves), golf + mushrooms + crowns + (z.totems.devil ?? 0) + (z.totems.survival ?? 0)];
      if (z.play === 'cooperative') expect([together > 0, against, z.multiplier.competitiveDangerous]).toEqual([true, 0, 0]);
      if (z.play === 'competitive') expect([together, against > 0]).toEqual([0, true]);
      if (z.play === 'mixed') expect([together > 0, against > 0]).toEqual([true, true]);
    }
  });

  it('show both: the danger is in the streams, and snow lies where they compete', () => {
    const streams = { safe: 'water', mixed: 'canyon', dangerous: 'lava' };
    for (const z of ZONES) {
      expect(z.streams ?? 'water').toBe(streams[z.risk]);
      expect(!!lookOf(z).snow).toBe(z.play === 'competitive');
      expect(!!lookOf(z).lava).toBe(z.risk === 'dangerous');
      expect(!!lookOf(z).layers).toBe(z.risk === 'mixed');
    }
  });

  it('never ask for more mushrooms than can be there at a time', () => {
    for (const z of ZONES) expect(z.games.mushrooms ?? 0).toBeLessThanOrEqual(MUSHROOM_SECONDS / MUSHROOM_DELAY);
  });

  it('pay by how dangerous they are, whoever you play with or against', () => {
    // (But for fights, which pay nothing where it is safe or people play together.)
    for (const risk of RISKS) expect(new Set(ZONES.filter((z) => z.risk === risk).map((z) => JSON.stringify([{ ...z.multiplier, competitiveDangerous: 0 }, z.reviveDistance]))).size).toBe(1);
    for (const z of ZONES) expect(z.multiplier.competitiveDangerous > 0).toBe(z.risk !== 'safe' && z.play !== 'cooperative');
  });
});
