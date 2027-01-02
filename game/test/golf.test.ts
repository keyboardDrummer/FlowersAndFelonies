import { describe, expect, it } from 'vitest';
import { Guest, makeSnapshot, sanitizeInput } from '../src/net';
import {
  golfNear,
  golfPrompt,
  golfSigns,
  golfStatus,
  golfWays,
} from '../src/golfing';
import { startPlaytest } from '../src/playtest';
import { AIDirector } from '../src/sim/ai';
import {
  add,
  dist,
  fromHeading,
  heading,
  len,
  scale,
  sub,
  v,
  Vec2,
} from '../src/sim/math';
import { botProfiles } from '../src/sim/roster';
import {
  chargeAt,
  emptyInput,
  GOLF_CHARGE,
  GOLF_COUNTDOWN,
  GOLF_GIVE_UP,
  GOLF_HOLES,
  GOLF_IDLE,
  GOLF_LAST_CALL,
  GOLF_LIMIT,
  GOLF_LOFT_MAX,
  GOLF_LOST_SECONDS,
  GOLF_MAX,
  GOLF_MIN,
  GOLF_PAY,
  GolfShot,
  Player,
  PlayerInput,
  Sim,
  tryShot,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';
import { TESTED_ZONES } from './focus';

const DT = 1 / 30;
const world = new World(7);
const skills = { sight: 4, sixthSense: 4, running: 4 };
const only = { golf: 1, blooms: 0, mushrooms: 0, herds: 0, shootSpots: 0, ballFields: 0, crowns: 0, storms: [], totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0 } };

function step(sim: Sim, seconds: number, inputs: Record<number, Partial<PlayerInput>> = {}) {
  for (let t = 0; t < seconds - 1e-6; t += DT) {
    for (const p of sim.players) p.input = { ...emptyInput(), ...inputs[p.id] };
    sim.step(DT);
  }
}

function setup(players = 2, seed = 3) {
  const sim = new Sim(world, seed, only);
  const [course] = sim.golfCourses;
  const ps = Array.from({ length: players }, (_, i) => sim.addPlayer({ name: `P${i}`, color: 0, skills, isHuman: true, pos: add(course.tee, scale(fromHeading(i * 2), 1.5)) }));
  return { sim, course, ps };
}
const joinAll = (sim: Sim, ps: Player[]) => step(sim, DT, Object.fromEntries(ps.map((p) => [p.id, { interact: true }])));
const ball = (sim: Sim, p: Player) => sim.golfBallOf(p)!;
const events = (sim: Sim, type: string) => sim.events.filter((e) => e.type === type);
/** Everyone has a ball, and they teed off. */
function started(players = 2, seed = 3) {
  const s = setup(players, seed);
  joinAll(s.sim, s.ps);
  step(s.sim, GOLF_COUNTDOWN + DT);
  expect(s.course.phase).toBe('play');
  return s;
}
/** Stands at their ball and swings it. */
function swing(sim: Sim, p: Player, shot: GolfShot) {
  p.pos = add(ball(sim, p).pos, v(0.5, 0.3));
  const golfCharge = { power: shot.power, loft: shot.loft };
  step(sim, shot.power * GOLF_CHARGE, { [p.id]: { golfCharge, aim: shot.aim } });
  step(sim, DT, { [p.id]: { golfCharge, golfHit: shot, aim: shot.aim } });
}
/** Puts someone's ball half a meter from the hole, rolling in. */
function holeOut(sim: Sim, p: Player, flag: Vec2) {
  const b = ball(sim, p);
  b.pos = add(flag, v(0.7, 0));
  b.y = sim.world.groundAt(b.pos);
  Object.assign(b, { state: 'moving', vel: v(-2, 0), vy: 0, strokes: b.strokes + 1 });
  step(sim, 1);
}

