/**
 * How bots play golf (see rules/golf.ts). At its ball a bot tries out a number of shots in its head, with the real ball: to the
 * flag, around what stands in the way and over the water. It swings the one that ends closest, but not quite as it meant to: each
 * bot is as good as it is, and misses the way and the power by a bit more or less every time.
 */
import type { BotBrain } from './ai';
import {
  add,
  dist,
  fromHeading,
  heading,
  onMap,
  Rng,
  scale,
  sub,
  Vec2,
  within,
} from './math';
import {
  chargeAt,
  GOLF_CHARGE,
  GOLF_HOLES,
  GOLF_LOFT_MAX,
  GOLF_REACH,
  GOLF_TEE_REACH,
  GolfBall,
  GolfCourse,
  GolfShot,
  Player,
  PlayerInput,
  Sim,
  tryShot,
} from './sim';
import { WALK_SPEED } from './skills';

/** How far off a bot swings, as a standard deviation: the way (radians) and the power (share), for the best and for the worst bot. */
export const GOLF_AIM_ERROR = [0.06, 0.18];
export const GOLF_POWER_ERROR = [0.09, 0.25];
/** It putts from this close to the flag (meters). */
const PUTT_FROM = 11;
/** How far a full shot and a full putt go, roughly, and how a softer one compares: with the square of the power. */
const FULL_SHOT = 50;
const FULL_PUTT = 13;
/** Shots it tries in its head per tick: they take a while to work out, and a game does not wait. */
const TRIES = 3;
/** It lines up this long before it swings (seconds). */
const LINE_UP = [1.5, 4.5];
/** After a hole it plays the next one too with this chance. */
const ANOTHER = 0.8;
/** With others on their way to an open tee, it waits this long for them before it takes a ball, which starts the countdown (seconds). */
const WAIT_AT_TEE = 25;
/** The chance that an aggressive bot throws a stone at someone it sees swing, and from how far. */
const SPOIL = 0.3;
const SPOIL_RANGE = 15;

interface Plan {
  ball: number;
  stroke: number;
  /** The shots still to try, and the best so far. */
  left: GolfShot[];
  best: GolfShot;
  score: number;
  /** When it starts to swing, and since when it does. */
  swingAt: number;
  since: number | null;
  /** The shot as it comes out. */
  real: GolfShot | null;
}

export class Golfer {
  /** 0 to 1: how good it is. */
  skill: number;
  private plan: Plan | null = null;
  /** The course it plays, and the hole it decided to stay for. */
  private staying: { course: number; hole: number; stays: boolean } | null = null;
  private readonly spoiled = new Set<number>();
  /** Since when it stands at a tee. */
  private atTee: number | null = null;

  constructor(
    private readonly brain: BotBrain,
    private readonly rng: Rng,
  ) {
    this.skill = rng.next();
  }

  private get sim(): Sim {
    return this.brain.sim;
  }
  private get me(): Player {
    return this.brain.player;
  }

  /** The ball it is playing, if it is in a hole that has begun or is about to. */
  ball(): GolfBall | undefined {
    return this.sim.golfBalls.length ? this.sim.golfBallOf(this.me) : undefined;
  }

  /** Whether it can still get to the tee in time to play this hole. */
  canJoin(c: GolfCourse): boolean {
    const walk = (1.3 * dist(this.me.pos, c.tee)) / WALK_SPEED;
    return c.endsAt === null && (c.phase === 'open' || walk < c.startAt + 8 - this.sim.time);
  }

  /** Whether it goes on with a course it went for: until it is in or gone, and then now and then for the next hole. */
  goesOn(c: GolfCourse, hole: number): boolean {
    if (!this.sim.golfCourses.includes(c)) return false;
    if (this.ball()?.course === c.id) return true;
    if (c.hole === hole) return this.canJoin(c);
    // The next hole starts where it stands. (Hole 1 again: the tee went somewhere else.)
    if (c.hole < hole) return false;
    if (this.staying?.course !== c.id || this.staying.hole !== c.hole) this.staying = { course: c.id, hole: c.hole, stays: c.hole <= GOLF_HOLES && this.rng.next() < ANOTHER };
    return this.staying.stays && this.canJoin(c);
  }

  /** Plays: takes a ball, walks to it, and hits it. Returns where it wants to walk to, if anywhere. */
  work(input: PlayerInput, c: GolfCourse): Vec2 | null {
    const { sim, me } = this;
    const ball = this.ball();
    if (!ball) {
      this.plan = null;
      if (!within(me.pos, c.tee, GOLF_TEE_REACH - 0.5)) {
        this.atTee = null;
        return c.tee;
      }
      this.atTee ??= sim.time;
      const here = sim.players.filter((q) => q !== me && !q.ghost && within(q.pos, c.tee, 12)).length;
      input.interact = c.phase !== 'open' || sim.time - this.atTee > WAIT_AT_TEE || this.brain.crowd(`g${c.id}`, this.brain) <= here;
      return null;
    }
    this.atTee = null;
    // Its ball is in: it stays around the flag, where the next hole starts, out of the way of the others.
    if (ball.state === 'in') {
      const spot = onMap(add(c.flag, scale(fromHeading(me.id * 2.4), 4.5)));
      this.spoil();
      return within(me.pos, spot, 1.5) || sim.world.blocked(spot) ? null : spot;
    }
    if (ball.state === 'moving') return within(me.pos, ball.pos, 3) ? null : ball.pos;
    if (ball.state === 'lost') return within(me.pos, ball.from, 1.2) ? null : ball.from;
    if (this.plan?.ball !== ball.id || this.plan.stroke !== ball.strokes || dist(ball.pos, this.plannedAt) > 0.5) this.think(ball, c.flag);
    const plan = this.plan!;
    this.tryOut(ball, c.flag);
    if (!within(me.pos, ball.pos, GOLF_REACH - 0.6)) {
      plan.since = null;
      if (this.spoil()) return null;
      return ball.pos;
    }
    this.swing(input, plan, c);
    return null;
  }

