import { describe, expect, it } from 'vitest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import {
  add,
  dist,
  onMap,
  v,
} from '../src/sim/math';
import { populate, worldOptionsFor } from '../src/sim/roster';
import { BLOOM_RADIUS, bloomPos, Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const DT = 1 / 30;

/** Flowers each player picks a minute, with this many bots in the only bloom and nothing else to do. */
function perPlayer(players: number): number {
  const seeds = [1, 2, 3];
  let picked = 0;
  for (const seed of seeds) {
    const none = { mushrooms: 0, shootSpots: 0, ballFields: 0, crowns: 0, storms: [] };
    const sim = new Sim(new World(seed), seed, { blooms: 1, ...none, totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0, revive: 1 } });
    const ai = new AIDirector(sim, seed);
    for (let i = 0; i < players; i++) {
      const pos = onMap(add(sim.blooms[0].from, v(i % 4, Math.floor(i / 4))));
      ai.add(sim.addPlayer({ name: `P${i}`, color: 0, skills: { sight: 4, sixthSense: 4, running: 4 }, pos }), BOT_TYPES.hermit);
    }
    const total = () => sim.players.reduce((n, p) => n + p.stats.picked, 0);
    const play = (seconds: number) => {
      for (let t = 0; t < seconds; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
    };
    play(60); // they start close together: leave that out
    const before = total();
    play(120);
    picked += (total() - before) / 2;
  }
  return picked / seeds.length / players;
}

describe('crowded blooms', () => {
  it('a bloom supports about four players, and with more the profit of each drops', () => {
    const [two, four, ten] = [2, 4, 10].map(perPlayer);
    expect(four).toBeGreaterThan(two * 0.75);
    expect(ten).toBeLessThan(four * 0.65);
  }, 120000);

  it('bots leave a crowded bloom for something else, also when it is the only one', { timeout: 120000 }, () => {
    let inBlooms = 0;
    let crowded = 0;
    for (const seed of [1, 2, 3]) {
      const sim = new Sim(new World(seed, undefined, zoneOf('average')), seed, worldOptionsFor(40));
      const ai = new AIDirector(sim, seed);
      populate(sim, ai, { humanName: 'Remy', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: 39 });
      for (let t = 0, i = 0; t < 300; t += 1 / 20, i++) {
        ai.update(1 / 20);
        sim.step(1 / 20);
        if (t < 60 || i % 20) continue;
        const c = bloomPos(sim.blooms[0], sim.time);
        // (Not who is there for a fight: nobles, and the gang after them, come and go as they must.)
        const n = ai.brains.filter((b) => !b.player.ghost && !b.player.quest && b.mode !== 'gang' && dist(b.player.pos, c) <= BLOOM_RADIUS).length;
        inBlooms += n;
        if (n > 8) crowded += n;
      }
    }
    expect(inBlooms).toBeGreaterThan(0);
    // (Bots that did not mind the crowd spent about two thirds of their time in a bloom with more than eight.)
    expect(crowded / inBlooms).toBeLessThan(0.25);
  });
});
