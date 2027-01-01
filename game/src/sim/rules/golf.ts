/** Cross-country golf: everyone hits their own ball at the same time towards the same flag; the first in the hole wins. */
import { PLAYER_RADIUS } from '../constants';
import {
  add,
  clampLen,
  dist,
  fromHeading,
  heading,
  hypot,
  len,
  norm,
  onMap,
  Rng,
  scale,
  sub,
  v,
  Vec2,
  within,
} from '../math';
import { shackBody } from '../shacks';
import {
  closestOn,
  WALL_HALF,
  WALL_HEIGHT,
  WallPiece,
} from '../walls';
import { decorSpec } from '../decorations';
import type { Sim, SimOptions } from '../sim';
import { Obstacle, STREAM_HALF_WIDTH, World } from '../world';
import { OnSim } from './onSim';
import type { Player } from './types';

// ---- the course --------------------------------------------------------------

/** How far a flag is from its tee (meters). */
export const GOLF_MIN = 100;
export const GOLF_MAX = 150;
/** From the first ball taken at a tee, others have this long to come before everyone tees off (seconds). */
export const GOLF_COUNTDOWN = 15;
/** Once the first ball is in, the others have this long to finish (seconds). */
export const GOLF_LAST_CALL = 30;
/** Holes in a row, each from the flag of the one before; then the tee moves somewhere else, at least GOLF_AWAY meters. */
export const GOLF_HOLES = 3;
const GOLF_AWAY = 80;
/** A tee where nobody takes a ball for this long moves somewhere else too (seconds). */
export const GOLF_IDLE = 120;
/** A hole that nobody finishes ends after this long (seconds). */
export const GOLF_LIMIT = 240;
/** Whoever does not hit their ball for this long has left the game: their ball is taken away (seconds). */
export const GOLF_GIVE_UP = 75;
/** How long a ball in the water is gone (seconds). */
export const GOLF_LOST_SECONDS = 3;
/** What finishing pays: first, second, third, and everyone after them. The same however many play. */
export const GOLF_PAY = [400, 240, 160, 80];
/** How close to the tee you take a ball (meters). */
export const GOLF_TEE_REACH = 3;
/** The balls lie side by side at the tee, this far apart (meters), all as far from the flag. */
const TEE_GAP = 1.5;

export interface GolfFinish {
  /** Player id, and their name (they may have left since). */
  player: number;
  name: string;
  strokes: number;
  /** Seconds since tee-off. */
  time: number;
  pay: number;
}

/** A tee and the flag to play to. After each hole its flag is the next tee. */
export interface GolfCourse {
  id: number;
  /** In a mixed world: the strip of the zone it stays in. */
  strip?: number;
  tee: Vec2;
  flag: Vec2;
  /** Which hole this is since the tee last moved: 1 to GOLF_HOLES. */
  hole: number;
  /** open: nobody has taken a ball yet. countdown: tee-off is at startAt. play: from startAt on. */
  phase: 'open' | 'countdown' | 'play';
  /** When the tee opened, or when everyone tees off (or did). */
  since: number;
  startAt: number;
  /** When the hole ends, once a ball is in. */
  endsAt: number | null;
  finished: GolfFinish[];
  /** How the hole before this one ended, for a while. */
  last: { at: number; finished: GolfFinish[] } | null;
}

// ---- the swing ---------------------------------------------------------------

/** How close to your ball you must be to swing at it (meters). */
export const GOLF_REACH = 1.8;
/** Seconds of holding from nothing to full power. Held longer, the power goes back down, and up again. */
export const GOLF_CHARGE = 1.1;
/** How fast a ball leaves the club at full power (m/s): about 34 m through the air, and then it rolls. */
export const GOLF_SPEED = 18.5;
/** The same for a putt, which stays on the ground. */
export const GOLF_PUTT_SPEED = 9;
/** The highest a ball can be hit (radians up); below GOLF_PUTT_LOFT it is a putt. */
export const GOLF_LOFT_MAX = 1.1;
export const GOLF_PUTT_LOFT = 0.12;
/** After a hit, the swing carries on this long before you can move again (seconds). */
export const GOLF_FOLLOW = 0.3;
/** Where you stand to swing: the ball is this far in front of you, and this far to your right. */
const STANCE_AHEAD = 0.45;
const STANCE_SIDE = 0.6;

