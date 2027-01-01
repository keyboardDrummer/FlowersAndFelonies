import { describe, expect, it } from 'vitest';
import { Guest, makeSnapshot, sanitizeInput } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { AIDirector } from '../src/sim/ai';
import {
  COINS_PER_COW,
  COW_CROWDS,
  COW_HOME,
  COW_LIES,
  COW_MINDS,
  COW_SIGHT,
  crossesFence,
  drivable,
  DROVE_EVERY,
  DROVE_FIRST,
  DROVE_SIZE,
  Fence,
  FENCE_COST,
  groupsOf,
  KARMA_PER_COW,
  middleOf,
  TOWER_SEES,
} from '../src/sim/cattle';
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
} from '../src/sim/math';
import { botProfiles } from '../src/sim/roster';
import { towerRide } from '../src/sim/rules/lookouts';
import { emptyInput, Player, Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { MIXED, zoneOf, ZONES } from '../src/sim/zones';
import { statusLine } from '../src/statusLine';

const quiet = { blooms: 0, mushrooms: 0, herds: 0, shootSpots: 0, ballFields: 0, crowns: 0, golf: 0, storms: [], totems: { devil: 0, angel: 0, survival: 0, judge: 0 } };
const DT = 1 / 30;
const skills = { sight: 4, sixthSense: 4, running: 4 };

function game(seed = 5, zone = 'start'): Sim {
  const sim = new Sim(new World(seed, undefined, zoneOf(zone)), seed + 1, quiet);
  sim.shacks.length = 0;
  return sim;
}
const player = (sim: Sim, pos: Vec2, name = 'P'): Player => sim.addPlayer({ name, color: 1, skills, pos });
/** Open ground without trees, boulders or water this far around. */
function open(sim: Sim, r: number): Vec2 {
  const w = sim.world;
  const rng = new Rng(3);
  for (let i = 0; i < 5000; i++) {
    const p = v(rng.range(-150, 150), rng.range(-150, 150));
    if (!w.obstaclesNear(p, r).length && w.streamDistAt(p) > r + 4) return p;
  }
  throw new Error('no open ground');
}
/** Leaves one cow, at a spot: not a nervous one. */
function oneCow(sim: Sim, at: Vec2) {
  sim.startDrove(0, [at, onMap(add(at, v(0, 90)))]);
  sim.cattle.splice(1);
  Object.assign(sim.cattle[0], { pos: { ...at }, vel: v(0, 0), nerves: null });
  return sim.cattle[0];
}

describe('a drove of cattle', () => {
  it.each([5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20])('comes by itself, crosses the land within a few minutes, and is gone (world %i)', (seed) => {
    const sim = game(seed);
    sim.placeShack('stable', open(sim, 3), 0);
    let t = 0;
    for (; !sim.droves.length && t < DROVE_FIRST + 5; t += DT) sim.step(DT);
    expect(sim.cattle.length).toBe(DROVE_SIZE);
    const came = t;
    for (; sim.droves.length && t < 900; t += DT) {
      sim.step(DT);
      for (const c of sim.cattle) if (sim.world.blocked(c.pos)) throw new Error('a cow in the water');
    }
    expect(t - came).toBeGreaterThan(100);
    expect(t - came).toBeLessThan(420);
    expect(sim.players.length).toBe(0);
  }, 60_000);

  it('does not come without a stable, and the first comes a while after someone built one', () => {
    const sim = game();
    const run = (s: number) => {
      for (let t = 0; t < s; t += DT) sim.step(DT);
      return sim.droves.length;
    };
    expect(run(DROVE_FIRST + 60)).toBe(0);
    const stable = sim.placeShack('stable', open(sim, 3), 0);
    expect(run(DROVE_FIRST - 5)).toBe(0);
    expect(run(10)).toBe(1);
    // One that is on its way goes on, but it is the last once the stable is gone.
    sim.shacks.splice(sim.shacks.indexOf(stable), 1);
    expect(run(5)).toBe(1);
    sim.cattle.length = 0;
    expect(run(DROVE_EVERY + 30)).toBe(0);
  }, 60_000);

  it('needs a stable in its own part of a mixed world', () => {
    const w = new World(5, undefined, MIXED);
    const sim = new Sim(w, 5);
    const strip = [...sim.droveAt.keys()][0];
    const at = (k: number) => w.findLand(new Rng(3), w.middleOf(k), 0, 40);
    const other = [0, 1, 2].find((k) => k !== strip)!;
    expect(sim.spotProblem(at(other), 'stable')).toBe('no cattle come to this land');
    expect(sim.spotProblem(at(strip), 'stable')).not.toBe('no cattle come to this land');
    sim.placeShack('stable', at(other), 0);
    expect(sim.stablesNear(at(strip))).toEqual([]);
    expect(sim.placeShack('stable', at(strip), 0)).toBe(sim.stablesNear(at(strip))[0]);
  });

  it('only comes in the Meadows and the zones with wolves', () => {
    expect(ZONES.filter((z) => game(5, z.id).droveAt.size).map((z) => z.id).sort()).toEqual(['ashlands', 'average', 'jungle', 'oasis', 'start']);
    expect(ZONES.filter((z) => z.games.wolves).map((z) => z.id).sort()).toEqual(['ashlands', 'average', 'jungle', 'oasis']);
  });

  it('is seen from much further on a watchtower', () => {
    const sim = game();
    const p = player(sim, v(0, 0));
    const at = (d: number) => ({ pos: v(d, 0) });
    expect(sim.canSeeCow(p, at(COW_SIGHT - 1))).toBe(true);
    expect(sim.canSeeCow(p, at(COW_SIGHT + 5))).toBe(false);
    const tower = sim.placeShack('watchtower', v(0, 0), 0, p);
    p.ride = { vehicle: towerRide(tower), seat: 'passenger', place: 0, phase: 'riding', start: 0, end: 0 };
    expect(sim.canSeeCow(p, at(TOWER_SEES - 5))).toBe(true);
  });
});

describe('driving cows', () => {
  it('walks away from who comes close, and bolts from who runs', () => {
    const sim = game();
    const at = open(sim, 14);
    const cow = oneCow(sim, at);
    const p = player(sim, onMap(add(at, v(4, 0))));
    for (let i = 0; i < 45; i++) sim.step(DT);
    expect(cow.state).toBe('roam');
    expect(sub(cow.pos, at).x).toBeLessThan(-1);
    p.pos = onMap(add(cow.pos, v(4, 0)));
    for (let i = 0; i < 12 && cow.state === 'roam'; i++) {
      p.input = { ...emptyInput(), move: v(-1, 0), sprint: true };
      sim.step(DT);
    }
    expect(cow.state).toBe('bolt');
  });

  it('pays for every cow at a stable, shared by who drove it, and nothing for one that strays in', () => {
    const sim = game();
    const at = open(sim, 14);
    const [a, b, owner] = [player(sim, onMap(add(at, v(4, 1)))), player(sim, onMap(add(at, v(4, -1)))), player(sim, onMap(add(at, v(60, 60))))];
    const had = [a, b, owner].map((p) => p.coins);
    oneCow(sim, at);
    a.ghost = b.ghost = true;
    sim.placeShack('stable', onMap(add(at, v(-8, 0))), 0, owner);
    sim.step(DT);
    expect(sim.cattle[0].state).toBe('roam');
    a.ghost = b.ghost = false;
    for (let i = 0; i < 10; i++) sim.step(DT);
    expect(sim.cattle[0].state).toBe('home');
    expect([a, b, owner].map((p, i) => p.coins - had[i])).toEqual([COINS_PER_COW / 2, COINS_PER_COW / 2, 0]);
  });

  it('dies of an arrow or a blade, which costs karma: coins that nobody gets, and the others bolt', () => {
    const sim = game();
    const at = open(sim, 14);
    const cow = oneCow(sim, at);
    const p = player(sim, onMap(add(at, v(-3, 0))));
    p.coins = KARMA_PER_COW + 30;
    const other = { ...cow, id: 900, pos: onMap(add(at, v(3, 1))), vel: v(0, 0) };
    sim.cattle.push(other);
    const shoot = (extra: object) => {
      sim.arrows.push({ id: 1, owner: p.id, pos: onMap(add(cow.pos, v(-0.5, 0))), y: sim.world.groundAt(cow.pos) + 1, dir: v(1, 0), vy: 0, traveled: 0, firedAt: sim.time, ...extra });
      sim.step(DT);
    };
    shoot({ stone: true });
    expect([cow.state, p.coins]).toEqual(['bolt', KARMA_PER_COW + 30]);
    Object.assign(cow, { state: 'roam', pos: { ...at } });
    Object.assign(other, { state: 'roam', pos: onMap(add(at, v(3, 1))) });
    shoot({});
    expect([cow.state, other.state, p.coins]).toEqual(['dead', 'bolt', 30]);
    expect(sim.events.at(-1)).toMatchObject({ type: 'karma', text: `P killed a cow and lost karma: −${KARMA_PER_COW} coins`, involves: [p.id] });
    // The next takes what is left, and nothing below zero. A dead one costs nothing more.
    other.pos = onMap(add(p.pos, v(1.5, 0)));
    p.facing = Math.PI / 2;
    sim.strike(p);
    sim.strike(p);
    expect([other.state, p.coins]).toEqual(['dead', 0]);
    expect(sim.events.filter((e) => e.type === 'karma').length).toBe(2);
    for (let t = 0; t < COW_LIES + 1; t += DT) sim.step(DT);
    expect([sim.cattle.length, sim.droves.length]).toEqual([0, 0]);
  });

  it('is minded by bots: they hold their fire and their blade with a cow in the way', () => {
    const sim = game();
    const at = open(sim, 14);
    oneCow(sim, at);
    const p = player(sim, onMap(add(at, v(-10, 0))));
    const east = Math.PI / 2;
    const minds = (item: Player['item'], way: number) => ((p.item = item), sim.cowInTheWay(p, way));
    expect([minds('bow', east), minds('bow', -east), minds('sword', east), minds('slingshot', east)]).toEqual([true, false, false, false]);
    p.pos = onMap(add(at, v(-3, 0)));
    expect([minds('sword', east), minds('sword', -east)]).toEqual([true, false]);
  });

  it('breaks out for good when it is nervous and crowded, but not when people keep their distance', () => {
    const push = (nerves: number | null, far: number) => {
      const sim = game();
      const at = open(sim, 14);
      const cow = oneCow(sim, at);
      cow.nerves = nerves;
      const p = player(sim, at);
      for (let i = 0; i < 60; i++) {
        p.pos = onMap(add(cow.pos, v(far, 0)));
        sim.step(DT);
      }
      return { sim, cow, p, moved: dist(cow.pos, at) };
    };
    const [near, far] = [COW_CROWDS - 1, (COW_CROWDS + COW_MINDS.walk) / 2];
    expect(push(null, near).cow.state).toBe('roam');
    const kept = push(1, far);
    expect(kept.cow.state).toBe('roam');
    expect(kept.moved).toBeGreaterThan(1);
    const { sim, cow, p } = push(1, near);
    expect(cow.state).toBe('wild');
    // It does not come home anymore, even right by a stable.
    p.pos = onMap(add(cow.pos, v(4, 0)));
    const stable = sim.placeShack('stable', onMap(add(cow.pos, v(-6, 0))), 0);
    sim.step(DT);
    expect(dist(cow.pos, stable.pos)).toBeLessThan(COW_HOME);
    expect([cow.state, sim.droves[0].home]).toEqual(['wild', 0]);
  });

  it('is hard: three bots bring few cows home, ten bring half on average, sometimes far fewer, and never all', () => {
    const drive = (n: number, seed: number) => {
      const sim = game(seed);
      const ai = new AIDirector(sim, seed);
      const rng = new Rng(seed);
      const at = sim.world.findLand(rng, v(0, 0), 0, 100);
      const way = fromHeading(rng.range(0, 6));
      const spots = [0, 60, 130].map((d) => sim.world.findLand(rng, onMap(add(at, scale(way, d))), 0, 6));
      const drove = sim.startDrove(0, spots)!;
      const owner = player(sim, sim.world.findLand(rng, onMap(add(at, scale(v(way.z, -way.x), 85))), 0, 10));
      sim.placeShack('stable', owner.pos, 0, owner);
      for (const b of botProfiles(n)) {
        const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(rng, at, 14, 30) });
        ai.add(p, { ...b.personality, aggression: 0, teamwork: 1 });
      }
      for (let t = 0; t < 300 && sim.droves.length; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
      return drove.home / DROVE_SIZE;
    };
    const mean = (xs: number[]) => xs.reduce((x, y) => x + y) / xs.length;
    const few = mean([5, 6, 7, 8].map((s) => drive(3, s)));
    const many = Array.from({ length: 24 }, (_, i) => drive(10, i + 1));
    console.log(`home with 3: ${few.toFixed(2)}, with 10: ${many.map((x) => x.toFixed(2)).join(' ')}`);
    expect(few).toBeLessThan(0.35);
    expect(mean(many)).toBeGreaterThan(0.35);
    expect(mean(many)).toBeLessThan(0.65);
    expect(Math.min(...many)).toBeLessThan(0.35);
    expect(Math.max(...many)).toBeLessThan(1);
  }, 120_000);
});

