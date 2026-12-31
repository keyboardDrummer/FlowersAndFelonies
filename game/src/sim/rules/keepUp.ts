/** Keep-up: the ball fields. */
import { CROWN_ROOM } from '../crown';
import { PLAYER_RADIUS } from '../constants';
import {
  add,
  dist,
  fromHeading,
  Rng,
  scale,
  sub,
  v,
  Vec2,
  within,
  wrap,
} from '../math';
import {
  extraRoom,
  isShop,
  SHACK_GAP,
  TOWN_REACH,
} from '../shacks';
import type { Sim, SimOptions } from '../sim';
import { Arena } from '../world';
import { OnSim } from './onSim';
import type { Player } from './types';

/**
 * Keep-up: balls must be kept in the air. You touch a ball only by jumping into it, one
 * ball per jump, and it flies on where you face, too far to reach yourself, so scoring
 * always takes someone else to catch it. A post holds a reserve of balls and hands them
 * out one at a time; a crowd can keep several up at once. An empty post moves elsewhere.
 */
export const BALL_FIELDS = 6;
/** Radius of the open ground around a keep-up post. */
export const BALL_FIELD_RADIUS = 13;
/** How far a touched ball flies before it comes down to catching height. */
export const BALL_PASS_DIST = 12;
/** Seconds from a touch until the ball is back at catching height (for a ball sent the full pass distance). */
export const BALL_FLIGHT = 1.9;
export const BALL_GRAVITY = 8;
/**
 * A bounce is never quite clean: it veers up to this many radians off the facing,
 * and flies up to this share shorter or longer, so the catcher has to read it.
 */
export const BALL_SCATTER_ANGLE = 0.4;
export const BALL_SCATTER_DIST = 0.33;
/** Height above the ground where a ball comes down to be caught (by someone jumping). */
export const BALL_CATCH_HEIGHT = 1.8;
/**
 * A falling ball within this height above the feet and this horizontal distance touches a
 * player, but only one in the air (at least JUMP_MIN_HEIGHT up), and only one ball per jump.
 */
export const BALL_REACH = 2.6;
export const JUMP_MIN_HEIGHT = 0.25;
export const BALL_TOUCH_RADIUS = 0.7;
export const BALL_SERVE_RANGE = 2.4;
/**
 * Every catch pays the passer and the catcher alike. Consecutive catches multiply it,
 * capped so long rallies by good players do not run away with coins.
 */
export const COINS_PER_PASS = 4;
export const MAX_STREAK_MULTIPLIER = 3;
/** Balls a post holds. When they are all used up, the post moves somewhere else. */
export const BALL_RESERVE = 12;
/** Seconds between two balls from the same post. */
export const BALL_DISPENSE_DELAY = 1.2;
/** When there is nowhere for a post to move to, it looks again after this long (seconds). */
const FIELD_RETRY = 5;
/** A tossed ball comes down this far in front of whoever asked for it, this long after. */
export const BALL_TOSS_DIST = 1.2;
export const BALL_TOSS_TIME = 1.1;
export interface Ball {
  id: number;
  pos: Vec2;
  /** Height above sea level. */
  y: number;
  vel: Vec2;
  vy: number;
  /** Who touched it last: they cannot touch it again until someone else has. -1 for a ball just tossed out. */
  lastTouch: number;
  /** Catches in a row so far; the next catch pays ballMultiplier(streak) times. */
  streak: number;
  /** Where it comes down to catching height, worked out when it was touched. */
  target: Vec2;
  /** Coins earned in this rally, per player id. */
  earned: Record<number, number>;
}
/** A keep-up post with open ground around it, and the balls in the air there. */
export interface BallField {
  arena: Arena;
  balls: Ball[];
  /** Balls the post has left to hand out. */
  reserve: number;
  /** The post can hand out the next ball from this time. */
  freeAt: number;
}
/** ×1 for the first catch, ×2 for the second, then ×3 for every catch after that. */
export const ballMultiplier = (streak: number) => Math.min(streak + 1, MAX_STREAK_MULTIPLIER);

export class KeepUpRules extends OnSim {
  static readonly lists = {
    fields: 'shared',
  } as const;
  static readonly ids = {
    nextBallId: (sim: Sim) => sim.fields.flatMap((f) => f.balls.map((b) => b.id)),
  };

  /** Keep-up fields. A post moves somewhere else when its balls run out. */
  readonly fields: BallField[] = [];
  nextBallId = 1;

  /** The ball fields, as the game starts. */
  setUpFields(this: Sim, seed: number, opts: SimOptions) {
    const { world } = this;
    // Keep-up fields draw from their own random numbers, so shoots and totems come out as without them.
    const fieldRng = new Rng(seed * 7919 + 17);
    for (const { zone, region, home } of world.regions) {
      for (let i = 0; i < (opts.ballFields ?? zone.games.ballFields ?? BALL_FIELDS); i++) {
        // The first field is not too far from the start.
        const a = this.findFieldSite(fieldRng, home && i === 0 ? world.spawnPoint : undefined, region);
        if (a) this.fields.push({ arena: a, balls: [], reserve: BALL_RESERVE, freeAt: 0 });
      }
    }
  }