// ---- the ball ----------------------------------------------------------------

export const GOLF_BALL_RADIUS = 0.16;
const GRAVITY = 9.8;
/** A bounce gives back this share of the speed into the ground, and keeps this share of the speed along it. */
const BOUNCE = 0.42;
const SKID = 0.74;
/** Slower into the ground than this it does not bounce but rolls (m/s). */
const SOFT = 1.3;
/** Rolling costs this much speed a second (m/s²). On ground steeper than ROLL / GRAVITY, about 1 in 3, a ball rolls on down. */
const ROLL = 3;
/** What it keeps of its speed bouncing off a tree, a boulder or a building, and off a player. */
const KNOCK = 0.55;
const BODY_KNOCK = 0.35;
/** Leaves slow a ball this much (share of its speed a second, as an exponent). */
const LEAVES = 2.2;
/** A moving ball this close to another one hits it (meters between their middles). */
export const GOLF_BALL_HIT = 0.5;
/** It passes on this share of its speed towards it. */
const BALL_KNOCK = 0.9;
/** A ball that still rolls after this long stops where it is (seconds). */
const ROLL_LIMIT = 20;
/** The hole takes a ball that comes within this many meters, no faster than this (m/s): others jump over it. */
export const GOLF_HOLE = 0.45;
export const GOLF_HOLE_SPEED = 7;
/**
 * The ground slopes towards the hole from this far (meters), and pulls a rolling ball this hard (m/s²): at the edge, and how much
 * more at the hole. Within about a meter it pulls harder than the grass slows a ball down (ROLL), so there it always drops in.
 */
export const GOLF_BOWL = 3;
const BOWL_PULL = 2.2;
const BOWL_MORE = 4;
/** A ball that flies into the pole within this distance drops down along it. */
const POLE = 0.3;
export const GOLF_POLE_HEIGHT = 7;

export interface GolfBall {
  id: number;
  /** The course it is played on. */
  course: number;
  /** Whose it is (player id). */
  owner: number;
  pos: Vec2;
  /** The height of its underside, above sea level. */
  y: number;
  vel: Vec2;
  vy: number;
  /** still: waiting to be hit. lost: in the water, back at backAt. in: in the hole. */
  state: 'still' | 'moving' | 'lost' | 'in';
  strokes: number;
  /** Where it was last hit from. */
  from: Vec2;
  /** When it last started moving, and who made it (player id): its owner, or whose ball knocked it away. */
  hitAt: number;
  hitBy: number;
  backAt?: number;
}

/** What a swing is: how hard (0 to 1), how high (radians), and which way (radians). */
export interface GolfShot {
  power: number;
  loft: number;
  aim: number;
}

/** The speed of a ball right after a hit: along the ground, and up. */
export function shotSpeed({ power, loft }: Pick<GolfShot, 'power' | 'loft'>): { flat: number; up: number } {
  const putt = loft < GOLF_PUTT_LOFT;
  const speed = Math.max(0.04, power) * (putt ? GOLF_PUTT_SPEED : GOLF_SPEED);
  return putt ? { flat: speed, up: 0 } : { flat: speed * Math.cos(loft), up: speed * Math.sin(loft) };
}

/** The power after holding for this long: up to full, and back down, over and over. */
export function chargeAt(seconds: number): number {
  const k = (seconds / GOLF_CHARGE) % 2;
  return k <= 1 ? k : 2 - k;
}

/** How high above the ground the tree trunks and boulders of a world reach, by their place. */
const tops = new WeakMap<World, Map<Vec2, number>>();
function topOf(w: World, o: Obstacle): number {
  let map = tops.get(w);
  if (!map) {
    // As they are drawn: the biggest rocks of the desert carry a pillar.
    tops.set(w, (map = new Map([...w.trees.map((t) => [t.pos, t.height * 0.7] as const), ...w.boulders.map((b) => [b.pos, b.radius >= 1.8 && w.zoneAt(b.pos).streams === 'canyon' ? b.height * 0.7 + 3 : b.height * 1.2] as const)])));
  }
  return (o as { height?: number }).height ?? map.get(o.pos) ?? 4;
}