describe('a guild and its herd', () => {
  /** A town of a guild with ten bots, all busy far from the herd, and a person in it. */
  const guild = () => {
    const sim = game(7);
    const ai = new AIDirector(sim, 7);
    const at = sim.world.findLand(new Rng(2), v(0, 0), 0, 60);
    const me = sim.addPlayer({ name: 'Me', color: 1, skills, pos: at, isHuman: true });
    sim.placeShack('town', at, 0, me);
    sim.placeShack('stable', sim.world.findLand(new Rng(3), at, 25, 35), 0, me);
    sim.foundGuild(me, 'The Drovers');
    for (const b of botProfiles(12)) {
      const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(new Rng(p7++), onMap(add(at, v(-110, 0))), 0, 15) });
      p.guild = me.guild;
      ai.add(p, b.personality);
    }
    const start = sim.world.findLand(new Rng(4), onMap(add(at, v(80, 0))), 0, 8);
    const drove = sim.startDrove(0, [start, sim.world.findLand(new Rng(5), onMap(add(start, v(0, 90))), 0, 8)])!;
    const run = (s: number) => {
      for (let t = 0; t < s; t += DT) ai.update(DT), sim.step(DT);
      return ai.brains.filter((b) => b.driving).length;
    };
    return { sim, me, start, drove, run };
  };
  let p7 = 10;

  it('comes when someone says in the chat that there is a herd, and not before', () => {
    const { sim, me, run } = guild();
    expect(run(3)).toBe(0);
    sim.say(me, 'Nice weather');
    expect(run(3)).toBe(0);
    sim.say(me, 'Cows in the east, come!');
    expect(run(2)).toBeGreaterThan(8);
  });

  it('comes when the horn is blown at the herd, which the chat tells about', () => {
    const { sim, me, start, run } = guild();
    const tower = sim.placeShack('watchtower', onMap(add(me.pos, v(6, 6))), 0, me);
    me.pos = { ...tower.pos };
    me.ride = { vehicle: towerRide(tower), seat: 'passenger', place: 0, phase: 'riding', start: 0, end: 0, spying: true };
    me.facing = heading(sub(start, me.pos));
    sim.blowHorn(me, tower, start);
    expect(sim.chats.at(-1)!.text).toMatch(/cattle \d+ m .* Come and drive them home/);
    expect(run(2)).toBeGreaterThan(8);
  });

  it('is no reason for its captain to cry devils', () => {
    const { sim, me, start, run } = guild();
    const tower = sim.placeShack('watchtower', onMap(add(me.pos, v(6, 6))), 0, me);
    me.pos = { ...tower.pos };
    me.ride = { vehicle: towerRide(tower), seat: 'passenger', place: 0, phase: 'riding', start: 0, end: 0, spying: true };
    me.facing = heading(sub(start, me.pos));
    run(3);
    sim.blowHorn(me, tower, start);
    run(12);
    expect(sim.herdAt(start) || sim.cattle.length > 0).toBe(true);
    expect(sim.chats.filter((c) => /devils (north|east|south|west)/i.test(c.text))).toEqual([]);
  });

  it('has AI players join the guild of the town where they do their shopping, but not people', () => {
    const { sim, me } = guild();
    const shop = sim.placeShack('boots', onMap(add(me.pos, v(8, 0))), 0, me);
    const bot = player(sim, shop.pos);
    const human = sim.addPlayer({ name: 'H', color: 1, skills, pos: shop.pos, isHuman: true });
    for (const p of [bot, human]) sim.sideWith(p, shop);
    sim.tendGuilds();
    expect(bot.guild).toBe(me.guild);
    expect(human.guild).toBeUndefined();
  });
});

