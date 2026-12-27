import { describe, expect, it } from 'vitest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import {
  add,
  dist,
  heading,
  Rng,
  sub,
  v,
} from '../src/sim/math';
import { Guest, makeSnapshot } from '../src/net';
import {
  emptyInput,
  Player,
  PlayerInput,
  Sim,
  TRAP_ARMING,
  TRAP_LIFE,
  TRAP_PRICE,
  TRAP_SIGHT,
  TRAP_SIGHT_RANK,
  TRAP_STUN,
  TRAPS_LAID,
} from '../src/sim/sim';
import {
  DROPPED_SECONDS,
  SWITCH_SECONDS,
  WEAPONS,
  weaponSpec,
} from '../src/sim/weapons';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const world = new World(7, undefined, zoneOf('average'));
const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;
const EMPTY = { blooms: 0, storms: [], herds: 0, totems: { devil: 0, angel: 0, revive: 0 } };
type Rules = { kill: (q: Player, by: Player | undefined, how: 'sword') => void };

function setup() {
  const sim = new Sim(world, 3, EMPTY);
  sim.shacks.splice(0);
  const at = world.findLand(new Rng(1), v(0, 0), 0, 50);
  const a = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true, pos: { ...at } });
  const b = sim.addPlayer({ name: 'Ben', color: 0, skills, isHuman: true, pos: add(at, v(0, 12)) });
  a.coins = b.coins = 1000;
  return { sim, a, b };
}
const press = (sim: Sim, p: Player, i: Partial<PlayerInput>) => {
  p.input = { ...emptyInput(), ...i };
  sim.step(DT);
  p.input = emptyInput();
};
const wait = (sim: Sim, seconds: number) => {
  for (let t = 0; t < seconds; t += DT) sim.step(DT);
};
/** Uses what p holds once, and waits until it can be used again. */
const use = (sim: Sim, p: Player, aim = Math.PI) => {
  press(sim, p, { use: true, aim });
  for (let t = 0; t < 8 && (p.action || p.readyAt > sim.time); t += DT) sim.step(DT);
};

