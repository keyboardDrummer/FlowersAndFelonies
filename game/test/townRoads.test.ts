/**
 * Bots lay roads from their towns, also where they are poor (truth V4 in balanceGuide.md; `npm run tune:villages` measures it in
 * whole games). It broke once: only owners of shops with 600 coins laid any, and hovels came first, so in Frozen Hell most towns had no road.
 */
import { expect, it } from 'vitest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import { HOVEL_WAIT } from '../src/sim/hovels';
import {
  add,
  dist,
  fromHeading,
  onMap,
  scale,
} from '../src/sim/math';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const DT = 1 / 20;
const skills = { sight: 4, sixthSense: 4, running: 4 };
const war = new World(4, undefined, zoneOf('warzone'));

/** Two towns in Frozen Hell, this far apart, each with three shops of one owner and three neighbours, who all have this many coins and no more shops to build. */
function setup(coins: number, seed = 5) {
  const sim = new Sim(war, seed, { storms: [], totems: { angel: 0, devil: 0 }, blooms: 0 } as never);
  for (const list of [sim.shacks, sim.fields, sim.ranges, sim.crowns, sim.golfCourses, sim.totems, sim.blooms, sim.flowers, sim.deer, sim.mushrooms, sim.curses] as unknown[][]) list.length = 0;
  const free = () => {
    for (let k = 0; k < 5000; k++) {
      const c = sim.findTotemSpot();
      const near = sim.shacks.filter((s) => s.kind === 'town').map((s) => dist(s.pos, c));
      if (!sim.spotProblem(c, 'town') && near.every((d) => d > 160 && d < 210)) return c;
    }
    throw new Error('no room for a town');
  };
  const ai = new AIDirector(sim, 3);
  const towns = ['Annville', 'Beaton'].map((name) => {
    const at = free();
    const people = [0, 1, 2, 3].map((i) => {
      const p = sim.addPlayer({ name: `${name} ${i}`, color: i, skills, pos: onMap(add(at, scale(fromHeading(i * 1.5 + 0.7), 4))) });
      p.coins = coins;
      p.village = name;
      p.safeUntil = Infinity;
      Object.assign(ai.add(p, { ...BOT_TYPES.socialite }), { wantsDuel: () => false, shortages: () => [] });
      return p;
    });
    const square = sim.placeShack('town', at, 0, people[0], [], undefined, name);
    (['boots', 'melee', 'ranged'] as const).forEach((kind, i) => sim.placeShack(kind, onMap(add(at, scale(fromHeading(i * 2), 8))), 0, people[0]));
    return { square, people };
  });
  return { sim, ai, towns };
}

it('bots with few coins lay roads from their town, also when it can have hovels', () => {
  let joined = 0;
  for (const seed of [5, 6, 7]) {
    const { sim, ai, towns } = setup(450, seed);
    // Also when they may build hovels, and once the first upkeep is due.
    for (let t = 0; t < HOVEL_WAIT + 240; t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
    joined += towns.filter(({ square }) => sim.roads.roads.some((r) => r.from === square || r.to === square)).length;
  }
  // (Of six: in one of them they may just all be out.)
  expect(joined).toBeGreaterThanOrEqual(5);
}, 60_000);

it('not with the coins they need for themselves', () => {
  const { sim, ai } = setup(200);
  // (Nothing here pays, so they stay as poor as they are.)
  for (let t = 0; t < 120; t += DT) {
    ai.update(DT);
    sim.step(DT);
  }
  expect(sim.shacks.some((s) => s.kind === 'waypoint')).toBe(false);
}, 60_000);
