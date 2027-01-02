import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { add, v } from '../src/sim/math';
import {
  emptyInput,
  LAW_QUEST_SECONDS,
  loot,
  Player,
  PlayerInput,
  REVENGE_REWARD,
  ROBBERY_FINE,
  Sim,
  STEAL_SECONDS,
  Totem,
  WANTED_SECONDS,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { ZONES } from '../src/sim/zones';

const DT = 1 / 30;
const skills = { sight: 4, sixthSense: 4, running: 4 };
const world = new World(7);

function press(sim: Sim, p: Player) {
  for (const interact of [false, true, false]) {
    p.input = { ...emptyInput(), interact };
    sim.step(DT);
  }
}

/** Ann, Bea, Cy and Dee, far apart, with a law totem next to Cy. */
function setup() {
  const sim = new Sim(world, 5, { storms: [], blooms: 0, shootSpots: 0, ballFields: 0, totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0, law: 0 } });
  const join = (name: string, x: number) => sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: add(world.spawnPoint, v(x, 0)) });
  const [ann, bea, cy, dee] = [join('Ann', 0), join('Bea', 60), join('Cy', -60), join('Dee', -90)];
  for (const p of [ann, bea, cy, dee]) p.coins = 1000;
  const totem: Totem = { id: 999, kind: 'law', pos: add(cy.pos, v(1.5, 0)), readyAt: 0, charges: 1 };
  sim.totems.push(totem);
  const kill = (q: Player, by: Player) => {
    q.ghost = false;
    sim.kill(q, by, 'sword', 'sword');
  };
  return { sim, ann, bea, cy, dee, totem, kill };
}

describe('the law', () => {
  it('has totems in every zone', () => {
    for (const z of ZONES) expect(new Sim(new World(5, undefined, z), 6).totems.filter((t) => t.kind === 'law').length).toBeGreaterThan(0);
  });

  it('gives a quest to hunt whoever broke it, to as many as want, but not to outlaws, nor when there are none', () => {
    const { sim, ann, bea, cy, dee, totem, kill } = setup();
    press(sim, cy);
    expect(cy.quest).toBeNull();
    kill(ann, bea);
    expect([sim.isOutlaw(bea), sim.isOutlaw(ann)]).toEqual([true, false]);
    for (const p of [cy, dee, bea]) {
      p.pos = add(totem.pos, v(1, 0));
      press(sim, p);
    }
    expect([cy.quest?.kind, dee.quest?.kind, bea.quest]).toEqual(['law', 'law', null]);
    expect(cy.carried).not.toBeNull();
    expect(sim.foeCompass(cy)).toBe(bea);
    expect(sim.avengersOn(bea)).toEqual([cy, dee]);
    for (let t = 0; t < LAW_QUEST_SECONDS + 1; t += DT) sim.step(DT);
    expect(cy.quest).toBeNull();
  });

  it('punishes each crime by itself: who broke it twice has to be killed twice', () => {
    const { sim, ann, bea, cy, dee, kill } = setup();
    kill(ann, bea);
    kill(dee, bea);
    press(sim, cy);
    expect([sim.killPays(cy, bea), sim.killPays(cy, ann)]).toEqual([true, false]);
    for (const left of [1, 0]) {
      kill(bea, cy);
      expect(bea.crimes).toHaveLength(left);
      // That is no crime, and no reason for revenge.
      expect([bea.revengeOn, sim.isOutlaw(cy)]).toEqual([null, false]);
    }
    expect([cy.coins, bea.coins, cy.quest!.count]).toEqual([1000 + 2 * REVENGE_REWARD, 1000 - 2 * REVENGE_REWARD, 2]);
    // Killing someone who did nothing, or has been punished, is a crime like any other, and ends the quest.
    kill(bea, cy);
    expect([sim.isOutlaw(cy), cy.quest]).toEqual([true, null]);
  });

  it('forgets a crime after a while', () => {
    const { sim, ann, bea, dee, kill } = setup();
    kill(ann, bea);
    for (let t = 0; t < WANTED_SECONDS / 2; t += DT) sim.step(DT);
    kill(dee, bea);
    for (let t = 0; t < WANTED_SECONDS / 2 + 1; t += DT) sim.step(DT);
    expect(bea.crimes!.map((c) => c.victim)).toEqual([dee.id]);
    for (let t = 0; t < WANTED_SECONDS / 2; t += DT) sim.step(DT);
    expect(sim.isOutlaw(bea)).toBe(false);
  }, 60_000);

  it('has nothing against devils, duels, revenge and hunting nobles, and revenge settles the crime', () => {
    const { sim, ann, bea, cy, dee, kill } = setup();
    bea.quest = { kind: 'devil', until: Infinity, count: 0 };
    kill(ann, bea);
    cy.duel = { ...{ foe: dee.id, until: Infinity, compassUntil: 0 } } as Player['duel'];
    dee.duel = { ...{ foe: cy.id, until: Infinity, compassUntil: 0 } } as Player['duel'];
    kill(dee, cy);
    expect([bea, cy].map((p) => sim.isOutlaw(p))).toEqual([false, false]);
    bea.quest = null;
    ann.ghost = false;
    ann.quest = { kind: 'survival', until: Infinity, count: 100, group: 'g' };
    kill(ann, bea);
    expect([sim.isOutlaw(bea), ann.revengeOn]).toEqual([false, bea.id]);
    ann.quest = null;
    kill(ann, bea);
    ann.ghost = false;
    sim.goAfter(ann, bea);
    kill(bea, ann);
    expect([bea, ann].map((p) => sim.isOutlaw(p))).toEqual([false, false]);
  });

  it('is against stealing, but for who has the quest of a thief totem', () => {
    for (const quest of [false, true]) {
      const { sim, ann, bea } = setup();
      bea.pos = add(ann.pos, v(0, -1.2));
      ann.facing = bea.facing = 0;
      if (quest) bea.quest = { kind: 'thief', until: Infinity, count: 0 };
      const hold = (seconds: number, input: Partial<PlayerInput>) => {
        for (let t = 0; t < seconds; t += DT) {
          bea.input = { ...emptyInput(), sneak: true, ...input };
          sim.step(DT);
        }
      };
      hold(2, {});
      hold(STEAL_SECONDS + 0.2, { interact: true });
      expect(bea.coins).toBe(1000 + loot(1000));
      expect(bea.crimes?.map((c) => c.fine) ?? []).toEqual(quest ? [] : [ROBBERY_FINE * loot(1000)]);
    }
  });

  it('is upheld by a bot that likes to help, which then hunts the outlaw', () => {
    const { sim, ann, bea, cy, totem, kill } = setup();
    kill(ann, bea);
    const ai = new AIDirector(sim, 4);
    sim.totems.splice(0, sim.totems.length, totem);
    cy.isHuman = false;
    cy.pos = add(totem.pos, v(8, 0));
    ai.add(cy, { aggression: 0.95, teamwork: 0.95, creativity: 0 });
    bea.pos = add(totem.pos, v(-25, 0));
    let took = false;
    for (let s = 0; s < 120 && !bea.ghost; s += DT) {
      ai.update(DT);
      sim.step(DT);
      took ||= cy.quest?.kind === 'law';
    }
    expect([took, bea.ghost]).toEqual([true, true]);
  }, 30_000);
});