describe('two weapons', () => {
  it('what you buy comes to hand, and what was there goes on your back; with two, it takes the place of the one in hand', () => {
    const { sim, a } = setup();
    sim.placeShack('melee', add(a.pos, v(0, 2)), 0);
    press(sim, a, { arm: 'spear' });
    expect([a.item, a.carried, a.spare]).toEqual(['spear', 'spear', null]);
    press(sim, a, { arm: 'axe' });
    expect([a.item, a.carried, a.spare?.weapon]).toEqual(['axe', 'axe', 'spear']);
    press(sim, a, { arm: 'shield' });
    expect([a.item, a.carried, a.spare?.weapon]).toEqual(['shield', 'shield', 'spear']);
  });

  it('one you have already is as good as new, wherever it is', () => {
    const { sim, a } = setup();
    sim.placeShack('melee', add(a.pos, v(0, 2)), 0);
    press(sim, a, { arm: 'spear' });
    press(sim, a, { arm: 'axe' });
    a.carriedUses = 1;
    a.spare!.uses = 1;
    press(sim, a, { arm: 'spear' });
    expect([a.carried, a.carriedUses, a.spare?.weapon, a.spare?.uses]).toEqual(['axe', 1, 'spear', weaponSpec('spear')!.uses]);
    press(sim, a, { arm: 'axe' });
    expect(a.carriedUses).toBe(weaponSpec('axe')!.uses);
  });

  it('swaps in a moment, each keeping its own wear and its own time to reload', () => {
    const { sim, a } = setup();
    a.item = a.carried = 'crossbow';
    a.carriedUses = 5;
    a.spare = { weapon: 'sword', uses: 7, readyAt: 0 };
    press(sim, a, { use: true, aim: Math.PI });
    while (a.action) sim.step(DT);
    const loaded = a.readyAt;
    expect(loaded - sim.time).toBeGreaterThan(2);
    press(sim, a, { swap: true });
    expect([a.item, a.carriedUses, a.spare?.weapon, a.spare?.uses]).toEqual(['sword', 7, 'crossbow', 4]);
    // The sword does not have to wait for the crossbow.
    expect(a.readyAt - sim.time).toBeCloseTo(SWITCH_SECONDS, 1);
    press(sim, a, { swap: true });
    expect(a.item).toBe('crossbow');
    expect(a.readyAt).toBe(loaded);
  });

  it('does not swap in the middle of a swing, or as a ghost', () => {
    const { sim, a } = setup();
    a.item = a.carried = 'axe';
    a.spare = { weapon: 'bow', uses: 3, readyAt: 0 };
    press(sim, a, { use: true, aim: 0 });
    press(sim, a, { swap: true });
    expect(a.item).toBe('axe');
    wait(sim, 2);
    (sim as unknown as Rules).kill(a, undefined, 'sword');
    press(sim, a, { swap: true });
    expect([a.item, a.carried, a.spare]).toEqual([null, null, null]);
  });

  it('a shield takes only what is in hand; the other stays on your back until you take it', () => {
    const { sim, a, b } = setup();
    b.item = b.carried = 'axe';
    b.spare = { weapon: 'sword', uses: 9, readyAt: 0 };
    a.item = a.carried = 'shield';
    a.pos = add(b.pos, v(0, -1.2));
    for (let t = 0; t < 1; t += DT) press(sim, a, { use: t === 0, hold: true, aim: 0 });
    expect(a.stats.disarms).toBe(1);
    expect([b.item, b.carried, b.spare?.weapon]).toEqual(['slingshot', null, 'sword']);
    press(sim, b, { swap: true });
    expect([b.item, b.carried, b.carriedUses, b.spare]).toEqual(['sword', 'sword', 9, null]);
  });

  it('are both lost on death, and each may drop, as worn as it was', () => {
    const { sim, a, b } = setup();
    sim.weaponSurvival = 1;
    a.item = a.carried = 'axe';
    a.carriedUses = 3;
    a.spare = { weapon: 'longbow', uses: 2, readyAt: 0 };
    a.trap = true;
    (sim as unknown as Rules).kill(a, undefined, 'sword');
    expect([a.carried, a.spare, a.trap]).toEqual([null, null, false]);
    expect(sim.dropped.map((d) => [d.weapon, d.uses])).toEqual([['axe', 3], ['longbow', 2]]);
    // Ben has room for both, and leaves nothing behind.
    for (const id of ['axe', 'longbow'] as const) {
      b.pos = { ...sim.dropped.find((d) => d.weapon === id)!.pos };
      press(sim, b, { interact: true });
      press(sim, b, {});
    }
    expect([b.carried, b.carriedUses, b.spare?.weapon, b.spare?.uses]).toEqual(['longbow', 2, 'axe', 3]);
    expect(sim.dropped).toEqual([]);
    // A third takes the place of the one in hand.
    sim.dropWeapon('sword', 4, b.pos);
    press(sim, b, { interact: true });
    expect([b.carried, b.spare?.weapon]).toEqual(['sword', 'axe']);
    expect(sim.dropped.map((d) => d.weapon)).toEqual(['longbow']);
    wait(sim, DROPPED_SECONDS + 1);
    expect(sim.dropped).toEqual([]);
  });

  it('reaches guests', () => {
    const { sim, a, b } = setup();
    a.item = a.carried = 'axe';
    a.spare = { weapon: 'longbow', uses: 2, readyAt: 0 };
    b.trap = true;
    press(sim, b, { layTrap: true });
    const there = new Sim(world, 5, EMPTY);
    new Guest().apply(there, JSON.parse(JSON.stringify({ ...makeSnapshot(sim) })) as never);
    expect(there.player(a.id)!.spare).toEqual(a.spare);
    expect(there.traps.map((t) => t.owner)).toEqual([b.id]);
  });
});