/** What happened to a ball in one step of its way, for sounds and for the rules. */
export interface BallWay {
  /** How hard it hit the ground, or something on it (m/s). */
  bounce?: number;
  hit?: 'ground' | 'solid' | 'leaves' | 'pole';
  end?: 'still' | 'lost' | 'in';
}

/** A piece of wall that stands in the way of a ball. */
interface WallObstacle {
  line: Pick<WallPiece, 'a' | 'b'>;
  radius: number;
  height: number;
}

/**
 * Moves a ball on by dt: through the air, off the ground and what stands on it, and rolling until it lies still, is in the
 * water or in the hole. Bots try their shots with this too, and guests move balls on with it between updates.
 */
export function rollBall(w: World, b: Pick<GolfBall, 'pos' | 'y' | 'vel' | 'vy'>, dt: number, hole: Vec2 | null, solids: readonly (Obstacle | WallObstacle)[] = []): BallWay {
  const way: BallWay = {};
  const knock = (hit: BallWay['hit'], bounce: number) => {
    if (bounce > (way.bounce ?? 0)) Object.assign(way, { hit, bounce });
  };
  const n = Math.max(1, Math.ceil((hypot(len(b.vel), b.vy) * dt) / 0.15));
  const h = dt / n;
  const near = [...w.obstaclesNear(b.pos, 1.5), ...solids];
  const trees = w.treesNear(b.pos, 4);
  for (let i = 0; i < n; i++) {
    const before = b.pos;
    b.vy -= GRAVITY * h;
    b.pos = onMap(add(b.pos, scale(b.vel, h)));
    b.y += b.vy * h;

    // Things that stand in the way: off their side, or off their top when it comes from above.
    for (const thing of near) {
      const o = 'line' in thing ? { ...thing, pos: closestOn(thing.line, b.pos) } : thing;
      const r = o.radius + GOLF_BALL_RADIUS;
      if (!within(b.pos, o.pos, r)) continue;
      const top = w.terrainAt(o.pos.x, o.pos.z) + topOf(w, o);
      if (b.y > top) continue;
      if (b.y - b.vy * h >= top && b.vy < 0) {
        knock('solid', -b.vy);
        b.y = top;
        b.vy = Math.max(1, -b.vy * BOUNCE);
        if (len(b.vel) < 1) b.vel = scale(norm(sub(b.pos, o.pos)), 1); // it does not stay up there
        continue;
      }
      const out = norm(sub(before, o.pos));
      const into = b.vel.x * out.x + b.vel.z * out.z;
      if (into < 0) {
        knock('solid', -into);
        b.vel = add(b.vel, scale(out, -(1 + KNOCK) * into));
      }
      b.pos = onMap(add(o.pos, scale(out, r + 0.01)));
    }
    // Leaves slow it down.
    for (const t of trees) {
      if (w.zoneAt(t.pos).streams === 'canyon') continue; // (nothing with a crown like that grows in the desert)
      const r = t.height * (t.blossom ? 0.42 : 0.38);
      const cy = w.terrainAt(t.pos.x, t.pos.z) + t.height * 0.45 + r * 0.7;
      if (hypot(dist(b.pos, t.pos), (b.y - cy) / 0.85) > r) continue;
      knock('leaves', 1);
      const k = Math.exp(-LEAVES * h);
      b.vel = scale(b.vel, k);
      b.vy *= k;
    }

    const ground = w.groundAt(b.pos);
    if (hole) {
      const d = dist(b.pos, hole);
      if (d < GOLF_HOLE && b.y < ground + 0.35 && len(b.vel) < GOLF_HOLE_SPEED) {
        way.end = 'in';
        return way;
      }
      if (d < POLE && b.y < ground + GOLF_POLE_HEIGHT && len(b.vel) >= GOLF_HOLE_SPEED) {
        knock('pole', len(b.vel));
        b.vel = scale(b.vel, 0.12);
      }
    }
    if (w.blocked(b.pos) && b.y <= w.waterLevelAt(b.pos)) {
      way.end = 'lost';
      return way;
    }
    if (b.y > ground) continue;
    // On the ground: bounce, or roll along it.
    b.y = ground;
    const e = 0.4;
    const gx = (w.groundAt(v(b.pos.x + e, b.pos.z)) - w.groundAt(v(b.pos.x - e, b.pos.z))) / (2 * e);
    const gz = (w.groundAt(v(b.pos.x, b.pos.z + e)) - w.groundAt(v(b.pos.x, b.pos.z - e))) / (2 * e);
    const l = Math.sqrt(1 + gx * gx + gz * gz);
    const into = (b.vy - b.vel.x * gx - b.vel.z * gz) / l;
    const bounces = into < -SOFT;
    const back = into < 0 ? -(1 + (bounces ? BOUNCE : 0)) * into : 0;
    let vx = b.vel.x - (back * gx) / l;
    let vz = b.vel.z - (back * gz) / l;
    b.vy += back / l;
    if (bounces) {
      knock('ground', -into);
      vx *= SKID;
      vz *= SKID;
    } else {
      if (hole && within(b.pos, hole, GOLF_BOWL)) {
        const to = norm(sub(hole, b.pos));
        const pull = BOWL_PULL + BOWL_MORE * (1 - dist(b.pos, hole) / GOLF_BOWL) ** 3;
        vx += to.x * pull * h;
        vz += to.z * pull * h;
      }
      const speed = hypot(vx, vz);
      const slower = Math.max(0, speed - ROLL * h);
      if (slower === 0) {
        b.vel = v(0, 0);
        b.vy = 0;
        way.end = 'still';
        return way;
      }
      vx *= slower / speed;
      vz *= slower / speed;
      b.vy = vx * gx + vz * gz;
    }
    b.vel = v(vx, vz);
  }
  return way;
}

