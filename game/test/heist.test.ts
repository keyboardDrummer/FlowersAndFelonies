import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { BAG_SIZE, HANDLING_TIME, HEIST_DURATION, HEIST_LOOT, HIDE_MIN_DIST, HeistSpot, PRESTIGE_PER_LOOT, STASH_SIGHT } from '../src/sim/heist';
import { Vec2, add, dist, fromHeading, scale, v, wrap } from '../src/sim/math';
import { botProfiles } from '../src/sim/roster';
import { ABANDON_SECONDS, PlayerInput, Player, Sim, emptyInput } from '../src/sim/sim';
import { World } from '../src/sim/world';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;
/** Long enough at the chest to fill a bag. */
const FILL = HANDLING_TIME.grab * BAG_SIZE + 0.3;

function setup() {
  const sim = new Sim(world, 3, { huntSpots: 1, shootSpots: 0, ballFields: 0, shops: 0, heistSpots: 1, totems: { devil: 0, angel: 0, survival: 0, judge: 0, revive: 1 } });
  const spot = sim.heists[0];
  const c = spot.arena.center;
  const a = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: add(c, v(1.5, 0)) });
  const b = sim.addPlayer({ name: 'B', color: 0, skills: build, pos: add(c, v(-1.5, 0)) });
  return { sim, spot, c, a, b };
}

/** Holds E (with more input, if any) for some seconds, then lets go. */
function hold(sim: Sim, p: Player, seconds: number, extra: Partial<PlayerInput> = {}) {
  for (let t = 0; t < seconds; t += DT) {
    p.input = { ...emptyInput(), interact: true, ...extra };
    sim.step(DT);
  }
  p.input = emptyInput();
  sim.step(DT);
}

/** A clear spot in the area, this far from the hoard. */
function clearSpot(sim: Sim, spot: HeistSpot, d: number, from = 0): Vec2 {
  for (let k = 0; k < 64; k++) {
    const p = wrap(add(spot.arena.center, scale(fromHeading(from + (k / 64) * Math.PI * 2), d)));
    if (!sim.world.blocked(p) && sim.world.obstaclesNear(p, 1).length === 0 && sim.coverAt(p) === null) return p;
  }
  throw new Error('no clear spot');
}

function total(spot: HeistSpot) {
  const g = spot.game!;
  const sum = (xs: number[]) => xs.reduce((x, y) => x + y, 0);
  return g.hoard + sum(g.stashes.map((s) => s.loot)) + sum(g.sacks.map((s) => s.loot)) + sum(Object.values(g.bags));
}

/** A starts a heist, fills their bag and hides it. */
function withStash() {
  const s = setup();
  const { sim, spot, a } = s;
  hold(sim, a, DT);
  hold(sim, a, FILL);
  a.pos = clearSpot(sim, spot, 16);
  hold(sim, a, HANDLING_TIME.hide + 0.2);
  return { ...s, stash: spot.game!.stashes[0] };
}

