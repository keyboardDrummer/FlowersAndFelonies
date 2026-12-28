import { describe, expect, it } from 'vitest';
import { makeSnapshot } from '../src/net';
import { AIDirector } from '../src/sim/ai';
import { add, v } from '../src/sim/math';
import { populate } from '../src/sim/roster';
import {
  emptyInput,
  MAX_KILL_LOOT,
  Player,
  Sim,
  SURVIVAL_BOUNTY,
  SURVIVAL_GATHER_SECONDS,
  SURVIVAL_PAY,
  SURVIVAL_PAY_INTERVAL,
  SURVIVAL_RANGE,
  SURVIVAL_SECONDS,
  SURVIVAL_TAX_RANGE,
  SWORD_WINDUP,
  Totem,
} from '../src/sim/sim';
import { World } from '../src/sim/world';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function setup() {
  const sim = new Sim(world, 5);
  const add_ = (name: string, at: { x: number; z: number }) => {
    const p = sim.addPlayer({ name, color: 0, skills: build, isHuman: true, pos: at });
    p.carried = p.item = 'sword'; // as if bought at a weapon shack
    return p;
  };
  const a = add_('Ann', { ...world.spawnPoint });
  const b = add_('Bea', add(a.pos, v(0, 100)));
  const c = add_('Cy', add(a.pos, v(100, 0)));
  const d = add_('Dee', add(a.pos, v(-100, 0)));
  return { sim, a, b, c, d };
}

function press(sim: Sim, p: Player, input: Partial<Player['input']>) {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
  p.input = emptyInput();
}

function wait(sim: Sim, seconds: number) {
  for (let t = 0; t < seconds; t += DT) sim.step(DT);
}

function cutDown(sim: Sim, a: Player, b: Player) {
  a.pos = add(b.pos, v(0, -1.5));
  const aim = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
  a.facing = aim;
  a.readyAt = 0;
  b.safeUntil = 0;
  press(sim, a, { use: true, aim });
  wait(sim, SWORD_WINDUP + 0.1);
}

function survivalTotemBy(sim: Sim, p: Player): Totem {
  const t = sim.totems.find((x) => x.kind === 'survival')!;
  t.pos = add(p.pos, v(1.5, 0));
  t.readyAt = 0;
  return t;
}

/** a seeks nobility; b stands in the ring, c just outside it. Returns the totem. */
function startSurvival(sim: Sim, a: Player, b: Player, c: Player) {
  const t = survivalTotemBy(sim, a);
  b.pos = add(t.pos, v(0, SURVIVAL_RANGE - 1));
  c.pos = add(t.pos, v(0, -(SURVIVAL_RANGE + 1)));
  press(sim, a, { interact: true });
  wait(sim, SURVIVAL_GATHER_SECONDS + 0.1);
  return t;
}