describe('golf: the ball', () => {
  it('flies, bounces and rolls out; harder is further, and a putt stays on the ground', () => {
    // Open ground: the tee of a course.
    const { course } = setup();
    const aim = heading(sub(course.flag, course.tee));
    const shoot = (power: number, loft: number) => tryShot(world, course.tee, { power, loft, aim }, null);
    const top = (s: ReturnType<typeof shoot>) => Math.max(...s.path.map((p) => p.y - world.groundAt(p.pos)));
    const reach = (s: ReturnType<typeof shoot>) => dist(course.tee, s.path[s.path.length - 1].pos);
    expect(top(shoot(1, 0.65))).toBeGreaterThan(4);
    expect(reach(shoot(0.4, 0.65))).toBeLessThan(reach(shoot(0.7, 0.65)));
    const putt = shoot(0.6, 0);
    expect(top(putt)).toBeLessThan(0.5);
    expect(reach(putt)).toBeGreaterThan(2);
    expect(reach(putt)).toBeLessThan(15);
  });

  it('drops in when it stops close to the hole, and flies over when it is too fast', () => {
    const { flag } = setup().course;
    let inNear = 0;
    for (let k = 0; k < 12; k++) {
      const from = add(flag, scale(fromHeading(k / 2), 3));
      if (tryShot(world, from, { power: 0.5, loft: 0, aim: heading(sub(flag, from)) }, flag).end === 'in') inNear++;
    }
    expect(inNear).toBeGreaterThanOrEqual(11);
    // (From some sides it may still hit a slope and roll back in.)
    const over = [0, 1, 2, 3, 4, 5].filter((k) => {
      const from = add(flag, scale(fromHeading(k), 1.5));
      return tryShot(world, from, { power: 1, loft: 0.3, aim: heading(sub(flag, from)) }, flag).end !== 'in';
    });
    expect(over.length).toBeGreaterThanOrEqual(4);
  });

  it('comes back to where it was hit from after landing in the water, at a cost of time only', () => {
    const { sim, ps: [p] } = started();
    const b = ball(sim, p);
    const from = { ...b.pos };
    // Hit into the stream.
    let water = v(0, 0);
    for (let x = -world.halfSize; x < world.halfSize; x += 1) if (world.isWater(v(x, 0))) water = v(x, 0);
    expect(world.isWater(water)).toBe(true);
    Object.assign(b, { from, pos: { ...water }, y: world.waterLevelAt(water) + 1, vel: v(0, 0), vy: -1, state: 'moving', strokes: 1 });
    step(sim, 1);
    expect(b.state).toBe('lost');
    expect(events(sim, 'golfLost')).toHaveLength(1);
    step(sim, GOLF_LOST_SECONDS);
    expect(b).toMatchObject({ state: 'still', pos: from, strokes: 1 });
    expect(p.coins).toBe(0);
  });

  it('goes back up and down in power for as long as you hold on', () => {
    expect(chargeAt(0)).toBeLessThan(0.1);
    expect(chargeAt(GOLF_CHARGE)).toBeCloseTo(1, 1);
    expect(chargeAt(GOLF_CHARGE * 1.5)).toBeLessThan(0.7);
  });
});