describe('wear', () => {
  it('weapons do not wear out by carrying them', () => {
    const { sim, a } = setup();
    a.item = a.carried = 'sword';
    a.carriedUses = 1;
    wait(sim, 600);
    expect(a.carried).toBe('sword');
  });

  it.each(WEAPONS.filter((w) => w.cls !== 'shield').map((w) => [w.id, w.uses] as const))('a %s breaks after %i uses, and what is on your back comes to hand', (id, uses) => {
    const { sim, a } = setup();
    a.item = a.carried = id;
    a.carriedUses = uses;
    a.spare = { weapon: 'shield', uses: 2, readyAt: 0 };
    for (let i = 1; i < uses; i++) use(sim, a);
    expect([a.carried, a.carriedUses]).toEqual([id, 1]);
    use(sim, a);
    expect([a.item, a.carried, a.carriedUses, a.spare]).toEqual(['shield', 'shield', 2, null]);
    expect(sim.events.filter((e) => e.type === 'weaponWorn')).toHaveLength(1);
  });

  it('the last blow still counts, and with nothing on your back you have the slingshot', () => {
    const { sim, a, b } = setup();
    a.item = a.carried = 'axe';
    a.carriedUses = 1;
    b.pos = add(a.pos, v(0, 2));
    b.safeUntil = 0;
    use(sim, a, 0);
    expect(b.ghost).toBe(true);
    expect([a.item, a.carried]).toEqual(['slingshot', null]);
  });

  it('a shield wears by what it stops, not by being held up', () => {
    const { sim, a, b } = setup();
    a.item = a.carried = 'shield';
    a.carriedUses = 2;
    for (let t = 0; t < 5; t += DT) press(sim, a, { use: t === 0, hold: true, aim: 0 });
    expect(a.carriedUses).toBe(2);
    b.item = b.carried = 'spear';
    b.pos = add(a.pos, v(0, 3.4));
    a.safeUntil = b.safeUntil = 0;
    for (let i = 0; i < 2; i++) {
      wait(sim, 2);
      b.pos = add(a.pos, v(0, 3.4));
      b.input = { ...emptyInput(), use: true, aim: Math.PI };
      for (let t = 0; t < 0.8; t += DT) {
        a.input = { ...emptyInput(), use: t === 0, hold: true, aim: 0 };
        sim.step(DT);
        b.input = emptyInput();
      }
    }
    expect(a.ghost).toBe(false);
    expect(sim.events.filter((e) => e.type === 'block')).toHaveLength(2);
    expect([a.item, a.carried]).toEqual(['slingshot', null]);
  });

  it('the slingshot and a lent sword do not wear', () => {
    const { sim, a, b } = setup();
    for (let i = 0; i < 20; i++) use(sim, a);
    expect(a.item).toBe('slingshot');
    sim.startDuel(a, b);
    for (let i = 0; i < 20; i++) use(sim, a);
    expect(a.item).toBe('sword');
  });
});