describe('nobility', () => {
  it('there are nobility totems', () => {
    const { sim } = setup();
    expect(sim.totems.filter((t) => t.kind === 'survival').length).toBeGreaterThanOrEqual(1);
  });

  it('starts with everyone close to the totem when the gathering runs out', () => {
    const { sim, a, b, c } = setup();
    const t = survivalTotemBy(sim, a);
    b.pos = add(t.pos, v(0, SURVIVAL_RANGE - 1));
    c.pos = add(t.pos, v(0, -(SURVIVAL_RANGE + 1)));
    press(sim, a, { interact: true });
    expect(t.gatherUntil).toBeGreaterThan(sim.time);
    expect(a.quest).toBeNull();
    // Nobody can start it twice; the others see it is under way.
    expect(sim.usableTotem(b)).toBeUndefined();
    expect(sim.gatheringNear(b)).toBe(t);
    wait(sim, SURVIVAL_GATHER_SECONDS + 0.1);
    expect(a.quest?.kind).toBe('survival');
    expect(b.quest?.kind).toBe('survival');
    expect(b.quest?.group).toBe(a.quest?.group);
    expect(c.quest).toBeNull();
    expect(sim.survivalGroup(a).map((q) => q.id).sort()).toEqual([a.id, b.id].sort());
    // The totem goes elsewhere for a while.
    expect(t.gatherUntil).toBeUndefined();
    expect(t.readyAt).toBeGreaterThan(sim.time);
  });

  it('players on another quest, and ghosts, are not in', () => {
    const { sim, a, b, c, d } = setup();
    b.quest = { kind: 'devil', until: sim.time + 999, count: 0 };
    const t = survivalTotemBy(sim, a);
    b.pos = add(t.pos, v(0, 2));
    d.pos = add(t.pos, v(0, -2));
    cutDown(sim, c, d);
    d.pos = add(t.pos, v(0, -2));
    c.pos = add(t.pos, v(80, 0));
    press(sim, a, { interact: true });
    wait(sim, SURVIVAL_GATHER_SECONDS + 0.1);
    expect(a.quest?.kind).toBe('survival');
    expect(b.quest?.kind).toBe('devil');
    expect(d.quest).toBeNull();
  });

  it('fizzles when nobody is there at the start', () => {
    const { sim, a } = setup();
    const t = survivalTotemBy(sim, a);
    press(sim, a, { interact: true });
    a.pos = add(t.pos, v(0, 30));
    wait(sim, SURVIVAL_GATHER_SECONDS + 0.1);
    expect(a.quest).toBeNull();
    expect(t.gatherUntil).toBeUndefined();
    expect(sim.usableTotem(a)).toBeUndefined(); // too far
  });

  it('taxes everyone close by, shared equally, and lasts five minutes', () => {
    const { sim, a, b, c, d } = setup();
    startSurvival(sim, a, b, c);
    d.pos = add(a.pos, v(SURVIVAL_TAX_RANGE - 5, 0));
    c.coins = d.coins = 1000;
    wait(sim, SURVIVAL_PAY_INTERVAL);
    expect([a.coins, b.coins]).toEqual([SURVIVAL_PAY, SURVIVAL_PAY]); // two pay, two share
    expect([c.coins, d.coins]).toEqual([1000 - SURVIVAL_PAY, 1000 - SURVIVAL_PAY]);
    expect(a.quest!.count).toBe(SURVIVAL_PAY);
    wait(sim, SURVIVAL_SECONDS);
    expect(a.quest).toBeNull();
    const turns = Math.min(SURVIVAL_SECONDS / SURVIVAL_PAY_INTERVAL, 1000 / SURVIVAL_PAY);
    expect(a.coins).toBe(turns * SURVIVAL_PAY);
    expect(a.coins + b.coins + c.coins + d.coins).toBe(2000);
  });

  it('nobody pays from too far away, as a ghost, or more than they have', () => {
    const { sim, a, b, c, d } = setup();
    startSurvival(sim, a, b, c);
    d.pos = add(a.pos, v(SURVIVAL_TAX_RANGE + 15, 0));
    d.coins = 1000;
    c.coins = 3;
    expect(sim.taxOn(d)).toBe(0);
    expect(sim.taxOn(c)).toBe(3);
    expect(sim.taxOn(a)).toBe(0);
    wait(sim, SURVIVAL_PAY_INTERVAL);
    expect([c.coins, d.coins]).toEqual([0, 1000]);
    expect([a.coins, b.coins].sort()).toEqual([1, 2]);
    c.coins = 100;
    c.ghost = true;
    wait(sim, SURVIVAL_PAY_INTERVAL);
    expect(c.coins).toBe(100);
  });

  it('nobles alone earn nothing: they do not tax each other', () => {
    const { sim, a, b, c } = setup();
    startSurvival(sim, a, b, c);
    a.coins = b.coins = 50;
    c.pos = add(a.pos, v(100, 0));
    wait(sim, SURVIVAL_PAY_INTERVAL * 3);
    expect([a.coins, b.coins]).toEqual([50, 50]);
  });

  it('whoever kills a noble takes a big bounty, and the dead noble is out', () => {
    const { sim, a, b, c } = setup();
    startSurvival(sim, a, b, c);
    expect(sim.isPrey(c, a)).toBe(true);
    expect(sim.isPrey(b, a)).toBe(false);
    a.coins = 1000;
    a.quest!.count = 300;
    cutDown(sim, c, a);
    expect(a.ghost).toBe(true);
    expect(a.quest).toBeNull();
    expect(c.coins).toBe(600);
    expect(a.coins).toBe(400);
    expect(sim.survivalGroup(b).map((q) => q.id)).toEqual([b.id]);
    // The other one carries on, and has the taxes to itself.
    const before = b.coins;
    wait(sim, SURVIVAL_PAY_INTERVAL + 0.1);
    expect(b.coins).toBe(before + SURVIVAL_PAY);
  });

  it('a devil gets the bounty on top of the kill', () => {
    const { sim, a, b, c } = setup();
    startSurvival(sim, a, b, c);
    c.quest = { kind: 'devil', until: sim.time + 60, count: 0 };
    b.coins = 5000;
    b.quest!.count = 100;
    cutDown(sim, c, b);
    expect(c.coins).toBe(SURVIVAL_BOUNTY * 100 + MAX_KILL_LOOT);
  });

  it('a killed noble loses twice what the taxes brought them, or all they have', () => {
    const { sim, a, b, c } = setup();
    startSurvival(sim, a, b, c);
    a.coins = 50;
    expect(sim.killPays(c, a)).toBe(false); // nothing won yet
    a.quest!.count = 30;
    expect(sim.killPays(c, a)).toBe(true);
    cutDown(sim, c, a);
    expect(a.coins).toBe(0);
    expect(c.coins).toBe(50);
  });

  it('killing someone in your own group pays nothing', () => {
    const { sim, a, b, c } = setup();
    startSurvival(sim, a, b, c);
    const before = a.coins;
    cutDown(sim, a, b);
    expect(b.ghost).toBe(true);
    expect(a.coins).toBe(before);
  });

  it('nobles cannot sneak or hide, and everyone always sees where they are', () => {
    const { sim, a, b, c } = setup();
    startSurvival(sim, a, b, c);
    for (let i = 0; i < 60; i++) press(sim, a, { sneak: true });
    expect(a.sneaking).toBe(false);
    a.hideWidth = 0.1; // even in a bush
    expect(sim.canSeePlayer(c, a)).toBe(true);
    expect(sim.isRevealed(a)).toBe(true);
    wait(sim, 60);
    expect(sim.isRevealed(a)).toBe(true);
  });

  it('guests see the gathering and the nobles', () => {
    const { sim, a, b, c } = setup();
    const t = survivalTotemBy(sim, a);
    press(sim, a, { interact: true });
    expect(makeSnapshot(sim).totems.find((x) => x.id === t.id)!.gatherUntil).toBe(t.gatherUntil);
    b.pos = add(t.pos, v(0, 2));
    c.pos = add(t.pos, v(0, 40));
    wait(sim, SURVIVAL_GATHER_SECONDS + 0.1);
    const snap = makeSnapshot(sim);
    expect(snap.players.find((p) => p.id === b.id)!.quest?.kind).toBe('survival');
  });
});

