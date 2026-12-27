import { describe, expect, it } from 'vitest';
import { AIDirector, BotBrain } from '../src/sim/ai';
import { populate, worldOptionsFor } from '../src/sim/roster';
import { Player, Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

/**
 * What players do with their time in a zone, by danger, and what each kind of activity earns them: plays a game with 40
 * bots and prints one line of numbers. Too slow for every test run; scripts/activity-share.mjs plays many games:
 * node scripts/activity-share.mjs warzone 1,2,3,4
 * To try out other numbers of games: GAMES='{"crowns":4,"herds":0}' (see SimOptions); other settings of the zone:
 * ZONE='{"thieves":0.5}'. To see the shares if some games were risky: AS_RISKY=mushroom.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DT = 1 / 20;
const WARMUP = 240;
const MEASURE = Number(env.MEASURE ?? 600);

const AS_RISKY = (env.AS_RISKY ?? '').split(',');

type Class = 'dangerous' | 'risky' | 'safe' | 'errand' | 'ghost';

/** What a player is doing: by what the activity itself lets them lose, not by what happens around it. */
function classOf(p: Player, b: BotBrain, riskyCrowns = false, botsFight = false): { cls: Class; what: string } {
  if (p.ghost) return { cls: 'ghost', what: 'ghost' };
  if (p.bones) return { cls: 'dangerous', what: 'bones' };
  if (p.quest) return { cls: 'dangerous', what: p.quest.kind };
  if (p.duel) return { cls: 'dangerous', what: 'duel' };
  const m: string = b.mode;
  // On the way to a totem, or waiting there for others: which one tells which game drew them.
  if (m === 'totem' && b.goal?.kind === 'totem') return { cls: 'dangerous', what: `to ${b.goal.totem.kind}` };
  if (m === 'gang' || m === 'mark' || m === 'guard' || m === 'totem' || m === 'defend') return { cls: 'dangerous', what: m };
  if (AS_RISKY.includes(m)) return { cls: 'risky', what: m };
  if (m === 'run') return { cls: 'risky', what: p.run ? 'being the runner' : m };
  if (m === 'crown' && riskyCrowns) return { cls: 'risky', what: m };
  // (Where bots fight, others kill and rob for a crate.)
  if (m === 'bandit') return { cls: 'dangerous', what: m };
  if (m === 'carry') return { cls: botsFight ? 'risky' : 'safe', what: m };
  if (p.steal || m === 'steal') return { cls: 'risky', what: 'steal' };
  if (['arm', 'shoe', 'shop', 'build', 'keep', 'contract', 'hide'].includes(m)) return { cls: 'errand', what: m };
  return { cls: 'safe', what: m === 'range' ? 'shoot' : m };
}

describe.runIf(env.SHARE_ZONE)('what players do', () => {
  it('measure', () => {
    const seed = Number(env.SEED ?? 3);
    const sim = new Sim(new World(seed, undefined, { ...zoneOf(env.SHARE_ZONE), ...JSON.parse(env.ZONE ?? '{}') }), seed + 1, { ...worldOptionsFor(40), ...JSON.parse(env.GAMES ?? '{}') });
    const ai = new AIDirector(sim, seed + 2);
    if (env.CRATES === 'off') sim.crateEvery = Infinity;
    const human = populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: 40 });
    sim.removePlayer(human.id);
    const n: Record<string, number> = { minutes: MEASURE / 60 };
    const add = (k: string, x = 1) => (n[k] = (n[k] ?? 0) + x);
    let on = false;
    /** What coins are being paid for right now, and what everyone was doing when this step began. */
    let source = 'game';
    const doing = new Map<number, { cls: Class; what: string }>();
    const award = sim.award.bind(sim);
    sim.award = (p, c) => {
      if (on) {
        const d = doing.get(p.id)!;
        add(`new.${source}`, c);
        add(`in.${d.cls}`, c);
        add(`earn.${d.what}`, c);
      }
      award(p, c);
    };
    const s = sim as unknown as Record<string, (...a: never[]) => unknown>;
    for (const [name, as] of [['kill', 'kill'], ['hitShack', 'wreck'], ['stepSurvival', 'survival'], ['disarm', 'kill'], ['takeCrown', 'crown'], ['catchRunner', 'run'], ['steal', 'pocket']] as const) {
      const f = s[name].bind(sim);
      s[name] = (...a) => {
        const was = source;
        source = as;
        const r = f(...a);
        source = was;
        return r;
      };
    }
    // Coins that go from one player to another.
    if (s.takeCoins) {
      const take = s.takeCoins.bind(sim) as unknown as (from: Player, to: Player, most: number) => number;
      (s as unknown as { takeCoins: typeof take }).takeCoins = (from, to, most) => {
        const c = take(from, to, most);
        if (on && c) {
          const a = doing.get(to.id)!;
          const b = doing.get(from.id)!;
          add(`moved.${source}`, c);
          add(`in.${a.cls}`, c);
          add(`earn.${a.what}`, c);
          add(`out.${b.cls}`, c);
          add(`lose.${b.what}`, c);
        }
        return c;
      };
    }
    let seq = 0;
    for (let t = 0; t < WARMUP + MEASURE; t += DT) {
      on = t >= WARMUP;
      ai.update(DT);
      for (const p of sim.headcount()) doing.set(p.id, classOf(p, ai.brainFor(p.id)!, sim.world.zone.riskyCrowns, sim.world.zone.botsFight));
      const devils = new Set(sim.players.filter((p) => p.quest?.kind === 'devil').map((p) => p.id));
      sim.step(DT);
      for (const e of sim.events) {
        if (e.seq <= seq) continue;
        seq = e.seq;
        if (!on) continue;
        if (['kill', 'revenge', 'law', 'steal', 'disarm', 'shackDown', 'survival'].includes(e.type)) add(`n.${e.type}`);
        if (e.type === 'revenge' && / is after /.test(e.text)) add('n.lawTaken');
        if (e.type === 'kill' && /: justice!/.test(e.text)) add('n.justice');
        if (e.type === 'quest') add(`n.${/devil/.test(e.text) ? 'devilQuest' : 'angelQuest'}`);
        if (e.type === 'kill') {
          const d = doing.get(e.involves[e.involves.length - 1])!;
          add(`died.${d.cls}`);
          if (e.involves.length > 1 && devils.has(e.involves[0])) add('n.devilKill');
        }
      }
      if (!on) continue;
      for (const d of doing.values()) {
        add(`t.${d.cls}`, DT / 60);
        add(`time.${d.what}`, DT / 60);
      }
      for (const p of sim.players) if (p.quest?.kind === 'devil' && sim.avengersOn(p).length) add('devilHunted', DT / 60);
    }
    const coins = sim.players.map((p) => p.coins).sort((a, b) => a - b);
    for (const q of [10, 25, 50, 75, 90]) n[`coins.p${q}`] = coins[Math.floor((coins.length * q) / 100)];
    console.log(`RESULT ${JSON.stringify(n)}`);
    expect(n['t.safe']).toBeGreaterThan(0);
  }, 1_800_000);
});
