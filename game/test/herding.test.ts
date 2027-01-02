import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  AIDirector,
  BOT_TYPES,
  botType,
  TEAM_MIN,
} from '../src/sim/ai';
import {
  alive,
  COINS_PER_DEER,
  Deer,
  DEER_ALARM,
  DEER_AWARE,
  DEER_BLIND,
  DEER_REACT,
  DEER_RUN,
  DEER_SIGHT,
  DEER_TOUCH,
  deerHears,
  deerWatches,
  HERD_DELAY,
  HERD_SIZE,
  POINT_BLANK_CALM,
  widestGap,
} from '../src/sim/herding';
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
} from '../src/sim/math';
import { Guest, makeSnapshot } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { populate, worldOptionsFor } from '../src/sim/roster';
import {
  ARROW_DEFAULT_RANGE,
  ARROW_LAUNCH_HEIGHT,
  emptyInput,
  Player,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const node = (globalThis as { process?: { env: Record<string, string | undefined>; stdout: { write(s: string): void } } }).process;
const env = node?.env ?? {};
const skills = { sight: 4, sixthSense: 4, running: 4 };
const quiet = { blooms: 0, mushrooms: 0, shootSpots: 0, ballFields: 0, crowns: 0, storms: [], totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0 } };
const DT = 1 / 60;

/** A game with one herd, reduced to one deer standing at an open, flat spot. */
function oneDeer(seed = 3) {
  const sim = new Sim(new World(seed, undefined, zoneOf('start')), seed + 1, { ...quiet, herds: 1 });
  sim.step(DT);
  const w = sim.world;
  let at = w.spawnPoint;
  for (const p of w.bushes.map((b) => b.pos)) if (!w.obstaclesNear(p, 24).length && w.streamDistAt(p) > 26 && !sim.shackNear(p, 24)) at = p;
  sim.deer.splice(1);
  const d = sim.deer[0];
  d.pos = { ...at };
  d.state = 'graze';
  d.vel = v(0, 0);
  d.until = Infinity;
  return { sim, d, at };
}
const player = (sim: Sim, at: { x: number; z: number }) => sim.addPlayer({ name: 'P', color: 0, skills, isHuman: true, pos: onMap(at) });
const run = (sim: Sim, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += DT) {
    each?.();
    sim.step(DT);
  }
};
/** Everyone walks to the deer, and uses their weapon from this close. */
const closeIn = (ps: Player[], d: Deer, from: number) => {
  for (const p of ps) {
    const far = dist(p.pos, d.pos);
    const aim = heading(sub(add(d.pos, scale(d.vel, far / 26)), p.pos));
    p.input = { ...emptyInput(), move: scale(sub(d.pos, p.pos), 1), face: aim, aim, aimDist: far, use: far <= from };
  }
};