  /** The keep-up field whose post the player stands at, if it can hand out a ball now. */
  servable(this: Sim, p: Player): BallField | undefined {
    if (p.ghost || p.ride) return undefined;
    return this.fields.find(
      (f) => f.reserve > 0 && this.time >= f.freeAt && dist(p.pos, f.arena.center) <= BALL_SERVE_RANGE,
    );
  }

  /** The keep-up field a player is on (with some margin), if any. */
  fieldOf(this: Sim, p: Player): BallField | undefined {
    if (p.ghost) return undefined;
    return this.fields.find((f) => within(p.pos, f.arena.center, f.arena.radius + 4));
  }

  /** Whether a player may touch the ball now: alive, and not the one who touched it last. */
  canTouch(this: Sim, p: Player, b: Ball): boolean {
    return !p.ghost && !p.bones && p.id !== b.lastTouch;
  }

  /**
   * The post tosses a ball up, to come down just in front of whoever asked for it:
   * they jump into it to send it on. Its first touch pays nothing; the catch after it does.
   */
  serve(this: Sim, f: BallField, p: Player) {
    const c = f.arena.center;
    const from = { ...c };
    const y = this.world.groundAt(c) + 2.2;
    const target = wrap(add(p.pos, scale(fromHeading(p.facing), BALL_TOSS_DIST)));
    const ty = this.world.groundAt(target) + BALL_CATCH_HEIGHT;
    const T = BALL_TOSS_TIME;
    const ball: Ball = {
      id: this.nextBallId++,
      pos: from,
      y,
      vel: scale(sub(target, from), 1 / T),
      vy: (ty - y + 0.5 * BALL_GRAVITY * T * T) / T,
      lastTouch: -1,
      streak: 0,
      target,
      earned: {},
    };
    f.balls.push(ball);
    f.reserve--;
    f.freeAt = this.time + BALL_DISPENSE_DELAY;
    p.pickTarget = null;
    p.pickProgress = 0;
    this.log('serve', `${p.name} got a keep-up ball (${f.reserve} left)`, 'info', [p.id], c);
  }

  /**
   * Sends the ball from a point toward a heading, to come down about BALL_PASS_DIST away.
   * The bounce scatters a little in direction and distance; the horizontal speed stays
   * the same, so a longer bounce also stays in the air longer.
   */
  launch(this: Sim, b: Ball, from: Vec2, facing: number) {
    const dir = fromHeading(facing + this.rng.range(-BALL_SCATTER_ANGLE, BALL_SCATTER_ANGLE));
    const d = BALL_PASS_DIST * (1 + this.rng.range(-BALL_SCATTER_DIST, BALL_SCATTER_DIST));
    const target = wrap(add(from, scale(dir, d)));
    const ty = this.world.groundAt(target) + BALL_CATCH_HEIGHT;
    const T = BALL_FLIGHT * (d / BALL_PASS_DIST);
    b.pos = { ...from };
    b.vel = scale(dir, d / T);
    b.vy = (ty - b.y + 0.5 * BALL_GRAVITY * T * T) / T;
    b.target = target;
  }

  stepField(this: Sim, f: BallField, dt: number) {
    for (const b of [...f.balls]) this.stepBall(f, b, dt);
    // Games come and go, but towns stay: a post that something is built next to hands out no more balls, and makes way.
    const built = this.builtOver(f);
    if (built) f.reserve = 0;
    // An empty post moves somewhere else, with a full reserve.
    if (f.reserve <= 0 && f.balls.length === 0 && this.time >= f.freeAt) {
      const a = this.findFieldSite(this.rng, undefined, this.world.regionOf(f.arena.center));
      if (!a) {
        f.freeAt = this.time + FIELD_RETRY;
        return;
      }
      const from = f.arena.center;
      f.arena = a;
      f.reserve = BALL_RESERVE;
      f.freeAt = this.time + BALL_DISPENSE_DELAY;
      this.log('post', `A keep-up post ${built ? 'made way for a building' : 'ran out of balls'} and moved ${Math.round(dist(from, a.center))} m`, 'info', [], a.center);
    }
  }

