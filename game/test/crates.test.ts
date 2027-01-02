import { describe, expect, it } from 'vitest';
import { Guest, makeSnapshot } from '../src/net';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import {
  COINS_PER_CRATE,
  Crate,
  CRATE_DISTANCE,
  CRATE_EVERY,
  CRATE_LIES,
  CRATE_MAKERS,
  CRATES_WAIT,
  GOODS,
  goodsOf,
  HOVELS_PER_CRATE,
} from '../src/sim/crates';
import {
  add,
  dist,
  fromHeading,
  onMap,
  scale,
  v,
  Vec2,
} from '../src/sim/math';
import { Shack, ShackKind } from '../src/sim/shacks';
import {
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { WALK_SPEED } from '../src/sim/skills';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;
const quiet = { blooms: 0, shootSpots: 0, crowns: 0, ballFields: 0, herds: 0, mushrooms: 0, storms: [], totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0 } };
const worlds = new Map<string, World>();

/** Two towns about 100 m apart, the first with two shops; nobody else around. */
function setup(zone = 'start') {
  const world = worlds.get(zone) ?? new World(7, undefined, zoneOf(zone));
  worlds.set(zone, world);
  const sim = new Sim(world, 5, quiet);
  const ann = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true });
  const bea = sim.addPlayer({ name: 'Bea', color: 0, skills, isHuman: true });
  const [here, there] = twoSpots(sim);
  const put = (kind: ShackKind, pos: Vec2, town?: string): Shack => {
    const s = { id: sim.nextShackId++, kind, pos: onMap(pos), turn: 0, owner: ann.id, ownerName: 'Ann', hp: 3, price: 1, ...(town ? { town } : {}) } as Shack;
    sim.shacks.push(s);
    return s;
  };
  const home = put('town', here, 'Mumbleby');
  const away = put('town', there, 'Noodleton');
  put('melee', add(here, v(7, 0)));
  put('boots', add(here, v(-7, 0)));
  put('melee', add(there, v(7, 0)));
  put('boots', add(there, v(-7, 0)));
  // A road between them, straight as an arrow: here it is only about who trades with whom.
  home.links = [away.id];
  const hovels = (town: Shack, n: number, owner = ann) => {
    for (let i = 0; i < n; i++) Object.assign(put('hovel', add(town.pos, scale(fromHeading(i * 0.31), 15))), { owner: owner.id, village: town.town, hp: 1 });
  };
  hovels(home, HOVELS_PER_CRATE, sim.players[1]);
  sim.shacks.forEach((s) => (s.dueAt = Infinity));
  ann.pos = add(here, v(0, 12));
  bea.pos = add(there, v(0, 30));
  return { sim, ann, bea, home, away, put, hovels };
}
function twoSpots(sim: Sim): [Vec2, Vec2] {
  // (Frozen Hell is a dense forest.)
  const room = sim.world.zone.id === 'warzone' ? 4 : 9;
  const open = (p: Vec2) => !sim.world.obstaclesNear(p, room).length && sim.world.streamDistAt(p) > 12;
  for (let i = 0; i < 20000; i++) {
    const a = sim.findTotemSpot();
    const b = sim.findTotemSpot();
    const d = dist(a, b);
    if (d > 80 && d < 120 && open(a) && open(b)) return [a, b];
  }
  throw new Error('no open ground');
}
function run(sim: Sim, seconds: number, inputs: [Player, Partial<PlayerInput>][] = []) {
  for (let t = 0; t < seconds - 1e-6; t += DT) {
    for (const p of sim.players) p.input = { ...emptyInput(), ...inputs.find(([q]) => q === p)?.[1] };
    sim.step(DT);
  }
  for (const p of sim.players) p.input = emptyInput();
}
/** Waits for a crate, and has p pick it up. */
function pickUp(sim: Sim, p: Player): Crate {
  if (!sim.crates.length) run(sim, CRATE_EVERY + 3);
  const c = sim.crates[0];
  p.pos = { ...c.pos };
  run(sim, 0.1, [[p, { interact: true }]]);
  run(sim, 0.1);
  expect([p.crate, c.carrier]).toEqual([c.id, p.id]);
  return c;
}

