import { describe, expect, it } from 'vitest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import { Rng } from '../src/sim/math';
import { playersIn, populate, worldOptionsFor } from '../src/sim/roster';
import {
  COINS_PER_FLOWER,
  COINS_PER_PASS,
  COINS_PER_PIGEON,
  DUEL_STAKE,
  emptyInput,
  MAX_KILL_LOOT,
  Sim,
  STEAL_SECONDS,
} from '../src/sim/sim';
import { COINS_PER_SHACK, SHACK_COST } from '../src/sim/shacks';
import { World } from '../src/sim/world';
import { PLAIN, zoneOf, ZONES } from '../src/sim/zones';
import { TESTED_ZONES } from './focus';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const game = (id: string, seed = 5) => new Sim(new World(seed, undefined, zoneOf(id)), seed + 1, worldOptionsFor(40));
const step = (sim: Sim, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) sim.step(1 / 60);
};

describe('zones', () => {
  it('are all as big, with as many players', () => {
    expect(ZONES.map((z) => [new World(5, undefined, z).sizeX, playersIn(z)])).toEqual(ZONES.map(() => [500, 60]));
  });

  it('the same seed and zone make the same land, another zone makes other land', () => {
    const a = new World(9, undefined, zoneOf('warzone'));
    const b = new World(9, undefined, zoneOf('warzone'));
    expect(a.trees).toEqual(b.trees);
    expect(a.bridges).toEqual(b.bridges);
    const wooded = (w: World) => w.trees.length / (w.sizeX * w.sizeZ);
    expect(wooded(a)).toBeGreaterThan(wooded(new World(9, undefined, zoneOf('start'))) * 2);
  });

  it('every zone finds room for all its games, whatever the seed', () => {
    for (const z of TESTED_ZONES) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const sim = game(z.id, seed);
        expect([z.id, sim.blooms.length, sim.ranges.length, sim.fields.length, sim.crowns.length]).toEqual([
          z.id, z.games.blooms, z.games.shootSpots, z.games.ballFields, z.games.crowns,
        ]);
        for (const kind of ['devil', 'angel', 'thief', 'survival', 'judge'] as const)
          expect(sim.totems.filter((t) => t.kind === kind).length).toBe(z.totems[kind]);
        expect(sim.shacks.map((s) => s.kind).sort()).toEqual(['boots', 'fun', 'melee', 'ranged', 'vehicles']);
      }
    }
  }, 60000);

  it('pay follows the designer guide: the first zone with a type of game pays ×1, more danger pays more', () => {
    const [start, average, war] = ZONES.map((z) => game(z.id).pay);
    expect([start.flower, average.flower, war.flower]).toEqual([1, 1.5, 3].map((m) => m * COINS_PER_FLOWER));
    expect([start.pigeon, average.pigeon, war.pigeon]).toEqual([1, 1.5, 3].map((m) => m * COINS_PER_PIGEON));
    expect([start.pass, average.pass, war.pass]).toEqual([1, 1.5, 2.5].map((m) => m * COINS_PER_PASS));
    expect([average.kill, war.kill]).toEqual([MAX_KILL_LOOT, 2 * MAX_KILL_LOOT]);
    expect(war.duel).toBe(2 * DUEL_STAKE);
    expect(new Sim(new World(7)).pay.flower).toBe(COINS_PER_FLOWER);
    expect(zoneOf('nonsense')).toBe(PLAIN);
  });

  it('a neutral shack of a kind stands until a player builds one, and comes back when that is gone', () => {
    const sim = game('warzone');
    const p = sim.addPlayer({ name: 'A', color: 0, skills, isHuman: true });
    p.coins = SHACK_COST;
    p.facing = 0;
    do p.pos = sim.findTotemSpot();
    while (sim.buildProblem(p));
    p.input = { ...emptyInput(), build: { kind: 'melee', turn: 0 }, aim: 0, face: 0 };
    sim.step(1 / 60);
    p.input = emptyInput();
    expect(p.coins).toBe(0);
    const owners = (kind: string) => sim.shacks.filter((s) => s.kind === kind).map((s) => s.owner);
    expect([owners('melee'), owners('ranged'), owners('boots')]).toEqual([[p.id], [-1], [-1]]);
    sim.shacks.splice(sim.shacks.findIndex((s) => s.owner === p.id), 1);
    sim.step(1 / 60);
    expect(owners('melee')).toEqual([-1]);
  });

  it('wrecking a shack never pays more than building one costs', () => {
    for (const z of ZONES) expect(game(z.id).pay.shack).toBe(COINS_PER_SHACK);
    expect(COINS_PER_SHACK).toBeLessThan(SHACK_COST);
  });

  it('the start zone has no dangerous quests, but forbids no duels: a bot answers a human who calls', () => {
    const sim = game('start');
    expect(sim.hasTotem('devil', 'angel', 'survival')).toBe(false);
    const ai = new AIDirector(sim, 7);
    const me = populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 39 });
    expect(sim.canRitual(me, 'duel')).toBe(true);
    me.input = { ...emptyInput(), ritual: 'duel' };
    for (let i = 0; i < 180 * 60 && !me.duel; i++) {
      ai.update(1 / 60);
      sim.step(1 / 60);
      me.input = emptyInput();
    }
    expect(me.duel).not.toBeNull();
  }, 60000);

  it('bots take no revenge and no contracts at the start, and do elsewhere', () => {
    const seen = (id: string) => {
      const sim = new Sim(new World(5, undefined, zoneOf(id)), 6, { ...worldOptionsFor(40), storms: [], herds: 0 });
      const ai = new AIDirector(sim, 7);
      const me = sim.addPlayer({ name: 'H', color: 0, skills, isHuman: true });
      me.coins = 20000;
      const bots = Array.from({ length: 24 }, (_, i) => {
        const p = sim.addPlayer({ name: `B${i}`, color: 0, skills, pos: sim.world.findLand(new Rng(i), me.pos, 3, 12) });
        p.carried = p.item = 'sword';
        p.carriedUntil = sim.time + 300;
        ai.add(p, BOT_TYPES['pack hunter']);
        return p;
      });
      // Half of them were killed by the human, who also asks the others to protect them.
      const rules = sim as unknown as { kill: (q: unknown, by: unknown, how: string) => void };
      for (const p of bots.slice(0, 12)) rules.kill(p, me, 'sword');
      me.input = { ...emptyInput(), contract: { kind: 'protect', target: me.id, pay: 300, stake: 0, minutes: 5, limit: 10 } };
      sim.step(1 / 30);
      me.input = emptyInput();
      expect(sim.contracts.length).toBe(1);
      let revenge = 0;
      let taken = 0;
      for (let t = 0; t < 60; t += 1 / 30) {
        ai.update(1 / 30);
        sim.step(1 / 30);
        revenge = Math.max(revenge, bots.filter((p) => p.quest?.kind === 'revenge').length);
        taken = Math.max(taken, ...sim.contracts.map((o) => o.takers.length));
      }
      return { revenge, taken };
    };
    expect(seen('start')).toEqual({ revenge: 0, taken: 0 });
    const elsewhere = seen('average');
    expect(elsewhere.revenge).toBeGreaterThan(0);
    expect(elsewhere.taken).toBeGreaterThan(0);
  }, 60000);

  it('a pickpocket takes the usual at the start and on average, and twice that in the warzone', () => {
    const taken = ['start', 'average', 'warzone'].map((id) => {
      const sim = game(id);
      const thief = sim.addPlayer({ name: 'T', color: 0, skills, isHuman: true });
      const victim = sim.addPlayer({ name: 'V', color: 0, skills, isHuman: true, pos: { x: thief.pos.x, z: thief.pos.z + 1.2 } });
      thief.facing = victim.facing = 0;
      thief.quest = { kind: 'thief', until: 1e9, count: 0 };
      victim.coins = 300;
      for (let i = 0; i < 120 + (STEAL_SECONDS + 0.5) * 60; i++) {
        // Out of the victim's mind first, then the theft.
        thief.input = { ...emptyInput(), interact: i > 120, sneak: true };
        sim.step(1 / 60);
      }
      return thief.coins;
    });
    expect(taken).toEqual([30, 30, 60]);
  });

  it('is no safe zone: at the start, a sword kills like anywhere else', () => {
    const sim = game('start');
    const a = sim.addPlayer({ name: 'A', color: 0, skills, isHuman: true });
    const b = sim.addPlayer({ name: 'B', color: 0, skills, isHuman: true, pos: { x: a.pos.x, z: a.pos.z + 1.2 } });
    a.carried = a.item = 'sword';
    a.input = { ...emptyInput(), use: true, aim: 0 };
    sim.step(1 / 60);
    a.input = emptyInput();
    step(sim, 1);
    expect(b.ghost).toBe(true);
    expect(a.coins).toBe(0);
  });

  it('bots live by their zone: nobody dies at the start, many do in the warzone', () => {
    const deaths = (id: string, seed: number) => {
      // Killed by someone on purpose, that is: lightning and stray arrows on a deer hunt aside.
      const sim = new Sim(new World(seed, undefined, zoneOf(id)), seed + 1, { ...worldOptionsFor(40), storms: [], herds: 0 });
      const ai = new AIDirector(sim, 7);
      populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 39 });
      for (let i = 0; i < 180 * 60; i++) {
        ai.update(1 / 60);
        sim.step(1 / 60);
      }
      return sim.players.reduce((n, p) => n + p.stats.deaths, 0);
    };
    expect(deaths('start', 5)).toBe(0);
    // About 13 in these three minutes, but anything from 1 to 30 in a single game: so, up to eight games
    // (over 100 deaths together), stopping as soon as there are plenty.
    let killed = 0;
    for (let seed = 5; seed <= 12 && killed <= 40; seed++) killed += deaths('warzone', seed);
    expect(killed).toBeGreaterThan(40);
  }, 240000);
});