/** Where a shot goes with nobody in the way: its path, and how it ends. For bots, and the dots that show where you aim. */
export function tryShot(w: World, from: Vec2, shot: GolfShot, hole: Vec2 | null, opts: { dt?: number; flightOnly?: boolean } = {}): { path: { pos: Vec2; y: number }[]; end: 'still' | 'lost' | 'in' } {
  const { flat, up } = shotSpeed(shot);
  const b = { pos: from, y: w.groundAt(from) + 0.02, vel: scale(fromHeading(shot.aim), flat), vy: up };
  const dt = opts.dt ?? 1 / 30;
  const path = [{ pos: b.pos, y: b.y }];
  for (let t = 0; t < ROLL_LIMIT; t += dt) {
    const way = rollBall(w, b, dt, hole);
    path.push({ pos: b.pos, y: b.y });
    if (way.end) return { path, end: way.end };
    if (opts.flightOnly && (way.hit === 'ground' || way.hit === 'solid')) break;
  }
  return { path, end: 'still' };
}

const unit = (x: unknown, max: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(max, x)) : 0);

export class GolfRules extends OnSim {
  static readonly lists = {
    golfBalls: 'copied',
    golfCourses: 'shared',
  } as const;
  static readonly ids = {
    nextGolfBallId: (sim: Sim) => sim.golfBalls.map((b) => b.id),
    nextGolfCourseId: (sim: Sim) => sim.golfCourses.map((c) => c.id),
  };
  static readonly orders = {
    /** Holding a swing back: how hard and how high it is by now. */
    golfCharge: (x: unknown) => {
      const s = x as Partial<GolfShot> | undefined;
      return s && typeof s === 'object' ? { power: unit(s.power, 1), loft: unit(s.loft, GOLF_LOFT_MAX) } : undefined;
    },
    /** Letting go. */
    golfHit: (x: unknown) => {
      const s = x as Partial<GolfShot> | undefined;
      return s && typeof s === 'object' && typeof s.aim === 'number' && Number.isFinite(s.aim) ? { power: unit(s.power, 1), loft: unit(s.loft, GOLF_LOFT_MAX), aim: s.aim } : undefined;
    },
  };

  readonly golfBalls: GolfBall[] = [];
  readonly golfCourses: GolfCourse[] = [];
  nextGolfBallId = 1;
  nextGolfCourseId = 1;
  golfRng!: Rng;