  stepBall(this: Sim, f: BallField, b: Ball, dt: number) {
    b.pos = wrap(add(b.pos, scale(b.vel, dt)));
    b.y += b.vy * dt - 0.5 * BALL_GRAVITY * dt * dt;
    b.vy -= BALL_GRAVITY * dt;
    // A falling ball touches the nearest player who may touch it and can reach it.
    if (b.vy < 0) {
      let best: Player | undefined;
      let bestD = PLAYER_RADIUS + BALL_TOUCH_RADIUS;
      for (const p of this.players) {
        // Only in the air, and one ball per jump.
        if (!this.canTouch(p, b) || p.jumpY < JUMP_MIN_HEIGHT || p.jumpTouched) continue;
        const d = dist(p.pos, b.pos);
        if (d > bestD) continue;
        const above = b.y - this.world.groundAt(p.pos) - p.jumpY;
        if (above < 0.2 || above > BALL_REACH) continue;
        best = p;
        bestD = d;
      }
      if (best) {
        best.jumpTouched = true;
        this.catchBall(b, best);
        return;
      }
    }
    if (b.y <= this.world.groundAt(b.pos) + 0.15) this.dropBall(f, b);
  }

  /** A catch pays the passer and the catcher the same, then the ball flies on where the catcher faces. */
  catchBall(this: Sim, b: Ball, p: Player) {
    // A ball fresh from the post: the first touch sends it on, and pays nothing yet.
    if (b.lastTouch < 0) {
      b.lastTouch = p.id;
      this.launch(b, p.pos, p.facing);
      this.log('serve', `${p.name} served a keep-up ball`, 'info', [p.id], b.pos);
      return;
    }
    const passer = this.player(b.lastTouch);
    const mult = ballMultiplier(b.streak);
    const pts = this.payAt(b.pos).pass * mult;
    b.streak++;
    this.award(p, pts);
    b.earned[p.id] = (b.earned[p.id] ?? 0) + pts;
    if (passer) {
      this.award(passer, pts);
      b.earned[passer.id] = (b.earned[passer.id] ?? 0) + pts;
    }
    const x = mult > 1 ? ` ×${mult}` : '';
    this.log(
      'pass',
      passer ? `${passer.name} → ${p.name}: +${pts} each${x}` : `${p.name} caught the ball (+${pts})`,
      'good',
      passer ? [p.id, passer.id] : [p.id],
      b.pos,
    );
    b.lastTouch = p.id;
    this.launch(b, p.pos, p.facing);
  }

  dropBall(this: Sim, f: BallField, b: Ball) {
    f.balls.splice(f.balls.indexOf(b), 1);
    const n = b.streak;
    const others = Object.keys(b.earned).map(Number).filter((id) => id !== b.lastTouch);
    this.log(
      'drop',
      n === 0 ? 'A keep-up ball dropped before anyone caught it' : `A keep-up ball dropped after ${n} catch${n === 1 ? '' : 'es'}`,
      'info',
      [b.lastTouch, ...others],
      b.pos,
    );
  }

  /** Whether a building stands right next to the post of a field. */
  builtOver(this: Sim, f: BallField): boolean {
    return this.shacks.some((s) => within(s.pos, f.arena.center, SHACK_GAP + extraRoom(s)));
  }

  /**
   * Open, dry and fairly flat ground with no trees near the post, away from other fields. Also away from towns, and from
   * shops alone, which may become one: a game in the middle of it would be in the way.
   */
  findFieldSite(this: Sim, rng: Rng, near?: Vec2, region?: number): Arena | null {
    const w = this.world;
    const r = BALL_FIELD_RADIUS;
    const lim = w.halfSize - r - 8;
    for (let attempt = 0; attempt < 1500; attempt++) {
      const relax = attempt > 1000;
      const c =
        near && attempt < 500
          ? w.pointNear(rng, near, 25, 70, region)
          : region === undefined
            ? v(rng.range(-lim, lim), rng.range(-lim, lim))
            : w.pointIn(rng, region);
      // (Kept off the edge of a world of one zone, as it always was; a mixed world runs on past it.)
      if (region === undefined && (Math.abs(c.x) > lim || Math.abs(c.z) > lim)) continue;
      if (w.blocked(c) || w.streamDistAt(c) < r * 0.6 || this.shacks.some((s) => within(s.pos, c, isShop(s.kind) || s.kind === 'town' ? TOWN_REACH : SHACK_GAP + extraRoom(s)))) continue;
      if (w.obstaclesNear(c, relax ? 3 : 6).length > 0) continue;
      // A field is open grass: few bushes to run around.
      if (w.bushesNear(c, r * 0.8).length > (relax ? 8 : 2)) continue;
      let lo = Infinity;
      let hi = -Infinity;
      let wet = false;
      for (let k = 0; k < 12; k++) {
        const q = add(c, scale(fromHeading((k / 12) * Math.PI * 2), r * 0.8));
        if (w.isWater(q)) wet = true;
        const h = w.terrainAt(q.x, q.z);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
      if (wet || hi - lo > (relax ? 6 : 3.5)) continue;
      if (this.ranges.some((s) => dist(c, s.arena.center) < s.arena.radius + r + 8)) continue;
      if (this.fields.some((f) => dist(c, f.arena.center) < r * 2 + 30)) continue;
      if (this.crowns.some((h) => dist(c, h.known.pos) < CROWN_ROOM + r)) continue;
      return { id: this.nextArenaId++, center: c, radius: r };
    }
    return null;
  }
}
