import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { populate, worldOptionsFor } from '../src/sim/roster';
import { SHACK_COST, ShackKind, isShop, shackShare } from '../src/sim/shacks';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

/**
 * What player-made quests do to a zone: plays a game with bots that post and take them, or (BOT_QUESTS=0) do not, and
 * prints one line of numbers. Too slow for every test run; scripts/quest-effects.mjs plays many games both ways:
 * node scripts/quest-effects.mjs warzone 1,2,3,4
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DT = 1 / 20;
const WARMUP = 420;
const MEASURE = Number(env.MEASURE ?? 1800);

describe.runIf(env.QUEST_ZONE)('what player-made quests do', () => {
  it('measure', () => {
    const seed = Number(env.SEED ?? 3);
    const sim = new Sim(new World(seed, undefined, zoneOf(env.QUEST_ZONE)), seed + 1, worldOptionsFor(40));
    const ai = new AIDirector(sim, seed + 2);
    if (env.BOT_QUESTS === '0') (ai as unknown as { questsOn: boolean }).questsOn = false;
    populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: 39 });
    const n: Record<string, number> = { minutes: MEASURE / 60, earned: 0, deaths: 0, ghostTime: 0, shackMinutes: 0, lost: 0, builderShare: 0, built: 0 };
    let on = false;
    const award = sim.award.bind(sim);
    sim.award = (p, c) => {
      if (on) n.earned += c;
      award(p, c);
    };
    const add = (k: string, x = 1) => (n[k] = (n[k] ?? 0) + x);
    let had = new Map<number, { kind: ShackKind; sales: number }>();
    let seq = 0;
    for (let t = 0; t < WARMUP + MEASURE; t += DT) {
      on = t >= WARMUP;
      ai.update(DT);
      sim.step(DT);
      const now = new Map(sim.shacks.filter((s) => s.owner >= 0 && isShop(s.kind)).map((s) => [s.id, { kind: s.kind, sales: s.sales }]));
      if (on) {
        n.shackMinutes += (now.size * DT) / 60;
        for (const [id, s] of now) n.builderShare += shackShare(s.kind) * (s.sales - (had.get(id)?.sales ?? 0));
        for (const id of had.keys()) if (!now.has(id)) n.lost++;
        for (const p of sim.players) if (p.ghost) n.ghostTime += DT / 60;
      }
      had = now;
      for (const e of sim.events) {
        if (e.seq <= seq) continue;
        seq = e.seq;
        if (!on) continue;
        if (e.type === 'kill') n.deaths++;
        if (e.type === 'build') n.built++;
        if ((e.type as string).startsWith('offer')) add(e.type + (/\[(\w+)\]/.exec((e as { tag?: string }).tag ?? '')?.[1] ?? ''));
      }
    }
    console.log(`RESULT ${JSON.stringify({ ...n, cost: SHACK_COST })}`);
    expect(n.shackMinutes).toBeGreaterThan(0);
  }, 900_000);
});
