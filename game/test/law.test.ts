import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { add, dist, v } from '../src/sim/math';
import {
  emptyInput,
  LAW_TOTEM_SECONDS,
  Player,
  REVENGE_REWARD,
  Sim,
  Totem,
} from '../src/sim/sim';
import { World } from '../src/sim/world';

const world = new World(14);
const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function press(sim: Sim, p: Player) {
  p.input = { ...emptyInput(), interact: true };
  sim.step(DT);
  p.input = emptyInput();
}
const lawTotems = (sim: Sim) => sim.totems.filter((t) => t.kind === 'law');

/** Bea killed Ann, each on no quest (or on this one), and Ann comes back at a revival totem, or at another kind. Cy stands by. */
function setup(kind: Totem['kind'] = 'revive', quest: Player['quest'] = null, victimQuest: Player['quest'] = null) {
  const sim = new Sim(world, 5, { storms: [] });
  const join = (name: string, x: number) => sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: add(world.spawnPoint, v(x, 0)) });
  const [ann, bea, cy] = [join('Ann', 0), join('Bea', 60), join('Cy', -60)];
  for (const p of [ann, bea, cy]) p.coins = 1000;
  bea.quest = quest;
  ann.quest = victimQuest;
  sim.kill(ann, bea, 'sword', 'sword');
  const t = sim.totems.find((x) => x.kind === kind)!;
  t.pos = add(ann.pos, v(1.5, 0));
  t.readyAt = 0;
  const at = { ...t.pos };
  press(sim, ann);
  expect(ann.ghost).toBe(false);
  const go = (p: Player) => {
    p.pos = add(lawTotems(sim)[0].pos, v(1, 0));
    press(sim, p);
  };
  return { sim, ann, bea, cy, at, go };
}

describe('a law totem', () => {
  it('stands where a victim came back without taking its revenge', () => {
    const { sim, ann, bea, at } = setup();
    const [t, ...others] = lawTotems(sim);
    expect(others).toEqual([]);
    expect(dist(t.pos, at)).toBeLessThan(6);
    expect(t.law).toMatchObject({ foe: bea.id, victim: ann.id });
    expect(ann.quest).toBeNull();
  });

  it('is not there after revenge, nor for the victim of a devil, nor for a devil an angel killed', () => {
    const avenged = setup('judge');
    expect(avenged.ann.quest?.kind).toBe('revenge');
    expect(lawTotems(avenged.sim)).toEqual([]);
    expect(lawTotems(setup('revive', { kind: 'devil', until: Infinity, count: 0 }).sim)).toEqual([]);
    expect(lawTotems(setup('revive', { kind: 'angel', until: Infinity, count: 0 }, { kind: 'devil', until: Infinity, count: 0 }).sim)).toEqual([]);
  });

  it('sends the first who takes it after the killer, armed, and the killer is warned', () => {
    const { sim, ann, bea, cy, go } = setup();
    go(cy);
    expect(cy.quest).toMatchObject({ kind: 'revenge', foe: bea.id, law: ann.id });
    expect(cy.carried).not.toBeNull();
    expect(sim.foeCompass(cy)).toBe(bea);
    expect(sim.avengersOn(bea)).toEqual([cy]);
    expect(lawTotems(sim)).toEqual([]);
    // It pays out of the killer's pocket, who gets no revenge for it, and leaves no law totem either.
    expect([sim.killPays(cy, bea), sim.killPays(cy, ann)]).toEqual([true, false]);
    sim.kill(bea, cy, 'sword', 'sword');
    expect([cy.coins, bea.coins]).toEqual([1000 + REVENGE_REWARD, 1000 - REVENGE_REWARD]);
    expect(cy.quest).toBeNull();
    expect(bea.revengeOn).toBeNull();
  });

  it('is not for the killer, nor for the victim', () => {
    const { sim, ann, bea, go } = setup();
    for (const p of [ann, bea]) {
      go(p);
      expect(p.quest).toBeNull();
    }
    expect(lawTotems(sim)).toHaveLength(1);
  });

  it('goes after a while, or when the killer leaves', () => {
    const { sim } = setup();
    for (let t = 0; t < LAW_TOTEM_SECONDS - 1; t += DT) sim.step(DT);
    expect(lawTotems(sim)).toHaveLength(1);
    for (let t = 0; t < 2; t += DT) sim.step(DT);
    expect(lawTotems(sim)).toEqual([]);
    const other = setup();
    other.sim.removePlayer(other.bea.id);
    other.sim.step(DT);
    expect(lawTotems(other.sim)).toEqual([]);
  });

  it('is taken by a bot that likes to help, which then hunts the killer', () => {
    const { sim, bea, cy } = setup();
    const ai = new AIDirector(sim, 5);
    const t = lawTotems(sim)[0];
    sim.totems.splice(0, sim.totems.length, t);
    cy.isHuman = false;
    cy.pos = add(t.pos, v(8, 0));
    ai.add(cy, { aggression: 0.95, teamwork: 0.95, creativity: 0 });
    bea.pos = add(t.pos, v(-25, 0));
    let took = false;
    for (let s = 0; s < 120 && !bea.ghost; s += DT) {
      ai.update(DT);
      sim.step(DT);
      took ||= cy.quest?.foe === bea.id;
    }
    expect(took).toBe(true);
    expect(bea.ghost).toBe(true);
  }, 30_000);
});
