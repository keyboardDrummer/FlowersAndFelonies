import { describe, expect, it } from 'vitest';
import { BLOOM_RADIUS, BLOOM_SPEED, bloomPos } from '../src/sim/rules/flowers';
import { dist } from '../src/sim/math';
import { worldOptionsFor } from '../src/sim/roster';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { TESTED_ZONES } from './focus';

const DT = 1 / 30;

function run(sim: Sim, seconds: number, each: () => void) {
  for (let t = 0; t < seconds; t += DT) {
    each();
    sim.step(DT);
  }
}

// (In a file of its own, so that it runs next to the other tests.)
describe('blooms', () => {
  it.each(TESTED_ZONES)('keep away from the other games in the zone $id, and still travel', (z) => {
    // Averaged over some maps: on one in three, a bloom gets stuck between games for a while.
    let over = 0;
    let looks = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const sim = new Sim(new World(seed, undefined, z), seed + 1, worldOptionsFor(40));
      // (Read again each time: pigeon shoot spots move along with their flocks.)
      const games = () => [...sim.ranges, ...sim.fields].map((g) => g.arena);
      const went = sim.blooms.map(() => 0);
      let last = sim.blooms.map((b) => bloomPos(b, sim.time));
      run(sim, 600, () => {
        const now = sim.blooms.map((b) => bloomPos(b, sim.time));
        now.forEach((at, i) => {
          went[i] += dist(at, last[i]);
          looks++;
          if (games().some((a) => dist(at, a.center) < a.radius + BLOOM_RADIUS)) over++;
        });
        last = now;
      });
      for (const d of went) expect(d).toBeGreaterThan(600 * BLOOM_SPEED * 0.7);
    }
    // (Without the push, blooms overlap a game about half of the time, in the start zone three quarters of it. With it, about 5% there.)
    expect(over / looks, z.id).toBeLessThan(0.1);
  }, 90000);
});