  /** The tees, as the game starts. */
  setUpGolf(this: Sim, seed: number, opts: SimOptions) {
    // Its own random numbers, so that golf changes nothing else in a game.
    this.golfRng = new Rng(seed * 86028121 + 71);
    for (const { zone, region, home } of this.world.regions) {
      for (let i = 0; i < (opts.golf ?? zone.games.golf ?? 0); i++) {
        const course: GolfCourse = {
          id: this.nextGolfCourseId, ...(region === undefined ? {} : { strip: region }), tee: v(0, 0), flag: v(0, 0),
          hole: 1, phase: 'open', since: 0, startAt: 0, endsAt: null, finished: [], last: null,
        };
        if (!this.moveTee(course, home && i === 0 ? this.world.spawnPoint : null)) continue;
        this.nextGolfCourseId++;
        this.golfCourses.push(course);
      }
    }
  }

  // ---- where the course goes ----

  /** Whether a tee or a flag can stand here: dry, flat and open ground, away from other things to do. */
  private golfGround(this: Sim, p: Vec2): boolean {
    const w = this.world;
    if (w.streamDistAt(p) < STREAM_HALF_WIDTH + 6 || w.obstaclesNear(p, 3.5, true).length || w.bushesNear(p, 2.5, true).length) return false;
    const h = w.terrainAt(p.x, p.z);
    for (let k = 0; k < 8; k++) {
      const q = add(p, scale(fromHeading((k * Math.PI) / 4), 3));
      if (Math.abs(w.terrainAt(q.x, q.z) - h) > 0.75) return false;
    }
    return (
      !this.wallNear(p, 9) && !this.walledIn(p) &&
      !this.shacks.some((s) => within(s.pos, p, 9)) && !this.decorNear(p, 4).length && !this.totems.some((t) => within(t.pos, p, 7)) && !this.fields.some((f) => within(f.arena.center, p, f.arena.radius + 3)) &&
      !this.golfCourses.some((c) => within(c.tee, p, 12) || within(c.flag, p, 12))
    );
  }

  /** Whether a tee or a flag stands within this many meters: nobody can build there. */
  golfHere(this: Sim, p: Vec2, room: number): boolean {
    return this.golfCourses.some((c) => within(c.tee, p, room) || within(c.flag, p, room));
  }

  /** A spot for a flag, GOLF_MIN to GOLF_MAX meters from the tee: null if there is none. */
  private flagFrom(this: Sim, tee: Vec2, strip?: number): Vec2 | null {
    for (let i = 0; i < 400; i++) {
      const p = this.world.pointNear(this.golfRng, tee, GOLF_MIN, GOLF_MAX, strip);
      // (Where nothing fits around the tee, the spot may be anywhere.)
      const d = dist(tee, p);
      if (d >= GOLF_MIN && d <= GOLF_MAX && this.golfGround(p)) return p;
    }
    return null;
  }

  /** Moves the tee somewhere else (near a spot, if given), with a new flag. False if there is no room anywhere. */
  private moveTee(this: Sim, c: GolfCourse, near: Vec2 | null): boolean {
    const w = this.world;
    for (let i = 0; i < 400; i++) {
      const tee = near && i < 100 ? w.pointNear(this.golfRng, near, 15, 50, c.strip) : w.pointIn(this.golfRng, c.strip);
      if ((!near && this.golfCourses.includes(c) && within(tee, c.tee, GOLF_AWAY)) || !this.golfGround(tee)) continue;
      const flag = this.flagFrom(tee, c.strip);
      if (!flag) continue;
      Object.assign(c, { tee, flag, hole: 1 });
      return true;
    }
    return false;
  }

  /** The tee opens for the next hole. */
  private openTee(this: Sim, c: GolfCourse) {
    Object.assign(c, { phase: 'open', since: this.time, startAt: 0, endsAt: null, finished: [] });
  }

  // ---- playing a hole ----

  courseOf(this: Sim, b: GolfBall): GolfCourse | undefined {
    return this.golfCourses.find((c) => c.id === b.course);
  }

  /** The ball of a player, if they are playing. */
  golfBallOf(this: Sim, p: Player): GolfBall | undefined {
    return this.golfBalls.find((b) => b.owner === p.id);
  }

  /** The tee where a player can take a ball now, if any. Not once a ball is in: that hole is as good as over. */
  teeFor(this: Sim, p: Player): GolfCourse | undefined {
    if (p.ghost || p.bones || p.ride || p.action) return undefined;
    return this.golfCourses.find((c) => within(p.pos, c.tee, GOLF_TEE_REACH) && c.endsAt === null && !this.golfBalls.some((b) => b.owner === p.id && b.course === c.id));
  }