describe('crates of goods', () => {
  it('come out on the square of a town with hovels, for the town it has a road to, a few at most, all of the same goods', () => {
    const { sim, home, away } = setup();
    run(sim, CRATE_EVERY - 2);
    expect(sim.crates.length).toBe(0);
    run(sim, 4);
    expect(sim.crates.map((c) => [c.town, c.to])).toEqual([['Mumbleby', away.id]]); // Noodleton has no hovels
    run(sim, CRATE_EVERY * (CRATES_WAIT + 1));
    expect(sim.crates.length).toBe(CRATES_WAIT);
    expect(new Set(sim.crates.map((c) => c.goods)).size).toBe(1);
    expect(new Set(sim.crates.map((c) => c.slot)).size).toBe(CRATES_WAIT);
    for (const c of sim.crates) expect(dist(c.pos, home.pos)).toBeLessThan(4);
  });

  it('come only when there is demand: a town with shops, at the end of a road', () => {
    for (const without of ['town', 'road', 'shops'] as const) {
      const { sim, home, away } = setup();
      if (without === 'town') sim.shacks.splice(sim.shacks.indexOf(away), 1);
      if (without === 'road') home.links = [];
      if (without === 'shops') sim.shacks.splice(sim.shacks.findIndex((s) => s.kind === 'melee' && dist(s.pos, away.pos) < 10), 1);
      expect(sim.tradePartners(home)).toEqual([]);
      run(sim, CRATE_EVERY * 2 + 1);
      expect(sim.crates).toEqual([]);
    }
  });

  it('a town with more neighbours has work for more hovels, and one with too few serves them in turn', () => {
    const made = (neighbours: number, houses: number) => {
      const { sim, home, away, put, hovels } = setup();
      sim.shacks.splice(0, sim.shacks.length, ...sim.shacks.filter((s) => s.kind !== 'hovel'));
      const others = [away];
      for (let i = 1; i < neighbours; i++) {
        const t = put('town', add(home.pos, scale(fromHeading(i), 60)), `Town${i}`);
        put('melee', add(t.pos, v(7, 0)));
        put('boots', add(t.pos, v(-7, 0)));
        others.push(t);
      }
      home.links = others.map((t) => t.id);
      hovels(home, houses);
      sim.shacks.forEach((s) => (s.dueAt = Infinity));
      expect(sim.tradePartners(home).length).toBe(neighbours);
      expect(sim.hovelsWanted(home)).toBe(neighbours * HOVELS_PER_CRATE);
      // Every crate is brought at once.
      const count = new Map<number, number>();
      for (let t = 0; t < 600; t += 1) {
        run(sim, 1);
        for (const c of sim.crates.splice(0)) count.set(c.to, (count.get(c.to) ?? 0) + 1);
      }
      return [...count.values()].sort((a, b) => a - b);
    };
    const all = (list: number[]) => list.reduce((a, b) => a + b, 0);
    // Four hovels are enough for one neighbour: more make nothing extra.
    expect(all(made(1, 4))).toBeGreaterThanOrEqual(9);
    expect(all(made(1, 16))).toBeLessThanOrEqual(11);
    // With four neighbours the same sixteen make four times as much, and four hovels as much as before, shared fairly.
    expect(all(made(4, 16))).toBeGreaterThanOrEqual(35);
    const few = made(4, 4);
    expect(all(few)).toBeLessThanOrEqual(11);
    expect(few.length).toBe(4);
    expect(few[3] - few[0]).toBeLessThanOrEqual(1);
  });

  it('are bought only by the town they are for, or by any when that is gone', () => {
    const { sim, ann, home, away, put } = setup();
    const third = put('town', add(home.pos, v(0, -60)), 'Thirdham');
    const c = pickUp(sim, ann);
    ann.pos = { ...third.pos };
    run(sim, 0.2);
    expect(ann.crate).toBe(c.id);
    sim.shacks.splice(sim.shacks.indexOf(away), 1);
    run(sim, 0.2);
    expect(ann.crate).toBe(null);
    expect(ann.coins).toBeGreaterThan(0);
  });

  it('pay the owners of the hovels that made them too', () => {
    const { sim, ann, bea, away } = setup();
    pickUp(sim, ann);
    ann.pos = { ...away.pos };
    run(sim, 0.1);
    expect(bea.coins).toBe(Math.round(ann.coins * CRATE_MAKERS));
  });

  it('every town makes something else, as long as there is something else', () => {
    const taken: string[] = [];
    for (let i = 0; i < GOODS.length; i++) taken.push(goodsOf('Mumbleby', taken));
    expect(new Set(taken).size).toBe(GOODS.length);
    expect(goodsOf('Mumbleby', taken)).toBe(goodsOf('Mumbleby'));
  });

  it('pay whoever brings them to another town, by the distance', () => {
    const { sim, ann, home, away } = setup();
    const c = pickUp(sim, ann);
    // Not in the town that made it.
    ann.pos = { ...home.pos };
    run(sim, 0.2);
    expect([ann.crate, ann.coins]).toEqual([c.id, 0]);
    ann.pos = add(away.pos, v(0, 3));
    run(sim, 0.1);
    expect(ann.crate).toBe(null);
    expect(ann.coins).toBe(Math.round((COINS_PER_CRATE * dist(home.pos, away.pos)) / CRATE_DISTANCE));
    expect(sim.crates).not.toContain(c);
  });

  it('take both hands, and are too heavy to run with', () => {
    const { sim, ann } = setup();
    pickUp(sim, ann);
    ann.boots = 'runner';
    ann.bootsUntil = Infinity;
    ann.stamina = 5;
    ann.carried = ann.item = 'sword';
    run(sim, 1, [[ann, { move: v(0, 1), sprint: true, use: true }]]);
    expect(ann.sprinting).toBe(false);
    expect(ann.action).toBe(null);
    expect(Math.hypot(ann.vel.x, ann.vel.z)).toBeLessThan(WALK_SPEED * 1.2);
  });

  it('E puts one down, only on a fresh press, and does nothing else until it is let go', () => {
    const { sim, ann, bea } = setup();
    const c = pickUp(sim, ann);
    ann.pos = add(ann.pos, v(0, 15));
    run(sim, 1, [[ann, { interact: true }]]);
    expect([ann.crate, c.carrier]).toEqual([null, null]);
    expect(dist(c.pos, ann.pos)).toBeLessThan(0.5);
    // Anyone can take it from there...
    bea.pos = { ...c.pos };
    run(sim, 0.1, [[bea, { interact: true }]]);
    expect(bea.crate).toBe(c.id);
    run(sim, 0.1);
    run(sim, 0.1, [[bea, { interact: true }]]);
    expect(bea.crate).toBe(null);
    // ...until it is gone.
    run(sim, CRATE_LIES + 0.5);
    expect(sim.crates).not.toContain(c);
  });

  it('are not lost to a stone, but when you are killed, and then the robber is paid instead: no new coins', () => {
    for (const how of ['stone', 'blade']) {
      const { sim, ann, bea, home, away } = setup('average');
      const c = pickUp(sim, ann);
      // (Nobody lives where it was made by now: that would pay Bea too.)
      sim.shacks.splice(0, sim.shacks.length, ...sim.shacks.filter((s) => s.kind !== 'hovel'));
      if (how === 'stone') {
        sim.stun(ann, bea);
        run(sim, 0.1);
        expect([ann.crate, c.carrier]).toEqual([c.id, ann.id]);
        continue;
      }
      sim.kill(ann, bea, 'sword', 'sword');
      run(sim, 0.1);
      expect([ann.crate, c.carrier]).toEqual([null, null]);
      bea.pos = { ...c.pos };
      run(sim, 0.1, [[bea, { interact: true }]]);
      bea.pos = { ...away.pos };
      run(sim, 0.1);
      expect([ann.coins, bea.coins]).toEqual([0, Math.round((COINS_PER_CRATE * dist(home.pos, away.pos)) / CRATE_DISTANCE)]);
    }
  });

  it('are lost by who leaves the game or gets a crown, and left behind by a town that comes down', () => {
    const { sim, ann, bea, home } = setup();
    const c = pickUp(sim, bea);
    sim.removePlayer(bea.id);
    expect(c.carrier).toBe(null);
    run(sim, CRATE_EVERY + 3);
    const waiting = sim.crates.find((x) => x.slot !== null)!;
    sim.shacks.splice(sim.shacks.indexOf(home), 1);
    run(sim, 0.1);
    expect([waiting.slot, waiting.until === null]).toEqual([null, false]);
    ann.pos = { ...waiting.pos };
    run(sim, 0.1, [[ann, { interact: true }]]);
    expect(ann.crate).not.toBe(null);
  });

  it('reach the other players of a multiplayer game, and go on when another browser takes over as host', () => {
    const { sim, ann, away } = setup();
    const c = pickUp(sim, ann);
    run(sim, CRATE_EVERY);
    const mirror = new Sim(sim.world, 9, quiet);
    new Guest().apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    expect(mirror.crates).toEqual(sim.crates);
    const me = mirror.player(ann.id)!;
    expect(mirror.crateOf(me)!.id).toBe(c.id);
    expect(mirror.handsFree(me)).toBe(false);
    mirror.resumeAsHost(sim.counters());
    const ids = new Set(mirror.crates.map((x) => x.id));
    run(mirror, CRATE_EVERY * 2 + 1);
    expect(mirror.crates.length).toBeGreaterThan(ids.size);
    expect(new Set(mirror.crates.map((x) => x.id)).size).toBe(mirror.crates.length);
    me.pos = { ...away.pos };
    run(mirror, 0.1);
    expect(me.coins).toBeGreaterThan(0);
  });

  it('are lost to the bone curse: a skeleton carries nothing, takes no crate and sells none', () => {
    const { sim, ann, away } = setup('warzone');
    // (The first skeleton is there, but keeps still.)
    const curse = sim.curses[0];
    const zero = sim.raiseZero(curse, { ...away.pos })!;
    const c = pickUp(sim, ann);
    run(sim, 3);
    zero.pos = add(ann.pos, v(0.5, 0));
    run(sim, 0.2);
    expect(ann.bones).not.toBe(null);
    expect([ann.crate, c.carrier]).toEqual([null, null]);
    run(sim, 3);
    ann.pos = { ...c.pos };
    run(sim, 0.2, [[ann, { interact: true }]]);
    expect(sim.takeableCrate(ann)).toBe(undefined);
    expect(ann.crate).toBe(null);
  });

  it('a kill of someone with a crate pays, even if they have no coins', () => {
    const { sim, ann, bea } = setup('average');
    expect(sim.killPays(bea, ann)).toBe(false);
    pickUp(sim, ann);
    expect(sim.killPays(bea, ann)).toBe(true);
  });
});