describe('nobility between bots', () => {
  it('bots seek nobility, gang up on nobles and kill some', { timeout: 160000 }, () => {
    let started = 0;
    let members = 0;
    let bounties = 0;
    let ganged = 0;
    for (const seed of [5, 6, 7, 8]) {
      const sim = new Sim(new World(7), seed);
      const ai = new AIDirector(sim, 11);
      const human = populate(sim, ai, { humanName: 'Remy', humanSkills: build, bots: 14 });
      human.pos = v(150, 150);
      const kill = sim.kill.bind(sim);
      sim.kill = (q, by, how, weapon) => {
        if (by && sim.isPrey(by, q) && sim.bountyOn(q) > 0) bounties++;
        kill(q, by, how, weapon);
      };
      const log = sim.log.bind(sim);
      sim.log = (type, text, kind, involves, ...rest) => {
        if (type === 'survival' && text.startsWith('Nobility!')) {
          started++;
          members += involves?.length ?? 0;
        }
        log(type, text, kind, involves, ...rest);
      };
      for (let t = 0; t < 900; t += DT) {
        // Everyone in runner boots, always: in plain shoes few would make it to a gathering in time.
        for (const p of sim.players)
          if (!p.ghost && p.boots === 'plain') {
            p.boots = 'runner';
            p.bootsUntil = Infinity;
          }
        ai.update(DT);
        human.pos = v(150, 150);
        sim.step(DT);
        for (const g of ai.gangs.values()) ganged = Math.max(ganged, g.members.size);
      }
    }
    console.log(`nobility ${started} times (${members} nobles), biggest gang ${ganged}, bounties ${bounties}`);
    expect(started).toBeGreaterThanOrEqual(1);
    expect(members).toBeGreaterThan(started); // groups, not only lone survivors
    expect(ganged).toBeGreaterThanOrEqual(2);
    expect(bounties).toBeGreaterThanOrEqual(1);
  });
});