describe('AI players who are not after the cattle', () => {
  /** A bot runs to a place on the other side of a herd. How close it came to a cow, whether one bolted, and whether it got there. */
  const pass = (aware: boolean, seed: number) => {
    const sim = game(seed);
    const ai = new AIDirector(sim, seed);
    ai.drovers.on = false;
    ai.drovers.aware = aware;
    const at = open(sim, 12);
    sim.startDrove(0, [at, onMap(add(at, v(0, 90)))]);
    const from = sim.world.findLand(new Rng(seed), onMap(add(at, v(-45, 0))), 0, 6);
    const to = sim.world.findLand(new Rng(seed + 1), onMap(add(at, v(45, 0))), 0, 6);
    const p = player(sim, from);
    const bot = ai.add(p, { ...botProfiles(1)[0].personality, aggression: 0 });
    const walk = bot as unknown as { moveTo(input: Player['input'], to: Vec2, sprint: boolean): void };
    let closest = Infinity;
    let bolted = false;
    for (let t = 0; t < 60 && dist(p.pos, to) > 1; t += DT) {
      ai.drovers.update();
      p.input = emptyInput();
      walk.moveTo(p.input, to, true);
      sim.step(DT);
      closest = Math.min(closest, ...sim.cattle.map((c) => dist(c.pos, p.pos)));
      bolted ||= sim.cattle.some((c) => c.state === 'bolt' || c.state === 'wild');
    }
    return { closest, bolted, there: dist(p.pos, to) <= 1 };
  };

  it('walk around a herd instead of through it, and get where they are going', () => {
    for (const seed of [6, 7, 8]) {
      expect(pass(false, seed)).toMatchObject({ bolted: true });
      const { closest, bolted, there } = pass(true, seed);
      expect({ bolted, there }).toEqual({ bolted: false, there: true });
      expect(closest).toBeGreaterThan(COW_CROWDS);
    }
  }, 60_000);
});