describe('bots with two weapons', () => {
  const fight = (d: number) => {
    const { sim, a: bot, b: foe } = setup();
    sim.players.splice(sim.players.indexOf(foe), 1);
    const q = sim.addPlayer({ name: 'Foe', color: 0, skills, isHuman: true, pos: add(bot.pos, v(0, d)) });
    q.coins = 500;
    q.safeUntil = 0;
    const ai = new AIDirector(sim, 3);
    ai.add(bot, BOT_TYPES['lone wolf']);
    bot.quest = { kind: 'devil', until: sim.time + 100, count: 0 };
    return { sim, ai, bot, q };
  };

  it('take the bow for someone far off, and the blade for someone close', () => {
    for (const [d, from, to] of [[20, 'sword', 'longbow'], [3, 'longbow', 'sword']] as const) {
      const { sim, ai, bot } = fight(d);
      bot.item = bot.carried = from;
      bot.spare = { weapon: to, uses: 0, readyAt: 0 };
      bot.facing = 0;
      for (let t = 0; t < 1.5 && bot.item !== to; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
      expect(bot.item).toBe(to);
    }
  });

  it('take what is on their back in hand when they are disarmed', () => {
    const { sim, ai, bot } = fight(30);
    bot.spare = { weapon: 'axe', uses: 5, readyAt: 0 };
    ai.update(DT);
    sim.step(DT);
    expect([bot.item, bot.spare]).toEqual(['axe', null]);
  });

  it('buy a second weapon of another kind', () => {
    let two = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { sim, a: bot, b } = setup();
      sim.removePlayer(b.id);
      const ai = new AIDirector(sim, seed);
      ai.add(bot, BOT_TYPES['lone wolf']);
      bot.item = bot.carried = 'axe';
      sim.placeShack('ranged', add(bot.pos, v(0, 10)), 0);
      for (let t = 0; t < 30 && !bot.spare; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
      if (!bot.spare) continue;
      two++;
      expect([bot.carried, bot.spare.weapon].sort()).toEqual(['axe', 'crossbow']);
    }
    expect(two).toBeGreaterThan(2);
  });
});

describe('traps', () => {
  const lay = () => {
    const s = setup();
    s.a.trap = true;
    press(s.sim, s.a, { layTrap: true });
    const [trap] = s.sim.traps;
    s.b.safeUntil = 0;
    return { ...s, trap };
  };

  it('are sold at a smithy, one at a time, with a share for its owner', () => {
    const { sim, a, b } = setup();
    sim.placeShack('ranged', add(a.pos, v(0, 2)), 0);
    press(sim, a, { buyTrap: true });
    expect(a.trap).toBe(false);
    sim.shacks.splice(0);
    const smithy = sim.placeShack('melee', add(a.pos, v(0, 2)), 0, b);
    press(sim, a, { buyTrap: true });
    expect([a.trap, a.coins]).toEqual([true, 1000 - TRAP_PRICE]);
    expect(b.coins).toBeGreaterThan(1000);
    press(sim, a, { buyTrap: true });
    expect([a.coins, smithy.sales]).toEqual([1000 - TRAP_PRICE, TRAP_PRICE]);
  });

  it('hold whoever steps in for several seconds, once, and kill nobody', () => {
    const { sim, a, b, trap } = lay();
    expect(a.trap).toBe(false);
    wait(sim, TRAP_ARMING);
    a.pos = add(a.pos, v(8, 0));
    b.pos = { ...trap.pos };
    sim.step(DT);
    expect(sim.isStunned(b)).toBe(true);
    expect(sim.traps).toEqual([]);
    expect(sim.events.some((e) => e.type === 'trapped' && e.involves[0] === b.id && e.involves[1] === a.id)).toBe(true);
    const until = b.stunnedUntil;
    expect(until - sim.time).toBeCloseTo(TRAP_STUN, 1);
    while (sim.time < until - 2 * DT) press(sim, b, { move: v(1, 0), jump: true, use: true });
    expect(dist(b.pos, trap.pos)).toBeLessThan(0.05);
    for (let t = 0; t < 1; t += DT) press(sim, b, { move: v(1, 0) });
    expect(dist(b.pos, trap.pos)).toBeGreaterThan(1);
    expect(b.ghost).toBe(false);
  });

  it('do nothing to whoever laid them, to ghosts, to those who jump over them, or before they are set', () => {
    const { sim, a, b, trap } = lay();
    b.pos = add(trap.pos, v(0.3, 0));
    sim.step(DT);
    expect(b.stunnedUntil).toBe(0);
    b.pos = add(trap.pos, v(6, 0));
    wait(sim, TRAP_ARMING);
    expect(a.stunnedUntil).toBe(0);
    expect(sim.catches(trap, { ...b, pos: trap.pos })).toBe(true);
    expect(sim.catches(trap, { ...b, pos: trap.pos, jumpY: 0.6 })).toBe(false);
    expect(sim.catches(trap, { ...b, pos: trap.pos, ghost: true })).toBe(false);
    expect(sim.catches(trap, { ...a, pos: trap.pos })).toBe(false);
  });

  it('are seen from close by, and by whoever laid them always', () => {
    const { sim, a, b, trap } = lay();
    a.pos = add(trap.pos, v(60, 0));
    expect(sim.seesTrap(a, trap)).toBe(true);
    const sight = TRAP_SIGHT + TRAP_SIGHT_RANK * b.skills.sight;
    b.pos = add(trap.pos, v(sight + 0.5, 0));
    expect(sim.seesTrap(b, trap)).toBe(false);
    b.pos = add(trap.pos, v(sight - 0.5, 0));
    expect(sim.seesTrap(b, trap)).toBe(true);
  });

  it('do not lie on top of each other, are limited in number, and rust away', () => {
    const { sim, a } = lay();
    a.trap = true;
    press(sim, a, { layTrap: true });
    expect([sim.traps.length, a.trap]).toEqual([1, true]);
    const first = sim.traps[0].id;
    for (let i = 1; i <= TRAPS_LAID; i++) {
      a.pos = world.findLand(new Rng(i), add(a.pos, v(12, 0)), 0, 3);
      a.trap = true;
      press(sim, a, { layTrap: true });
    }
    expect(sim.traps).toHaveLength(TRAPS_LAID);
    expect(sim.traps.some((t) => t.id === first)).toBe(false);
    wait(sim, TRAP_LIFE + 1);
    expect(sim.traps).toEqual([]);
  });

  it('are laid by bots for whoever comes to kill them, but not in the Meadows', () => {
    const chased = (zone: string) => {
      const w = new World(7, undefined, zoneOf(zone));
      const sim = new Sim(w, 3, EMPTY);
      const at = w.findLand(new Rng(1), v(0, 0), 0, 50);
      const bot = sim.addPlayer({ name: 'Bot', color: 0, skills, pos: { ...at } });
      const devil = sim.addPlayer({ name: 'Dev', color: 0, skills, isHuman: true, pos: add(at, v(0, 14)) });
      const ai = new AIDirector(sim, 3);
      ai.add(bot, { ...BOT_TYPES.hermit, caution: 0 });
      bot.trap = true;
      bot.coins = 500;
      devil.item = devil.carried = 'axe';
      devil.quest = { kind: 'devil', until: sim.time + 100, count: 0 };
      for (let t = 0; t < 6 && bot.trap && !bot.ghost; t += DT) {
        ai.update(DT);
        devil.input = { ...emptyInput(), move: scaleTo(sub(bot.pos, devil.pos)), aim: heading(sub(bot.pos, devil.pos)) };
        sim.step(DT);
      }
      return sim.traps.length;
    };
    expect(chased('average')).toBe(1);
    expect(chased('start')).toBe(0);
  });

  it('are walked around by bots that notice them', () => {
    const { sim, a, b, trap } = lay();
    const caught = (reflex: number) => {
      let n = 0;
      for (let i = 0; i < 10; i++) {
        const ai = new AIDirector(sim, i);
        b.pos = add(trap.pos, v(0, 7));
        b.vel = v(0, 0);
        b.stunnedUntil = 0;
        sim.traps.splice(0, sim.traps.length, { ...trap, id: 100 + i, armedAt: 0, until: Infinity });
        const brain = ai.add(b, { ...BOT_TYPES.hermit, reflex });
        for (let t = 0; t < 4; t += DT) {
          b.input = emptyInput();
          (brain as unknown as { steer: (i: PlayerInput, to: typeof b.pos, sprint: boolean) => void }).steer(b.input, add(trap.pos, v(0, -7)), false);
          sim.step(DT);
          if (sim.isStunned(b)) break;
        }
        if (b.stunnedUntil) n++;
      }
      return n;
    };
    a.pos = add(a.pos, v(30, 0));
    expect(caught(1)).toBe(0);
    expect(caught(0)).toBe(10);
  });
});

const scaleTo = (d: { x: number; z: number }) => {
  const l = Math.hypot(d.x, d.z) || 1;
  return v(d.x / l, d.z / l);
};
