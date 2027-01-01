import { describe, expect, it } from 'vitest';
import { MANUAL_SECTIONS } from '../src/manual';
import { statusLine } from '../src/statusLine';
import { AIDirector } from '../src/sim/ai';
import {
  add,
  dist,
  fromHeading,
  heading,
  onMap,
  Rng,
  scale,
  sub,
  v,
  Vec2,
  within,
} from '../src/sim/math';
import { botProfiles } from '../src/sim/roster';
import { Shack } from '../src/sim/shacks';
import { emptyInput, Player, Sim } from '../src/sim/sim';
import { STABLE_WAIT } from '../src/sim/stables';
import { WALL_RING, wallMiddle } from '../src/sim/walls';
import { withGates } from '../src/sim/mason';
import {
  prowls,
  WOLF_GRIP,
  WOLF_HELPERS,
  WOLF_SCARED,
  WOLVES_EVERY,
  WOLVES_FIRST,
  WOLVES_RUN,
  WOLVES_STAY,
} from '../src/sim/wolves';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const DT = 1 / 30;
const skills = { sight: 4, sixthSense: 4, running: 4 };
const quiet = { blooms: 0, mushrooms: 0, herds: 0, droves: 0, shootSpots: 0, ballFields: 0, crowns: 0, golf: 0, storms: [], totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0 } };

/** A town with a stable in it, and nothing else going on. */
function town(seed = 5, wolves = 6) {
  const sim = new Sim(new World(seed, undefined, zoneOf('start')), seed, { ...quiet, wolves });
  sim.shacks.length = 0;
  const rng = new Rng(seed);
  const owner = sim.addPlayer({ name: 'Owner', color: 1, skills, pos: v(0, 0), isHuman: true });
  owner.coins = 5000;
  let at = v(0, 0);
  for (let k = 0; k < 2000; k++) {
    at = sim.world.findLand(rng, v(0, 0), 0, 120);
    // (Flat, open land, so that a whole ring of walls fits around it.)
    if (sim.spotProblem(at, 'town')) continue;
    const ring = Array.from({ length: 72 }, (_, i) => onMap(add(at, scale(fromHeading((i * Math.PI) / 36), WALL_RING))));
    if (ring.every((p) => !sim.world.isWater(p)) && !sim.world.bridges.some((b) => within(b.center, at, WALL_RING + 12))) break;
  }
  const square = sim.placeShack('town', at, 0, owner, [], undefined, 'Oatfield');
  let spot = at;
  for (let k = 0; k < 500 && (k === 0 || sim.spotProblem(spot, 'stable') || sim.world.obstaclesNear(spot, 4).length); k++) spot = sim.world.findLand(rng, at, 11, 17);
  const stable = sim.placeShack('stable', spot, 0, owner);
  // (Out of the way.)
  owner.pos = sim.world.findLand(rng, at, 180, 220);
  return { sim, square, stable, owner, rng };
}
const run = (sim: Sim, seconds: number, each?: () => boolean | void) => {
  for (const end = sim.time + seconds; sim.time < end; ) {
    if (each?.()) return;
    sim.step(DT);
  }
};
function wallIn(sim: Sim, square: Shack) {
  for (const o of withGates(sim, square.pos, sim.ringGaps(square))) sim.placeWall(o, square.pos);
}
/** Open ground without trees and water this far around. */
function open(sim: Sim, r: number): Vec2 {
  const rng = new Rng(3);
  for (let i = 0; i < 5000; i++) {
    const p = v(rng.range(-150, 150), rng.range(-150, 150));
    if (!sim.world.obstaclesNear(p, r).length && sim.world.streamDistAt(p) > r + 4 && !sim.shacks.some((s) => within(s.pos, p, r + 10))) return p;
  }
  throw new Error('no open ground');
}
/** Someone with a wolf at their throat. */
function caught() {
  const { sim, stable } = town();
  const at = open(sim, 9);
  const p = sim.addPlayer({ name: 'P', color: 1, skills, pos: at });
  sim.startWolves(stable, onMap(add(at, v(0, 5))), 1);
  const [w] = sim.wolves;
  Object.assign(w, { pos: onMap(add(at, v(0, 5))) });
  run(sim, 4, () => w.state === 'hold');
  expect(w.state).toBe('hold');
  return { sim, p, w, at };
}
const armed = (p: Player, item: 'sword' | 'bow') => Object.assign(p, { item, carried: item, carriedUntil: 1e9 });

