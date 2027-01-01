import { describe, expect, it } from 'vitest';
import {
  AIDirector,
  BOT_TYPES,
  BotType,
  botType,
} from '../src/sim/ai';
import { Rng } from '../src/sim/math';
import {
  addBot,
  AI_PLAYERS,
  balanceBots,
  botChoices,
  botProfiles,
  MAX_BOTS,
  playersIn,
  populate,
  PUBLIC_PLAYERS,
  ZONE_TYPES,
} from '../src/sim/roster';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { MIXED, zoneOf, ZONES } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const names = (bots: { name: string }[]) => bots.map((b) => b.name);
const types = (bots: ReturnType<typeof botProfiles>) => {
  const c = Object.fromEntries(Object.keys(BOT_TYPES).map((t) => [t, 0])) as Record<BotType, number>;
  for (const b of bots) c[botType(b.personality)]++;
  return c;
};
const game = (id: string, bots: number) => {
  const sim = new Sim(new World(5, undefined, zoneOf(id)), 6);
  const ai = new AIDirector(sim, 7);
  populate(sim, ai, { humanName: 'H', humanSkills: skills, bots });
  return { sim, ai, bots: sim.players.filter((p) => !p.isHuman) };
};

describe('the favorite zone of a bot', () => {
  it('a zone on its own has only bots that favor it, always the same ones', () => {
    for (const z of ZONES) {
      const bots = botProfiles(MAX_BOTS, z);
      expect(bots.every((b) => b.favorite === z.id)).toBe(true);
      expect(new Set(names(bots)).size).toBe(MAX_BOTS);
      expect(botProfiles(MAX_BOTS, z)).toEqual(bots);
      expect(names(game(z.id, 39).bots)).toEqual(names(bots.slice(0, 39)));
      // Nobody in a public game is "Anouk 2".
      expect(names(bots.slice(0, PUBLIC_PLAYERS)).filter((n) => /\d/.test(n))).toEqual([]);
    }
  });

  it('no bot favors two zones, and the named ones come first where they like it', () => {
    const all = ZONES.flatMap((z) => names(botProfiles(MAX_BOTS, z)));
    expect(new Set(all).size).toBe(all.length);
    for (const z of ZONES) {
      const named = AI_PLAYERS.filter((b) => b.favorite === z.id);
      expect(botProfiles(named.length, z)).toEqual(named);
      expect(named.map((b) => botType(b.personality))).toEqual(ZONE_TYPES[z.id].slice(0, named.length));
    }
  });

  it('the Meadows draw the peaceful, Frozen Hell the aggressive, and Midland some of all', () => {
    const [start, average, warzone] = ZONES.slice(0, 3).map((z) => types(botProfiles(40, z)));
    expect(start).toEqual({ 'lone wolf': 5, 'pack hunter': 5, hermit: 5, socialite: 15, artist: 10 });
    expect(average).toEqual({ 'lone wolf': 10, 'pack hunter': 10, hermit: 5, socialite: 10, artist: 5 });
    expect(warzone).toEqual({ 'lone wolf': 13, 'pack hunter': 13, hermit: 5, socialite: 6, artist: 3 });
  });

  it('the mixed world has the bots of every zone, and more of them, each starting in its favorite', () => {
    const bots = botProfiles(180, MIXED);
    for (const z of ZONES) {
      const here = names(bots.filter((b) => b.favorite === z.id));
      expect(here.length).toBe(20);
      expect(here).toEqual(names(botProfiles(here.length, z)));
    }
    // As many as the games of its squares together.
    expect(playersIn(MIXED)).toBe(MIXED.strips!.reduce((n, z) => n + playersIn(z), 0));
    expect(playersIn(MIXED)).toBe(180);
    // The start screen offers totals: you get what you pick, and what the world is made for is one of them.
    expect(botChoices(MIXED)).toEqual([0, 9, 18, 45, 90, 180]);
    for (const z of [...ZONES, MIXED]) expect(botChoices(z)).toContain(playersIn(z));

    const { sim, bots: players } = game('mixed', 180);
    expect(players.length).toBe(180);
    const favorite = new Map(bots.map((b) => [b.name, b.favorite]));
    for (const p of players) expect(sim.world.zoneAt(p.pos).id).toBe(favorite.get(p.name));
    for (let k = 0; k < 9; k++) expect(players.filter((p) => sim.world.stripAt(p.pos) === k).length).toBe(20);
  });

  it('zones may have different numbers of players: the mixed world follows', () => {
    const busy = { ...MIXED, strips: MIXED.strips!.map((z) => (z.id === 'start' ? { ...z, players: 40 } : z)) };
    expect(playersIn(busy)).toBe(200);
    const bots = botProfiles(200, busy);
    expect(ZONES.map((z) => bots.filter((b) => b.favorite === z.id).length)).toEqual([40, 20, 20, 20, 20, 20, 20, 20, 20]);
  });

  it('in the mixed world bots stay in their own square, and places are filled and freed where it is needed', () => {
    const { sim, ai } = game('mixed', 90);
    const w = sim.world;
    const count = () => w.strips.map((_, k) => sim.players.filter((p) => !p.isHuman && w.stripAt(p.pos) === k).length);
    expect(ai.brains.map((b) => b.home)).toEqual(sim.players.filter((p) => !p.isHuman).map((p) => w.stripAt(p.pos)));
    for (let i = 0; i < 40 * 20; i++) {
      ai.update(1 / 20);
      sim.step(1 / 20);
      for (const b of ai.brains) {
        const g = b.goal;
        const at = g?.kind === 'ball' ? g.field.arena.center : g?.kind === 'shoot' ? g.spot.arena.center : g?.kind === 'golf' ? g.course.tee : null;
        if (at) expect(w.stripAt(at)).toBe(b.home);
      }
    }
    for (const n of count()) expect(Math.abs(n - 10)).toBeLessThanOrEqual(4);
    // Everyone leaves Frozen Hell for the Meadows: who comes in next goes there, and who leaves next goes from the Meadows.
    for (const p of sim.players) if (w.stripAt(p.pos) === 2) p.pos = { ...w.spawnPoint };
    const rng = new Rng(3);
    expect(w.stripAt(addBot(sim, ai, rng).pos)).toBe(2);
    const meadows = count()[6];
    balanceBots(sim, ai, sim.players.length - 1, rng);
    expect(count()[6]).toBe(meadows - 1);
  }, 120000);

  it('a bot that takes the place of a human favors a zone of that world too', () => {
    for (const id of ['start', 'average', 'warzone', 'mixed']) {
      const { sim, ai } = game(id, 20);
      const favorite = new Map(botProfiles(200, zoneOf(id)).map((b) => [b.name, b.favorite]));
      const rng = new Rng(3);
      for (let i = 0; i < 12; i++) {
        const p = addBot(sim, ai, rng);
        expect(sim.world.zoneAt(p.pos).id).toBe(favorite.get(p.name));
      }
      balanceBots(sim, ai, 25, rng);
      balanceBots(sim, ai, 40, rng);
      expect(sim.players.length).toBe(40);
      expect(new Set(names(sim.players)).size).toBe(40);
      for (const p of sim.players) if (!p.isHuman) expect(favorite.has(p.name)).toBe(true);
    }
  });
});
