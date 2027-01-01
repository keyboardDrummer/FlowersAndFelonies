import { describe, expect, it } from 'vitest';
import { Guest, makeSnapshot } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { AIDirector } from '../src/sim/ai';
import {
  COINS_PER_CROWN,
  CROWN_CLEAR,
  CROWN_DASH,
  CROWN_GAP,
  CROWN_GLINT_EVERY,
  CROWN_GLINT_MIN,
  CROWN_GLINT_SECONDS,
  CROWN_HUNT,
  CROWN_LINGER,
  CROWN_PAY_SECONDS,
  CROWN_ROOM,
  CROWN_STAY,
  CROWN_STEAL_RANGE,
  CROWN_VEIL,
} from '../src/sim/crown';
import {
  add,
  dist,
  len,
  v,
  Vec2,
} from '../src/sim/math';
import { botProfiles } from '../src/sim/roster';
import {
  emptyInput,
  PlayerInput,
  Sim,
  SPOT_SECONDS,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';
import { diff, patch, toWire } from '../src/sync';
import { TESTED_ZONES } from './focus';

const DT = 1 / 30;
const world = new World(8);
const skills = { sight: 4, sixthSense: 4, running: 4 };
const only = { blooms: 0, mushrooms: 0, herds: 0, shootSpots: 0, ballFields: 0, crowns: 1, storms: [], totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0 } };

function setup() {
  const sim = new Sim(world, 3, only);
  const spot = sim.crowns[0];
  const c = { ...spot.known.pos };
  const a = sim.addPlayer({ name: 'A', color: 0, skills, isHuman: true, pos: add(c, v(1, 0)) });
  const b = sim.addPlayer({ name: 'B', color: 0, skills, isHuman: true, pos: add(c, v(-12, 0)) });
  a.facing = b.facing = 0;
  return { sim, spot, c, a, b };
}

function hold(sim: Sim, seconds: number, inputs: Record<number, Partial<PlayerInput>> = {}) {
  for (let t = 0; t < seconds - 1e-6; t += DT) {
    for (const p of sim.players) p.input = { ...emptyInput(), ...inputs[p.id] };
    sim.step(DT);
  }
}

/** A has the crown, and their head start is over. */
function worn() {
  const s = setup();
  hold(s.sim, DT, { [s.a.id]: { interact: true } });
  hold(s.sim, CROWN_VEIL, { [s.a.id]: { sneak: true } });
  return s;
}

/** Puts a player somewhere, without them having walked there. */
const put = (p: { pos: Vec2; vel: Vec2 }, at: Vec2) => {
  p.pos = { ...at };
  p.vel = v(0, 0);
};