describe('heist', () => {
  it('starts at the chest; you carry off a bagful at most', () => {
    const { sim, spot, a } = setup();
    hold(sim, a, DT);
    expect(spot.game?.startedBy).toBe(a.id);
    expect(spot.game!.hoard).toBe(HEIST_LOOT);
    hold(sim, a, 10);
    expect(sim.bagOf(a)).toBe(BAG_SIZE);
    expect(spot.game!.hoard).toBe(HEIST_LOOT - BAG_SIZE);
  });

  it('loot is hidden away from the hoard, and pays at the end, one Prestige payment per piece', () => {
    const { sim, spot, a } = setup();
    hold(sim, a, DT);
    hold(sim, a, FILL);
    a.pos = clearSpot(sim, spot, HIDE_MIN_DIST - 2);
    expect(sim.heistAction(a)).toBeUndefined();
    a.pos = clearSpot(sim, spot, 16);
    hold(sim, a, HANDLING_TIME.hide + 0.2);
    expect(spot.game!.stashes).toMatchObject([{ owner: a.id, loot: BAG_SIZE }]);
    expect(sim.bagOf(a)).toBe(0);
    expect(a.prestige).toBe(0);
    for (let t = 0; t < HEIST_DURATION; t += DT) sim.step(DT);
    expect(a.prestige).toBe(BAG_SIZE * PRESTIGE_PER_LOOT);
    expect(a.coins).toBe(a.prestige);
    expect(sim.results.at(-1)).toMatchObject({ sport: 'heist', picks: { [a.id]: BAG_SIZE }, reason: 'time' });
    expect(spot.game).toBeNull();
  });

  it('others only notice a stash from close by, and from closer in a bush', () => {
    const { sim, b, stash } = withStash();
    b.pos = add(stash.pos, v(STASH_SIGHT.open + 0.5, 0));
    expect(sim.canSeeStash(b, stash)).toBe(false);
    b.pos = add(stash.pos, v(STASH_SIGHT.open - 0.5, 0));
    expect(sim.canSeeStash(b, stash)).toBe(true);
    stash.cover = 'bush';
    expect(sim.canSeeStash(b, stash)).toBe(false);
  });

  it('robbing warns the owner, unless the thief sneaks: then they only know once they come and look', () => {
    for (const sneak of [false, true]) {
      const { sim, spot, a, b, stash } = withStash();
      a.pos = clearSpot(sim, spot, 16, Math.PI); // far away
      b.pos = add(stash.pos, v(1, 0));
      hold(sim, b, HANDLING_TIME.rob * 2 + 0.2, { sneak });
      expect(stash.loot).toBe(BAG_SIZE - 2);
      expect(sim.bagOf(b)).toBe(2);
      expect(sim.events.some((e) => e.type === 'rob' && e.involves[1] === a.id)).toBe(!sneak);
      expect(stash.seen).toBe(sneak ? BAG_SIZE : BAG_SIZE - 2);
      a.pos = add(stash.pos, v(0, 3));
      sim.step(DT);
      expect(stash.seen).toBe(BAG_SIZE - 2);
    }
  });

  it('a stash robbed empty in silence stays the owner\'s until they find out, and then they can hide loot anew', () => {
    const { sim, spot, a, b, stash } = withStash();
    a.pos = add(spot.arena.center, v(1.5, 0));
    b.pos = add(stash.pos, v(1, 0));
    hold(sim, b, 20, { sneak: true });
    expect(sim.bagOf(b)).toBe(BAG_SIZE);
    expect(spot.game!.stashes).toHaveLength(1); // one press: the loot was not hidden again right there
    expect(stash.seen).toBe(BAG_SIZE);
    a.pos = add(stash.pos, v(0, 3));
    sim.step(DT);
    expect(spot.game!.stashes).toHaveLength(0);
    expect(sim.events.some((e) => e.type === 'emptied' && e.involves[0] === a.id)).toBe(true);
  });

  it('you can take your loot back in one press, to move it', () => {
    const { sim, spot, a } = withStash();
    hold(sim, a, 10);
    expect(sim.bagOf(a)).toBe(BAG_SIZE);
    expect(spot.game!.stashes).toHaveLength(0);
    hold(sim, a, 2);
    expect(sim.bagOf(a)).toBe(0);
    expect(spot.game!.stashes).toMatchObject([{ owner: a.id, loot: BAG_SIZE }]);
  });

  it('a bag drops when its carrier leaves the area or the game, and anyone can pick it up', () => {
    const { sim, spot, c, a, b } = setup();
    hold(sim, a, DT);
    hold(sim, a, FILL);
    a.pos = wrap(add(c, v(spot.arena.radius + 10, 0)));
    sim.step(DT);
    expect(sim.bagOf(a)).toBe(0);
    const sack = spot.game!.sacks[0];
    expect(sack.loot).toBe(BAG_SIZE);
    expect(dist(sack.pos, c)).toBeLessThan(spot.arena.radius + 1);
    b.pos = { ...sack.pos };
    hold(sim, b, 1);
    expect(sim.bagOf(b)).toBe(BAG_SIZE);
    sim.removePlayer(b.id);
    expect(spot.game!.sacks).toMatchObject([{ loot: BAG_SIZE }]);
    expect(total(spot)).toBe(HEIST_LOOT);
  });

  it('a killed carrier drops the loot; the stash stays', () => {
    const { sim, spot, a, b, stash } = withStash();
    a.pos = add(spot.arena.center, v(1.5, 0));
    hold(sim, a, FILL);
    b.carried = b.item = 'sword';
    b.pos = add(a.pos, v(-1.2, 0));
    b.facing = Math.PI / 2;
    for (let t = 0; t < 2 && !a.ghost; t += DT) {
      b.input = { ...emptyInput(), use: true, aim: Math.PI / 2 };
      sim.step(DT);
    }
    expect(a.ghost).toBe(true);
    expect(sim.bagOf(a)).toBe(0);
    expect(spot.game!.sacks[0].loot).toBe(BAG_SIZE);
    expect(stash.loot).toBe(BAG_SIZE);
  });

  it('E takes loot before a weapon on the ground, but with a bag on your back you can still pick one up', () => {
    const { sim, spot, a } = setup();
    hold(sim, a, DT);
    a.pos = clearSpot(sim, spot, 16);
    spot.game!.sacks.push({ id: 1, pos: { ...a.pos }, loot: 2 });
    sim.dropped.push({ id: 1, weapon: 'sword', pos: { ...a.pos }, until: sim.time + 60 });
    hold(sim, a, 1);
    expect(sim.bagOf(a)).toBe(2);
    expect(a.carried).toBeNull(); // one press does one thing
    hold(sim, a, DT);
    expect(a.carried).toBe('sword');
    expect(sim.bagOf(a)).toBe(2);
  });

  it('stops when everyone left, and still pays what is stashed', () => {
    const { sim, spot, a, b } = withStash();
    const far = wrap(add(spot.arena.center, v(100, 0)));
    a.pos = { ...far };
    b.pos = add(far, v(3, 0));
    for (let t = 0; t < ABANDON_SECONDS + 1; t += DT) sim.step(DT);
    expect(sim.results.at(-1)).toMatchObject({ sport: 'heist', reason: 'abandoned' });
    expect(a.prestige).toBe(BAG_SIZE * PRESTIGE_PER_LOOT);
  });

  it('finds room for the spots on every map, away from the other games', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const sim = new Sim(new World(seed), seed);
      expect(sim.heists.length, `map ${seed}`).toBeGreaterThanOrEqual(2);
      for (const h of sim.heists)
        for (const o of [...sim.hunts, ...sim.fields]) expect(dist(h.arena.center, o.arena.center)).toBeGreaterThanOrEqual(h.arena.radius + o.arena.radius);
    }
    new World(7); // the map size is shared: put it back
  });
});

