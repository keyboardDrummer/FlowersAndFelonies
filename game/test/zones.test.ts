import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { populate, worldOptionsFor } from '../src/sim/roster';
import { DUEL_STAKE, PRESTIGE_PER_FLOWER, PRESTIGE_PER_KILL, PRESTIGE_PER_PASS, PRESTIGE_PER_PIGEON, Sim, emptyInput } from '../src/sim/sim';
import { SHACK_COST, PRESTIGE_PER_SHACK } from '../src/sim/shacks';
import { PRESTIGE_PER_LOOT } from '../src/sim/heist';
import { World } from '../src/sim/world';
import { PLAIN, ZONES, zoneOf } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const game = (id: string, seed = 5) => new Sim(new World(seed, undefined, zoneOf(id)), seed + 1, worldOptionsFor(40));
const step = (sim: Sim, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) sim.step(1 / 60);
};

describe('zones', () => {
  it('the same seed and zone make the same land, another zone makes other land', () => {
    const a = new World(9, undefined, zoneOf('warzone'));
    const b = new World(9, undefined, zoneOf('warzone'));
    expect(a.trees).toEqual(b.trees);
    expect(a.bridges).toEqual(b.bridges);
    expect(a.trees.length).toBeGreaterThan(new World(9, undefined, zoneOf('start')).trees.length * 2);
  });

  it('every zone finds room for all its games, whatever the seed', () => {
    for (const z of ZONES) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const sim = game(z.id, seed);
        expect([z.id, sim.hunts.length, sim.ranges.length, sim.fields.length, sim.heists.length]).toEqual([
          z.id, z.games.huntSpots, z.games.shootSpots, z.games.ballFields, z.games.heistSpots,
        ]);
        for (const kind of ['devil', 'angel', 'survival', 'judge'] as const)
          expect(sim.totems.filter((t) => t.kind === kind).length).toBe(z.totems[kind]);
        expect(sim.shacks.map((s) => s.kind).sort()).toEqual(z.id === 'start' ? ['boots'] : ['boots', 'melee', 'ranged']);
      }
    }
  }, 60000);

  it('pay follows the designer guide: the first zone with a type of game pays ×1, more danger pays more', () => {
    const [start, average, war] = ZONES.map((z) => game(z.id).pay);
    expect([start.flower, average.flower, war.flower]).toEqual([1, 1.5, 4].map((m) => m * PRESTIGE_PER_FLOWER));
    expect([start.pigeon, average.pigeon, war.pigeon]).toEqual([1, 1.5, 4].map((m) => m * PRESTIGE_PER_PIGEON));
    expect([start.pass, average.pass, war.pass]).toEqual([1, 1.5, 3.5].map((m) => m * PRESTIGE_PER_PASS));
    expect([start.loot, average.loot, war.loot]).toEqual([1, 1.5, 3.5].map((m) => m * PRESTIGE_PER_LOOT));
    expect([average.kill, war.kill]).toEqual([PRESTIGE_PER_KILL, 2 * PRESTIGE_PER_KILL]);
    expect(war.duel).toBe(2 * DUEL_STAKE);
    expect(new Sim(new World(7)).pay.flower).toBe(PRESTIGE_PER_FLOWER);
    expect(zoneOf('nonsense')).toBe(PLAIN);
  });

  it('everyone begins with the price of a shack in the warzone, half of that on average, and nothing at the start', () => {
    const begin = ZONES.map((z) => {
      const sim = game(z.id);
      populate(sim, new AIDirector(sim, 7), { humanName: 'H', humanSkills: skills, bots: 5 });
      return [...new Set(sim.players.map((p) => p.prestige))];
    });
    expect(begin).toEqual([[0], [SHACK_COST / 2], [SHACK_COST]]);
  });

  it('a neutral shack of a kind stands until a player builds one, and comes back when that is gone', () => {
    const sim = game('warzone');
    const p = sim.addPlayer({ name: 'A', color: 0, skills, isHuman: true });
    p.facing = 0;
    do p.pos = sim.findTotemSpot();
    while (sim.buildProblem(p));
    p.input = { ...emptyInput(), build: { kind: 'melee', turn: 0 }, aim: 0, face: 0 };
    sim.step(1 / 60);
    p.input = emptyInput();
    expect(p.prestige).toBe(0);
    const owners = (kind: string) => sim.shacks.filter((s) => s.kind === kind).map((s) => s.owner);
    expect([owners('melee'), owners('ranged'), owners('boots')]).toEqual([[p.id], [-1], [-1]]);
    sim.shacks.splice(sim.shacks.findIndex((s) => s.owner === p.id), 1);
    sim.step(1 / 60);
    expect(owners('melee')).toEqual([-1]);
  });

  it('wrecking a shack never pays more than building one costs', () => {
    for (const z of ZONES) expect(game(z.id).pay.shack).toBe(PRESTIGE_PER_SHACK);
    expect(PRESTIGE_PER_SHACK).toBeLessThan(SHACK_COST);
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

  it('a pickpocket takes the usual at the start and on average, and twice that in the warzone', () => {
    const taken = ['start', 'average', 'warzone'].map((id) => {
      const sim = game(id);
      const thief = sim.addPlayer({ name: 'T', color: 0, skills, isHuman: true });
      const victim = sim.addPlayer({ name: 'V', color: 0, skills, isHuman: true, pos: { x: thief.pos.x, z: thief.pos.z + 1.2 } });
      thief.facing = victim.facing = 0;
      thief.prestige = 0;
      victim.prestige = 300;
      for (let i = 0; i < 270; i++) {
        // Out of the victim's mind first, then the theft.
        thief.input = { ...emptyInput(), interact: i > 120, sneak: true };
        sim.step(1 / 60);
      }
      return thief.prestige;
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
    expect(a.prestige).toBe(0);
  });

  it('bots live by their zone: nobody dies at the start, many do in the warzone', () => {
    const deaths = ['start', 'warzone'].map((id) => {
      const sim = game(id);
      const ai = new AIDirector(sim, 7);
      populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 39 });
      for (let i = 0; i < 180 * 60; i++) {
        ai.update(1 / 60);
        sim.step(1 / 60);
      }
      return sim.players.reduce((n, p) => n + p.stats.deaths, 0);
    });
    expect(deaths[0]).toBe(0);
    expect(deaths[1]).toBeGreaterThan(10);
  }, 120000);
});