describe('golf: a hole', () => {
  it('has a flag 100 to 150 m from a tee on dry ground, in every zone with golf', () => {
    for (const z of TESTED_ZONES.filter((x) => x.games.golf)) {
      const sim = new Sim(new World(11, undefined, zoneOf(z.id)), 4);
      expect(sim.golfCourses).toHaveLength(z.games.golf!);
      for (const c of sim.golfCourses) {
        expect(dist(c.tee, c.flag)).toBeGreaterThanOrEqual(GOLF_MIN);
        expect(dist(c.tee, c.flag)).toBeLessThanOrEqual(GOLF_MAX);
        for (const p of [c.tee, c.flag]) expect(sim.world.blocked(p)).toBe(false);
      }
    }
  });

  it('starts a countdown with the first ball, and then everyone tees off, all as far from the flag', () => {
    const { sim, course, ps: [a, b] } = setup();
    step(sim, 1);
    expect(course.phase).toBe('open');
    step(sim, DT, { [a.id]: { interact: true } });
    expect(course.phase).toBe('countdown');
    step(sim, GOLF_COUNTDOWN / 2);
    step(sim, DT, { [b.id]: { interact: true } });
    expect(sim.golfBalls).toHaveLength(2);
    // Holding E does not take another one, nor start the countdown again.
    step(sim, 1, { [a.id]: { interact: true }, [b.id]: { interact: true } });
    expect(sim.golfBalls).toHaveLength(2);
    const far = [a, b].map((p) => dist(ball(sim, p).pos, course.flag));
    expect(far[0]).toBeCloseTo(far[1], 1);
    expect(dist(ball(sim, a).pos, ball(sim, b).pos)).toBeGreaterThan(1);
    // Too early: the swing does nothing.
    swing(sim, a, { power: 0.5, loft: 0.6, aim: 0 });
    expect(ball(sim, a)).toMatchObject({ state: 'still', strokes: 0 });
    step(sim, GOLF_COUNTDOWN);
    expect(course.phase).toBe('play');
    swing(sim, a, { power: 0.5, loft: 0.6, aim: 0 });
    expect(ball(sim, a)).toMatchObject({ state: 'moving', strokes: 1 });
  });

  it('lets latecomers tee off until the first ball is in', () => {
    const { sim, course, ps: [a, b, c] } = setup(3);
    joinAll(sim, [a]);
    step(sim, GOLF_COUNTDOWN + 5);
    joinAll(sim, [b]);
    expect(ball(sim, b)).toBeDefined();
    holeOut(sim, a, course.flag);
    expect(ball(sim, a).state).toBe('in');
    joinAll(sim, [c]);
    expect(sim.golfBallOf(c)).toBeUndefined();
  });

  it('pays by the order of finishing, something for everyone, and the same with many players', () => {
    for (const n of [2, 6]) {
      const { sim, course, ps } = started(n);
      const last = ps[n - 1];
      for (const p of ps.slice(0, -1)) holeOut(sim, p, course.flag);
      expect(ps.slice(0, -1).map((p) => p.coins)).toEqual([...GOLF_PAY, ...Array(3).fill(GOLF_PAY.at(-1))].slice(0, n - 1));
      expect(course.finished.map((f) => f.player)).toEqual(ps.slice(0, -1).map((p) => p.id));
      // Whoever does not finish loses nothing.
      last.coins = 30;
      step(sim, GOLF_LAST_CALL);
      expect(last.coins).toBe(30);
      expect(course.hole).toBe(2);
    }
  });

  it(`pays more in the more dangerous zones, like any competitive safe game`, () => {
    const [start, average, warzone] = ['goldwood', 'average', 'warzone'].map((id) => new Sim(new World(11, undefined, zoneOf(id)), 4)).map((sim) => sim.payAt(sim.golfCourses[0].flag).golf);
    expect(start).toEqual(GOLF_PAY);
    expect(average[0]).toBeGreaterThan(start[0]);
    expect(warzone[0]).toBeGreaterThan(average[0]);
  });

  it('ends a while after the first ball is in, or as soon as they all are', () => {
    const { sim, course, ps: [a] } = started();
    holeOut(sim, a, course.flag);
    step(sim, GOLF_LAST_CALL - 2);
    expect(course.hole).toBe(1);
    step(sim, 2);
    expect(course.hole).toBe(2);
    expect(course.last!.finished).toHaveLength(1);
    expect(sim.golfBalls).toHaveLength(0);
    const two = started();
    for (const p of two.ps) holeOut(two.sim, p, two.course.flag);
    expect(two.course.hole).toBe(2);

  });

  it(`makes its flag the next tee, and moves elsewhere after ${GOLF_HOLES} holes`, () => {
    const { sim, course, ps: [a, b] } = started();
    for (let hole = 1; hole <= GOLF_HOLES; hole++) {
      expect(course.hole).toBe(hole);
      const { tee, flag } = course;
      if (hole > 1) {
        a.pos = add(course.tee, v(1, 0));
        joinAll(sim, [a]);
        step(sim, GOLF_COUNTDOWN + DT);
      } else sim.golfBalls.splice(sim.golfBalls.indexOf(ball(sim, b)), 1);
      holeOut(sim, a, flag);
      expect(course.phase).toBe('open');
      if (hole < GOLF_HOLES) expect(course.tee).toEqual(flag);
      else {
        expect(course.hole).toBe(1);
        expect(dist(course.tee, tee)).toBeGreaterThan(50);
        expect(dist(course.tee, flag)).toBeGreaterThan(50);
      }
      const d = dist(course.tee, course.flag);
      expect(d).toBeGreaterThanOrEqual(GOLF_MIN);
      expect(d).toBeLessThanOrEqual(GOLF_MAX);
    }
  });

  it('moves the tee when nobody comes, and when nobody finishes a hole', () => {
    const idle = setup();
    const tee = idle.course.tee;
    step(idle.sim, GOLF_IDLE - 1);
    expect(idle.course.tee).toBe(tee);
    step(idle.sim, 2);
    expect(dist(idle.course.tee, tee)).toBeGreaterThan(50);
    const { sim, course, ps } = started();
    const was = course.tee;
    // They keep playing without getting there.
    for (let t = 0; t < GOLF_LIMIT; t += 30) {
      for (const p of ps) if (sim.golfBallOf(p)) ball(sim, p).hitAt = sim.time;
      step(sim, 30);
    }
    expect(course.phase).toBe('open');
    expect(dist(course.tee, was)).toBeGreaterThan(50);
  });

  it('takes away the ball of someone who leaves, or does not play on', () => {
    const { sim, course, ps: [a, b] } = started();
    sim.removePlayer(a.id);
    step(sim, DT);
    expect(sim.golfBalls.map((x) => x.owner)).toEqual([b.id]);
    step(sim, GOLF_GIVE_UP + 1);
    expect(sim.golfBalls).toHaveLength(0);
    // Nobody is left: the tee opens again somewhere else.
    expect(course.phase).toBe('open');
  });
});

