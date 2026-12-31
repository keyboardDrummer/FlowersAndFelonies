import { describe, expect, it } from 'vitest';
import { makeSnapshot, sanitizeInput } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { AIDirector, REBUILD_WAIT } from '../src/sim/ai';
import { add, dist, v } from '../src/sim/math';
import { populate, worldOptionsFor } from '../src/sim/roster';
import {
  emptyInput,
  Player,
  Sim,
  TotemKind,
} from '../src/sim/sim';
import {
  BUILD_DIST,
  COINS_PER_SHACK,
  hitsLeft,
  Shack,
  SHACK_COST,
  SHACK_HP,
  SHACK_SHARE,
  shackEarned,
  ShackKind,
  SHACKS,
  TOWN_SHOP_HITS,
  WEAPON_SHARE,
} from '../src/sim/shacks';
import { WEAPON_LIFE, WEAPONS, weaponSpec } from '../src/sim/weapons';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const world = new World(7);
const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

/** A player somewhere with room to build toward +z, with coins to spend, and another far away. */
function setup() {
  const sim = new Sim(world, 5);
  const a = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true });
  const b = sim.addPlayer({ name: 'Bea', color: 0, skills, isHuman: true, pos: v(150, 150) });
  a.coins = 1000;
  a.facing = 0;
  do a.pos = sim.findTotemSpot();
  while (sim.buildProblem(a) || world.obstaclesNear(a.pos, 8).length);
  return { sim, a, b };
}

function press(sim: Sim, p: Player, input: Partial<Player['input']>) {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
  p.input = emptyInput();
}

function build(sim: Sim, p: Player, kind: Shack['kind'] = 'melee', turn = 0): Shack | undefined {
  const n = sim.shacks.length;
  press(sim, p, { build: { kind, turn }, aim: 0, face: 0 });
  return sim.shacks[n];
}

/** p strikes once with an axe, right in front of a shack. */
function strike(sim: Sim, p: Player, s: Shack) {
  p.pos = add(s.pos, v(0, -2.2));
  p.carried = p.item = 'axe';
  p.readyAt = 0;
  press(sim, p, { use: true, aim: 0 });
  for (let t = 0; t < 1; t += DT) sim.step(DT);
}

function quest(sim: Sim, p: Player, kind: TotemKind) {
  const t = sim.totems.find((x) => x.kind === kind)!;
  t.pos = add(p.pos, v(1.5, 0));
  t.readyAt = 0;
  press(sim, p, { interact: true });
  expect(p.quest?.kind).toBe(kind);
}

describe('building shacks', () => {
  it('none stand on the map at the start', () => {
    expect(new Sim(world, 5).shacks).toEqual([]);
  });

  it('costs coins and puts the shack in front of the builder, turned as they chose', () => {
    const { sim, a } = setup();
    const s = build(sim, a, 'ranged', 1.2)!;
    expect(s).toMatchObject({ kind: 'ranged', turn: 1.2, hp: SHACK_HP, owner: a.id, ownerName: 'Ann' });
    expect(dist(s.pos, add(a.pos, v(0, BUILD_DIST)))).toBeLessThan(0.2);
    expect(a.coins).toBe(1000 - SHACK_COST);
  });

  it('needs the coins, a living builder and room', () => {
    const { sim, a, b } = setup();
    a.coins = SHACK_COST - 1;
    expect(build(sim, a)).toBeUndefined();
    expect(a.coins).toBe(SHACK_COST - 1);
    a.coins = 1000;
    a.ghost = true;
    expect(build(sim, a)).toBeUndefined();
    a.ghost = false;
    b.pos = sim.buildSpot(a, 0);
    expect(sim.buildProblem(a, 0)).toMatch(/someone/);
    b.pos = v(150, 150);
    expect(build(sim, a)).toBeDefined();
    // Not on top of another.
    expect(sim.buildProblem(a, 0)).toMatch(/another shack/);
    expect(build(sim, a)).toBeUndefined();
    expect(a.coins).toBe(1000 - SHACK_COST);
  });

  it('is refused at the water and at trees', () => {
    const { sim, a } = setup();
    const t = world.trees[0];
    a.pos = add(t.pos, v(0, -BUILD_DIST));
    expect(sim.buildProblem(a, 0)).not.toBeNull();
  });

  it('a guest asks for it with its input, and gets the shacks in the snapshot', () => {
    const input = sanitizeInput(emptyInput(), { ...emptyInput(), build: { kind: 'boots', turn: 2 } });
    expect(input.build).toEqual({ kind: 'boots', turn: 2 });
    expect(sanitizeInput(emptyInput(), { ...emptyInput(), build: { kind: 'castle', turn: 2 } } as never).build).toBeUndefined();
    const { sim, a } = setup();
    build(sim, a);
    expect(makeSnapshot(sim).shacks).toEqual(sim.shacks);
    // A new host goes on counting where the old one was, also when the newest shack is gone.
    sim.shacks.splice(0);
    const next = new Sim(world, 5);
    next.resumeAsHost(sim.counters());
    expect(next.placeShack('melee', v(0, 0), 0).id).toBe(2);
  });
});