describe('a herd that broke up', () => {
  it('is told apart in groups of cows that are close together, also over the edge of the map', () => {
    const w = new World(5, undefined, zoneOf('start'));
    const at = (x: number, z: number) => ({ pos: onMap(v(x, z)) });
    const groups = groupsOf([at(0, 0), at(6, 0), at(60, 0), at(12, 0), at(66, 3), at(0, w.halfZ - 2), at(0, w.halfZ + 3)]);
    expect(groups.map((g) => g.length)).toEqual([3, 2, 2]);
    expect(groupsOf([])).toEqual([]);
  });
});

describe('fences', () => {
  const put = (sim: Sim, p: Player, at: Vec2, facing: number) => {
    Object.assign(p, { pos: at, facing });
    p.input = { ...emptyInput(), face: facing, fence: true };
    sim.step(DT);
    p.input = emptyInput();
  };

  it('cost a little, join up, are taken down with the same key, and fall apart', () => {
    const sim = game();
    const at = open(sim, 14);
    const p = player(sim, at);
    p.coins = 100;
    put(sim, p, at, 0);
    put(sim, p, onMap(add(at, v(4.5, 0))), 0);
    expect(p.coins).toBe(100 - 2 * FENCE_COST);
    const [f, g] = sim.fences;
    expect(Math.min(dist(f.a, g.b), dist(f.b, g.a))).toBeLessThan(0.01);
    put(sim, p, at, 0);
    expect(sim.fences).toEqual([g]);
    sim.time = g.until;
    sim.step(DT);
    expect(sim.fences.length).toBe(0);
    p.coins = 0;
    put(sim, p, at, 0);
    expect(sim.fences.length).toBe(0);
    expect(sanitizeInput(emptyInput(), { ...emptyInput(), fence: true }).fence).toBe(true);
  });

  it('stop a cow that walks, but not one that bolts, nor people', () => {
    const sim = game();
    const at = open(sim, 16);
    const p = player(sim, at);
    p.coins = 100;
    // A line across the way the cow is pushed.
    const line = [-8, -4, 0, 4, 8].map((x, i): Fence => ({ id: i + 1, a: onMap(add(at, v(-5, x - 2))), b: onMap(add(at, v(-5, x + 2))), until: 1e9 }));
    sim.fences.push(...line);
    const cow = oneCow(sim, at);
    for (let i = 0; i < 120; i++) {
      p.pos = onMap(add(cow.pos, v(4, 0)));
      const from = cow.pos;
      sim.step(DT);
      if (line.some((f) => crossesFence(f, from, cow.pos))) throw new Error('through the fence');
    }
    expect(sub(cow.pos, at).x).toBeLessThan(-3);
    sim.cowBolts(cow, v(-1, 0));
    for (let i = 0; i < 40; i++) sim.step(DT);
    expect(sim.fences.length).toBe(4);
    expect(sub(cow.pos, at).x).toBeLessThan(-6);
  });
});