describe('bots and crates', () => {
  const bot = (sim: Sim, type: keyof typeof BOT_TYPES, pos: Vec2, ai: AIDirector) => {
    const p = sim.addPlayer({ name: type, color: 0, skills });
    p.pos = pos;
    return ai.add(p, { ...BOT_TYPES[type] } as never);
  };
  const play = (sim: Sim, ai: AIDirector, seconds: number, until: () => boolean) => {
    for (let t = 0; t < seconds && !until(); t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
  };

  it('bring crates from one town to another', () => {
    const { sim, ann, bea, home } = setup();
    sim.removePlayer(bea.id);
    ann.pos = add(home.pos, v(0, 40));
    run(sim, CRATE_EVERY + 3);
    const ai = new AIDirector(sim, 3);
    const brains = [0, 1, 2, 3].map((i) => bot(sim, 'hermit', add(home.pos, v(10 + i * 2, 10)), ai));
    let sold = 0;
    play(sim, ai, 240, () => (sold = sim.events.filter((e) => e.type === 'crateSold').length) > 0);
    expect(sold).toBeGreaterThan(0);
    expect(brains.some((b) => b.player.coins > 0)).toBe(true);
  });

  it('do not take a crate when they press E for something else', () => {
    const { sim, home } = setup();
    run(sim, CRATE_EVERY + 3);
    const p = sim.addPlayer({ name: 'Bot', color: 0, skills });
    p.pos = { ...sim.crates[0].pos };
    run(sim, 0.2, [[p, { interact: true }]]);
    expect(p.crate).toBe(null);
    run(sim, 0.1);
    run(sim, 0.2, [[p, { interact: true, haul: true }]]);
    expect(p.crate).not.toBe(null);
    expect(dist(p.pos, home.pos)).toBeLessThan(6);
  });

  it('put a crate down when a skeleton comes', () => {
    const { sim, ann, bea, away } = setup('warzone');
    sim.removePlayer(bea.id);
    run(sim, CRATE_EVERY + 3);
    const ai = new AIDirector(sim, 3);
    const p = bot(sim, 'hermit', add(ann.pos, v(0, 10)), ai).player;
    sim.takeCrate(p, sim.crates[0]);
    play(sim, ai, 1, () => false);
    expect(p.crate).not.toBe(null);
    const zero = sim.raiseZero(sim.curses[0], add(p.pos, v(8, 0)))!;
    zero.bones!.downUntil = 0;
    play(sim, ai, 3, () => p.crate === null);
    expect([p.crate, p.bones]).toEqual([null, null]);
    expect(dist(p.pos, away.pos)).toBeGreaterThan(5); // it did not sell it
  });

  it('rob someone with a crate in any zone, but not with more coins to lose to the law than it brings', () => {
    for (const [zone, coins] of [['average', 0], ['start', 0], ['average', 1000], ['start', 1000]] as const) {
      const { sim, ann, bea } = setup(zone);
      sim.removePlayer(bea.id);
      const c = pickUp(sim, ann);
      const ai = new AIDirector(sim, 3);
      for (let i = 0; i < 4; i++) {
        const b = bot(sim, 'lone wolf', add(ann.pos, v(8 + i * 2, 4)), ai);
        b.player.carried = b.player.item = 'sword';
        b.player.coins = coins;
      }
      play(sim, ai, 25, () => ann.ghost);
      expect(ann.ghost).toBe(!coins);
      if (!coins) {
        // And whoever did it takes the crate along.
        play(sim, ai, 15, () => c.carrier !== null);
        expect(c.carrier).not.toBe(null);
      } else expect(ann.crate).toBe(c.id);
    }
  });
});