describe('golf: what the screen says', () => {
  it('tells someone at the flag that it is the finish, and the way to the start', () => {
    const { sim, course, ps: [a, b] } = setup();
    const says = () => golfStatus(sim, b, course);
    b.pos = add(course.flag, v(2, 0));
    for (const seconds of [0, GOLF_COUNTDOWN + 1]) {
      joinAll(sim, [a]);
      step(sim, seconds);
      expect(golfNear(sim, b)).toBe(course);
      expect(says()).toContain('this is the finish');
      expect(says()).not.toContain('tee-off in');
      expect(golfWays(sim, b)).toMatchObject([{ pos: course.tee }]);
      expect(golfPrompt(sim, b, null)).toBe('');
    }
    expect(golfSigns(sim, b, course)).toMatchObject({ tee: expect.stringContaining('start'), flag: expect.stringContaining('finish') });
  });

  it('tells someone at the start that they need a ball, until they have one', () => {
    const { sim, course, ps: [a, b] } = setup();
    joinAll(sim, [a]);
    const says = () => golfStatus(sim, b, course);
    expect(says()).toContain('get a ball first');
    expect(golfPrompt(sim, b, null)).toContain('get a golf ball');
    joinAll(sim, [b]);
    expect(says()).not.toContain('get a ball first');
    expect(golfSigns(sim, b, course).tee).not.toContain('for a ball');
  });
});