describe('cattle on the screen', () => {
  it('has a line at the top for who is close and who stands on a tower, and reaches guests', () => {
    const sim = new Sim(new World(11, undefined, zoneOf('start')), 5, quiet);
    const run = startPlaytest('cattle', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    const seen = new Set<string>();
    for (let t = 0; t < 150; t += DT) {
      run.step(DT);
      sim.step(DT);
      // First with the binoculars on the herd, then on the ground next to it.
      if (run.me.ride && sim.cattle.length) Object.assign(run.me, { ride: { ...run.me.ride, spying: true }, facing: heading(sub(sim.cattle[0].pos, run.me.pos)) });
      if (t > 30) run.me.ride = null;
      const cows = sim.cattle.filter(drivable);
      if (cows.length && t > 30) run.me.pos = onMap(add(middleOf(cows)!.pos, v(12, 0)));
      const says = statusLine(sim, run.me).html.replace(/<[^>]*>/g, '');
      if (/^Cattle/.test(says)) seen.add(/blow the horn/.test(says) ? 'tower' : 'near');
    }
    expect([...seen].sort()).toEqual(['near', 'tower']);
    const other = new Sim(new World(11, undefined, zoneOf('start')), 5, quiet);
    const guest = new Guest() as unknown as { apply(sim: Sim, s: unknown): void };
    guest.apply(other, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    expect(other.cattle.map((c) => c.id)).toEqual(sim.cattle.map((c) => c.id));
  }, 60_000);
});