  /** The next free place for a ball at the tee: the middle first, then left and right of it, all as far from the flag. */
  private teeSpot(this: Sim, c: GolfCourse): Vec2 {
    const way = heading(sub(c.tee, c.flag));
    const d = dist(c.tee, c.flag);
    const gap = TEE_GAP / d;
    for (let k = 0; k < 24; k++) {
      const side = (k % 2 ? 1 : -1) * Math.ceil(k / 2);
      const p = onMap(add(c.flag, scale(fromHeading(way + side * gap), d)));
      if (this.world.blocked(p) || this.world.obstaclesNear(p, 0.7).length || this.golfBalls.some((b) => within(b.pos, p, TEE_GAP * 0.6))) continue;
      return p;
    }
    return { ...c.tee };
  }

  /** Takes a ball at a tee: the first one there starts the countdown for everyone. */
  takeGolfBall(this: Sim, p: Player, c: GolfCourse) {
    const old = this.golfBallOf(p);
    if (old) this.golfBalls.splice(this.golfBalls.indexOf(old), 1);
    if (c.phase === 'open') {
      c.phase = 'countdown';
      c.startAt = this.time + GOLF_COUNTDOWN;
      c.last = null;
    }
    const pos = this.teeSpot(c);
    this.golfBalls.push({
      id: this.nextGolfBallId++, course: c.id, owner: p.id, pos, y: this.world.groundAt(pos), vel: v(0, 0), vy: 0, state: 'still', strokes: 0, from: pos,
      hitAt: Math.max(this.time, c.startAt), hitBy: p.id,
    });
    p.pickTarget = null;
    p.pickProgress = 0;
    this.log('golfTee', `${p.name} takes a golf ball`, 'info', [p.id], c.tee);
  }

  /** A ball is in: its owner is paid by how many were in before them. */
  private finishBall(this: Sim, c: GolfCourse, b: GolfBall) {
    const p = this.player(b.owner);
    if (!p) return;
    const place = c.finished.length;
    const pays = this.payAt(c.flag).golf;
    const pay = pays[Math.min(place, pays.length - 1)];
    this.award(p, pay);
    c.finished.push({ player: p.id, name: p.name, strokes: b.strokes, time: Math.round((this.time - c.startAt) * 10) / 10, pay });
    if (c.endsAt === null) c.endsAt = this.time + GOLF_LAST_CALL;
    this.log('golfIn', `${p.name} is ${['first', 'second', 'third'][place] ?? `number ${place + 1}`} in the hole, in ${b.strokes} stroke${b.strokes === 1 ? '' : 's'} (+${pay})`, 'good', [p.id], c.flag);
  }

  /** The hole is over: its flag is the next tee, unless this was the last one here. */
  private endHole(this: Sim, c: GolfCourse) {
    for (let i = this.golfBalls.length - 1; i >= 0; i--) if (this.golfBalls[i].course === c.id) this.golfBalls.splice(i, 1);
    c.last = { at: this.time, finished: c.finished };
    const was = c.flag;
    const flag = c.hole < GOLF_HOLES && c.finished.length ? this.flagFrom(c.flag, c.strip) : null;
    if (flag) Object.assign(c, { tee: c.flag, flag, hole: c.hole + 1 });
    else this.moveTee(c, null);
    this.log('golfEnd', flag ? 'The hole is over: its flag is the next tee' : 'The hole is over: the tee moved somewhere else', 'info', c.last.finished.map((f) => f.player), was);
    this.openTee(c);
  }

  private stepCourse(this: Sim, c: GolfCourse) {
    if (c.phase === 'open') {
      if (this.time - c.since < GOLF_IDLE) return;
      this.moveTee(c, null);
      c.last = null;
      this.openTee(c);
      return;
    }
    const balls = this.golfBalls.filter((b) => b.course === c.id);
    if (c.phase === 'countdown') {
      if (!balls.length) this.openTee(c);
      else if (this.time >= c.startAt) {
        c.phase = 'play';
        this.log('golfStart', 'Tee off!', 'info', balls.map((b) => b.owner), c.tee);
      }
      return;
    }
    const over = balls.every((b) => b.state === 'in') || this.time >= (c.endsAt ?? c.startAt + GOLF_LIMIT);
    if (over) this.endHole(c);
  }