describe('what shacks sell', () => {
  it('each kind sells its own: melee weapons, ranged weapons or boots', () => {
    const { sim, a } = setup();
    a.coins = 1000;
    for (const { id } of SHACKS) {
      sim.shacks.splice(0);
      sim.placeShack(id, add(a.pos, v(0, 2)), 0);
      const sold = WEAPONS.filter((w) => sim.canArm(a, w.id)).map((w) => w.id);
      if (id === 'melee') expect(sold).toEqual(['sword', 'spear', 'axe', 'shield', 'swordShield']);
      if (id === 'ranged') expect(sold).toEqual(['bow', 'longbow', 'crossbow']);
      if (id === 'boots') expect(sold).toEqual([]);
      expect(sim.canShoe(a, 'sprint')).toBe(id === 'boots');
    }
  });

  it('weapons wear out, but not during a swing or a duel; the same one again is a fresh one', () => {
    const { sim, a, b } = setup();
    a.coins = 1000;
    sim.placeShack('melee', add(a.pos, v(0, 2)), 0);
    press(sim, a, { arm: 'spear' });
    expect(a.carriedUntil).toBeCloseTo(sim.time + WEAPON_LIFE, 0);
    // Halfway, a fresh one.
    a.carriedUntil -= WEAPON_LIFE / 2;
    press(sim, a, { arm: 'spear' });
    expect(a.coins).toBe(1000 - 2 * weaponSpec('spear')!.price);
    expect(a.carriedUntil).toBeCloseTo(sim.time + WEAPON_LIFE, 0);
    // In a duel it lasts until the duel is over.
    a.duel = { foe: b.id, until: sim.time + 100 } as Player['duel'];
    b.duel = { foe: a.id, until: sim.time + 100 } as Player['duel'];
    a.carriedUntil = sim.time / 2;
    press(sim, a, {});
    expect(a.item).toBe('spear');
    a.duel = b.duel = null;
    press(sim, a, {});
    expect(a.carried).toBeNull();
    expect(a.item).toBe('slingshot');
    expect(sim.events.some((e) => e.type === 'weaponWorn')).toBe(true);
  });

  it('a dropped weapon stays as worn as it was', () => {
    const { sim, a, b } = setup();
    a.carried = a.item = 'axe';
    a.carriedUntil = sim.time + 40;
    b.pos = add(a.pos, v(1, 0));
    sim.weaponSurvival = 1;
    (sim as unknown as { kill: (q: Player, by: Player | undefined, how: 'sword') => void }).kill(a, undefined, 'sword');
    const d = sim.dropped[0];
    expect(d.wearsOut).toBeCloseTo(a.carriedUntil || d.wearsOut, 5);
    expect(d.until).toBeLessThanOrEqual(d.wearsOut);
    b.pos = { ...d.pos };
    press(sim, b, { interact: true });
    expect(b.carried).toBe('axe');
    expect(b.carriedUntil).toBe(d.wearsOut);
  });

  it('pays the builder a share of every sale in coins, but not of their own purchases', () => {
    const { sim, a, b } = setup();
    const s = build(sim, a)!;
    a.coins = b.coins = 100;
    const before = a.coins;
    b.pos = add(s.pos, v(2, 0));
    press(sim, b, { arm: 'axe' });
    expect(b.coins).toBe(100 - weaponSpec('axe')!.price);
    expect(a.coins).toBe(before + Math.floor(weaponSpec('axe')!.price * WEAPON_SHARE));
    expect(a.coins).toBeGreaterThan(before);
    b.coins = 1000;
    for (let i = 0; i < 3; i++) {
      b.carried = b.item = null;
      press(sim, b, { arm: 'axe' });
    }
    expect(s.sales).toBe(4 * weaponSpec('axe')!.price);
    const share = Math.floor(s.sales * WEAPON_SHARE);
    expect(share).toBeGreaterThan(0);
    expect(a.coins).toBe(before + share);
    // Whole shares are paid in full, whatever the rounding; what is left over counts for the next sale.
    for (let k = 0; k <= 20; k++) expect(shackEarned('boots', k * 100)).toBe(Math.round(k * 100 * SHACK_SHARE));
    expect(shackEarned('boots', 45)).toBe(Math.floor(45 * SHACK_SHARE));
    press(sim, a, { arm: 'sword' });
    expect(a.item).toBe('sword');
    expect(a.coins).toBe(before + share - weaponSpec('sword')!.price);
    // The builder left: it still sells.
    sim.removePlayer(a.id);
    press(sim, b, { arm: 'sword' });
    expect(b.item).toBe('sword');
  });
});

