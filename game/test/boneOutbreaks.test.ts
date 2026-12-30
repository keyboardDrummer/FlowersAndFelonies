import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { populate, worldOptionsFor } from '../src/sim/roster';
import {
  BONE_LONGEST,
  BONE_THAW,
  boneProfit,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

/**
 * How outbreaks of the bone curse go in Frozen Hell with 40 bots: plays a game until some of them are over, and prints one line of numbers.
 * Too slow for every test run; scripts/bone-curse.mjs plays many games (node scripts/bone-curse.mjs 1,2,3,4).
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DT = 1 / 20;
const WARMUP = 240;
const OUTBREAKS = Number(env.OUTBREAKS ?? 2);

describe.runIf(env.BONES)('outbreaks of the bone curse', () => {
  it('measure', () => {
    const seed = Number(env.SEED ?? 1);
    // To try another end: THAW=40,60
    if (env.THAW) [BONE_THAW.min, BONE_THAW.max] = env.THAW.split(',').map(Number);
    // Or another limit: LONGEST=60,90
    if (env.LONGEST) [BONE_LONGEST.min, BONE_LONGEST.max] = env.LONGEST.split(',').map(Number);
    const sim = new Sim(new World(seed, undefined, zoneOf('warzone')), seed + 1, worldOptionsFor(40));
    const ai = new AIDirector(sim, seed + 2);
    const human = populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: 40 });
    sim.removePlayer(human.id);
    const c = sim.curses[0];
    c.riseAt = WARMUP;
    const out: object[] = [];
    let curve: number[] = [];
    let joined = 0;
    let first = 0;
    let smashes = 0;
    let shields = 0;
    let seq = 0;
    let quiet = 0;
    /** The seconds that all players together spent as a skeleton, and fighting one or running from it, in all outbreaks (the quiet ones too). */
    const spent = { bones: 0, meeting: 0 };
    let done = 0;
    /** How many of those caught had a weapon, and with and without one alive when the skeleton rose. */
    let [armedCaught, armed, unarmed] = [0, 0, 0];
    while (done + quiet < OUTBREAKS && sim.time < WARMUP + OUTBREAKS * 700) {
      const was = c.riseAt === null;
      const willing = new Set(ai.brains.filter((b) => !b.player.bones && b.bones.joining).map((b) => b.player.id));
      ai.update(DT);
      sim.step(DT);
      for (const b of ai.brains) {
        if (sim.isZero(b.player)) continue;
        if (b.player.bones) spent.bones += DT;
        else if (c.riseAt === null && b.bones.react()) spent.meeting += DT;
      }
      for (const e of sim.events) {
        if (e.seq <= seq) continue;
        seq = e.seq;
        if (e.type === 'caught' && sim.player(e.involves[0])?.bones?.gear.weapon) armedCaught++;
        if (e.type === 'smash') smashes++;
        if (e.type === 'block' && /skeleton/.test(e.text)) shields++;
        if (e.type === 'caught' && willing.has(e.involves[0])) joined++;
      }
      if (!was && c.riseAt === null) {
        [curve, joined, first, smashes, shields] = [[], 0, 0, 0, 0];
        const up = sim.headcount().filter((p) => !p.ghost);
        armedCaught = 0;
        armed = up.filter((p) => p.carried).length;
        unarmed = up.length - armed;
      }
      if (c.riseAt === null && c.thawAt !== null) {
        first ||= sim.time - c.since;
        if (sim.time - c.since - first >= curve.length * 30) curve.push(c.chain.length - 1);
      }
      if (was && c.riseAt !== null) {
        const x = sim.pyramids[sim.pyramids.length - 1];
        if (x && x.at === sim.time) {
          done++;
          const caught = x.chain.slice(1);
          out.push({
            caught: caught.length, first, lasted: sim.time - c.since - first || 0, curve, joined, smashes, shields,
            nets: caught.map(boneProfit), paid: caught.map((l) => l.paid), took: x.chain.map((l) => l.took), catches: x.chain.map((l) => l.caught),
            living: sim.headcount().filter((p) => !p.ghost).length, armedCaught, armed, unarmed,
          });
        } else quiet++;
        c.riseAt = sim.time + 150;
      }
    }
    console.log(`RESULT ${JSON.stringify({ seed, quiet, out, spent })}`);
    expect(done + quiet).toBeGreaterThan(0);
  }, 600_000);
});
