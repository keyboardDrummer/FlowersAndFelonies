import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { Rng, v } from '../src/sim/math';
import { Sim } from '../src/sim/sim';
import { Weapon } from '../src/sim/weapons';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

/**
 * How hard it is to keep skeletons off: one bot, with each kind of weapon, against one to three of them. Prints how often it is caught.
 * Too slow for every test run: BONE_DEFENCE=1 npx vitest run test/boneDefence.test.ts --reporter verbose
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DT = 1 / 30;
const FIGHTS = 25;
const SECONDS = 40;
const skills = { sight: 4, sixthSense: 4, running: 4 };
const nature = { aggression: 0.5, teamwork: 0.2, creativity: 0 };
const ARMS: (Weapon | null)[] = [null, 'sword', 'swordShield', 'axe', 'spear', 'bow', 'shield'];

function caught(world: World, seed: number, arm: Weapon | null, skeletons: number): boolean {
  const sim = new Sim(world, seed, { storms: [], herds: 0, crowns: 0, totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0 } });
  const ai = new AIDirector(sim, seed + 1);
  const rng = new Rng(seed * 31 + 7);
  const c = sim.curses[0];
  const at = world.findLand(rng, v(0, 0), 20, 140);
  const p = sim.addPlayer({ name: 'A', color: 1, skills, pos: at });
  Object.assign(p, { coins: 500, carried: arm, item: arm ?? 'slingshot' });
  ai.add(p, nature);
  // (Someone else far off, so that there is somebody left to catch.)
  sim.addPlayer({ name: 'B', color: 1, skills, pos: world.findLand(rng, at, 130, 150) });
  sim.raiseZero(c, world.findLand(rng, at, 14, 18));
  for (let i = 1; i < skeletons; i++) {
    const s = sim.addPlayer({ name: `S${i}`, color: 1, skills, pos: world.findLand(rng, at, 14, 18) });
    ai.add(s, nature);
    sim.becomeSkeleton(c, s, 0, 100);
  }
  for (let t = 0; t < SECONDS; t += DT) {
    ai.update(DT);
    sim.step(DT);
    if (p.bones) return true;
  }
  return false;
}

describe.runIf(env.BONE_DEFENCE)('keeping skeletons off', () => {
  it('measure', () => {
    const world = new World(3, undefined, zoneOf('warzone'));
    for (const arm of ARMS) {
      const shares = [1, 2, 3].map((n) => Array.from({ length: FIGHTS }, (_, i) => caught(world, i + 1, arm, n)).filter(Boolean).length / FIGHTS);
      console.log(`RESULT ${arm ?? 'slingshot'}: caught within ${SECONDS} s by 1, 2, 3 skeletons: ${shares.map((x) => `${Math.round(100 * x)}%`).join(', ')}`);
      expect(shares).toHaveLength(3);
    }
  }, 600_000);
});