describe('bringing shacks down', () => {
  it('takes three hits, and pays a devil', () => {
    const { sim, a, b } = setup();
    const s = build(sim, a)!;
    a.pos = v(100, -100);
    b.pos = add(s.pos, v(0, -4));
    b.carried = b.item = 'axe';
    quest(sim, b, 'devil');
    const before = b.coins;
    for (let hp = SHACK_HP - 1; hp > 0; hp--) {
      strike(sim, b, s);
      expect(s.hp).toBe(hp);
      expect(b.coins).toBe(before);
    }
    strike(sim, b, s);
    expect(sim.shacks).not.toContain(s);
    expect(b.coins).toBe(before + COINS_PER_SHACK);
    expect(sim.events.find((e) => e.type === 'shackDown')?.involves).toEqual([b.id, a.id]);
  });

  it('takes more hits in a town, and looks worse as it goes', () => {
    const { sim, a, b } = setup();
    const s = sim.placeShack('ranged', v(5, 5), 0, a);
    const t = sim.placeShack('town', v(5, 12), 0, a, [], undefined, 'Annville');
    expect(hitsLeft(s)).toBe(TOWN_SHOP_HITS);
    expect(hitsLeft(t)).toBe(SHACK_HP);
    const looks = Array.from({ length: TOWN_SHOP_HITS }, () => {
      const look = Math.ceil(s.hp);
      sim.hitShack(s, b, 'axe');
      return look;
    });
    expect(looks).toEqual([3, 3, 3, 2, 2, 2, 1, 1]);
    expect(sim.shacks).toEqual([t]);
    // Lightning still takes one bolt.
    const other = sim.placeShack('ranged', v(5, 5), 0, a);
    sim.hitShack(other, undefined);
    expect(sim.shacks).toEqual([t]);
  });

  it('pays nothing without a devil quest, and less than it costs with one', () => {
    const { sim, a, b } = setup();
    const s = build(sim, a)!;
    a.pos = v(100, -100);
    for (let i = 0; i < SHACK_HP; i++) strike(sim, b, s);
    expect(sim.shacks).toEqual([]);
    expect(b.coins).toBe(0);
    expect(COINS_PER_SHACK).toBeLessThan(SHACK_COST);
  });

  it('the builder cannot harm it', () => {
    const { sim, a } = setup();
    const s = build(sim, a)!;
    for (let i = 0; i < SHACK_HP; i++) strike(sim, a, s);
    expect(s.hp).toBe(SHACK_HP);
  });

  it('arrows count too, stones do not', () => {
    const { sim, a, b } = setup();
    const s = build(sim, a)!;
    a.pos = v(100, -100);
    b.pos = add(s.pos, v(0, -5.5));
    const shoot = (item: 'bow' | 'slingshot') => {
      b.item = item;
      b.readyAt = 0;
      b.action = null;
      press(sim, b, { use: true, aim: 0, aimDist: 6 });
      for (let t = 0; t < 2; t += DT) {
        b.input = { ...emptyInput(), aim: 0, aimDist: 6 };
        if (b.item !== item) b.item = item;
        sim.step(DT);
      }
    };
    shoot('slingshot');
    expect(s.hp).toBe(SHACK_HP);
    shoot('bow');
    expect(s.hp).toBe(SHACK_HP - 1);
  });
});