describe('telekleptomania', () => {
  it('whoever takes it is seen by nobody for a moment, also by those close by', () => {
    const { sim, spot, a, b, c } = setup();
    put(b, add(c, v(3, 0)));
    expect(sim.takeableCrown(a)).toBe(spot);
    hold(sim, DT, { [a.id]: { interact: true } });
    expect(spot.wearer).toBe(a.id);
    hold(sim, CROWN_VEIL - 0.5);
    expect(sim.canSeePlayer(b, a)).toBe(false);
    expect(sim.takeableCrown(b)).toBeUndefined();
    expect(a.coins).toBe(0);
    hold(sim, 0.6);
    // Standing upright in the open, they are plain to see again.
    expect(sim.canSeePlayer(b, a)).toBe(true);
  });

  it('starting to sneak during the head start loses everyone', () => {
    const { sim, a, b } = worn();
    b.facing = Math.PI; // looking away
    hold(sim, 0.5, { [a.id]: { sneak: true }, [b.id]: { face: Math.PI } });
    expect(sim.canSeePlayer(b, a)).toBe(false);
  });

  it('steals from everyone close enough, more the closer they are, and makes no coins', () => {
    const { sim, spot, a, b } = worn();
    const c = sim.addPlayer({ name: 'C', color: 0, skills, isHuman: true, pos: { ...a.pos } });
    b.coins = c.coins = 100;
    hold(sim, 0.1, { [a.id]: { sneak: true } });
    const from = (d: number) => (put(b, add(a.pos, v(-d, 0))), sim.crownTake(spot, b));
    expect(from(0)).toBe(COINS_PER_CROWN);
    expect(from(CROWN_STEAL_RANGE / 2)).toBe(COINS_PER_CROWN / 2);
    expect(from(CROWN_STEAL_RANGE - 0.5)).toBe(Math.round((COINS_PER_CROWN * 0.5) / CROWN_STEAL_RANGE));
    expect(from(CROWN_STEAL_RANGE + 0.5)).toBe(0);
    from(CROWN_STEAL_RANGE / 2);
    put(c, add(a.pos, v(1, 0)));
    hold(sim, CROWN_PAY_SECONDS + 0.1, { [a.id]: { sneak: true } });
    expect(b.coins).toBe(100 - COINS_PER_CROWN / 2);
    expect(c.coins).toBeLessThan(b.coins);
    expect(a.coins + b.coins + c.coins).toBe(200);
    expect(spot.purse).toBe(a.coins);
    // Never more than they have.
    b.coins = 2;
    put(b, a.pos);
    expect(sim.crownTake(spot, b)).toBe(2);
    b.coins = 0;
    expect(sim.crownTake(spot, b)).toBe(0);
  });

  it('steals nothing during the head start, and nothing from ghosts', () => {
    const { sim, spot, a, b } = setup();
    b.coins = 100;
    sim.takeCrown(a, spot);
    put(b, a.pos);
    expect(sim.crownTake(spot, b)).toBe(0);
    sim.time = spot.hiddenAt + 0.1;
    expect(sim.crownTake(spot, b)).toBeGreaterThan(0);
    b.ghost = true;
    expect(sim.crownTake(spot, b)).toBe(0);
  });

  it('glints, which shows everyone where it is for a moment', () => {
    const { sim, spot, a, b } = worn();
    const away = { [a.id]: { sneak: true }, [b.id]: { face: -Math.PI / 2 } };
    hold(sim, CROWN_GLINT_EVERY - 0.5, away);
    expect(sim.canSeePlayer(b, a)).toBe(false);
    expect(spot.glint).toBeNull();
    hold(sim, 0.7, away);
    expect(sim.canSeePlayer(b, a)).toBe(true);
    expect(dist(spot.glint!.pos, a.pos)).toBeLessThan(0.5);
    hold(sim, CROWN_GLINT_SECONDS, away);
    expect(sim.canSeePlayer(b, a)).toBe(false);
  });

  it('lets its wearer dash off unseen after a glint, even from someone right behind them', () => {
    const { sim, spot, a, b } = worn();
    hold(sim, CROWN_GLINT_EVERY, { [a.id]: { sneak: true } });
    put(b, add(a.pos, v(-4, 0)));
    const run = { [a.id]: { move: v(1, 0), sprint: true }, [b.id]: { face: Math.PI / 2 } };
    hold(sim, CROWN_GLINT_SECONDS - 0.2, run);
    expect(sim.canSeePlayer(b, a)).toBe(true);
    hold(sim, 0.4, run);
    expect(sim.canSeePlayer(b, a)).toBe(false);
    hold(sim, CROWN_DASH - 0.4, run);
    expect(sim.canSeePlayer(b, a)).toBe(false);
    expect(spot.wearer).toBe(a.id);
  });

  it('glints more and more often', () => {
    const { sim, a } = worn();
    hold(sim, 60, { [a.id]: { sneak: true }, [2]: { face: -Math.PI / 2 } });
    const at = sim.events.filter((e) => e.type === 'glint').map((e) => e.t);
    const gaps = at.slice(1).map((t, i) => t - at[i]);
    expect(gaps[0]).toBeLessThan(CROWN_GLINT_EVERY);
    expect(gaps[gaps.length - 1]).toBeCloseTo(CROWN_GLINT_MIN, 0);
  });

  it('stays on while sneaking, also on the move, and stops stealing for who stays in one place', () => {
    const { sim, spot, a, b } = worn();
    b.coins = 1000;
    const from = { ...a.pos };
    hold(sim, 2, { [a.id]: { sneak: true, move: v(0, 1) } });
    // Almost as fast as walking.
    expect(dist(from, a.pos)).toBeGreaterThan(7);
    expect(spot.wearer).toBe(a.id);
    expect(sim.crownPay(spot)).toBeGreaterThan(0);
    hold(sim, CROWN_LINGER + 2, { [a.id]: { sneak: true } });
    expect(spot.wearer).toBe(a.id);
    expect(sim.crownPay(spot)).toBe(0);
    hold(sim, 3, { [a.id]: { sneak: true, move: v(0, -1) } });
    expect(sim.crownPay(spot)).toBeGreaterThan(0);
  });

  it('is taken by whoever spots its wearer and gets to them, not by someone who does not see them', () => {
    const { sim, spot, a, b } = worn();
    put(b, add(a.pos, v(-1.5, 0)));
    const at = (interact: boolean, face: number) => ({ [a.id]: { sneak: true }, [b.id]: { interact, face } });
    hold(sim, 1, at(true, -Math.PI / 2)); // with their back to A
    expect(spot.wearer).toBe(a.id);
    hold(sim, SPOT_SECONDS + 0.2, at(false, Math.PI / 2));
    expect(sim.canSeePlayer(b, a)).toBe(true);
    hold(sim, DT, at(true, Math.PI / 2));
    expect(spot.wearer).toBe(b.id);
    expect(a.crown).toBeNull();
    // Now B has the head start: A cannot take it straight back.
    hold(sim, 1, { [a.id]: { interact: true } });
    expect(spot.wearer).toBe(b.id);
  });

  it('falls where its wearer dies or leaves the game', () => {
    for (const how of ['dies', 'leaves']) {
      const { sim, spot, a } = worn();
      const at = { ...a.pos };
      if (how === 'dies') a.ghost = true;
      else sim.removePlayer(a.id);
      hold(sim, DT * 2);
      expect(spot.wearer, how).toBeNull();
      expect(dist(spot.pos, at), how).toBeLessThan(7);
      expect(spot.known.pos, how).toEqual(spot.pos);
    }
  });

  it('can be carried anywhere: it pays wherever others are around, and shows up there when it glints', () => {
    const { sim, spot, a, b, c } = worn();
    const land = sim.world.findLand(sim['rng'], add(c, v(90, 60)), 0, 20);
    put(a, land);
    hold(sim, DT, { [a.id]: { sneak: true } });
    expect(spot.wearer).toBe(a.id);
    expect(sim.crownPay(spot)).toBe(0);
    b.coins = 100;
    put(b, add(land, v(-10, 0)));
    expect(sim.crownPay(spot)).toBeGreaterThan(0);
    // Nobody knows it is here until it glints.
    expect(dist(spot.known.pos, a.pos)).toBeGreaterThan(CROWN_HUNT);
    expect(sim.crownNear(b)).toBeUndefined();
    hold(sim, CROWN_GLINT_EVERY, { [a.id]: { sneak: true } });
    expect(dist(spot.known.pos, a.pos)).toBeLessThan(1);
    expect(sim.crownNear(b)).toBe(spot);
  });

  it('makes way for one elsewhere after a while', () => {
    const { sim, spot, a, c } = worn();
    // (Their head start was part of it.)
    hold(sim, CROWN_STAY - CROWN_VEIL + 0.5, { [a.id]: { sneak: true } });
    expect(a.crown).toBeNull();
    expect(sim.hasCrown(spot)).toBe(false);
    hold(sim, CROWN_GAP + 0.1);
    expect(dist(spot.known.pos, c)).toBeGreaterThan(20);
    expect(sim.hasCrown(spot)).toBe(true);
    expect(spot.wearer).toBeNull();
  });

  it('bots hide with it and find each other: it changes hands, but not at once', () => {
    let takes = 0;
    for (const seed of [1, 2]) {
      const sim = new Sim(new World(seed), seed, only);
      const ai = new AIDirector(sim, seed);
      for (const b of botProfiles(6)) ai.add(sim.addPlayer({ name: b.name, color: 0, skills: b.skills, pos: sim.world.findLand(sim['rng'], sim.crowns[0].known.pos, 5, 20) }), b.personality).only = 'crown';
      for (const p of sim.players) p.coins = 500;
      for (let t = 0; t < 200; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
      takes += sim.events.filter((e) => e.type === 'crown').length;
      // Coins went from one to another, and none came out of nowhere (bots may have spent some on a shop).
      expect(sim.players.some((p) => p.coins > 550)).toBe(true);
      expect(sim.players.reduce((sum, p) => sum + p.coins, 0)).toBeLessThanOrEqual(6 * 500);
    }
    // (About one take in 30 s.)
    expect(takes).toBeGreaterThan(6);
    expect(takes).toBeLessThan(28);
  });

  it('reaches guests: who wears it, whether they can be seen, and that it moved on', () => {
    const { sim, spot, a, b } = setup();
    const there = new Sim(world, 3, only);
    const guest = new Guest();
    const wire = toWire({ ...makeSnapshot(sim) });
    const send = () => {
      patch(wire, diff(wire, toWire({ ...makeSnapshot(sim) })));
      guest.apply(there, wire as never);
    };
    hold(sim, DT, { [a.id]: { interact: true } });
    send();
    const seen = () => there.canSeePlayer(there.player(b.id)!, there.player(a.id)!);
    expect(there.crowns[0].wearer).toBe(a.id);
    // (Numbers are rounded on the way.)
    expect(there.player(a.id)!.crown!.veilUntil).toBeCloseTo(a.crown!.veilUntil, 1);
    expect(seen()).toBe(false);
    hold(sim, CROWN_VEIL + CROWN_GLINT_EVERY + 0.1, { [a.id]: { sneak: true } });
    send();
    expect(seen()).toBe(true);
    expect(there.crowns[0].glint).not.toBeNull();
    // A guest who takes over as host goes on with the game.
    there.resumeAsHost(undefined);
    hold(there, CROWN_STAY + CROWN_GAP, { [a.id]: { sneak: true } });
    expect(there.player(a.id)!.crown).toBeNull();
    expect(there.crowns[0].id).not.toBe(spot.id);
  });

  it('lasts for a fixed time from when it is first taken, however often it is stolen', () => {
    const { sim, spot, a, b } = setup();
    hold(sim, 20);
    expect(spot.until).toBeNull();
    hold(sim, DT, { [a.id]: { interact: true } });
    const until = spot.until!;
    expect(until - sim.time).toBeCloseTo(CROWN_STAY, 0);
    for (let k = 0; k < 4; k++) {
      hold(sim, CROWN_VEIL + 1);
      const [from, to] = spot.wearer === a.id ? [a, b] : [b, a];
      put(to, add(from.pos, v(-1.5, 0)));
      hold(sim, DT, { [to.id]: { interact: true } });
      expect(spot.wearer).toBe(to.id);
      expect(spot.until).toBe(until);
    }
    hold(sim, until - sim.time + 0.1);
    expect(sim.hasCrown(spot)).toBe(false);
    expect(a.crown ?? b.crown).toBeNull();
  });

  it('comes up with no totems around, also after it or they moved', () => {
    for (const z of TESTED_ZONES) {
      const sim = new Sim(new World(4, undefined, z), 4);
      const clear = () => sim.crowns.every((c) => sim.totems.every((t) => dist(t.pos, c.known.pos) > CROWN_ROOM));
      expect(clear(), z.id).toBe(true);
      for (const c of sim.crowns) sim['placeCrown'](c);
      for (const t of sim.totems) t.pos = sim.findTotemSpot();
      expect(clear(), z.id).toBe(true);
    }
  });

  it('comes up away from every living player, also in a full world', () => {
    let near = 0;
    for (const seed of [1, 2, 3]) {
      const sim = new Sim(new World(seed), seed, only);
      for (let k = 0; k < 12; k++) sim.addPlayer({ name: `P${k}`, color: 0, skills, pos: sim.world.findLand(sim['rng'], v(0, 0), 0, 150) });
      for (let k = 0; k < 10; k++) {
        sim['placeCrown'](sim.crowns[0]);
        if (sim.players.some((p) => dist(p.pos, sim.crowns[0].pos) < CROWN_CLEAR)) near++;
        // Even without room for all of that, never with someone right there.
        expect(Math.min(...sim.players.map((p) => dist(p.pos, sim.crowns[0].pos)))).toBeGreaterThan(CROWN_ROOM);
      }
    }
    expect(near).toBeLessThan(10);
  });

  it('bots go looking as soon as someone has it, and keep moving while they look', () => {
    let still = 0;
    let total = 0;
    for (const seed of [1, 2, 3]) {
      const sim = new Sim(new World(seed), seed);
      const test = startPlaytest('crown', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
      expect(sim.crowns).toHaveLength(1);
      const [spot] = sim.crowns;
      for (let t = 0; t < 60; t += DT) {
        test.step(DT);
        sim.step(DT);
        if (spot.wearer === null) continue;
        for (const p of sim.players) {
          if (p === test.me || p.id === spot.wearer) continue;
          total++;
          if (len(p.vel) < 0.3) still++;
        }
      }
    }
    expect(total).toBeGreaterThan(5000);
    expect(still / total).toBeLessThan(0.1);
  });

  it('has a playtest with nobody near the crown, and you the closest', () => {
    const sim = new Sim(world, 5, { crowns: 1 });
    const test = startPlaytest('crown', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    const far = (p: { pos: Vec2 }) => dist(p.pos, sim.crowns[0].pos);
    const radius = CROWN_ROOM;
    expect(far(test.me)).toBeGreaterThan(radius - 2);
    for (const p of sim.players) if (p !== test.me) expect(far(p)).toBeGreaterThan(far(test.me) + 15);
  });
});

describe('the loot', () => {
  const play = (zone: string) => {
    const sim = new Sim(new World(7, undefined, zoneOf(zone)), 3, only);
    const spot = sim.crowns[0];
    const [a, b] = ['A', 'B'].map((name) => sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: add(spot.pos, v(1, 0)) }));
    a.coins = b.coins = 1000;
    sim.takeCrown(a, spot);
    expect(a.coins).toBe(1000); // nobody to take anything from
    return { sim, spot, a, b };
  };
  /** The crown pays its wearer this often. */
  const pay = (sim: Sim, spot: Sim['crowns'][number], times: number) => {
    for (let i = 0; i < times; i++) {
      spot.glintAt = Infinity;
      spot.payAt = 0;
      spot.hiddenAt = 0;
      sim.stepCrowns();
    }
  };

  it('in Frozen Hell, whoever takes it off your head takes what you stole, and no more', () => {
    const { sim, spot, a, b } = play('warzone');
    pay(sim, spot, 3);
    const won = a.coins - 1000;
    expect(won).toBe(3 * sim.pay.crown);
    expect(b.coins).toBe(1000 - won);
    sim.takeCrown(b, spot);
    expect([a.coins, b.coins]).toEqual([1000, 1000]);
    // What b took is theirs: only what b steals is at stake now.
    sim.takeCrown(a, spot);
    expect([a.coins, b.coins]).toEqual([1000, 1000]);
  });

  it('you keep the coins when the crown disappears or you lose it some other way', () => {
    for (const end of ['endCrown', 'dropCrown'] as const) {
      const { sim, spot, a, b } = play('warzone');
      pay(sim, spot, 2);
      const [has, left] = [a.coins, b.coins];
      sim[end](spot, a);
      if (end === 'dropCrown') sim.takeCrown(b, spot);
      expect([a.coins, b.coins]).toEqual([has, left]);
      expect(spot.purse).toBe(0);
    }
  });

  it('is at stake in the Meadows too', () => {
    const { sim, spot, a, b } = play('start');
    pay(sim, spot, 2);
    expect(a.coins).toBeGreaterThan(1000);
    sim.takeCrown(b, spot);
    expect([a.coins, b.coins]).toEqual([1000, 1000]);
  });
});
