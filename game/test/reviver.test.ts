import { describe, expect, it } from 'vitest';
import { sanitizeInput } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import { add, dist, v } from '../src/sim/math';
import {
  LIFE_EVERY,
  REVIVER_COST,
  REVIVER_FEE,
  REVIVER_LIVES,
} from '../src/sim/shacks';
import {
  emptyInput,
  livesOf,
  Player,
  PlayerInput,
  Sim,
  whomOf,
} from '../src/sim/sim';
import { World } from '../src/sim/world';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

/** Ann's revival totem, with Ann and Bea at it. */
function setup() {
  const sim = new Sim(new World(7), 5, { storms: [] });
  sim.shacks.length = sim.totems.length = 0;
  const at = sim.findTotemSpot();
  const player = (name: string, dx: number) => {
    const p = sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: add(at, v(dx, 0)) });
    p.coins = 1000;
    return p;
  };
  const [ann, bea] = [player('Ann', 1.5), player('Bea', -1.5)];
  const totem = sim.placeShack('reviver', at, 0, ann);
  return { sim, ann, bea, totem, at, player };
}
function press(sim: Sim, p: Player, i: Partial<PlayerInput>) {
  p.input = { ...emptyInput(), ...i };
  sim.step(DT);
  p.input = emptyInput();
}
const wait = (sim: Sim, seconds: number, ai?: AIDirector) => {
  for (let t = 0; t < seconds; t += DT) {
    ai?.update(DT);
    sim.step(DT);
  }
};
/** p dies there, and tries to come back at the totem. */
function dieAndCome(sim: Sim, p: Player, fee = 100) {
  const s = sim.shacks[0];
  sim.kill(p, undefined, 'lightning');
  p.pos = add(s.pos, v(1.5, 0));
  press(sim, p, { comeBack: { at: s.id, fee } });
  return !p.ghost;
}

describe('a revival totem that a player builds', () => {
  it('brings ghosts back to life, for its price, which its owner gets', () => {
    const { sim, ann, bea, totem } = setup();
    expect(dieAndCome(sim, bea)).toBe(true);
    expect([ann.coins, bea.coins, totem.earned, livesOf(totem)]).toEqual([1000 + REVIVER_FEE, 1000 - REVIVER_FEE, REVIVER_FEE, REVIVER_LIVES - 1]);
    // Its owner pays nothing.
    expect(dieAndCome(sim, ann)).toBe(true);
    expect(ann.coins).toBe(1000 + REVIVER_FEE);
  });

  it('is for whom its owner says', () => {
    const { sim, ann, bea, player } = setup();
    const cas = player('Cas', 2);
    press(sim, ann, { guild: { found: 'Night Owls' } });
    bea.guild = ann.guild;
    press(sim, ann, { setReviver: { whom: 'guild' } });
    expect([dieAndCome(sim, bea), dieAndCome(sim, cas), dieAndCome(sim, ann)]).toEqual([true, false, true]);
    press(sim, ann, { setReviver: { whom: 'me' } });
    expect([dieAndCome(sim, bea), dieAndCome(sim, ann)]).toEqual([false, true]);
    press(sim, ann, { setReviver: { whom: 'all' } });
    press(sim, cas, { comeBack: { at: sim.shacks[0].id, fee: 100 } });
    expect(cas.ghost).toBe(false);
  });

  it('is set by its owner only, and nobody pays more than they saw', () => {
    const { sim, ann, bea, totem } = setup();
    press(sim, bea, { setReviver: { whom: 'me', fee: 0 } });
    expect([whomOf(totem), totem.fee]).toEqual(['all', undefined]);
    press(sim, ann, { setReviver: { fee: 80 } });
    expect(dieAndCome(sim, bea, 10)).toBe(false);
    press(sim, bea, { comeBack: { at: totem.id, fee: 80 } });
    expect([bea.ghost, bea.coins]).toEqual([false, 920]);
    bea.coins = 79;
    expect(dieAndCome(sim, bea, 100)).toBe(false);
  });

  it('runs out of lives, and gets them back one by one', () => {
    const { sim, ann, totem } = setup();
    for (let i = 0; i < REVIVER_LIVES; i++) expect(dieAndCome(sim, ann)).toBe(true);
    expect(dieAndCome(sim, ann)).toBe(false);
    wait(sim, LIFE_EVERY + 0.5);
    expect(livesOf(totem)).toBe(1);
    wait(sim, LIFE_EVERY);
    expect(livesOf(totem)).toBe(2);
  });

  it('is built anywhere, and is for your guild if you are in one', () => {
    const { sim, ann, at } = setup();
    press(sim, ann, { guild: { found: 'Night Owls' } });
    for (let k = 0; k < 200 && (!k || sim.buildProblem(ann, 0, 'reviver')); k++) ann.pos = sim.world.findLand(sim.rng, at, 20, 90);
    press(sim, ann, { build: { kind: 'reviver', turn: 0 }, face: 0 });
    const built = sim.shacks.at(-1)!;
    expect([built.kind, built.guild, whomOf(built), ann.coins]).toEqual(['reviver', ann.guild, 'guild', 1000 - REVIVER_COST]);
    // It goes with its owner to another guild.
    press(sim, ann, { guild: { leave: true } });
    press(sim, ann, { guild: { found: 'Badgers' } });
    expect(built.guild).toBe(ann.guild);
  });

  it('is for everyone, and free, once its owner has left the game', () => {
    const { sim, ann, bea } = setup();
    press(sim, ann, { setReviver: { whom: 'me', fee: 50 } });
    sim.removePlayer(ann.id);
    expect(dieAndCome(sim, bea, 0)).toBe(true);
    expect(bea.coins).toBe(1000);
  });

  it('takes only orders that make sense from other browsers', () => {
    const clean = (i: object) => sanitizeInput(emptyInput(), { ...emptyInput(), ...i } as PlayerInput);
    expect(clean({ setReviver: { whom: 'guild', fee: 1e9, x: 1 } }).setReviver).toEqual({ whom: 'guild', fee: 100 });
    for (const setReviver of [{ whom: 'x' }, { fee: 'x' }, null, 3]) expect(clean({ setReviver })).not.toHaveProperty('setReviver');
    expect(clean({ comeBack: { at: 'x', fee: 1 } })).not.toHaveProperty('comeBack');
  });

  it('is used by AI ghosts that are close, if they may', () => {
    for (const whom of ['all', 'me'] as const) {
      const { sim, ann, totem, at } = setup();
      totem.whom = whom;
      const ai = new AIDirector(sim, 5);
      const bot = sim.addPlayer({ name: 'Bot', color: 0, skills, pos: sim.world.findLand(sim.rng, at, 20, 26) });
      bot.coins = 200;
      ai.add(bot, { ...BOT_TYPES.socialite });
      sim.kill(bot, undefined, 'lightning');
      for (let t = 0; t < 40 && bot.ghost; t += DT) wait(sim, DT, ai);
      expect(bot.ghost).toBe(whom === 'me');
      if (whom === 'all') expect([dist(bot.pos, at) < 5, ann.coins]).toEqual([true, 1000 + REVIVER_FEE]);
    }
  });

  it('has a playtest where you are a ghost between three of them', () => {
    const sim = new Sim(new World(7), 5);
    const { me } = startPlaytest('reviver', sim, { humanName: 'You', humanSkills: skills, humanTag: null });
    const all = sim.shacks.filter((s) => s.kind === 'reviver');
    expect(me.ghost).toBe(true);
    expect(all.map((s) => sim.comeBackProblem(me, s))).toEqual([null, null, expect.stringContaining('only for')]);
  });
});