describe('shack playtest', () => {
  it('has one of each kind to wreck, the means to build, and a devil totem close by', () => {
    const sim = new Sim(new World(11), 5);
    const test = startPlaytest('shacks', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    test.step(DT);
    sim.step(DT);
    expect(sim.shacks.map((s) => s.kind).sort()).toEqual(['boots', 'fun', 'melee', 'ranged', 'vehicles']);
    for (const s of sim.shacks) expect(dist(s.pos, test.me.pos)).toBeLessThan(25);
    expect(test.me.coins).toBeGreaterThanOrEqual(SHACK_COST);
    expect(sim.totems.some((t) => t.kind === 'devil' && t.readyAt <= sim.time && dist(t.pos, test.me.pos) < 12)).toBe(true);
  });

  it('bots build until there are enough, and leave the place of a lost shack open for humans for a while', () => {
    // 40 players in the start zone: three cobblers and two markets are enough.
    const sim = new Sim(new World(8, undefined, zoneOf('start')), 5, worldOptionsFor(40));
    const ai = new AIDirector(sim, 9);
    populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: 39 });
    sim.storms.length = 0; // nothing burns down by itself
    ai.hovels.on = false; // (A city, with many hovels, gets one of each kind however many there are.)
    const human = sim.players[0];
    const built = (kind: ShackKind) => sim.shacks.filter((s) => s.kind === kind && s.owner >= 0).length;
    const lose = (kind: ShackKind) => sim.shacks.splice(sim.shacks.findIndex((s) => s.kind === kind && s.owner >= 0 && s.owner !== human.id), 1);
    const play = (seconds: number, done = () => false) => {
      for (let t = 0; t < seconds && !done(); t += 0.05) {
        for (const p of sim.players) if (p !== human) p.coins = 5000; // rich from the start
        ai.update(0.05);
        sim.step(0.05);
      }
    };
    // (A bot first picks a good place, and walks there. How long that takes differs a lot from game to game, so there is ample time.)
    const enough = () => built('boots') >= 3 && built('fun') >= 2;
    play(600, enough);
    play(30);
    expect([built('boots'), built('fun')]).toEqual([3, 2]);
    // One of each burns down: nobody replaces them for a while. A human is first with the market.
    lose('boots');
    lose('fun');
    play(REBUILD_WAIT - 5);
    expect([built('boots'), built('fun')]).toEqual([2, 1]);
    sim.placeShack('fun', sim.findTotemSpot(), 0, human);
    play(600, enough);
    // Once there are enough, no more come.
    play(30);
    expect([built('boots'), built('fun')]).toEqual([3, 2]);
  }, 120_000);
});