describe('herding', () => {
  it('a herd comes where nobody is, and a new one after the last deer is caught', () => {
    const sim = new Sim(new World(3, undefined, zoneOf('start')), 6);
    const me = player(sim, sim.world.spawnPoint);
    sim.step(DT);
    expect(sim.deer.length).toBe(zoneOf('start').games.herds! * HERD_SIZE);
    for (const d of sim.deer) expect(dist(d.pos, me.pos)).toBeGreaterThan(40);
    for (const d of sim.deer.filter((x) => x.herd === 1)) Object.assign(d, { state: 'dead', until: sim.time });
    run(sim, HERD_DELAY - 1);
    expect(sim.deer.filter((d) => d.herd === 1).length).toBe(0);
    run(sim, 2);
    expect(sim.deer.filter((d) => d.herd === 1).length).toBe(HERD_SIZE);
  });

  it('a deer runs far away from someone who comes close, straight away from them', () => {
    const { sim, d, at } = oneDeer();
    const me = player(sim, add(at, v(DEER_ALARM + 1, 0)));
    run(sim, 1);
    expect(d.state).toBe('graze');
    me.pos = onMap(add(at, v(DEER_ALARM - 1, 0)));
    sim.step(DT);
    expect(d.state).toBe('flee');
    expect(Math.abs(d.facing)).toBeCloseTo(Math.PI / 2, 1);
    run(sim, 5);
    expect(d.state).not.toBe('flee');
    expect(dist(d.pos, me.pos)).toBeGreaterThan(DEER_RUN);
  });

  it('alone or with two nobody gets close enough to kill one, three may, five nearly always do', () => {
    // They start around it and just walk in; whoever is nearest and close sprints for it.
    const caught = (n: number, weapon: 'bow' | 'sword' | 'shield' | null) => {
      const { sim, d, at } = oneDeer();
      const ps = Array.from({ length: n }, () => player(sim, at));
      // Up close one has the weapon and the others only hold the circle, or they would hit each other; with bows they all shoot, but not at a friend.
      const arm = () => ps.forEach((p, i) => {
        p.ghost = false;
        p.carried = weapon && (i && weapon !== 'bow' ? 'shield' : weapon);
        p.item = p.carried ?? 'slingshot';
      });
      const tries = 25;
      let hits = 0;
      for (let k = 0; k < tries; k++) {
        Object.assign(d, { pos: { ...at }, state: 'graze', vel: v(0, 0), until: Infinity, ran: 0 });
        if (!sim.deer.includes(d)) sim.deer.push(d);
        arm();
        ps.forEach((p, i) => {
          p.pos = onMap(add(at, scale(fromHeading((i * 2 * Math.PI) / n + ((k * (i + 1) * 0.618) % 1) * 0.5), 14)));
          p.stamina = 5;
          p.coins = 0;
          p.action = null;
          p.readyAt = 0;
          p.stunnedUntil = 0;
        });
        for (let t = 0; t < 12 && alive(d) && dist(d.pos, at) < 25; t += DT) {
          const near = Math.min(...ps.map((p) => dist(p.pos, d.pos)));
          closeIn(ps, d, weapon === 'bow' ? 4.5 : 2.2);
          for (const p of ps) {
            if (weapon !== 'bow') p.input.use &&= p === ps[0] || !weapon;
            const friend = ps.some((q) => {
              const off = sub(q.pos, p.pos);
              const along = off.x * Math.sin(p.input.aim!) + off.z * Math.cos(p.input.aim!);
              return q !== p && along > 0 && along < 10 && Math.hypot(off.x, off.z) ** 2 - along ** 2 < 0.8 ** 2;
            });
            if (weapon === 'bow' && friend) {
              p.input.use = false;
              if (p.action) p.input.aim! += 0.8;
            }
          }
          for (const p of ps) p.input.sprint = weapon && weapon !== 'bow' ? p === ps[0] && dist(p.pos, d.pos) < 6 : dist(p.pos, d.pos) === near && near < 6;
          sim.step(DT);
        }
        if (!alive(d)) hits++;
        for (const p of ps) if (!p.ghost) expect(p.coins).toBe(alive(d) ? 0 : COINS_PER_DEER);
      }
      return hits / tries;
    };
    const bow = [1, 2, 3, 4, 5].map((n) => caught(n, 'bow'));
    const sword = [2, 3, 5].map((n) => caught(n, 'sword'));
    if (env.TUNE) node?.stdout.write('KILLS ' + JSON.stringify({ bow, sword }) + '\n');
    expect(bow[0]).toBe(0);
    expect(bow[1]).toBe(0);
    expect(bow[2]).toBeGreaterThan(0.2);
    expect(bow[4]).toBeGreaterThan(0.8);
    expect(sword[0]).toBe(0);
    expect(sword[2]).toBeGreaterThan(0.2);
    // Neither a shield nor the slingshot kills one.
    expect(caught(5, 'shield')).toBe(0);
    expect(caught(5, null)).toBe(0);
  });

  it('a deer hears who walks up close, and looks everywhere but right behind it', () => {
    const { d, at } = oneDeer();
    d.facing = 0;
    const p = (angle: number, far: number, sneaking = true) => ({ pos: onMap(add(at, scale(fromHeading(angle), far))), sneaking });
    expect(deerHears(d, p(Math.PI, DEER_ALARM - 1, false))).toBe(true);
    expect(deerHears(d, p(0, DEER_ALARM + 1, false))).toBe(false);
    expect(deerHears(d, p(0, DEER_TOUCH + 0.1))).toBe(false);
    expect(deerHears(d, p(Math.PI, DEER_TOUCH - 0.1))).toBe(true);
    expect(deerWatches(d, p(Math.PI, 8))).toBe(false);
    expect(deerWatches(d, p(Math.PI - DEER_BLIND + 0.05, 8))).toBe(false);
    expect(deerWatches(d, p(Math.PI - DEER_BLIND - 0.05, 8))).toBe(true);
    expect(deerWatches(d, p(0, DEER_SIGHT - 0.1))).toBe(true);
    expect(deerWatches(d, p(0, DEER_SIGHT + 0.1))).toBe(false);
  });

  it('a deer that looks your way sees you move, but not keep still', () => {
    const { sim, d, at } = oneDeer();
    d.facing = 0;
    const me = player(sim, add(at, v(0, 12)));
    const still = { ...emptyInput(), sneak: true };
    const creep = { ...still, move: v(1, 0) };
    me.input = still;
    run(sim, 5);
    expect(d.state).toBe('graze');
    // A moment is all right, and time to freeze...
    me.input = creep;
    run(sim, DEER_REACT / 2);
    me.input = still;
    run(sim, 3);
    expect(d.state).toBe('graze');
    // ...but it adds up for as long as it looks your way.
    me.input = creep;
    run(sim, DEER_REACT);
    expect(d.state).toBe('flee');
    // With its back turned you can move, as long as you sneak.
    Object.assign(d, { pos: { ...at }, state: 'graze', vel: v(0, 0), facing: Math.PI, until: Infinity });
    Object.assign(me, { pos: onMap(add(at, v(0, 14))), vel: v(0, 0) });
    me.input = { ...still, move: v(0, -1) };
    run(sim, 1.5);
    expect(dist(me.pos, d.pos)).toBeLessThan(10);
    expect(d.state).toBe('graze');
    me.input = emptyInput();
    run(sim, 0.1);
    expect(d.state).toBe('flee');
  });

  it('a shot aimed at a deer comes down at the deer, not beyond it', () => {
    const { sim, d, at } = oneDeer();
    const me = player(sim, add(at, v(0, -9)));
    me.item = me.carried = 'bow';
    expect(sim.aimDistance(me, 0.05)).toBeCloseTo(9, 1);
    expect(sim.aimDistance(me, 1)).toBe(ARROW_DEFAULT_RANGE);
    // In mid-hop, so that it cannot dodge: a shot at the default range went right over it.
    const hits = (aimDist: number) => {
      Object.assign(d, { pos: { ...at }, state: 'dodge', vel: v(0, 0), until: sim.time + 5 });
      Object.assign(me, { pos: onMap(add(at, v(0, -9))), facing: 0, sneaking: true });
      (sim as unknown as { shoot(p: Player, d: number): void }).shoot(me, aimDist);
      run(sim, 0.6);
      return !alive(d);
    };
    expect(hits(ARROW_DEFAULT_RANGE)).toBe(false);
    expect(hits(sim.aimDistance(me, 0))).toBe(true);
  });

  it('a shot from close enough hits, also a bit off the mark and at a deer that hops', () => {
    const { sim, d, at } = oneDeer();
    const me = player(sim, add(at, v(0, -4)));
    for (const weapon of ['bow', 'longbow', 'crossbow'] as const) {
      for (const [i, far] of [2.2, 3, 4, 5.5, POINT_BLANK_CALM - 0.1].entries()) {
        for (const off of [-0.6, 0, 0.6]) {
          Object.assign(d, { pos: { ...at }, state: 'hop', facing: i, vel: scale(fromHeading(i * 1.7), 1.5), until: Infinity, ran: 0 });
          if (!sim.deer.includes(d)) sim.deer.push(d);
          Object.assign(me, { pos: onMap(add(at, v(0, -far))), action: null, readyAt: 0, sneaking: true, carried: weapon, item: weapon });
          // It lets go right away: the deer has not moved yet.
          me.facing = Math.atan2(off, far);
          (sim as unknown as { shoot(p: Player, d: number, y: undefined, stone: boolean): void }).shoot(me, 20, undefined, false);
          me.input = { ...emptyInput(), sneak: true };
          run(sim, 0.4);
          expect(alive(d), `${weapon} from ${far} m, ${off} m off`).toBe(false);
        }
      }
    }
  });

  it('a stone only makes the herd run, away from who slung it', () => {
    const { sim, d, at } = oneDeer();
    const me = player(sim, add(at, v(0, -14)));
    d.facing = Math.PI / 2;
    me.input = { ...emptyInput(), sneak: true, use: true, aim: 0, face: 0, aimDist: 14 };
    run(sim, 1.5);
    expect(d.state).toBe('flee');
    expect(Math.abs(d.facing)).toBeLessThan(0.3);
    expect(me.coins).toBe(0);
  });

  it('sneaking up gets a spear close enough, but no sword or axe; right next to a deer any blade kills, and E never does', () => {
    for (const [weapon, near, kills] of [['spear', false, true], ['sword', false, false], ['axe', false, false], ['E', false, false], ['spear', true, true], ['sword', true, true], ['axe', true, true], ['E', true, false]] as const) {
      const { sim, d, at } = oneDeer();
      d.facing = 0;
      const me = player(sim, add(at, v(0, -8)));
      me.item = me.carried = weapon === 'E' ? 'sword' : weapon;
      // As close as it gets without being noticed; or the deer is in a corner, right there.
      const reach = DEER_TOUCH + 0.4;
      if (near) me.pos = onMap(add(at, v(0, -2.6)));
      run(sim, near ? 1.2 : 4, () => {
        if (near && alive(d)) Object.assign(d, { pos: { ...at }, state: 'graze', vel: v(0, 0) });
        const far = dist(me.pos, d.pos);
        me.input = { ...emptyInput(), sneak: true, move: v(0, far > reach && !me.action ? 1 : 0), face: 0, aim: 0, use: weapon !== 'E' && far <= reach, interact: weapon === 'E' };
      });
      expect(!alive(d), `${weapon}${near ? ' next to it' : ''}`).toBe(kills);
      expect(me.coins > 0).toBe(kills);
    }
  });

  /** How long a player takes to see that a deer turned around (seconds). */
  const REACTION = 0.3;
  /** How often someone alone gets a deer of a whole herd before it runs, in up to a minute. */
  const stalk = (how: 'behind' | 'anywhere' | 'walking', tries: number, weapon: 'bow' | 'sword' | 'spear' = 'bow') => {
    let hits = 0;
    let seconds = 0;
    for (let k = 0; k < tries; k++) {
      const { sim, at } = oneDeer(5 + (k % 3));
      sim.deer.splice(0);
      sim.addHerd(1, at);
      const angle = k * 2.4;
      const me = player(sim, add(at, scale(fromHeading(angle), 24)));
      me.item = me.carried = weapon;
      const reach = weapon === 'bow' ? POINT_BLANK_CALM - 0.8 : DEER_TOUCH + 0.4;
      const seen: boolean[] = [];
      let t = 0;
      for (; t < 60 && !sim.deer.some((d) => d.state === 'flee' || d.state === 'dead'); t += DT) {
        const prey = sim.deer.reduce((a, b) => (dist(a.pos, me.pos) < dist(b.pos, me.pos) ? a : b));
        const far = dist(prey.pos, me.pos);
        const to = heading(sub(prey.pos, me.pos));
        let way = to;
        let move = 1;
        if (how !== 'anywhere') {
          // Around them, out of sight, to the back of the nearest. Within sight: closer, and still while one looks this way (seen a bit late).
          seen.push(sim.deer.some((d) => deerWatches(d, me)));
          const back = add(prey.pos, scale(fromHeading(prey.facing), -DEER_SIGHT - 1.5));
          if (seen[Math.max(0, seen.length - 1 - Math.round(REACTION / DT))]) move = 0;
          else if (far > DEER_SIGHT && dist(back, me.pos) > 5) {
            const side = Math.sign(Math.sin(heading(sub(back, prey.pos)) - heading(sub(me.pos, prey.pos)))) || 1;
            const around = heading(sub(me.pos, prey.pos)) + side * 0.25;
            way = heading(sub(add(prey.pos, scale(fromHeading(around), Math.max(DEER_SIGHT + 5, far - 1))), me.pos));
          }
        }
        me.input = { ...emptyInput(), sneak: how !== 'walking', move: scale(fromHeading(way), move), face: to, aim: to, aimDist: far, use: far < reach };
        sim.step(DT);
      }
      if (sim.deer.some((d) => d.state === 'dead')) hits++;
      seconds += t / tries;
    }
    return { hits: hits / tries, seconds: Math.round(seconds) };
  };

  it('alone, only sneaking up from right behind gets you a deer', () => {
    const n = env.TUNE ? 40 : 12;
    const all = { behind: stalk('behind', n), anywhere: stalk('anywhere', n), walking: stalk('walking', n) };
    if (env.TUNE) node?.stdout.write('STALK ' + JSON.stringify({ ...all, spear: stalk('behind', n, 'spear'), sword: stalk('behind', n, 'sword') }) + '\n');
    expect(all.behind.hits).toBeGreaterThan(0.2);
    expect(all.anywhere.hits).toBeLessThan(0.2);
    expect(all.walking.hits).toBe(0);
  }, 60000);

  it('a cornered deer never stands still for long', () => {
    let longest = 0;
    let moved = 0;
    let cornered = 0;
    for (let seed = 5; seed < 13; seed++) {
      const { sim, d, at } = oneDeer(seed);
      for (let i = 0; i < 3; i++) player(sim, add(at, scale(fromHeading((i * 2 * Math.PI) / 3), DEER_ALARM - 1)));
      let still = 0;
      run(sim, 10, () => {
        if (d.state !== 'cornered') return;
        cornered += DT;
        still = d.vel.x || d.vel.z ? 0 : still + DT;
        longest = Math.max(longest, still);
        moved += Math.hypot(d.vel.x, d.vel.z) * DT;
      });
    }
    if (env.TUNE) node?.stdout.write(`DART ${cornered} ${longest} ${moved / cornered}\n`);
    expect(cornered).toBeGreaterThan(16);
    expect(longest).toBeLessThan(0.45);
    expect(moved / cornered).toBeGreaterThan(2.5); // (about 3)
  });

  it('three on one side do not surround it', () => {
    const at = v(0, 0);
    const ring = (as: number[]) => as.map((a) => scale(fromHeading(a), 8));
    expect(widestGap(at, ring([0, 0.4, 0.8]))!.width).toBeGreaterThan(Math.PI);
    expect(widestGap(at, ring([0, 2, 4.2]))!.width).toBeLessThan(2.4);
    expect(DEER_AWARE).toBeGreaterThan(DEER_ALARM);
  });

  /** The share of volleys that hit: archers 20 m away, side by side or spread around, all aiming at the deer (a bit off). */
  const volleys = (archers: number, arc: number, bracket = 0, tries = 200) => {
    const rng = new Rng(11);
    let hits = 0;
    for (let k = 0; k < tries; k++) {
      const { sim, d, at } = shared;
      Object.assign(d, { pos: { ...at }, state: 'graze', vel: v(0, 0), until: Infinity });
      sim.arrows.splice(0);
      if (!sim.deer.includes(d)) sim.deer.push(d);
      for (let i = 0; i < archers; i++) {
        const from = add(at, scale(fromHeading(archers > 1 ? (i / (archers - 1) - 0.5) * arc : 0), 20));
        const dir = fromHeading(heading(sub(at, from)) + rng.range(-0.03, 0.03) + (i - (archers - 1) / 2) * bracket);
        const T = 20 / 26;
        const y = sim.world.groundAt(from) + ARROW_LAUNCH_HEIGHT;
        const vy = (sim.world.groundAt(at) + 0.8 - y + 0.5 * 9.8 * T * T) / T;
        // Shot within a fifth of a second of each other.
        const late = rng.range(0, 0.2);
        sim.arrows.push({ id: 1000 + k * 10 + i, owner: shooters[i].id, pos: onMap(sub(from, scale(dir, late * 26))), y: y - vy * late, dir, vy: vy + 9.8 * late, traveled: 0, weapon: 'bow' });
      }
      for (let t = 0; t < 1.3 && alive(d); t += DT) sim.step(DT);
      if (!alive(d)) hits++;
    }
    return hits / tries;
  };
  const shared = oneDeer(5);
  const shooters = [0, 1, 2, 3, 4].map((i) => player(shared.sim, add(shared.at, v(60 + i, 60))));

  it('dodges a single arrow, but not always a volley', () => {
    const one = volleys(1, 0);
    const three = volleys(3, Math.PI / 2);
    const five = volleys(5, Math.PI / 2);
    // Side by side, one aims at the deer and the others where it hops to.
    const bracket = volleys(3, 0.1, 1.6 / 20);
    if (env.TUNE) node?.stdout.write(JSON.stringify({ one, three, five, bracket, threeSideBySide: volleys(3, 0.2) }) + '\n');
    expect(one).toBeLessThan(0.05);
    expect(three).toBeGreaterThan(0.2);
    expect(three).toBeLessThan(0.8);
    expect(five).toBeGreaterThan(0.2);
    expect(bracket).toBeGreaterThan(0.2);
  });

  it('socialites form a team of at least three, find the herd and catch deer', () => {
    const sim = new Sim(new World(5, 200, zoneOf('start')), 6, { ...quiet, herds: 1 });
    const ai = new AIDirector(sim, 3);
    for (let i = 0; i < 4; i++) {
      const pos = sim.world.findLand({ next: () => (i * 0.37 + 0.1) % 1, range: (a: number, b: number) => a + (b - a) * ((i * 0.37 + 0.1) % 1) } as never, sim.world.spawnPoint, 0, 40);
      const p = sim.addPlayer({ name: `C${i}`, color: 0, skills, pos });
      if (i < 2) p.item = p.carried = 'bow'; // (with one bow, some teams get none in this time)
      ai.add(p, { ...BOT_TYPES.socialite });
    }
    let biggest = 0;
    let caught = 0;
    for (let i = 0; i < 240 / DT && caught < 2; i++) {
      ai.update(DT);
      sim.step(DT);
      biggest = Math.max(biggest, ai.teams[0]?.members.size ?? 0);
      caught = sim.events.filter((e) => e.type === 'deer').length;
    }
    expect(biggest).toBeGreaterThanOrEqual(TEAM_MIN);
    expect(caught).toBeGreaterThanOrEqual(2);
  });

  it('two socialites are no team, and other types never form one', () => {
    for (const roles of [['socialite', 'socialite', 'hermit', 'lone wolf'], ['hermit', 'lone wolf', 'pack hunter', 'hermit']] as const) {
      const sim = new Sim(new World(3, undefined, zoneOf('start')), 6, { ...quiet, herds: 1 });
      const ai = new AIDirector(sim, 3);
      for (const role of roles) {
        const p = sim.addPlayer({ name: role, color: 0, skills });
        p.item = p.carried = 'bow';
        ai.add(p, { ...BOT_TYPES[role] });
      }
      for (let i = 0; i < 5 / DT; i++) {
        ai.update(DT);
        sim.step(DT);
      }
      expect(ai.teams.length).toBe(0);
    }
  });

  it('socialites with only slingshots form no team; one with coins buys a bow first', () => {
    const sim = new Sim(new World(9, undefined, zoneOf('average')), 6, { ...quiet, herds: 1 });
    const ai = new AIDirector(sim, 1);
    const ps = [0, 1, 2, 3].map((i) => sim.addPlayer({ name: `C${i}`, color: 0, skills }));
    for (const p of ps) ai.add(p, { ...BOT_TYPES.socialite });
    const go = (seconds: number, stop: () => boolean) => {
      for (let t = 0; t < seconds && !stop(); t += DT) {
        for (const p of ps.slice(1)) p.coins = 0;
        ai.update(DT);
        sim.step(DT);
      }
    };
    go(5, () => false);
    expect(ai.teams.length).toBe(0);
    ps[0].coins = 25;
    go(300, () => ai.teams.length > 0);
    // (Or a better one, by the time the others are close enough.)
    expect(['bow', 'longbow']).toContain(ps[0].carried);
    expect(ai.teams[0].members.has(ps[0].id)).toBe(true);
  });

  it('a guest draws a running deer smoothly, and close to where the host has it', () => {
    const { sim, d, at } = oneDeer();
    player(sim, add(at, v(DEER_ALARM - 1, 0)));
    const mirror = new Sim(new World(3, undefined, zoneOf('start')));
    const guest = new Guest();
    let last: number | null = null;
    for (let i = 0; i < 90; i++) {
      sim.step(DT);
      if (i % 6 === 0) guest.apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
      const before = { ...mirror.deer[0].pos };
      guest.smooth(mirror, DT);
      const moved = dist(before, mirror.deer[0].pos);
      if (i > 30) expect(moved).toBeGreaterThan(0.05);
      if (i > 30) expect(moved).toBeLessThan(0.6);
      last = dist(mirror.deer[0].pos, d.pos);
    }
    expect(last).toBeLessThan(2.5);
  });

  it('the playtest: four cooperative bots gather to herd the deer near you', () => {
    const sim = new Sim(new World(11), 5, { ...quiet, herds: 1 });
    // (A playtest is different every time; here always the same.)
    const rng = new Rng(100);
    const random = vi.spyOn(Math, 'random').mockImplementation(() => rng.next());
    const test = startPlaytest('herding', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    random.mockRestore();
    expect(Math.min(...sim.deer.map((d) => dist(d.pos, test.me.pos)))).toBeLessThan(40);
    let caught = false;
    for (let i = 0; i < 120 / DT && !caught; i++) {
      test.step(DT);
      sim.step(DT);
      caught = sim.events.some((e) => e.type === 'deer');
    }
    expect(caught).toBe(true);
  });

  // With TUNE=1: what 40 bots make of it in a zone (TUNE_ZONE), over TUNE_MINUTES.
  it.runIf(env.TUNE)('measure: herding by 40 bots', () => {
    const id = env.TUNE_ZONE ?? 'start';
    const seed = Number(env.TUNE_SEED ?? 5);
    const sim = new Sim(new World(seed, undefined, zoneOf(id)), seed + 1, worldOptionsFor(40));
    const ai = new AIDirector(sim, 7);
    populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 39 });
    sim.players[0].ghost = true;
    const minutes = Number(env.TUNE_MINUTES ?? 8);
    const phases: Record<string, number> = {};
    let caught = 0;
    let helpers = 0;
    let herdSeconds = 0;
    let herdCoins = 0;
    let lastSeq = 0;
    let stuns = 0;
    let mates = 0;
    for (let i = 0; i < minutes * 60 / DT; i++) {
      ai.update(DT);
      sim.step(DT);
      for (const t of ai.teams) {
        phases[t.phase] = (phases[t.phase] ?? 0) + DT;
        herdSeconds += t.members.size * DT;
      }
      for (const e of sim.events) {
        if (e.seq <= lastSeq) continue;
        lastSeq = e.seq;
        const [a, b] = e.involves.map((x) => ai.brainFor(x)?.team);
        if (e.type === 'stun' && a && a === b) stuns++;
        if (e.type === 'kill' && a && a === b) mates++;
        if (e.type !== 'deer') continue;
        caught++;
        helpers += e.involves.length;
        herdCoins += e.involves.filter((p) => ai.brainFor(p)?.team).length * sim.pay.deer;
      }
    }
    const by: Record<string, number[]> = {};
    for (const b of ai.brains) (by[botType(b.personality)] ??= []).push(b.player.coins);
    const mean = Object.fromEntries(Object.entries(by).map(([r, c]) => [r, Math.round(c.reduce((a, x) => a + x, 0) / c.length / minutes)]));
    for (const k of Object.keys(phases)) phases[k] = Math.round(phases[k]);
    node?.stdout.write(JSON.stringify({ id, seed, caught, stuns, mates, helpers: +(helpers / Math.max(1, caught)).toFixed(1), phases, coinsPerMinuteInTeam: +(herdCoins / (herdSeconds / 60)).toFixed(1), coinsPerMinuteByRole: mean }) + '\n');
  }, 600000);
});