  private plannedAt: Vec2 = { x: 0, z: 0 };

  /** Lists the shots worth a try from here. */
  private think(ball: GolfBall, flag: Vec2) {
    const d = dist(ball.pos, flag);
    const way = heading(sub(flag, ball.pos));
    const left: GolfShot[] = [];
    if (d < PUTT_FROM) {
      const p = Math.sqrt(d / FULL_PUTT);
      for (const k of [1.12, 1, 1.3]) for (const turn of [0, 0.08, -0.08, 0.2, -0.2]) left.push({ power: Math.min(1, p * k), loft: 0, aim: way + turn });
    }
    const p = Math.sqrt(d / FULL_SHOT);
    const powers = p >= 1 ? [1, 0.85] : [p, p * 0.88, Math.min(1, p * 1.12)];
    for (const loft of [0.65, 0.95, 0.35]) for (const power of powers) for (const turn of d < PUTT_FROM ? [0] : [0, 0.12, -0.12, 0.3, -0.3]) left.push({ power, loft, aim: way + turn });
    this.plannedAt = ball.pos;
    this.plan = { ball: ball.id, stroke: ball.strokes, left, best: left[0], score: Infinity, swingAt: 0, since: null, real: null };
  }

  /** Tries a few more of them: the best leaves the ball closest to the flag, out of the water. */
  private tryOut(ball: GolfBall, flag: Vec2) {
    const plan = this.plan!;
    for (const shot of plan.left.splice(0, TRIES)) {
      const { path, end } = tryShot(this.sim.world, ball.pos, shot, flag);
      const score = end === 'in' ? 0 : dist(path[path.length - 1].pos, flag) + (end === 'lost' ? 80 : 2);
      if (score < plan.score) {
        plan.score = score;
        plan.best = shot;
      }
    }
  }

  private gauss(): number {
    return (this.rng.next() + this.rng.next() + this.rng.next() + this.rng.next() - 2) * 1.73;
  }

  private swing(input: PlayerInput, plan: Plan, c: GolfCourse) {
    const { sim, me } = this;
    const now = sim.time;
    input.face = input.aim = plan.best.aim;
    if (plan.left.length) return;
    if (!plan.swingAt) {
      const pause = this.rng.range(LINE_UP[0], LINE_UP[1]);
      plan.swingAt = c.phase === 'play' ? now + pause : c.startAt + pause * 0.4 - plan.best.power * GOLF_CHARGE * 0.5;
    }
    // Stunned, or bumped away: it starts over.
    if (plan.since !== null && me.action?.kind !== 'golf' && now > plan.since + 0.1) plan.since = null;
    if (now < plan.swingAt || me.action?.step || sim.isStunned(me) || (me.action && me.action.kind !== 'golf')) return;
    if (plan.since === null) {
      plan.since = now;
      const off = ([least, most]: number[]) => this.gauss() * (most + (least - most) * this.skill);
      plan.real = {
        power: Math.max(0.05, Math.min(1, plan.best.power * (1 + off(GOLF_POWER_ERROR)))),
        loft: plan.best.loft && Math.max(0.2, Math.min(GOLF_LOFT_MAX, plan.best.loft + this.gauss() * 0.05)),
        aim: plan.best.aim + off(GOLF_AIM_ERROR),
      };
    }
    const real = plan.real!;
    const held = now - plan.since;
    input.golfCharge = { power: Math.min(real.power, chargeAt(Math.min(held, GOLF_CHARGE))), loft: real.loft };
    if (held >= real.power * GOLF_CHARGE && c.phase === 'play') {
      input.golfHit = real;
      input.aim = input.face = real.aim;
    }
  }

  /** Someone swings close by: an aggressive bot may well throw a stone at them. */
  private spoil(): boolean {
    const { sim, me } = this;
    if (me.item !== 'slingshot') return false;
    for (const q of sim.players) {
      const swings = q !== me && q.action?.kind === 'golf' && !q.action.step;
      if (!swings) {
        this.spoiled.delete(q.id);
        continue;
      }
      if (this.spoiled.has(q.id) || !within(q.pos, me.pos, SPOIL_RANGE) || !sim.canBeStunned(q)) continue;
      this.spoiled.add(q.id); // one roll for each swing
      if (this.rng.next() < SPOIL * this.brain.personality.aggression && this.brain.slingAt(q)) return true;
    }
    return false;
  }
}
