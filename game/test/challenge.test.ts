import { describe, expect, it } from 'vitest';
import { Guest, makeSnapshot } from '../src/net';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import { COINS_PER_COW, DROVE_SIZE } from '../src/sim/cattle';
import {
  CHALLENGE_BALL_TEAM,
  CHALLENGE_HERD_TEAM,
  CHALLENGE_PAY,
  CHALLENGE_RANGE,
  CHALLENGE_SECONDS,
} from '../src/sim/challenge';
import { alive, COINS_PER_DEER, Deer } from '../src/sim/herding';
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
import {
  Ball,
  COINS_PER_PASS,
  emptyInput,
  Player,
  Sim,
  SimOptions,
  Totem,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { WORLDS, zoneOf } from '../src/sim/zones';
import { statusLine } from '../src/statusLine';

const DT = 1 / 30;
const skills = { sight: 4, sixthSense: 4, running: 4 };
const none = { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0, challenge: 0 };
const quiet: SimOptions = { blooms: 0, mushrooms: 0, herds: 0, shootSpots: 0, ballFields: 0, crowns: 0, golf: 0, storms: [], totems: none };
const game = (opts: SimOptions = {}, seed = 3) => new Sim(new World(seed, undefined, zoneOf('start')), seed + 1, { ...quiet, ...opts });
const player = (sim: Sim, pos: Vec2, isHuman = true) => sim.addPlayer({ name: 'P', color: 0, skills, isHuman, pos });
/** A challenge totem at a spot; `on`: that someone used, for as long as the test takes. */
function totemAt(sim: Sim, pos: Vec2, on = true): Totem {
  const t: Totem = { id: sim.nextTotemId++, kind: 'challenge', pos, readyAt: 0, charges: 1, ...(on ? { challengeUntil: 1e6 } : {}) };
  sim.totems.push(t);
  return t;
}
const press = (sim: Sim, p: Player) => {
  p.input = { ...emptyInput(), interact: true };
  sim.step(DT);
  p.input = emptyInput();
};

describe('a challenge totem', () => {
  it('stands in every zone with keep-up, each with a post around it', () => {
    for (const world of WORLDS) {
      const sim = new Sim(new World(7, undefined, zoneOf(world.id)), 7);
      const totems = sim.totems.filter((t) => t.kind === 'challenge');
      expect(totems.length).toBe((world.strips ?? [world]).reduce((n, z) => n + (z.totems.challenge ?? 0), 0));
      for (const z of world.strips ?? [world]) expect(!!z.totems.challenge).toBe(z.games.ballFields! > 0);
      for (const t of totems) expect(sim.fields.some((f) => dist(f.arena.center, t.pos) <= CHALLENGE_RANGE)).toBe(true);
      expect(totems.some((t) => sim.challenged(t.pos))).toBe(false);
    }
  });

  it('makes games around it harder for a while, whoever presses E, and only there', () => {
    const sim = game();
    const at = sim.world.spawnPoint;
    const t = totemAt(sim, at, false);
    const p = player(sim, onMap(add(at, v(1.5, 0))));
    expect(sim.challenged(at)).toBe(false);
    press(sim, p);
    expect(sim.challenged(onMap(add(at, v(CHALLENGE_RANGE - 1, 0))))).toBe(true);
    expect(sim.challenged(onMap(add(at, v(CHALLENGE_RANGE + 1, 0))))).toBe(false);
    for (const what of ['pass', 'deer', 'cow'] as const) expect(sim.coopPay(what, at)).toBe(CHALLENGE_PAY * sim.payAt(at)[what]);
    // There is no third difficulty: pressing again changes nothing, and it does not last longer either.
    const until = t.challengeUntil;
    sim.step(1);
    press(sim, p);
    expect(t.challengeUntil).toBe(until);
    expect(sim.usableTotem(p)).toBeUndefined();
    sim.time += CHALLENGE_SECONDS;
    sim.step(DT);
    expect(sim.challenged(at)).toBe(false);
    expect(sim.events.at(-1)!.type).toBe('challengeEnd');
    expect(sim.usableTotem(p)).toBe(t);
  });

  it('is for the living, also on a quest', () => {
    const sim = game();
    const t = totemAt(sim, sim.world.spawnPoint, false);
    const p = player(sim, t.pos);
    p.quest = { kind: 'angel', until: 1e6, count: 0 };
    expect(sim.usableTotem(p)).toBe(t);
    p.ghost = true;
    expect(sim.usableTotem(p)).toBeUndefined();
  });

  it('is left to people by bots that play right at it', () => {
    const sim = game({ ballFields: 1 });
    const at = sim.fields[0].arena.center;
    totemAt(sim, { ...at }, false);
    const ai = new AIDirector(sim, 5);
    for (const [i, b] of botProfiles(4).entries()) {
      const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(new Rng(i), at, 2, 8) });
      ai.add(p, { ...b.personality, ...BOT_TYPES.socialite });
    }
    for (let t = 0; t < 60; t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
    expect(sim.challenged(at)).toBe(false);
  });

  it('keeps a post around it, also when that runs out of balls', () => {
    const sim = game({ ballFields: 4, totems: { ...none, challenge: 2 } });
    const around = (t: Totem) => sim.fields.filter((f) => dist(f.arena.center, t.pos) <= CHALLENGE_RANGE).length;
    for (let k = 0; k < 30; k++) {
      for (const f of sim.fields) f.reserve = 0;
      for (let i = 0; i < 3; i++) sim.step(DT);
      for (const t of sim.totems.filter((x) => x.kind === 'challenge')) expect(around(t)).toBeGreaterThan(0);
    }
    // The other posts still go anywhere.
    const totems = sim.totems.filter((x) => x.kind === 'challenge');
    expect(totems.map(around).reduce((a, b) => a + b)).toBeLessThanOrEqual(6);
  });

  it('reaches guests', () => {
    const sim = game();
    const at = sim.world.spawnPoint;
    totemAt(sim, at);
    const other = game();
    new Guest().apply(other, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    expect(other.challenged(at)).toBe(true);
  });
});

describe('keep-up in a challenge', () => {
  /** A ball that comes down on the field, last touched by p, and before that by q. */
  function rally(hard: boolean) {
    const sim = game({ ballFields: 1 });
    const f = sim.fields[0];
    if (hard) totemAt(sim, f.arena.center);
    const [a, b, c] = [0, 1, 2].map((i) => player(sim, onMap(add(f.arena.center, v(1 + i, 0)))));
    sim.serve(f, a);
    const ball = f.balls[0];
    return { sim, f, ball, a, b, c };
  }
  const may = (sim: Sim, ball: Ball, ps: Player[]) => ps.map((p) => sim.canTouch(p, ball));

  it(`takes ${CHALLENGE_BALL_TEAM}: the last two who touched a ball cannot touch it`, () => {
    for (const hard of [false, true]) {
      const { sim, ball, a, b, c } = rally(hard);
      sim.catchBall(ball, a);
      expect(may(sim, ball, [a, b, c])).toEqual([false, true, true]);
      sim.catchBall(ball, b);
      expect(may(sim, ball, [a, b, c])).toEqual([!hard, false, true]);
      sim.catchBall(ball, c);
      expect(may(sim, ball, [a, b, c])).toEqual([true, !hard, false]);
      const pay = hard ? CHALLENGE_PAY : 1;
      expect([a.coins, b.coins, c.coins]).toEqual([1, 3, 2].map((x) => x * COINS_PER_PASS * pay));
    }
  });

  it('a ball stays what it was when it was served', () => {
    const { sim, ball, a, b } = rally(true);
    sim.totems.length = 0;
    sim.catchBall(ball, a);
    sim.catchBall(ball, b);
    expect(sim.canTouch(a, ball)).toBe(false);
    expect(b.coins).toBe(CHALLENGE_PAY * COINS_PER_PASS);
  });

  /** Catches a minute by this many bots, and what each earns. */
  const playOnce = (n: number, hard: boolean, seed: number) => {
    const sim = game({ ballFields: 1 }, seed);
    const f = sim.fields[0];
    if (hard) totemAt(sim, f.arena.center);
    const ai = new AIDirector(sim, seed);
    for (const [i, b] of botProfiles(n).entries()) {
      const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(new Rng(i), f.arena.center, 2, 8) });
      ai.add(p, { ...b.personality, ...BOT_TYPES.socialite });
    }
    let catches = 0;
    let seq = 0;
    for (let t = 0; t < 120; t += DT) {
      f.reserve = Math.max(f.reserve, 5);
      for (const b of ai.brains) b.goal = { kind: 'ball', field: f };
      ai.update(DT);
      sim.step(DT);
      for (const e of sim.events) if (e.seq > seq) (seq = e.seq), e.type === 'pass' && catches++;
    }
    return { catches: catches / 2, each: sim.players.reduce((s, p) => s + p.coins, 0) / n / 2 };
  };
  const play = (n: number, hard: boolean) => {
    const games = [3, 4, 5, 6, 7, 8].map((seed) => playOnce(n, hard, seed));
    const mean = (k: 'catches' | 'each') => Math.round(games.reduce((s, g) => s + g[k], 0) / games.length);
    return { catches: mean('catches'), each: mean('each') };
  };

  it('two bots do not get it going, and more of them do, and earn more with it', () => {
    const [two, three, five] = [2, 3, 5].map((n) => play(n, true));
    const [usual3, usual5] = [3, 5].map((n) => play(n, false));
    console.log('keep-up (catches and coins each, a minute)', JSON.stringify({ two, three, five, usual3, usual5 }));
    expect(two.catches).toBe(0);
    expect(three.each).toBeGreaterThan(usual3.each);
    expect(five.each).toBeGreaterThan(usual5.each);
    // Harder: fewer catches.
    expect(five.catches).toBeLessThan(usual5.catches);
  }, 90_000);
});