  /** The courses, and every ball on them. */
  stepGolf(this: Sim, dt: number) {
    for (let i = this.golfBalls.length - 1; i >= 0; i--) {
      const b = this.golfBalls[i];
      const c = this.courseOf(b);
      const gone = !c || (b.state !== 'in' && !this.player(b.owner));
      const left = b.state === 'still' && this.time - b.hitAt > GOLF_GIVE_UP;
      if (left) this.log('golfOut', `${this.player(b.owner)?.name ?? 'Someone'} left their golf ball`, 'info', [b.owner], b.pos);
      if (gone || left) {
        this.golfBalls.splice(i, 1);
        continue;
      }
      if (b.state === 'lost' && this.time >= b.backAt!) {
        b.state = 'still';
        b.pos = { ...b.from };
        b.y = this.world.groundAt(b.pos);
        b.hitAt = this.time;
      } else if (b.state === 'moving') {
        const { end } = this.stepGolfBall(b, c.flag, dt);
        if (end === 'in') this.finishBall(c, b);
        else if (end === 'lost') {
          b.backAt = this.time + GOLF_LOST_SECONDS;
          this.log('golfLost', `${this.player(b.owner)!.name}'s ball is gone: it comes back where it was hit from`, 'bad', [b.owner], b.pos);
        }
      }
    }
    for (const c of this.golfCourses) this.stepCourse(c);
  }

  /** The ball a player can swing at right now, if any: their own, lying still within reach. (Before tee-off you can swing back already.) */
  hittableBall(this: Sim, p: Player): GolfBall | undefined {
    if (p.ghost || p.bones || p.ride || p.kite !== null || p.crate !== null || this.isStunned(p) || !this.golfBalls.length) return undefined;
    return this.golfBalls.find((b) => b.owner === p.id && b.state === 'still' && within(b.pos, p.pos, GOLF_REACH));
  }

  /** What a player does with their swing this tick (see PlayerInput). */
  stepSwing(this: Sim, p: Player, input: { golfCharge?: Omit<GolfShot, 'aim'>; golfHit?: GolfShot; aim?: number }, dt: number) {
    const { golfCharge: charge, golfHit: hit } = input;
    if (!charge && !hit) return;
    const ball = this.hittableBall(p);
    const swinging = p.action?.kind === 'golf' && !p.action.step ? p.action : null;
    if (!ball || (p.action && !swinging)) return;
    if (hit) {
      if (!swinging) return; // it was broken off, or never held back
      if (this.courseOf(ball)?.phase !== 'play') {
        p.action = null; // too early
        return;
      }
      // (A guest's swing takes a moment to get here, so a little more than the time it was held.)
      const power = Math.min(hit.power, (this.time - swinging.start + 0.25) / GOLF_CHARGE);
      this.hitBall(p, ball, { ...hit, power });
      return;
    }
    if (!swinging) {
      p.pickTarget = null;
      p.pickProgress = 0;
      p.combo = null;
    }
    p.action = { kind: 'golf', start: swinging?.start ?? this.time, end: this.time + 0.3, power: charge!.power };
    if (input.aim === undefined) return;
    p.facing = input.aim;
    // Step up to the ball, and around it with the aim.
    const dir = fromHeading(input.aim);
    const stance = add(ball.pos, add(scale(dir, -STANCE_AHEAD), scale(v(dir.z, -dir.x), STANCE_SIDE)));
    const step = clampLen(sub(stance, p.pos), 4 * dt);
    this.moveBy(p, step);
  }

  hitBall(this: Sim, p: Player, b: GolfBall, shot: GolfShot) {
    const { flat, up } = shotSpeed(shot);
    p.facing = shot.aim;
    p.action = { kind: 'golf', start: this.time, end: this.time + GOLF_FOLLOW, step: 1, power: shot.power };
    p.readyAt = Math.max(p.readyAt, this.time + GOLF_FOLLOW);
    b.from = { ...b.pos };
    b.vel = scale(fromHeading(shot.aim), flat);
    b.vy = up;
    b.state = 'moving';
    b.strokes++;
    b.hitAt = this.time;
    b.hitBy = p.id;
    this.log('golfHit', `${p.name} hits the ball${shot.power > 0.9 ? ' hard' : ''}`, 'info', [p.id], b.pos, b.y);
  }

