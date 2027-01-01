/** Herding deer (the numbers are in ../herding.ts). */
import {
  alive,
  calm,
  CORNER_GAP,
  CORNER_GAP_HARD,
  CORNER_SLACK,
  CORNER_SLACK_HARD,
  DART_MAX,
  DART_MIN,
  DART_PANIC,
  DART_PAUSE,
  DART_PRESSED,
  DART_SPEED,
  Deer,
  DEER_ALARM,
  DEER_AWARE,
  DEER_GONE_SECONDS,
  DEER_HEIGHT,
  DEER_HIT_RADIUS,
  DEER_REACT,
  DEER_RUN,
  DEER_SPEED,
  DEER_STARTLE,
  DEER_STILL,
  deerHears,
  deerSightRange,
  deerWatches,
  dodge,
  DODGE_HOP,
  DODGE_LAND,
  DODGE_NOTICE,
  DODGE_REACT,
  DODGE_REACT_CALM,
  DODGE_SPEED,
  headingVec,
  HERD_COUNT,
  HERD_DELAY,
  HERD_INLAND,
  HERD_SIZE,
  HERD_SPREAD,
  HERD_TURN,
  HERD_WAY_MAX,
  HERD_WAY_MIN,
  herdSite,
  HOP_SPEED,
  POINT_BLANK_AIM,
  sureHit,
  VOLLEY_SECONDS,
  widestGap,
} from '../herding';
import {
  add,
  dist,
  dot,
  fromHeading,
  heading,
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
import { WALL_HALF } from '../walls';
import type { Sim, SimOptions } from '../sim';
import { Arrow, ARROW_GRAVITY, ARROW_SPEED } from './combat';
import { OnSim } from './onSim';
import type { Player } from './types';

export class HerdRules extends OnSim {
  static readonly lists = {
    deer: 'glided',
  } as const;
  static readonly ids = {
    nextDeerId: (sim: Sim) => sim.deer.map((d) => d.id),
  };

  static readonly kept = ['herdBackAt'];

  /** The deer of all herds (see herding.ts). */
  readonly deer: Deer[] = [];
  /** When each herd that was killed comes back somewhere else, by herd number. */
  readonly herdBackAt = new Map<number, number>();
  /** Which way each herd faces, and until when. */
  readonly herdWays = new Map<number, { way: number; until: number }>();
  /** Whose arrows each deer dodged lately, and when: they share in the pay. */
  readonly volleys = new Map<number, Map<number, number>>();
  nextDeerId = 1;
  herdRng!: Rng;
  /** How many herds this game has. */
  herdCount!: number;
  /** The strip of the world each herd belongs to, by herd number less one: in a mixed world it comes back in its own zone. */
  herdStrips!: number[];

  /** How many herds this game has. */
  setUpHerds(this: Sim, seed: number, opts: SimOptions) {
    this.herdRng = new Rng(seed * 122949823 + 53);
    this.herdStrips = this.world.strips.flatMap((zone, k) => Array.from({ length: opts.herds ?? zone.games.herds ?? HERD_COUNT }, () => k));
    this.herdCount = this.herdStrips.length;
  }

  /** Whether a player sees a deer: the living do, from further than a flower. */
  canSeeDeer(this: Sim, p: Player, d: Deer): boolean {
    return !p.ghost && (dist(p.pos, d.pos) <= deerSightRange(p.skills) || this.spies(p, d.pos));
  }

  /** The deer an arrow from right by it goes for: the one nearest to the line of the shot. */
  pointBlank(this: Sim, p: Player): Deer | undefined {
    let best: Deer | undefined;
    let off = POINT_BLANK_AIM;
    const dir = fromHeading(p.facing);
    for (const d of this.deer) {
      if (!alive(d) || !within(p.pos, d.pos, sureHit(d, this.challenged(d.pos)))) continue;
      const rel = sub(d.pos, p.pos);
      const side = Math.abs(rel.x * dir.z - rel.z * dir.x);
      if (dot(rel, dir) <= 0 || side > off) continue;
      best = d;
      off = side;
    }
    return best;
  }

  /** An arrow that hits a deer kills it. A stone only makes it run, and the herd with it, away from who slung it. */
  shotHitsDeer(this: Sim, a: Arrow, ground: number): boolean {
    if (a.y > ground + DEER_HEIGHT) return false;
    const d = this.deer.find((x) => alive(x) && dist(x.pos, a.pos) <= DEER_HIT_RADIUS);
    const by = d && this.player(a.owner);
    if (!d || !by) return false;
    if (a.stone) this.startleHerd(d, heading(sub(d.pos, by.pos)));
    else this.killDeer(by, d);
    return true;
  }

  /** Moves the deer, clears away dead ones, and brings a new herd some time after the last of one died. */
  stepHerds(this: Sim, dt: number) {
    const { deer, time } = this;
    for (let i = deer.length - 1; i >= 0; i--) {
      const d = deer[i];
      if (alive(d) || time - d.until <= DEER_GONE_SECONDS) continue;
      deer.splice(i, 1);
      this.volleys.delete(d.id);
    }
    for (let herd = 1; herd <= this.herdCount; herd++) {
      if (deer.some((d) => d.herd === herd && alive(d))) this.herdBackAt.delete(herd);
      else if (!this.herdBackAt.has(herd)) this.herdBackAt.set(herd, time + (this.nextDeerId > (herd - 1) * HERD_SIZE + 1 ? HERD_DELAY : 0)); // (the first herds come at once)
      if (time >= (this.herdBackAt.get(herd) ?? Infinity)) this.addHerd(herd);
    }
    if (!deer.length) return;
    const living = this.players.filter((p) => !p.ghost);
    // A stone does them no harm: they do not dodge it.
    const shots = this.arrows.filter((a) => !a.stone).map((a) => ({ ...a, speed: a.speed ?? ARROW_SPEED }));
    for (const d of deer) if (alive(d)) this.stepDeer(d, dt, living, shots);
  }

  /** A new herd, where nobody is (or at a given place). */
  addHerd(this: Sim, herd: number, at?: Vec2) {
    const w = this.world;
    const rng = this.herdRng;
    const living = this.players.filter((p) => !p.ghost).map((p) => p.pos);
    const others = this.deer.filter(alive).map((d) => d.pos);
    const region = w.mixed ? this.herdStrips[herd - 1] : undefined;
    const c = at ?? herdSite(rng, w.halfSize, (r, c, a, b) => w.findLand(r, c, a, b, region), (p) => w.inlandAt(p) > HERD_INLAND && !this.nearInteraction(p) && !this.inArena(p) && !this.walledIn(p), living, others);
    if (!c) return;
    this.herdBackAt.delete(herd);
    for (let i = 0; i < HERD_SIZE; i++) {
      this.deer.push({ id: this.nextDeerId++, herd, pos: w.findLand(rng, c, 0, HERD_SPREAD), vel: v(0, 0), facing: this.herdWay(herd) + rng.range(-HERD_TURN, HERD_TURN), state: 'graze', until: this.time + rng.range(0, 4), ran: 0, wary: 0 });
    }
  }

  stepDeer(this: Sim, d: Deer, dt: number, living: Player[], shots: (Arrow & { speed: number })[]) {
    const { time, herdRng: rng } = this;
    // An arrow about to hit: hop aside, unless it is still in the last hop or just landed.
    if (d.state === 'dodge') {
      if (time >= d.until - DODGE_LAND) d.vel = v(0, 0);
      this.moveDeer(d, dt);
      if (time < d.until) return;
      this.startle(d);
    }
    const near = shots.filter((a) => {
      if (dist(a.pos, d.pos) > a.speed * DODGE_NOTICE + 1) return false;
      const t = dist(a.pos, d.pos) / a.speed;
      const y = a.y + a.vy * t - 0.5 * ARROW_GRAVITY * t * t - this.world.groundAt(d.pos);
      return y > -0.5 && y < DEER_HEIGHT + 0.5;
    });
    const hard = this.challenged(d.pos);
    const [corner, slack] = hard ? [CORNER_GAP_HARD, CORNER_SLACK_HARD] : [CORNER_GAP, CORNER_SLACK];
    const hop = near.length ? dodge(d.pos, near, calm(d) && !hard ? DODGE_REACT_CALM : DODGE_REACT) : undefined;
    if (hop) {
      if (!this.volleys.has(d.id)) this.volleys.set(d.id, new Map());
      for (const a of near) this.volleys.get(d.id)!.set(a.owner, time);
      d.state = 'dodge';
      d.until = time + DODGE_HOP + DODGE_LAND;
      d.vel = scale(hop.way, DODGE_SPEED);
      // Afterwards it runs on the way the arrow went: away from the archer.
      d.facing = heading(hop.shot.dir);
      return;
    }

    const around = living.filter((p) => within(p.pos, d.pos, DEER_AWARE)).map((p) => p.pos);
    const close = around.some((p) => dist(p, d.pos) <= DEER_ALARM);
    if (calm(d)) {
      const seen = living.filter((p) => deerWatches(d, p, hard));
      if (!seen.length) d.wary = 0;
      else if (seen.some((p) => len(p.vel) > DEER_STILL || p.jumpY > 0)) d.wary += dt;
      const gap = widestGap(d.pos, around);
      // Surrounded, it has nowhere to go: it stays until someone comes close.
      if (gap && (living.some((p) => deerHears(d, p)) || (d.wary >= DEER_REACT && gap.width >= corner))) this.startleHerd(d, gap.way);
    }
    if (d.state === 'flee' || d.state === 'cornered') {
      const gap = widestGap(d.pos, around);
      if (gap && gap.width < corner + (d.state === 'cornered' ? slack : 0)) {
        // No way out: it darts about, unless they stopped short of it.
        if (close) this.dart(d, around);
        else this.calm(d);
      } else {
        if (d.state === 'cornered') this.startle(d);
        if (gap) d.facing = gap.way;
        if (d.ran >= DEER_RUN && !close && !this.world.blocked(d.pos)) this.calm(d);
        else {
          d.vel = headingVec(d.facing, DEER_SPEED);
          d.ran += DEER_SPEED * dt;
        }
      }
    } else if (time >= d.until) {
      const way = this.herdWay(d.herd) + rng.range(-HERD_TURN, HERD_TURN);
      if (d.state === 'hop') {
        this.calm(d);
        d.facing = way;
      } else {
        // A hop: the way the herd faces, but back to the others when it strays.
        const mates = this.deer.filter((m) => m.herd === d.herd && m !== d && alive(m));
        const mate = mates.length ? mates[rng.int(0, mates.length)] : undefined;
        const stray = mate && dist(mate.pos, d.pos) > HERD_SPREAD * 1.5;
        d.facing = stray ? heading(sub(mate.pos, d.pos)) + rng.range(-0.4, 0.4) : way;
        d.state = 'hop';
        d.until = time + (stray ? rng.range(1, 2) : rng.range(0.4, 0.9));
        d.vel = headingVec(d.facing, HOP_SPEED);
      }
    }
    this.moveDeer(d, dt);
  }

  /** A cornered deer keeps darting to where it has the most room, stopping for a moment in between if nobody is right there. */
  dart(this: Sim, d: Deer, around: Vec2[]) {
    const { time, herdRng: rng } = this;
    const fresh = d.state !== 'cornered';
    d.state = 'cornered';
    if (!fresh && time < d.until) return;
    const pressed = around.some((p) => dist(p, d.pos) < DART_PRESSED);
    if (!fresh && !pressed && (d.vel.x || d.vel.z)) {
      d.vel = v(0, 0);
      d.until = time + rng.range(0, DART_PAUSE);
      return;
    }
    let best = -Infinity;
    for (let i = 0; i < 10; i++) {
      const way = rng.range(-Math.PI, Math.PI);
      const far = rng.range(DART_MIN, DART_MAX);
      const to = onMap(add(d.pos, headingVec(way, far)));
      if (this.world.blocked(to)) continue;
      const room = Math.min(...around.map((p) => dist(p, to))) + rng.range(0, DART_PANIC);
      if (room <= best) continue;
      best = room;
      d.facing = way;
      d.vel = headingVec(way, DART_SPEED);
      d.until = time + far / DART_SPEED;
    }
  }

  /** Which way a herd faces while it grazes. */
  herdWay(this: Sim, herd: number): number {
    let w = this.herdWays.get(herd);
    if (!w || this.time >= w.until) {
      // (Close to the sea it goes back inland: frightened herds end up on the shore, where nobody looks for them.)
      const one = this.deer.find((d) => d.herd === herd && alive(d));
      const shore = one && this.world.inlandAt(one.pos) < HERD_INLAND;
      const inland = shore ? heading(sub(this.world.middleOf(this.world.stripAt(one.pos)), one.pos)) : 0;
      const turn = shore ? 0.6 : Math.PI;
      w = { way: inland + this.herdRng.range(-turn, turn), until: this.time + this.herdRng.range(HERD_WAY_MIN, HERD_WAY_MAX) };
      this.herdWays.set(herd, w);
    }
    return w.way;
  }

  /** A startled deer takes along those around it. */
  startleHerd(this: Sim, d: Deer, way: number) {
    for (const m of this.deer) if (m.herd === d.herd && (m === d || ((m.state === 'graze' || m.state === 'hop') && within(m.pos, d.pos, DEER_STARTLE)))) this.startle(m, way);
  }

  startle(this: Sim, d: Deer, way = d.facing) {
    this.herdWays.delete(d.herd);
    d.state = 'flee';
    d.facing = way;
    d.ran = 0;
    d.wary = 0;
  }

  calm(this: Sim, d: Deer) {
    d.state = 'graze';
    d.vel = v(0, 0);
    d.ran = 0;
    d.until = this.time + this.herdRng.range(1, 5);
  }

  /** Deer leap over streams when they run, but go around trees, boulders and shacks. */
  moveDeer(this: Sim, d: Deer, dt: number) {
    if (!d.vel.x && !d.vel.z) return;
    const to = onMap(add(d.pos, scale(d.vel, dt)));
    if (d.state === 'hop' && this.world.blocked(to)) {
      this.calm(d);
      return;
    }
    d.pos = this.alongWalls(d.pos, to, 0.45 + WALL_HALF);
    const solid = [...this.world.obstaclesNear(to, 0.5), ...this.shacks.map(shackBody)];
    for (const o of solid) {
      const r = o.radius + 0.45;
      const off = sub(d.pos, o.pos);
      if (len(off) >= r) continue;
      // Pushed out, and a little sideways, so it does not run on the spot against a trunk.
      const out = norm(add(off, scale(norm(v(-d.vel.z, d.vel.x)), dot(off, v(-d.vel.z, d.vel.x)) >= 0 ? 0.2 : -0.2)));
      d.pos = onMap(add(o.pos, scale(out, r)));
    }
  }

  /** A deer is killed: everyone close by gets the pay, and so do the archers whose arrows it just dodged. */
  killDeer(this: Sim, by: Player, d: Deer) {
    const shots = this.volleys.get(d.id);
    const helpers = this.players.filter(
      (p) => !p.ghost && !p.bones && (p === by || dist(p.pos, d.pos) <= DEER_AWARE || this.time - (shots?.get(p.id) ?? -Infinity) <= VOLLEY_SECONDS),
    );
    d.state = 'dead';
    d.vel = v(0, 0);
    d.until = this.time;
    by.pickTarget = null;
    by.pickProgress = 0;
    const pay = this.coopPay('deer', d.pos);
    for (const p of helpers) this.award(p, pay);
    const others = helpers.length - 1;
    this.log('deer', `${by.name} killed a deer${others ? ` with ${others} other${others === 1 ? '' : 's'}` : ''} (+${pay} each)`, 'good', [by.id, ...helpers.filter((p) => p !== by).map((p) => p.id)], d.pos);
  }
}
