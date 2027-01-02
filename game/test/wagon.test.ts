import { describe, expect, it } from 'vitest';
import { Guest, InputPump, makeSnapshot } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { statusLine, wagonPrompt } from '../src/statusLine';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import { BIKE_ON_SECONDS, BIKE_SECONDS } from '../src/sim/bike';
import { Crate, CRATE_LIES } from '../src/sim/crates';
import {
  add,
  dist,
  onMap,
  v,
  Vec2,
} from '../src/sim/math';
import { Shack, ShackKind } from '../src/sim/shacks';
import {
  emptyInput,
  Player,
  PlayerInput,
  REVENGE_REWARD,
  ROBBERY_FINE,
  Sim,
  STEAL_SECONDS,
  Totem,
} from '../src/sim/sim';
import { WALK_SPEED } from '../src/sim/skills';
import { WAGON_CRATES, WAGON_PRICE } from '../src/sim/wagon';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;
const quiet = { blooms: 0, shootSpots: 0, crowns: 0, ballFields: 0, herds: 0, mushrooms: 0, storms: [], totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0 } };
const worlds = new Map<string, World>();

/** Three towns with open ground around them. Crates only come when a test makes them. */
function setup(zone = 'start') {
  const world = worlds.get(zone) ?? new World(4, undefined, zoneOf(zone));
  worlds.set(zone, world);
  const sim = new Sim(world, 5, quiet);
  sim.crateEvery = 1e9;
  const ann = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true });
  const bea = sim.addPlayer({ name: 'Bea', color: 0, skills, isHuman: true });
  const spots: Vec2[] = [];
  for (let i = 0; i < 50000 && spots.length < 3; i++) {
    const c = sim.findTotemSpot();
    if (!sim.world.obstaclesNear(c, 9).length && sim.world.streamDistAt(c) > 12 && spots.every((s) => dist(s, c) > 60)) spots.push(c);
  }
  expect(spots).toHaveLength(3);
  const put = (kind: ShackKind, pos: Vec2, town?: string): Shack => {
    const s = { id: sim.nextShackId++, kind, pos: onMap(pos), turn: 0, owner: ann.id, ownerName: 'Ann', hp: 3, price: 1, dueAt: Infinity, ...(town ? { town } : {}) } as Shack;
    sim.shacks.push(s);
    return s;
  };
  const [home, away, far] = spots.map((s, i) => put('town', s, ['Mumbleby', 'Noodleton', 'Plumwick'][i]));
  ann.pos = add(home.pos, v(0, 7));
  bea.pos = add(far.pos, v(0, 7));
  const wagon = sim.addWagon(add(home.pos, v(0, 6)), 0, ann.id);
  return { sim, ann, bea, home, away, far, put, wagon };
}
function run(sim: Sim, seconds: number, inputs: [Player, Partial<PlayerInput>][] = []) {
  for (let t = 0; t < seconds - 1e-6; t += DT) {
    for (const p of sim.players) p.input = { ...emptyInput(), ...inputs.find(([q]) => q === p)?.[1] };
    sim.step(DT);
  }
  for (const p of sim.players) p.input = emptyInput();
}
const press = (sim: Sim, p: Player, input: Partial<PlayerInput> = { interact: true }) => {
  run(sim, DT, [[p, input]]);
  run(sim, DT);
};
const getOn = (sim: Sim, p: Player) => {
  press(sim, p, { mount: true });
  run(sim, BIKE_ON_SECONDS + 0.1);
  expect(p.ride?.phase).toBe('riding');
};
/** Puts this many crates for a town on the wagon. */
function load(sim: Sim, p: Player, from: Shack, to: Shack, n: number): Crate[] {
  const wagon = sim.bikes.find((b) => b.wagon)!;
  return Array.from({ length: n }, () => {
    sim.makeCrate(from, to);
    const c = sim.crates.at(-1)!;
    sim.loadCrate(p, c, wagon);
    return c;
  });
}
/** Brings a wagon and who drives it somewhere at once. */
const bring = (sim: Sim, p: Player, at: Vec2) => {
  p.pos = { ...at };
  run(sim, 0.1);
};

