import { describe, expect, it } from 'vitest';
import { makeSnapshot } from '../src/net';
import { AIDirector } from '../src/sim/ai';
import { add, dist, v } from '../src/sim/math';
import { populate } from '../src/sim/roster';
import {
  DUEL_RITUAL_SECONDS,
  DUEL_STAKE,
  emptyInput,
  Player,
  REVENGE_COMPASS_SECONDS,
  REVENGE_REWARD,
  REVENGE_SECONDS,
  Sim,
  SWORD_WINDUP,
  Totem,
} from '../src/sim/sim';
import { SENSE_COST, senseMax } from '../src/sim/skills';
import { World } from '../src/sim/world';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function setup() {
  const sim = new Sim(world, 5);
  const a = sim.addPlayer({ name: 'Ann', color: 0, skills: build, isHuman: true });
  const b = sim.addPlayer({ name: 'Bea', color: 0, skills: build, isHuman: true, pos: add(a.pos, v(0, 100)) });
  const c = sim.addPlayer({ name: 'Cy', color: 0, skills: build, isHuman: true, pos: add(a.pos, v(100, 0)) });
  for (const p of [a, b, c]) p.carried = p.item = 'sword'; // as if bought at a weapon shack
  return { sim, a, b, c };
}

function press(sim: Sim, p: Player, input: Partial<Player['input']>) {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
  p.input = emptyInput();
}

function wait(sim: Sim, seconds: number) {
  for (let t = 0; t < seconds; t += DT) sim.step(DT);
}

/** Puts a in front of b, facing b, and strikes until the sword lands. */
function cutDown(sim: Sim, a: Player, b: Player) {
  a.pos = add(b.pos, v(0, -1.5));
  const aim = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
  a.facing = aim;
  a.readyAt = 0;
  b.safeUntil = 0;
  press(sim, a, { use: true, aim });
  wait(sim, SWORD_WINDUP + 0.1);
}

/** Moves a totem of this kind next to p, ready to use. */
function totemBy(sim: Sim, p: Player, kind: Totem['kind']): Totem {
  const t = sim.totems.find((x) => x.kind === kind)!;
  t.pos = add(p.pos, v(1.5, 0));
  t.readyAt = 0;
  return t;
}

/** b kills a, then a (a ghost) swears revenge at a judge totem. */
function swearRevenge(sim: Sim, a: Player, b: Player) {
  cutDown(sim, b, a);
  expect(a.ghost).toBe(true);
  const t = totemBy(sim, a, 'judge');
  press(sim, a, { interact: true });
  return t;
}