describe('herding in a challenge', () => {
  function oneDeer(hard: boolean) {
    const sim = game({ herds: 1 });
    sim.step(DT);
    const w = sim.world;
    let at = w.spawnPoint;
    for (const p of w.bushes.map((b) => b.pos)) if (!w.obstaclesNear(p, 24).length && w.streamDistAt(p) > 26 && !sim.shackNear(p, 24)) at = p;
    sim.deer.splice(1);
    const d = sim.deer[0];
    if (hard) totemAt(sim, onMap(add(at, v(0, 60))));
    return { sim, d, at };
  }
  /** How often this many players with bows kill a deer when they stand around it and walk in, without hitting a friend. */
  const caught = (n: number, hard: boolean) => {
    const { sim, d, at } = oneDeer(hard);
    const ps = Array.from({ length: n }, () => player(sim, at));
    const tries = 25;
    let hits = 0;
    for (let k = 0; k < tries; k++) {
      Object.assign(d, { pos: { ...at }, state: 'graze', vel: v(0, 0), until: Infinity, ran: 0, wary: 0 } satisfies Partial<Deer>);
      if (!sim.deer.includes(d)) sim.deer.push(d);
      ps.forEach((p, i) => {
        const pos = onMap(add(at, scale(fromHeading((i * 2 * Math.PI) / n + ((k * (i + 1) * 0.618) % 1) * 0.5), 14)));
        Object.assign(p, { pos, stamina: 5, coins: 0, action: null, readyAt: 0, stunnedUntil: 0, ghost: false, carried: 'bow', item: 'bow' } satisfies Partial<Player>);
      });
      for (let t = 0; t < 12 && alive(d) && dist(d.pos, at) < 25; t += DT) {
        const near = Math.min(...ps.map((p) => dist(p.pos, d.pos)));
        for (const p of ps) {
          const far = dist(p.pos, d.pos);
          let aim = heading(sub(add(d.pos, scale(d.vel, far / 26)), p.pos));
          const friend = ps.some((q) => {
            const off = sub(q.pos, p.pos);
            const along = off.x * Math.sin(aim) + off.z * Math.cos(aim);
            return q !== p && along > 0 && along < 10 && Math.hypot(off.x, off.z) ** 2 - along ** 2 < 0.8 ** 2;
          });
          if (friend && p.action) aim += 0.8;
          p.input = { ...emptyInput(), move: sub(d.pos, p.pos), face: aim, aim, aimDist: far, use: far <= 4.5 && !friend, sprint: far === near && near < 6 };
        }
        sim.step(DT);
      }
      if (alive(d)) continue;
      hits++;
      for (const p of ps) if (!p.ghost) expect(p.coins).toBe(COINS_PER_DEER * (hard ? CHALLENGE_PAY : 1));
    }
    return hits / tries;
  };

  it(`three do not corner a deer anymore, ${CHALLENGE_HERD_TEAM} sometimes do, and more do it more often`, () => {
    const usual = [3, 4, 5, 6].map((n) => caught(n, false));
    const hard = [3, 4, 5, 6].map((n) => caught(n, true));
    console.log('deer caught by 3, 4, 5, 6', JSON.stringify({ usual, hard }));
    expect(hard[0]).toBeLessThan(0.1);
    expect(hard[1]).toBeGreaterThan(0);
    expect(hard[1]).toBeLessThan(usual[1]);
    expect(hard[2]).toBeGreaterThan(0.3);
    expect(hard[3]).toBeGreaterThan(0.5);
  });

  it('cannot be sneaked up on from behind', () => {
    const creep = (hard: boolean) => {
      const { sim, d, at } = oneDeer(hard);
      Object.assign(d, { pos: { ...at }, state: 'graze', vel: v(0, 0), facing: 0, until: Infinity, ran: 0 });
      const p = player(sim, onMap(add(at, v(0, -14))));
      p.item = p.carried = 'bow';
      for (let t = 0; t < 8 && alive(d) && d.state === 'graze'; t += DT) {
        const far = dist(p.pos, d.pos);
        p.input = { ...emptyInput(), sneak: true, move: v(0, far > 8 ? 1 : 0), face: 0, aim: 0, aimDist: far, use: far <= 8.2 };
        sim.step(DT);
      }
      return d.state;
    };
    expect(creep(false)).toBe('dead');
    expect(creep(true)).toBe('flee');
  });

  it('a team of five bots still gets deer', () => {
    let deer = 0;
    for (const seed of [3, 4, 5]) {
      const sim = game({ herds: 1 }, seed);
      const at = sim.world.findLand(new Rng(seed), v(0, 0), 0, 60);
      totemAt(sim, at);
      const ai = new AIDirector(sim, seed);
      botProfiles(5).forEach((b, i) => {
        const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(new Rng(i), at, 2, 10) });
        if (i < 2) p.item = p.carried = 'bow';
        ai.add(p, { ...b.personality, ...BOT_TYPES.socialite });
      });
      sim.addHerd(1, sim.world.findLand(new Rng(seed), at, 20, 30));
      let seq = 0;
      for (let t = 0; t < 240; t += DT) {
        ai.update(DT);
        sim.step(DT);
        for (const e of sim.events) if (e.seq > seq) (seq = e.seq), e.type === 'deer' && deer++;
      }
    }
    console.log('deer killed by teams of five bots in a challenge, in 3 games of 4 minutes:', deer);
    expect(deer).toBeGreaterThan(2);
  }, 60_000);
});