describe('golf: getting in the way', () => {
  it('a ball that hits another sends it off', () => {
    const { sim, ps: [a, b] } = started();
    const [mine, other] = [ball(sim, a), ball(sim, b)];
    const way = heading(sub(other.pos, mine.pos));
    const was = { ...other.pos };
    a.pos = b.pos = add(mine.pos, v(9, 9));
    Object.assign(mine, { state: 'moving', vel: scale(fromHeading(way), 6), vy: 0 });
    step(sim, 3);
    expect(events(sim, 'golfClack').length).toBeGreaterThan(0);
    expect(dist(other.pos, was)).toBeGreaterThan(1);
    expect(other.strokes).toBe(0);
  });

  it('a stone breaks off a swing', () => {
    const { sim, ps: [a] } = started();
    a.pos = add(ball(sim, a).pos, v(0.5, 0.3));
    step(sim, 0.4, { [a.id]: { golfCharge: { power: 0.4, loft: 0.6 }, aim: 0 } });
    expect(a.action?.kind).toBe('golf');
    sim['stun'](a, undefined);
    expect(sim.isStunned(a)).toBe(true);
    step(sim, DT, { [a.id]: { golfHit: { power: 0.4, loft: 0.6, aim: 0 } } });
    expect(ball(sim, a)).toMatchObject({ state: 'still', strokes: 0 });
  });

  it('someone standing in the way stops a ball', () => {
    const { sim, ps: [a, b] } = started();
    const mine = ball(sim, a);
    const free = tryShot(world, mine.pos, { power: 0.8, loft: 0, aim: 0 }, null);
    a.pos = add(mine.pos, v(5, -5));
    b.pos = add(mine.pos, v(0, 2));
    sim.golfBalls.splice(sim.golfBalls.indexOf(ball(sim, b)), 1);
    Object.assign(mine, { state: 'moving', vel: v(0, 7), vy: 0, hitBy: a.id, from: { ...mine.pos } });
    const from = { ...mine.pos };
    step(sim, 4);
    expect(dist(mine.pos, from)).toBeLessThan(dist(free.path[free.path.length - 1].pos, from));
  });

  it('nobody can build on a tee or a flag', () => {
    const { sim, course } = setup();
    for (const at of [course.tee, course.flag]) {
      expect(sim.spotProblem(add(at, v(1, 0)), 'melee')).toBe('a golf hole is here');
      expect(sim.decorSpotProblem('gnome', add(at, v(1, 0)))).toBe('a golf hole is here');
    }
  });

  it('nobody can hit the ball of someone else', () => {
    const { sim, ps: [a, b] } = started();
    const theirs = ball(sim, b);
    ball(sim, a).pos = add(theirs.pos, v(20, 0));
    a.pos = add(theirs.pos, v(0.5, 0.3));
    b.pos = add(theirs.pos, v(9, 9));
    expect(sim.hittableBall(a)).toBeUndefined();
  });
});