describe('revenge', () => {
  it('the killer can tell who is out for revenge on them, until it ends', () => {
    const { sim, a, b, c } = setup();
    expect(sim.avengersOn(b)).toEqual([]);
    swearRevenge(sim, a, b);
    expect(a.quest?.kind).toBe('revenge');
    expect(sim.avengersOn(b)).toEqual([a]);
    expect(sim.avengersOn(c)).toEqual([]);
    wait(sim, REVENGE_SECONDS + 1);
    expect(sim.avengersOn(b)).toEqual([]);
  });

  it('a ghost remembers who killed it', () => {
    const { sim, a, b } = setup();
    cutDown(sim, b, a);
    expect(a.ghost).toBe(true);
    expect(a.revengeOn).toBe(b.id);
    expect(sim.canTakeRevenge(a)).toBe(true);
    expect(sim.usableTotem(a)).toBeUndefined();
    // Revenge is not sworn at a devil totem, but at a judge totem.
    const devil = totemBy(sim, a, 'devil');
    expect(sim.usableTotem(a)).toBeUndefined();
    devil.pos = add(a.pos, v(200, 0));
    totemBy(sim, a, 'judge');
    expect(sim.usableTotem(a)?.kind).toBe('judge');
  });

  it('judge totems are fewer than devil totems, and only ghosts see them', () => {
    const { sim, a, b } = setup();
    const judges = sim.totems.filter((t) => t.kind === 'judge');
    expect(judges.length).toBeGreaterThan(0);
    expect(judges.length).toBeLessThan(sim.totems.filter((t) => t.kind === 'devil').length);
    const t = totemBy(sim, a, 'judge');
    expect(sim.canSeeTotem(a, t)).toBe(false);
    expect(sim.usableTotem(a)).toBeUndefined();
    cutDown(sim, b, a);
    expect(sim.canSeeTotem(a, t)).toBe(true);
  });

  it('a devil gets no revenge on the angel who killed it, but an angel kill of anyone else gives it', () => {
    for (const [quest, revenge] of [['devil', false], [null, true]] as const) {
      const { sim, a, b } = setup();
      a.quest = quest && { kind: quest, until: Infinity, count: 0 };
      b.quest = { kind: 'angel', until: Infinity, count: 0 };
      sim.kill(a, b, 'sword', 'sword');
      expect(a.ghost).toBe(true);
      expect(sim.canTakeRevenge(a)).toBe(revenge);
      expect(b.quest.count).toBe(revenge ? 0 : 1);
      totemBy(sim, a, 'judge');
      expect(sim.usableTotem(a)?.kind).toBe(revenge ? 'judge' : undefined);
    }
  });

  it('a ghost without a killer to pay back cannot use a judge totem', () => {
    const { sim, a, b } = setup();
    cutDown(sim, b, a);
    a.revengeOn = null;
    totemBy(sim, a, 'judge');
    expect(sim.usableTotem(a)).toBeUndefined();
  });

  it('the living walk through a judge totem, as if it were not there', () => {
    const { sim, a } = setup();
    const t = totemBy(sim, a, 'judge');
    a.pos = { ...t.pos };
    wait(sim, DT);
    expect(dist(a.pos, t.pos)).toBeLessThan(0.1);
  });

  it('at a judge totem the ghost comes back to life, on a revenge against its killer', () => {
    const { sim, a, b } = setup();
    const t = swearRevenge(sim, a, b);
    expect(a.ghost).toBe(false);
    // The weapon was lost, but the judge totem gives one to take the revenge with: anything but a shield.
    expect(a.item).not.toBeNull();
    expect(a.item).not.toBe('shield');
    expect(a.quest?.kind).toBe('revenge');
    expect(sim.revengeFoe(a)).toBe(b);
    expect(a.quest!.until - sim.time).toBeCloseTo(REVENGE_SECONDS, 0);
    expect(a.revengeOn).toBeNull();
    // A first glimpse of the killer.
    expect(sim.foeCompass(a)).toBe(b);
    // No charges: the judge stays where it is, ready for the next ghost.
    expect(t.readyAt).toBeLessThanOrEqual(sim.time);
    expect(dist(t.pos, a.pos)).toBeLessThan(5);
  });

  it('Sixth sense points to the killer on a revenge, at a cost', () => {
    const { sim, a, b } = setup();
    swearRevenge(sim, a, b);
    wait(sim, REVENGE_COMPASS_SECONDS + 0.1);
    expect(sim.foeCompass(a)).toBeUndefined();
    a.senseEnergy = senseMax(a.skills);
    press(sim, a, { sense: true });
    expect(sim.foeCompass(a)).toBe(b);
    expect(a.sense).toBeNull(); // no flower sensed instead
    expect(a.senseEnergy).toBeCloseTo(senseMax(a.skills) - SENSE_COST.revenge, 1);
    wait(sim, REVENGE_COMPASS_SECONDS + 0.1);
    expect(sim.foeCompass(a)).toBeUndefined();
    // Not enough Sixth sense: nothing.
    a.senseEnergy = SENSE_COST.revenge - 1;
    press(sim, a, { sense: true });
    expect(sim.foeCompass(a)).toBeUndefined();
  });

  it('killing the killer pays the big reward, and they get no revenge for it', () => {
    const { sim, a, b } = setup();
    swearRevenge(sim, a, b);
    a.carried = a.item = 'sword'; // bought again after coming back
    wait(sim, 3.1); // safe for a moment after coming back
    b.coins = 1000;
    cutDown(sim, a, b);
    expect(b.ghost).toBe(true);
    expect(a.coins).toBe(REVENGE_REWARD);
    expect(b.coins).toBe(1000 - REVENGE_REWARD);
    expect(a.quest).toBeNull();
    expect(b.revengeOn).toBeNull();
    expect(sim.canTakeRevenge(b)).toBe(false);
    totemBy(sim, b, 'judge');
    expect(sim.usableTotem(b)).toBeUndefined();
  });

  it('on a revenge, killing anyone else pays nothing and the revenge goes on', () => {
    const { sim, a, b, c } = setup();
    swearRevenge(sim, a, b);
    a.carried = a.item = 'sword'; // bought again after coming back
    wait(sim, 3.1);
    cutDown(sim, a, c);
    expect(c.ghost).toBe(true);
    expect(a.coins).toBe(0);
    expect(sim.revengeFoe(a)).toBe(b);
    // c, though, may take revenge on a.
    expect(c.revengeOn).toBe(a.id);
  });

  it('a revenge kill can still be paid back by a third kill: only the revenge itself is exempt', () => {
    const { sim, a, b } = setup();
    swearRevenge(sim, a, b);
    a.carried = a.item = 'sword'; // whatever the totem gave: a sword, to strike as cutDown does
    wait(sim, 3.1);
    cutDown(sim, a, b); // revenge: b gets none
    expect(b.ghost).toBe(true);
    expect(b.revengeOn).toBeNull();
    // b comes back at a revival totem, buys a sword and kills a again: that is a fresh kill, and a may take revenge.
    totemBy(sim, b, 'revive');
    press(sim, b, { interact: true });
    expect(b.ghost).toBe(false);
    b.carried = b.item = 'sword';
    wait(sim, 3.1);
    cutDown(sim, b, a);
    expect(a.revengeOn).toBe(b.id);
  });

  it('coming back at a revival totem gives the chance up', () => {
    const { sim, a, b } = setup();
    cutDown(sim, b, a);
    totemBy(sim, a, 'revive');
    press(sim, a, { interact: true });
    expect(a.ghost).toBe(false);
    expect(a.quest).toBeNull();
    expect(a.revengeOn).toBeNull();
  });

  it('a living player at a devil totem still gets the devil quest', () => {
    const { sim, a } = setup();
    totemBy(sim, a, 'devil');
    press(sim, a, { interact: true });
    expect(a.quest?.kind).toBe('devil');
  });

  it('losing a duel gives no revenge', () => {
    const { sim, a, b } = setup();
    for (const p of [a, b]) {
      press(sim, p, { ritual: 'duel' });
      wait(sim, DUEL_RITUAL_SECONDS + 0.1);
    }
    expect(sim.duelFoe(a)).toBe(b);
    wait(sim, 0.4);
    a.coins = 1000;
    cutDown(sim, b, a);
    expect(b.coins).toBe(DUEL_STAKE);
    expect(a.revengeOn).toBeNull();
  });

  it('when the killer leaves, the chance and the revenge are over', () => {
    const one = setup();
    cutDown(one.sim, one.b, one.a);
    one.sim.removePlayer(one.b.id);
    wait(one.sim, DT);
    expect(one.a.revengeOn).toBeNull();
    expect(one.sim.canTakeRevenge(one.a)).toBe(false);

    const two = setup();
    swearRevenge(two.sim, two.a, two.b);
    two.sim.removePlayer(two.b.id);
    wait(two.sim, DT);
    expect(two.a.quest).toBeNull();
  });

  it('runs out after its time, without a reward', () => {
    const { sim, a, b } = setup();
    swearRevenge(sim, a, b);
    wait(sim, REVENGE_SECONDS + 1);
    expect(a.quest).toBeNull();
    expect(a.coins).toBe(0);
  });

  it('a ghost that can take revenge can sense the way to a judge totem; others only to a revival totem', () => {
    const { sim, a, b, c } = setup();
    cutDown(sim, b, a);
    press(sim, a, { seek: 'judge' });
    expect(a.seek?.kind).toBe('judge');
    expect(sim.seekTarget(a)?.kind).toBe('judge');
    // An older client asks for a devil totem: it gets the judge.
    a.seek = null;
    a.senseEnergy = senseMax(a.skills);
    press(sim, a, { seek: 'devil' });
    expect((a.seek as Player['seek'])?.kind).toBe('judge');

    cutDown(sim, b, c);
    c.revengeOn = null;
    press(sim, c, { seek: 'judge' });
    expect(c.seek?.kind).toBe('revive');
  });

  it('the living cannot sense the way to a judge totem, and "any totem" never leads to one', () => {
    const { sim, a } = setup();
    press(sim, a, { seek: 'judge' });
    expect(a.seek).toBeNull();
    for (const t of sim.totems) if (t.kind !== 'judge') t.readyAt = 1e9;
    press(sim, a, { seek: 'any' });
    expect(sim.seekTarget(a)).toBeUndefined();
  });

  it('nobody can take revenge on a devil, but they can on someone whose devil quest is over', () => {
    const { sim, a, b, c } = setup();
    b.quest = { kind: 'devil', until: sim.time + 60, count: 0 };
    cutDown(sim, b, a);
    expect(a.revengeOn).toBeNull();
    expect(a.killedBy).toBe(b.id); // (they can still put a reward on them)
    totemBy(sim, a, 'judge');
    expect(sim.usableTotem(a)).toBeUndefined();
    b.quest = null;
    cutDown(sim, b, c);
    expect(c.revengeOn).toBe(b.id);
  });

  it("guests see who a ghost may take revenge on, and everyone's weapon", () => {
    const { sim, a, b } = setup();
    cutDown(sim, b, a);
    const snap = makeSnapshot(sim);
    const ghost = snap.players.find((p) => p.id === a.id)!;
    expect(ghost.revengeOn).toBe(b.id);
    expect(ghost.carried).toBeNull();
    expect(snap.players.find((p) => p.id === b.id)!.carried).toBe('sword');
  });
});

describe('revenge between bots', () => {
  it('bots that were killed come back for revenge, and some get it', { timeout: 120000 }, () => {
    let sworn = 0;
    let paid = 0;
    // (Until it happened: kills that may be revenged are rare among few bots.)
    for (const seed of [5, 6, 7, 8]) {
      if (paid) break;
      const sim = new Sim(new World(7), seed);
      const ai = new AIDirector(sim, 11);
      const human = populate(sim, ai, { humanName: 'Remy', humanSkills: build, bots: 16 });
      human.pos = v(150, 150);
      const log = sim.log.bind(sim);
      sim.log = (type, text, ...rest) => {
        if (type === 'revenge') sworn++;
        if (type === 'kill' && text.includes('revenge!')) paid++;
        log(type, text, ...rest);
      };
      for (let t = 0; t < 900 && !paid; t += DT) {
        ai.update(DT);
        human.pos = v(150, 150);
        sim.step(DT);
      }
    }
    console.log(`revenge sworn ${sworn}, paid ${paid}`);
    expect(sworn).toBeGreaterThanOrEqual(1);
    expect(paid).toBeGreaterThanOrEqual(1);
  });
});