describe('bots in a heist', () => {
  it('grab, hide and rob each other, and several end up with something', () => {
    let robbed = 0;
    let stashed = 0;
    let hoardLeft = 0;
    let winners = 0;
    let loot = 0;
    const tops: number[] = [];
    const games = 8;
    for (let seed = 1; seed <= games; seed++) {
      const sim = new Sim(world, seed, { huntSpots: 1, shootSpots: 0, ballFields: 0, shops: 0, heistSpots: 1, totems: { devil: 0, angel: 0, survival: 0, judge: 0, revive: 1 } });
      const ai = new AIDirector(sim, seed);
      const spot = sim.heists[0];
      botProfiles(7).forEach((b, i) => {
        const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: clearSpot(sim, spot, 15, i) });
        ai.add(p, b.personality).only = 'heist';
      });
      let hoard = HEIST_LOOT;
      for (let t = 0; t < HEIST_DURATION + 30 && !sim.results.length; t += DT) {
        ai.update(DT);
        sim.step(DT);
        if (spot.game) {
          expect(total(spot)).toBe(HEIST_LOOT);
          hoard = spot.game.hoard;
        }
      }
      const r = sim.results[0];
      expect(r?.sport).toBe('heist');
      robbed += Object.values(r.robbed!).reduce((x, y) => x + y, 0);
      stashed += r.picked;
      hoardLeft += hoard;
      loot += HEIST_LOOT;
      winners += Object.values(r.picks).filter((n) => n > 0).length;
      tops.push(Math.max(...Object.values(r.picks)));
    }
    if (import.meta.env.VITE_TUNE) console.log({ robbed: robbed / games, stashed: stashed / games, hoardLeft: hoardLeft / games, winners: winners / games, tops });
    expect(hoardLeft).toBeLessThan(loot * 0.1);
    expect(robbed).toBeGreaterThan(games * 2);
    expect(stashed).toBeGreaterThan(loot * 0.6);
    expect(winners / games).toBeGreaterThanOrEqual(2);
  });
});