describe('golf: bots', () => {
  it('play it to the end, and hold a hole of one to three minutes', () => {
    const times: number[] = [];
    const strokes: number[] = [];
    for (const seed of [1, 2]) {
      const sim = new Sim(new World(seed), seed + 1, only);
      const [course] = sim.golfCourses;
      const ai = new AIDirector(sim, seed);
      for (const b of botProfiles(5)) {
        const pos = sim.world.findLand(sim['rng'], course.tee, 3, 20);
        ai.add(sim.addPlayer({ name: b.name, color: 0, skills: b.skills, pos }), b.personality).only = 'golf';
      }
      let began = 0;
      let seq = 0;
      for (let t = 0; t < 270; t += 1 / 20) {
        ai.update(1 / 20);
        sim.step(1 / 20);
        for (const e of sim.events) {
          if (e.seq <= seq) continue;
          seq = e.seq;
          if (e.type === 'golfStart') began = sim.time;
          if (e.type === 'golfEnd' && course.last!.finished.length) {
            times.push(sim.time - began + GOLF_COUNTDOWN);
            strokes.push(...course.last!.finished.map((f) => f.strokes));
          }
        }
      }
    }
    expect(times.length).toBeGreaterThanOrEqual(3);
    for (const t of times) expect(t).toBeLessThan(200);
    expect(times.reduce((a, b) => a + b, 0) / times.length).toBeGreaterThan(60);
    // A few good hits, never a hole in one after another.
    const mean = strokes.reduce((a, b) => a + b, 0) / strokes.length;
    expect(mean).toBeGreaterThan(2.5);
    expect(mean).toBeLessThan(9);
  });

  it('nobody is angry at golfers who cross a full place of another game', () => {
    /** I walk into a keep-up field where nine bots are, some of us with a golf ball; whether that makes me unwelcome. */
    const walkIn = (golfers: 'none' | 'me' | 'bots') => {
      const sim = new Sim(world, 3, { ...only, ballFields: 1 });
      const ai = new AIDirector(sim, 1);
      const center = sim.fields[0].arena.center;
      const me = sim.addPlayer({ name: 'Me', color: 0, skills, isHuman: true, pos: add(center, v(40, 0)) });
      const bots = botProfiles(9).map((b) => {
        const p = sim.addPlayer({ name: b.name, color: 0, skills: b.skills, pos: add(center, v(2, 0)) });
        ai.add(p, b.personality);
        return p;
      });
      for (const p of golfers === 'me' ? [me] : golfers === 'bots' ? bots : []) sim.takeGolfBall(p, sim.golfCourses[0]);
      let unwelcome = false;
      for (let t = 0; t < 8; t += DT) {
        bots.forEach((p, i) => (p.pos = add(center, scale(fromHeading(i), 3))));
        me.pos = add(center, v(Math.max(4, 40 - t * 20), 0));
        me.input = emptyInput();
        ai.update(DT);
        sim.step(DT);
        unwelcome ||= !!me.unwelcome;
      }
      return unwelcome;
    };
    expect(walkIn('none')).toBe(true);
    expect(walkIn('me')).toBe(false);
    expect(walkIn('bots')).toBe(false);
  });

  it('has a playtest where you stand at the tee and the others come', () => {
    const sim = new Sim(world, 5);
    const test = startPlaytest('golf', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    const [course] = sim.golfCourses;
    expect(dist(test.me.pos, course.tee)).toBeLessThan(8);
    for (let t = 0; t < 40 && course.phase !== 'play'; t += DT) {
      test.step(DT);
      sim.step(DT);
    }
    expect(course.phase).toBe('play');
    expect(sim.golfBalls.length).toBeGreaterThan(2);
  });
});

describe('golf: over the network', () => {
  it('guests see the course and the balls, and fly them on between snapshots', () => {
    const { sim, ps: [a] } = started();
    swing(sim, a, { power: 1, loft: 0.7, aim: heading(sub(sim.golfCourses[0].flag, sim.golfCourses[0].tee)) });
    step(sim, 0.3);
    const mirror = new Sim(world, 1, { ...only, golf: 0 });
    const guest = new Guest();
    guest.apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    expect(mirror.golfCourses).toEqual(JSON.parse(JSON.stringify(sim.golfCourses)));
    const theirs = mirror.golfBalls.find((x) => x.owner === a.id)!;
    expect(dist(theirs.pos, ball(sim, a).pos)).toBeLessThan(0.1);
    // Half a second on, without news from the host.
    for (let i = 0; i < 30; i++) guest.smooth(mirror, 1 / 60);
    for (let i = 0; i < 30; i++) {
      for (const p of sim.players) p.input = emptyInput();
      sim.step(1 / 60);
    }
    expect(len(theirs.vel)).toBeGreaterThan(1);
    expect(dist(theirs.pos, ball(sim, a).pos)).toBeLessThan(0.5);
  });

  it('takes no nonsense from a guest', () => {
    const clean = (x: object) => sanitizeInput(emptyInput(), { ...emptyInput(), ...x } as PlayerInput);
    expect(clean({ golfHit: { power: 99, loft: 9, aim: 1 } }).golfHit).toEqual({ power: 1, loft: GOLF_LOFT_MAX, aim: 1 });
    for (const bad of [5, 'x', null, {}, { power: 1, loft: 1, aim: 'x' }, { power: 1, loft: 1, aim: Infinity }]) expect(clean({ golfHit: bad }).golfHit).toBeUndefined();
    expect(clean({ golfCharge: { power: NaN, loft: -3 } }).golfCharge).toEqual({ power: 0, loft: 0 });
    // A quick tap has little power, whatever the guest says.
    const { sim, ps: [a] } = started();
    a.pos = add(ball(sim, a).pos, v(0.5, 0.3));
    step(sim, DT, { [a.id]: { golfCharge: { power: 1, loft: 0.6 }, aim: 0 } });
    step(sim, DT, { [a.id]: { golfHit: { power: 1, loft: 0.6, aim: 0 } } });
    expect(len(ball(sim, a).vel)).toBeLessThan(8);
  });
});
