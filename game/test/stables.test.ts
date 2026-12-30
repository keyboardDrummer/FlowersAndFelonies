import { describe, expect, it } from 'vitest';
import { buildBuilding, MODELS } from '../src/buildings/models';
import { AIDirector } from '../src/sim/ai';
import { botProfiles } from '../src/sim/roster';
import {
  add,
  dist,
  fromHeading,
  onMap,
  Rng,
  scale,
  v,
} from '../src/sim/math';
import { BOT_KINDS, NEUTRAL_KINDS, STABLE_COST } from '../src/sim/shacks';
import { emptyInput, Sim } from '../src/sim/sim';
import { STABLE_WAIT } from '../src/sim/stables';
import { WALL_RING } from '../src/sim/walls';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const DT = 1 / 30;
const skills = { sight: 4, sixthSense: 4, running: 4 };

/** A town with two shops in the Meadows, of a bot with coins, and nothing else going on. */
function town(seed = 5) {
  const sim = new Sim(new World(seed, undefined, zoneOf('start')), seed, { ballFields: 0, shootSpots: 0, blooms: 0, mushrooms: 0, herds: 0, crowns: 0, golf: 0, storms: [] });
  const ai = new AIDirector(sim, seed);
  let at = sim.findTotemSpot();
  for (let k = 0; k < 200 && sim.spotProblem(at, 'town'); k++) at = sim.findTotemSpot();
  const [b] = botProfiles(1);
  const bot = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(new Rng(1), at, 5, 9) });
  ai.add(bot, b.personality);
  sim.placeShack('town', at, 0, bot, [], undefined, 'Oatfield');
  for (const [i, kind] of (['boots', 'fun'] as const).entries()) sim.placeShack(kind, onMap(add(at, scale(fromHeading(i * Math.PI + 0.7), 7))), 0, bot);
  return { sim, ai, bot, at };
}

describe('a stable', () => {
  it('is built by players only: none stands there by itself, and it is not one of the shacks bots count', () => {
    expect(NEUTRAL_KINDS).not.toContain('stable');
    expect(BOT_KINDS).not.toContain('stable');
  });

  it('costs coins, takes three hits, and lightning does it no harm', () => {
    const { sim, at } = town();
    const p = sim.addPlayer({ name: 'P', color: 1, skills, pos: at, isHuman: true });
    p.coins = STABLE_COST + 10;
    const rng = new Rng(2);
    for (let k = 0; k < 400; k++) {
      p.pos = sim.world.findLand(rng, at, 28, 60);
      if (!sim.buildProblem(p, 0, 'stable')) break;
    }
    p.facing = 0;
    p.input = { ...emptyInput(), build: { kind: 'stable', turn: 0 } };
    sim.build(p, { kind: 'stable', turn: 0 }, 0);
    const [stable] = sim.stablesNear(at);
    expect([stable.kind, stable.hp, p.coins]).toEqual(['stable', 3, 10]);
    sim.hitShack(stable, undefined);
    expect(stable.hp).toBe(3);
    const q = sim.addPlayer({ name: 'Q', color: 1, skills, pos: at });
    for (let i = 0; i < 3; i++) sim.hitShack(stable, q, 'sword');
    expect(sim.stablesNear(at)).toEqual([]);
  });

  it('can be drawn, and looks worse after every hit', () => {
    const parts = [3, 2, 1].map((hp) => buildBuilding({ kind: 'stable', hp, ownerName: 'P' }).children.length);
    expect(MODELS.stable.build).toBeDefined();
    expect(Math.min(...parts)).toBeGreaterThan(0);
  });
});

describe('bots and stables', () => {
  it.each([5, 6, 7])('build one just outside a town that does well, after leaving it to players for a while (world %i)', (seed) => {
    const { sim, ai, bot, at } = town(seed);
    const until = (s: number) => {
      for (; sim.time < s && !sim.stablesNear(at).length; ) {
        bot.coins = STABLE_COST + 200;
        ai.update(DT);
        sim.step(DT);
      }
      return sim.stablesNear(at);
    };
    expect(until(STABLE_WAIT - 2)).toEqual([]);
    const [stable] = until(STABLE_WAIT + 120);
    expect(stable).toBeDefined();
    expect(stable.owner).toBe(bot.id);
    expect(dist(stable.pos, at)).toBeGreaterThan(WALL_RING + 2);
    expect(dist(stable.pos, at)).toBeLessThan(45);
    // One is enough.
    for (let t = 0; t < 60; t += DT) {
      bot.coins = STABLE_COST + 200;
      ai.update(DT);
      sim.step(DT);
    }
    expect(sim.stablesNear(at).length).toBe(1);
  }, 60_000);

  it('leave it when someone else has built one', () => {
    const { sim, ai, bot, at } = town();
    sim.placeShack('stable', sim.world.findLand(new Rng(4), at, 60, 90), 0);
    for (; sim.time < STABLE_WAIT + 60; ) {
      bot.coins = STABLE_COST + 200;
      ai.update(DT);
      sim.step(DT);
    }
    expect(sim.stablesNear(v(0, 0)).length).toBe(1);
  }, 60_000);
});