describe('wolves', () => {
  it('come only where a stable stands, in a zone that has them', () => {
    const { sim, stable } = town();
    sim.shacks.splice(sim.shacks.indexOf(stable), 1);
    run(sim, WOLVES_FIRST + 30);
    expect(sim.wolves).toEqual([]);
    const again = sim.placeShack('stable', stable.pos, 0);
    run(sim, WOLVES_FIRST - 5);
    expect(sim.wolves).toEqual([]);
    run(sim, 10);
    expect(sim.wolves.length).toBe(6);
    expect(sim.wolfPacks[0].stable).toBe(again.id);
    expect(sim.events.some((e) => e.type === 'wolves')).toBe(true);

    const calm = town(5, 0).sim;
    run(calm, WOLVES_FIRST + 30);
    expect(calm.wolves).toEqual([]);
  });

  it.each([5, 6, 7])('tear down a stable that nobody defends, and leave (world %i)', (seed) => {
    const { sim, stable } = town(seed);
    sim.startWolves(stable);
    run(sim, WOLVES_STAY, () => !sim.shacks.includes(stable));
    expect(sim.shacks).not.toContain(stable);
    run(sim, WOLVES_RUN + 5);
    expect([sim.wolves.length, sim.wolfPacks.length]).toEqual([0, 0]);
  });

  it.each([5, 6, 7])('do not get through a wall around the town, nor through its open gates (world %i)', (seed) => {
    const { sim, square, stable, rng } = town(seed);
    wallIn(sim, square);
    expect(sim.walledIn(stable.pos)).toBe(true);
    expect(sim.walls.some((w) => w.gate && w.open)).toBe(true);
    const inside = sim.addPlayer({ name: 'P', color: 1, skills, pos: sim.world.findLand(rng, square.pos, 5, 8) });
    sim.startWolves(stable);
    let close = Infinity;
    run(sim, WOLVES_STAY + WOLVES_RUN + 5, () => {
      for (const w of sim.wolves) {
        close = Math.min(close, dist(w.pos, square.pos));
        expect(sim.walledIn(w.pos)).toBe(false);
      }
    });
    expect(close).toBeLessThan(WALL_RING + 15); // they were there
    expect([stable.hp, inside.ghost, sim.wolves.length]).toEqual([3, false, 0]);
    expect(sim.events.some((e) => e.type === 'wolvesGone')).toBe(true);
  });

  it.each([5, 6, 7])('find the one gap in a wall (world %i)', (seed) => {
    const { sim, square, stable } = town(seed);
    wallIn(sim, square);
    // (Away from the gates.)
    const plain = sim.walls.filter((w) => !w.gate);
    const [gone] = plain.sort((a, b) => dist(wallMiddle(b), stable.pos) - dist(wallMiddle(a), stable.pos));
    sim.walls.splice(sim.walls.indexOf(gone), 1);
    expect(sim.walledIn(stable.pos)).toBe(false);
    sim.startWolves(stable);
    run(sim, WOLVES_STAY, () => stable.hp < 3);
    expect(stable.hp).toBeLessThan(3);
  });

  it('come back some time after they left', () => {
    const { sim, stable } = town();
    sim.startWolves(stable, undefined, 1);
    sim.killWolf(sim.players[0], sim.wolves[0]);
    run(sim, WOLVES_EVERY - 5);
    expect(sim.wolfPacks).toEqual([]);
    run(sim, 10);
    expect(sim.wolfPacks.length).toBe(1);
  });
});

