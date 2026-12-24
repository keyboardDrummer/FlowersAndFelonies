import { describe, expect, it } from 'vitest';
import {
  COINS_PER_DEVIL,
  DUEL_STAKE,
  loot,
  MAX_KILL_LOOT,
  Player,
  Quest,
  QuestKind,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const build = { sight: 4, sixthSense: 4, running: 4 };

function setup(zone?: string) {
  const sim = new Sim(new World(7, undefined, zoneOf(zone)), 5);
  const add = (name: string) => sim.addPlayer({ name, color: 0, skills: build, isHuman: true });
  return { sim, a: add('Ann'), b: add('Bea') };
}
const quest = (sim: Sim, kind: QuestKind, more: Partial<Quest> = {}): Quest => ({ kind, until: sim.time + 60, count: 0, ...more });

/** Every way to be paid for beating another player: how a and b stand before a kills (or disarms) b. */
const WAYS: Record<string, (sim: Sim, a: Player, b: Player) => void> = {
  'a devil kills': (sim, a) => (a.quest = quest(sim, 'devil')),
  'an angel kills a devil': (sim, a, b) => ((a.quest = quest(sim, 'angel')), (b.quest = quest(sim, 'devil'))),
  revenge: (sim, a, b) => (a.quest = quest(sim, 'revenge', { foe: b.id })),
  'a survivor killed': (sim, _a, b) => (b.quest = quest(sim, 'survival', { group: 'g', count: 500 })),
  'a devil kills a survivor': (sim, a, b) => ((a.quest = quest(sim, 'devil')), (b.quest = quest(sim, 'survival', { group: 'g', count: 500 }))),
  'a duel': (sim, a, b) => {
    for (const [p, q] of [[a, b], [b, a]]) p.duel = { foe: q.id, until: sim.time + 60, compassUntil: 0 };
  },
};

describe('beating another player makes no new coins', () => {
  for (const [name, stand] of Object.entries(WAYS))
    for (const zone of [undefined, 'warzone'])
      it(`${name}${zone ? ' in Frozen Hell' : ''}: the winner gets what the loser loses, and nobody goes below zero`, () => {
        for (const have of [0, 7, 200, 5000]) {
          const { sim, a, b } = setup(zone);
          stand(sim, a, b);
          b.coins = have;
          sim.kill(b, a, 'sword', 'sword');
          expect(b.ghost).toBe(true);
          expect(a.coins + b.coins).toBe(have);
          expect(b.coins).toBeGreaterThanOrEqual(0);
          expect(a.coins > 0).toBe(have > 0);
        }
      });

  it('an angel who disarms a devil takes coins from them', () => {
    const { sim, a, b } = setup();
    WAYS['an angel kills a devil'](sim, a, b);
    b.carried = b.item = 'sword';
    b.coins = 1000;
    sim.disarm(b, a);
    expect([a.coins, b.coins]).toEqual([COINS_PER_DEVIL, 1000 - COINS_PER_DEVIL]);
  });

  it('two friends who take turns killing each other end up with what they had', () => {
    const { sim, a, b } = setup('warzone');
    a.coins = b.coins = 2000;
    for (let i = 0; i < 6; i++) {
      const [p, q] = i % 2 ? [b, a] : [a, b];
      p.ghost = q.ghost = false;
      p.quest = quest(sim, 'devil');
      sim.kill(q, p, 'sword', 'sword');
    }
    expect(a.coins + b.coins).toBe(4000);
  });

  it('a player with nothing cannot run up a debt in duels', () => {
    const { sim, a, b } = setup();
    b.coins = DUEL_STAKE - 1;
    WAYS['a duel'](sim, a, b);
    sim.kill(b, a, 'sword', 'sword');
    expect([a.coins, b.coins]).toEqual([DUEL_STAKE - 1, 0]);
  });

  it("a devil's kill takes more from the rich, up to a limit, and does not pay on someone with nothing", () => {
    const { sim, a, b } = setup();
    a.quest = quest(sim, 'devil');
    expect(sim.killPays(a, b)).toBe(false);
    const takes = [100, 300, 500, 5000].map((c) => ((b.coins = c), sim.killLoot(b)));
    expect(takes).toEqual([20, 60, MAX_KILL_LOOT, MAX_KILL_LOOT]);
    expect(sim.killPays(a, b)).toBe(true);
    expect(sim.killLoot(b)).toBe(loot(5000, 2));
  });

  it('the victim is told what they lost', () => {
    const { sim, a, b } = setup();
    a.quest = quest(sim, 'devil');
    b.coins = 5000;
    sim.kill(b, a, 'sword', 'sword');
    const told = sim.events.find((e) => e.type === 'robbed');
    expect(told?.text).toBe(`Bea was robbed of ${MAX_KILL_LOOT} coins by Ann`);
    expect(told?.involves).toEqual([b.id]);
  });
});