describe('cattle in a challenge', () => {
  const drive = (n: number, seed: number, hard: boolean) => {
    const sim = game({}, seed);
    sim.shacks.length = 0;
    const ai = new AIDirector(sim, seed);
    const rng = new Rng(seed);
    const at = sim.world.findLand(rng, v(0, 0), 0, 100);
    if (hard) totemAt(sim, at);
    const way = fromHeading(rng.range(0, 6));
    const spots = [0, 60, 130].map((d) => sim.world.findLand(rng, onMap(add(at, scale(way, d))), 0, 6));
    const drove = sim.startDrove(0, spots)!;
    const owner = player(sim, sim.world.findLand(rng, onMap(add(at, scale(v(way.z, -way.x), 85))), 0, 10), false);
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

  it('the same ten bring fewer cows home, but are paid more for them', () => {
    const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
    const mean = (hard: boolean) => seeds.map((s) => drive(10, s, hard)).reduce((a, b) => a + b) / seeds.length;
    const [usual, hard] = [mean(false), mean(true)];
    console.log('part of the cattle that ten bots bring home', JSON.stringify({ usual, hard }));
    expect(hard).toBeLessThan(usual * 0.85);
    expect(hard * CHALLENGE_PAY).toBeGreaterThan(usual);
  }, 120_000);

  it('goes by where people took the herd on, not by where the stable is', () => {
    const paid = (takenOnIn: boolean, stableIn: boolean) => {
      const sim = game();
      sim.shacks.length = 0;
      const at = sim.world.findLand(new Rng(1), v(0, 0), 0, 30);
      const drove = sim.startDrove(0, [at, onMap(add(at, v(0, 90)))])!;
      sim.cattle.splice(1);
      const cow = sim.cattle[0];
      cow.pos = { ...at };
      const p = player(sim, onMap(add(at, v(-3, 0))));
      const t = totemAt(sim, at);
      t.challengeUntil = takenOnIn ? 1e6 : undefined;
      for (let i = 0; i < 15; i++) sim.step(DT);
      expect(!!drove.hard).toBe(takenOnIn);
      t.challengeUntil = stableIn ? 1e6 : undefined;
      sim.placeShack('stable', onMap(add(cow.pos, v(6, 0))), 0);
      cow.state = 'roam';
      sim.step(DT);
      return p.coins;
    };
    expect([paid(false, false), paid(false, true), paid(true, false), paid(true, true)]).toEqual([1, 1, CHALLENGE_PAY, CHALLENGE_PAY].map((k) => k * COINS_PER_COW));
  });
});

describe('the line at the top in a challenge', () => {
  it('says that a game pays more, and how many it takes', () => {
    const sim = game({ ballFields: 1, herds: 1 });
    const f = sim.fields[0];
    const p = player(sim, f.arena.center);
    const says = () => statusLine(sim, p).html.replace(/<[^>]*>/g, '');
    expect(says()).not.toContain('×');
    totemAt(sim, f.arena.center);
    expect(says()).toContain(`Keep-up ×${CHALLENGE_PAY}`);
    expect(says()).toContain(`it takes ${CHALLENGE_BALL_TEAM}`);
    sim.fields.length = 0;
    sim.deer.length = 0;
    p.item = p.carried = 'bow';
    sim.addHerd(1, sim.world.findLand(new Rng(2), p.pos, 16, 20));
    expect(says()).toContain(`surround them with ${CHALLENGE_HERD_TEAM}`);
  });
});