describe('a wolf that has someone', () => {
  it('kills them when nobody helps', () => {
    const { sim, p } = caught();
    expect(sim.isStunned(p)).toBe(true);
    run(sim, WOLF_GRIP + 0.5);
    expect(p.ghost).toBe(true);
  });

  it('lets go for a stone from a slingshot, which frees them at once', () => {
    const { sim, p, w, at } = caught();
    const q = sim.addPlayer({ name: 'Q', color: 1, skills, pos: onMap(add(at, v(7, 0))) });
    q.item = 'slingshot';
    run(sim, WOLF_GRIP, () => {
      const aim = heading(sub(w.pos, q.pos));
      q.input = { ...emptyInput(), use: w.state === 'hold', aim, aimDist: dist(w.pos, q.pos) };
      return w.state !== 'hold';
    });
    expect([w.state, p.ghost, sim.isStunned(p)]).toEqual(['scared', false, false]);
    expect(w.until - sim.time).toBeCloseTo(WOLF_SCARED, 0);
  });

  it.each(['sword', 'bow'] as const)('dies by a %s without harm to who it holds, and everyone around is paid', (item) => {
    const { sim, p, w, at } = caught();
    // Behind its victim, who is in the way.
    const way = heading(sub(p.pos, w.pos));
    const q = armed(sim.addPlayer({ name: 'Q', color: 1, skills, pos: onMap(add(at, scale(fromHeading(way), item === 'bow' ? 7 : 1))) }), item);
    const far = sim.addPlayer({ name: 'F', color: 1, skills, pos: onMap(add(at, v(WOLF_HELPERS + 10, 0))) });
    run(sim, WOLF_GRIP, () => {
      const aim = heading(sub(w.pos, q.pos));
      q.input = { ...emptyInput(), use: true, aim, aimDist: dist(w.pos, q.pos) };
      return !prowls(w);
    });
    expect([w.state, p.ghost, q.ghost]).toEqual(['dead', false, false]);
    const pay = sim.payAt(at).wolf;
    expect([p.coins, q.coins, far.coins]).toEqual([pay, pay, 0]);
  });

  it('cannot get hold of someone behind a raised shield', () => {
    const { sim, stable } = town();
    const at = open(sim, 9);
    const p = sim.addPlayer({ name: 'P', color: 1, skills, pos: at });
    Object.assign(p, { item: 'shield', carried: 'shield', carriedUntil: 1e9 });
    sim.startWolves(stable, onMap(add(at, v(0, 5))), 1);
    const [w] = sim.wolves;
    let kept = false;
    run(sim, 3, () => {
      p.input = { ...emptyInput(), use: true, hold: true, aim: heading(sub(w.pos, p.pos)) };
      expect(w.state).not.toBe('hold');
      return (kept ||= w.state === 'scared');
    });
    expect(kept).toBe(true);
  });
});

describe('the line at the top', () => {
  it('tells who a wolf has hold of that they need a friend, and friends where to go', () => {
    const { sim, p, at } = caught();
    const q = sim.addPlayer({ name: 'Q', color: 1, skills, pos: onMap(add(at, v(7, 0))) });
    expect(statusLine(sim, p).html).toContain('a wolf has you');
    expect(statusLine(sim, q).html).toContain('P is caught');
    const { more } = statusLine(sim, q);
    expect(MANUAL_SECTIONS.find((s) => s.id === more.page)!.html()).toContain(`data-at="${more.at}"`);
  });
});

describe('AI players and wolves', () => {
  /** A stable with this many bots around it, all with a weapon, or none. */
  function defended(n: number, weapons: boolean, seed: number) {
    const { sim, stable, square, rng } = town(seed);
    const ai = new AIDirector(sim, seed);
    const bots = botProfiles(n).map((b, i) => {
      const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(rng, square.pos, 4, 16) });
      if (weapons) armed(p, i % 2 ? 'bow' : 'sword');
      ai.add(p, { ...b.personality, teamwork: 1 });
      return p;
    });
    sim.startWolves(stable);
    run(sim, WOLVES_STAY + WOLVES_RUN, () => {
      ai.update(DT);
      return !sim.wolfPacks.length;
    });
    return { stands: sim.shacks.includes(stable), lost: bots.reduce((a, p) => a + p.stats.deaths, 0), coins: bots.reduce((a, p) => a + p.coins, 0) };
  }

  it('beat a pack together, and hardly one of them dies', () => {
    const games = [5, 6, 7, 8].map((seed) => defended(8, true, seed));
    expect(games.filter((g) => g.stands).length).toBeGreaterThanOrEqual(3);
    expect(games.every((g) => g.coins > 0)).toBe(true);
  });

  it('cannot do it alone', () => {
    const games = [5, 6, 7, 8].map((seed) => defended(1, true, seed));
    expect(games.filter((g) => g.stands && !g.lost).length).toBeLessThanOrEqual(1);
  });

  it('build their stable inside the ring of walls where wolves come', () => {
    const { sim, stable, square, rng } = town();
    sim.shacks.splice(sim.shacks.indexOf(stable), 1);
    const ai = new AIDirector(sim, 5);
    const [b] = botProfiles(1);
    const bot = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(rng, square.pos, 5, 9) });
    ai.add(bot, b.personality);
    for (const kind of ['boots', 'fun'] as const) {
      let p = square.pos;
      for (let k = 0; k < 500 && (k === 0 || sim.spotProblem(p, kind)); k++) p = sim.world.findLand(rng, square.pos, 6, 10);
      sim.placeShack(kind, p, 0, bot);
    }
    ai.stables.update();
    sim.time += STABLE_WAIT + 1;
    bot.coins = 2000;
    const spots = Array.from({ length: 10 }, () => ai.stables.place(bot, rng)).flatMap((x) => (x ? [x.spot] : []));
    expect(spots.length).toBeGreaterThan(5);
    expect(spots.every((p) => dist(p, square.pos) < WALL_RING - 3)).toBe(true);
  });
});