describe('the wagon', () => {
  it('is bought at a vehicle shop, and stands next to the buyer', () => {
    const { sim, ann, put, wagon } = setup();
    sim.bikes.splice(sim.bikes.indexOf(wagon), 1);
    put('vehicles', add(ann.pos, v(1.5, 0)));
    press(sim, ann, { buyVehicle: 'wagon' });
    expect(sim.bikes).toHaveLength(0);
    ann.coins = WAGON_PRICE;
    press(sim, ann, { buyVehicle: 'wagon' });
    expect(sim.bikes).toMatchObject([{ wagon: true, owner: ann.id }]);
    expect(dist(sim.bikes[0].pos, ann.pos)).toBeLessThan(2);
    // The order comes through from a guest, once.
    const sent: PlayerInput[] = [];
    const pump = new InputPump((i) => sent.push(i));
    for (let i = 0; i < 5; i++) pump.push({ ...emptyInput(), ...(i === 1 ? { buyVehicle: 'wagon' as const } : {}) }, DT);
    expect(sent.filter((i) => i.buyVehicle === 'wagon')).toHaveLength(1);
  });

  it('goes where its driver steers, no faster than a walk, and nowhere by itself', () => {
    const { sim, ann, home, away, wagon } = setup();
    load(sim, ann, home, away, 2);
    const from = { ...wagon.pos };
    run(sim, 3);
    expect(wagon.pos).toEqual(from);
    getOn(sim, ann);
    let top = 0;
    for (let i = 0; i < 60; i++) {
      run(sim, DT, [[ann, { move: v(0, 1), sprint: true }]]);
      top = Math.max(top, wagon.speed);
    }
    expect(dist(wagon.pos, from)).toBeGreaterThan(2);
    expect(top).toBeLessThanOrEqual(WALK_SPEED + 1e-6);
    expect(sim.handsFree(ann)).toBe(false);
  });

  it('loads a crate with every press of E from the bench, until it is full', () => {
    const { sim, ann, home, away, far, wagon } = setup();
    for (let i = 0; i < 4; i++) for (const to of [away, far]) sim.makeCrate(home, to);
    const stack = sim.crates.filter((c) => c.slot !== null).length;
    expect(stack).toBe(4);
    getOn(sim, ann);
    bring(sim, ann, add(home.pos, v(0, 6)));
    expect(sim.loadableCrate(ann)).toBe(undefined);
    bring(sim, ann, add(sim.crates[0].pos, v(0.5, -1.5)));
    // (Held down, it loads one.)
    run(sim, 0.5, [[ann, { interact: true }]]);
    expect(sim.cratesOn(wagon)).toHaveLength(1);
    run(sim, DT);
    for (let i = 0; i < 3; i++) press(sim, ann);
    expect(sim.cratesOn(wagon)).toHaveLength(4);
    load(sim, ann, home, away, WAGON_CRATES - 4);
    sim.makeCrate(home, far);
    press(sim, ann);
    expect(sim.cratesOn(wagon)).toHaveLength(WAGON_CRATES);
    expect(wagonPrompt(sim, ann, wagon)).toContain('full');
    expect(statusLine(sim, ann).html).toMatch(/Wagon.*6 of 6.*bring/);
  });

  it('is loaded and unloaded on foot too', () => {
    const { sim, ann, home, away, wagon } = setup();
    sim.makeCrate(home, away);
    const c = sim.crates[0];
    ann.pos = { ...c.pos };
    press(sim, ann);
    expect(ann.crate).toBe(c.id);
    ann.pos = add(wagon.pos, v(0, 1.8));
    press(sim, ann);
    expect([ann.crate, c.carrier, c.wagon]).toEqual([null, null, wagon.id]);
    // It does not disappear, as on the ground.
    run(sim, CRATE_LIES + 1);
    expect(sim.crates).toContain(c);
    // Out again only from right next to it: E does other things in a town.
    ann.pos = add(wagon.pos, v(0, 3));
    expect(sim.takeableCrate(ann)).toBe(undefined);
    ann.pos = add(wagon.pos, v(0, 1.8));
    press(sim, ann);
    expect([ann.crate, c.wagon]).toEqual([c.id, null]);
    // Getting on with a crate in the hands puts it in as well.
    getOn(sim, ann);
    expect([ann.crate, c.wagon]).toEqual([null, wagon.id]);
  });

  it('sells what is for a town on its square, and keeps the rest for the next', () => {
    const { sim, ann, home, away, far, wagon } = setup();
    const here = load(sim, ann, home, away, 2);
    const there = load(sim, ann, home, far, 2);
    getOn(sim, ann);
    const pay = (c: Crate, t: Shack) => sim.cratePay(c, t.pos);
    const [first, second] = [2 * pay(here[0], away), 2 * pay(there[0], far)];
    bring(sim, ann, add(away.pos, v(0, 3.5)));
    expect(ann.coins).toBe(first);
    expect(sim.cratesOn(wagon)).toEqual(there);
    bring(sim, ann, add(far.pos, v(0, 3.5)));
    expect(ann.coins).toBe(first + second);
    expect(sim.crates).toHaveLength(0);
  });

  it('keeps its crates when a stone hits the driver; when they die, a robber takes over the job, and no coins are made', () => {
    const { sim, ann, bea, home, away, wagon } = setup('average');
    const load2 = load(sim, ann, home, away, 2);
    getOn(sim, ann);
    expect(sim.killPays(bea, ann)).toBe(true);
    bea.pos = add(ann.pos, v(1.5, 0));
    sim.stun(ann, bea);
    run(sim, DT);
    expect(sim.cratesOn(wagon)).toHaveLength(2);
    // Not while someone is on the bench.
    press(sim, bea);
    expect(bea.crate).toBe(null);
    sim.kill(ann, bea, 'sword', 'sword');
    run(sim, DT);
    press(sim, bea);
    expect(bea.crate).not.toBe(null);
    press(sim, bea);
    getOn(sim, bea);
    const [had, pay] = [ann.coins + bea.coins, sim.cratePay(load2[0], away.pos)];
    bring(sim, bea, add(away.pos, v(0, 3.5)));
    expect(ann.coins + bea.coins).toBe(had + 2 * pay);
  });

  it('has room for a guard on the bench, who can fight', () => {
    const { sim, ann, bea, wagon } = setup('average');
    getOn(sim, ann);
    bea.pos = add(wagon.pos, v(1.2, 0));
    getOn(sim, bea);
    expect(bea.ride?.seat).toBe('passenger');
    expect([sim.handsFree(ann), sim.handsFree(bea)]).toEqual([false, true]);
    expect(dist(bea.pos, wagon.pos)).toBeLessThan(0.5);
  });

  it('falls apart after a while, and leaves its crates on the ground for anyone', () => {
    const { sim, ann, home, away, wagon } = setup();
    const crates = load(sim, ann, home, away, 3);
    getOn(sim, ann);
    wagon.until = sim.time + 0.1;
    run(sim, 0.3);
    expect(BIKE_SECONDS).toBe(600);
    expect([sim.bikes.length, ann.ride]).toEqual([0, null]);
    for (const c of crates) {
      expect([c.wagon, c.until! > sim.time]).toEqual([null, true]);
      expect(dist(c.pos, wagon.pos)).toBeLessThan(1.5);
    }
    press(sim, ann);
    expect(ann.crate).not.toBe(null);
  });

  it('reaches the other players of a multiplayer game, with its crates', () => {
    const { sim, ann, home, away, wagon } = setup();
    load(sim, ann, home, away, 2);
    getOn(sim, ann);
    const mirror = new Sim(sim.world, 9, quiet);
    new Guest().apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    const me = mirror.player(ann.id)!;
    expect(mirror.wagonOf(me)!.id).toBe(wagon.id);
    expect(mirror.cargoOf(me)).toEqual(sim.cargoOf(ann));
  });

  it('is robbed by bandits in any zone, but not by those who can pay what the law takes for it', () => {
    for (const [zone, coins] of [['average', 0], ['start', 0], ['average', 2000], ['start', 2000]] as const) {
      const { sim, ann, bea, home, away } = setup(zone);
      sim.removePlayer(bea.id);
      load(sim, ann, home, away, 4);
      getOn(sim, ann);
      const ai = new AIDirector(sim, 3);
      for (let i = 0; i < 4; i++) {
        const p = sim.addPlayer({ name: `Bot${i}`, color: 0, skills, pos: add(ann.pos, v(8 + i * 2, 4)) });
        ai.add(p, { ...BOT_TYPES['lone wolf'], reaction: 0.2, reflex: 0.2 } as never);
        p.carried = p.item = 'sword';
        p.carriedUntil = Infinity;
        p.coins = coins;
      }
      for (let t = 0; t < 25 && !ann.ghost; t += DT) {
        ann.input = emptyInput();
        ai.update(DT);
        sim.step(DT);
      }
      expect(ann.ghost).toBe(!coins);
      if (coins) continue;
      let taken = false;
      for (let t = 0; t < 20 && !taken; t += DT) {
        ai.update(DT);
        sim.step(DT);
        taken = sim.crates.some((c) => c.carrier !== null);
      }
      expect(taken).toBe(true);
    }
  });

  it('can be stolen from behind the back of its driver, a crate at a time', () => {
    const { sim, ann, bea, home, away, wagon } = setup();
    load(sim, ann, home, away, 4);
    getOn(sim, ann);
    bea.pos = add(wagon.pos, v(-Math.sin(wagon.heading) * 1.9, -Math.cos(wagon.heading) * 1.9));
    const hold = (seconds: number, input: Partial<PlayerInput>) => run(sim, seconds, [[bea, { sneak: true, ...input }]]);
    hold(2, {});
    hold(STEAL_SECONDS + 0.3, { interact: true });
    expect([sim.cargoOf(ann).length, bea.crate !== null, sim.isOutlaw(bea)]).toEqual([3, true, true]);
  });

  it('costs who robs it twice what the load was worth, when its driver takes revenge or the law does', () => {
    for (const law of [false, true]) {
      const { sim, ann, bea, home, away } = setup();
      const cy = sim.addPlayer({ name: 'Cy', color: 0, skills, isHuman: true });
      load(sim, ann, home, away, 4);
      getOn(sim, ann);
      const worth = sim.cargoWorth(ann);
      expect(ROBBERY_FINE * worth).toBeGreaterThan(REVENGE_REWARD);
      bea.coins = 5000;
      ann.coins = cy.coins = 0;
      sim.kill(ann, bea, 'sword', 'sword');
      const t: Totem = { id: 9999, kind: law ? 'law' : 'judge', pos: { ...ann.pos }, readyAt: 0, charges: 1 };
      sim.totems.push(t);
      sim.useTotem(law ? cy : ann, t);
      const hunter = law ? cy : ann;
      expect(hunter.quest?.kind).toBe(law ? 'law' : 'revenge');
      sim.kill(bea, hunter, 'sword', 'sword');
      expect([hunter.coins, bea.coins]).toEqual([ROBBERY_FINE * worth, 5000 - ROBBERY_FINE * worth]);
      // Killed without a load the next time, it is the usual again.
      bea.ghost = ann.ghost = false;
      sim.kill(ann, bea, 'sword', 'sword');
      expect(ann.robbedOf).toBe(0);
    }
  });

  it('is bought by a bot when crates wait, driven round the towns, and left there when nothing is worth it', () => {
    const { sim, ann, bea, home, away, put, wagon } = setup();
    sim.removePlayer(bea.id);
    sim.bikes.splice(sim.bikes.indexOf(wagon), 1);
    ann.pos = add(away.pos, v(0, 25));
    // Two towns that trade, with crates both ways.
    for (const t of [home, away]) (['melee', 'boots'] as const).forEach((kind, i) => put(kind, add(t.pos, v(i ? 7 : -7, 0))));
    home.links = [away.id];
    put('vehicles', add(home.pos, v(0, 14))).owner = -1;
    for (const [from, to] of [[home, away], [away, home]]) for (let i = 0; i < 2; i++) sim.makeCrate(from, to);
    const pays = sim.crates.map((c) => sim.cratePay(c, sim.crateBuyers(c)[0].pos)).reduce((a, b) => a + b, 0);
    const ai = new AIDirector(sim, 3);
    const p = sim.addPlayer({ name: 'Bot', color: 0, skills, pos: add(home.pos, v(3, 11)) });
    const brain = ai.add(p, { ...BOT_TYPES.hermit } as never);
    brain.trader.on = false;
    p.coins = 1000;
    let earned = 0;
    const award = sim.award.bind(sim);
    sim.award = (q, coins) => {
      if (q === p) earned += coins;
      award(q, coins);
    };
    // (It wants to now: otherwise that is a matter of chance.)
    let wants = false;
    for (let i = 0; i < 60 && !wants; i++) wants = brain.carter.wants(true, true);
    expect(wants).toBe(true);
    let [most, rode] = [0, false];
    for (let t = 0; t < 150 && sim.crates.length + (p.ride ? 1 : 0) > 0; t += DT) {
      ai.update(DT);
      sim.step(DT);
      most = Math.max(most, sim.cargoOf(p).length);
      rode ||= p.ride?.phase === 'riding';
    }
    expect([rode, most, sim.crates.length, p.ride]).toEqual([true, 2, 0, null]);
    // (It may have bought boots, too.)
    expect(earned).toBe(pays);
    expect(sim.bikes).toHaveLength(1);
  });

  it('is left by a bot in danger with what is on it, and no more are bought than there is work for', () => {
    const { sim, ann, home, away, put, wagon } = setup('average');
    for (const t of [home, away]) (['melee', 'boots'] as const).forEach((kind, i) => put(kind, add(t.pos, v(i ? 7 : -7, 0))));
    home.links = [away.id];
    load(sim, ann, home, away, 2);
    for (let i = 0; i < 2; i++) sim.makeCrate(home, away);
    const ai = new AIDirector(sim, 3);
    const p = sim.addPlayer({ name: 'Bot', color: 0, skills, pos: { ...ann.pos } });
    const brain = ai.add(p, { ...BOT_TYPES.hermit } as never);
    p.coins = 1000;
    put('vehicles', add(home.pos, v(0, 14)));
    // Two towns are work for one wagon, and Ann drives that.
    getOn(sim, ann);
    for (let i = 0; i < 100; i++) expect(brain.carter.wants(true, true)).toBe(false);
    ann.ride = null;
    p.ride = { vehicle: wagon.id, seat: 'driver', phase: 'riding', start: 0, end: 0 };
    p.pos = { ...wagon.pos };
    expect(brain.carter.riding).toBe(true);
    const input = emptyInput();
    brain.carter.getOff(input);
    expect(input.mount).toBe(true);
    expect(sim.cratesOn(wagon)).toHaveLength(2);
  });

  it('stands ready in the playtest about trade', () => {
    const sim = new Sim(new World(11), 5, { blooms: 1, shootSpots: 0 });
    const { me } = startPlaytest('trade', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    const wagon = sim.bikes.find((b) => b.wagon)!;
    expect(dist(wagon.pos, me.pos)).toBeLessThan(3);
  });
});