  /** What a ball bounces off besides trees and boulders: buildings, posts and totems. */
  golfSolids(this: Sim, near: Vec2): (Obstacle | WallObstacle)[] {
    const out: (Obstacle | WallObstacle)[] = this.shacks.filter((s) => within(s.pos, near, 12)).map(shackBody);
    for (const f of this.fields) if (within(f.arena.center, near, 5)) out.push({ pos: f.arena.center, radius: 0.4 });
    for (const t of this.totems) if (within(t.pos, near, 5)) out.push({ pos: t.pos, radius: 0.5 });
    for (const d of this.decorNear(near, 5)) {
      const { radius, height } = decorSpec(d.kind);
      if (radius) out.push({ pos: d.pos, radius, height } as Obstacle);
    }
    if (this.walls.length) for (const w of this.wallNet.near(near, 5)) if (!w.ajar) out.push({ line: w, radius: WALL_HALF, height: WALL_HEIGHT });
    return out;
  }

  /** Off the body of whoever stands in its way. */
  private bounceOffPlayers(this: Sim, b: GolfBall) {
    for (const q of this.players) {
      if (q.ghost || q.ride || !within(q.pos, b.pos, PLAYER_RADIUS + GOLF_BALL_RADIUS) || (q.id === b.hitBy && this.time - b.hitAt < 0.4)) continue;
      const feet = this.footing(q);
      if (b.y > feet + 1.8 || b.y < feet - 0.3) continue;
      const out = norm(sub(b.pos, q.pos));
      const into = b.vel.x * out.x + b.vel.z * out.z;
      if (into >= -0.5) continue;
      b.vel = add(b.vel, scale(out, -(1 + BODY_KNOCK) * into));
      this.log('golfBounce', `${this.player(b.owner)?.name ?? 'Someone'}'s ball bounces off ${q.name}`, 'info', [b.owner, q.id], b.pos, b.y);
    }
  }

  /** Into another ball: that one takes over most of the speed. */
  private knockBalls(this: Sim, b: GolfBall) {
    for (const o of this.golfBalls) {
      if (o === b || (o.state !== 'still' && o.state !== 'moving') || !within(o.pos, b.pos, GOLF_BALL_HIT) || Math.abs(o.y - b.y) > GOLF_BALL_HIT) continue;
      if (this.time - b.hitAt < 0.1) continue; // (it was lying next to it)
      const to = norm(sub(o.pos, b.pos));
      const into = (b.vel.x - o.vel.x) * to.x + (b.vel.z - o.vel.z) * to.z;
      if (into <= 0.3) continue;
      if (o.state === 'still') {
        o.from = { ...o.pos };
        o.state = 'moving';
      }
      o.hitAt = this.time;
      o.hitBy = b.owner;
      o.vel = add(o.vel, scale(to, into * BALL_KNOCK));
      o.vy = Math.max(o.vy, into * 0.15);
      b.vel = add(b.vel, scale(to, -into * BALL_KNOCK));
      this.log('golfClack', `${this.player(b.owner)?.name ?? 'Someone'} hit ${this.player(o.owner)?.name ?? 'someone'}'s ball away`, 'info', [b.owner, o.owner], o.pos, o.y);
    }
  }

  /** Moves one ball on. */
  stepGolfBall(this: Sim, b: GolfBall, hole: Vec2 | null, dt: number): BallWay {
    const way = rollBall(this.world, b, dt, hole, this.golfSolids(b.pos));
    if (way.end === undefined && this.time - b.hitAt > ROLL_LIMIT) way.end = 'still';
    // In a town that is closed to its owner it is as good as in the water.
    const owner = way.end === 'still' ? this.player(b.owner) : undefined;
    if (owner && !this.canGetTo(owner, b.pos)) way.end = 'lost';
    if (way.end) {
      b.state = way.end;
      b.vel = v(0, 0);
      b.vy = 0;
    } else {
      this.bounceOffPlayers(b);
      this.knockBalls(b);
    }
    if (way.hit && way.hit !== 'leaves' && way.bounce! > 2) this.log('golfBounce', way.hit === 'pole' ? 'A ball hits the flag pole' : 'A ball bounces', 'info', [b.owner], b.pos, b.y);
    return way;
  }
}
