import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { populate, worldOptionsFor } from '../src/sim/roster';
import { Sim } from '../src/sim/sim';
import { isWeapon, WEAPONS } from '../src/sim/weapons';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

/**
 * How fast bots use weapons, and what they spend on them (see Weapons in balanceGuide.md): one game with 40 bots that do as they
 * always do. Too slow for every test run:
 * USE_ZONE=average npx vitest run test/weaponUse.test.ts --reporter verbose   (SEED=3: which game)
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DT = 1 / 20;
const WARMUP = 420;
const MEASURE = Number(env.MEASURE ?? 1200);

describe.runIf(env.USE_ZONE)('how weapons are used', () => {
  it('measure: swings, shots and blocks', () => {
    const seed = Number(env.SEED ?? 3);
    const sim = new Sim(new World(seed, undefined, zoneOf(env.USE_ZONE)), seed + 1, worldOptionsFor(40));
    const ai = new AIDirector(sim, seed + 2);
    populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: 39 });
    const n: Record<string, number> = {};
    const add = (k: string, x = 1) => (n[k] = (n[k] ?? 0) + x);
    let on = false;
    const log = sim.log.bind(sim);
    sim.log = (type, text, kind, involves, at, y, weapon) => {
      if (on) {
        const p = sim.player(involves[0]);
        if ((type === 'swing' || type === 'shoot') && p && isWeapon(p.item)) add(`use ${p.item}`);
        if ((type === 'block' || type === 'disarm') && p && isWeapon(p.item)) add(`use ${p.item}`);
        if (type === 'arm') add(`buy ${text.replace(/ \(.*/, '').split(' bought ')[1]}`);
        if (type === 'weaponWorn' || type === 'grab' || type === 'disarm' || type === 'swap' || type === 'trapped' || type === 'trapLaid' || type === 'kill') add(type);
      }
      log(type, text, kind, involves, at, y, weapon);
    };
    for (let t = 0; t < WARMUP + MEASURE; t += DT) {
      on = t >= WARMUP;
      ai.update(DT);
      sim.step(DT);
      if (!on) continue;
      for (const p of sim.players) {
        if (p.ghost) continue;
        add('living', DT / 60);
        if (isWeapon(p.carried)) add(`min ${p.carried}`, DT / 60);
        if (p.spare) add('two weapons', DT / 60);
      }
    }
    for (const { id } of WEAPONS) {
      const min = n[`min ${id}`] ?? 0;
      if (min) console.log(`${env.USE_ZONE} ${id}: carried ${min.toFixed(0)} min, ${((n[`use ${id}`] ?? 0) / min).toFixed(2)} uses a minute`);
    }
    console.log(`RESULT ${JSON.stringify(n)}`);
    expect(n.living).toBeGreaterThan(0);
  }, 900_000);
});
