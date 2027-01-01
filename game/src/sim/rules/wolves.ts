/** Wolves that attack towns with a stable (the numbers are in ../wolves.ts). */
import { PLAYER_RADIUS } from '../constants';
import {
  add,
  angleDiff,
  dist,
  heading,
  isPos,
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
import { WayField } from '../nav';
import { Shack, shackBody, shackRadius } from '../shacks';
import type { Sim, SimOptions } from '../sim';
import { closestOn, crossing, wallDist } from '../walls';
import {
  HOWL_RANGE,
  prowls,
  Wolf,
  WOLF_BITES,
  WOLF_BOLD,
  WOLF_CHASES,
  WOLF_GRIP,
  WOLF_HEIGHT,
  WOLF_HELPERS,
  WOLF_HIT,
  WOLF_LENGTH,
  WOLF_LETS,
  WOLF_LIES,
  WOLF_LOPES,
  WOLF_LOSES,
  WOLF_RADIUS,
  WOLF_ROOM,
  WOLF_SCARED,
  WOLF_SIGHT,
  WOLF_SIGHT_SNEAK,
  WOLF_TEARS,
  WOLF_WAYS,
  WolfPack,
  WOLVES_EACH,
  WOLVES_EVERY,
  WOLVES_FIRST,
  WOLVES_FROM,
  WOLVES_RUN,
  WOLVES_STAY,
  WOLVES_UNSEEN,
} from '../wolves';
import type { Arrow } from './combat';
import { OnSim } from './onSim';
import type { Player } from './types';

/** Each wolf makes up its mind this often (seconds). */
const THINKS = 0.15;
/** It stands at the stable when it is this close to its side (meters). */
const AT_STABLE = 0.9;
/** It stays this far from a wall that it prowls along (meters). */
const OFF_WALL = 2.5;
/** The pack is this spread out as it comes (meters). */
const SPREAD = 5;
/** Once back this close to where they came from, or this far from everyone, they are gone (meters). */
const BACK = 8;
const UNSEEN = 70;

/** The ways to the stable of a pack: by land, and with the walls there are now in the way. */
interface Ways {
  open: WayField;
  walled: WayField | null;
  version: number;
  back: WayField | null;
}

export class WolfRules extends OnSim {
  static readonly lists = {
    wolves: 'glided',
    wolfPacks: 'shared',
  } as const;
  static readonly ids = {
    nextWolfId: (sim: Sim) => sim.wolves.map((w) => w.id),
    nextPackId: (sim: Sim) => sim.wolfPacks.map((p) => p.id),
  };
  static readonly mends = {
    wolves: (x: Partial<Wolf>): Wolf | undefined => (isPos(x.pos) && isPos(x.vel) && Number.isInteger(x.pack) ? (x as Wolf) : undefined),
    wolfPacks: (x: Partial<WolfPack>): WolfPack | undefined => (isPos(x.at) && isPos(x.from) && [x.id, x.since].every(Number.isFinite) ? (x as WolfPack) : undefined),
  };
  static readonly kept = ['wolvesAt'];

  readonly wolves: Wolf[] = [];
  readonly wolfPacks: WolfPack[] = [];
  nextWolfId = 1;
  nextPackId = 1;
  /** When the next pack comes in each strip of the world that has them (by strip). */
  readonly wolvesAt = new Map<number, number>();
  /** How many wolves a pack has, by strip. */
  private packSizes!: number[];
  private wolfRng!: Rng;
  private readonly wolfWays = new Map<number, Ways>();
  /** Until when no wolf can get hold of who just got free of one (by player id). */
  private readonly wolfFree = new Map<number, number>();

  setUpWolves(this: Sim, seed: number, opts: SimOptions) {
    this.wolfRng = new Rng(seed * 49979687 + 37);
    this.packSizes = this.world.strips.map((zone) => opts.wolves ?? zone.games.wolves ?? 0);
    this.packSizes.forEach((n, k) => n && this.wolvesAt.set(k, this.time + WOLVES_FIRST));
  }

  /** Whether wolves come to stables in this part of the world. */
  wolfLand(this: Sim, at: Vec2): boolean {
    return this.packSizes[this.world.stripAt(at)] > 0;
  }

  /** Whether a horn blown at this spot is about wolves. */
  wolfNear(this: Sim, at: Vec2, r = 25): boolean {
    return this.wolves.some((w) => prowls(w) && within(w.pos, at, r));
  }

  /** The living wolves of a pack. */
  packWolves(this: Sim, pack: number): Wolf[] {
    return this.wolves.filter((w) => w.pack === pack && prowls(w));
  }

  /** The wolf that has hold of a player, if any. */
  holderOf(this: Sim, p: Player): Wolf | undefined {
    return this.wolves.find((w) => w.state === 'hold' && w.prey === p.id);
  }

  /** Whether walls keep wolves from a spot: they go through no gate, not even an open one. */
  wolfProof(this: Sim, at: Vec2): boolean {
    return this.walledIn(at);
  }

  stepWolves(this: Sim, dt: number) {
    for (const [strip, at] of this.wolvesAt) {
      if (this.wolfPacks.some((p) => this.world.stripAt(p.at) === strip)) {
        this.wolvesAt.set(strip, this.time + WOLVES_EVERY);
        continue;
      }
      const stables = this.shacks.filter((s) => s.kind === 'stable' && this.world.stripAt(s.pos) === strip);
      // The first pack comes a while after someone has built one.
      if (!stables.length) this.wolvesAt.set(strip, Math.max(at, this.time + WOLVES_FIRST));
      else if (this.time >= at) this.startWolves(this.wolfRng.pick(stables));
    }
    if (!this.wolves.length && !this.wolfPacks.length) return;
    for (const p of [...this.wolfPacks]) this.stepPack(p, dt);
    for (let i = this.wolves.length - 1; i >= 0; i--) if (!prowls(this.wolves[i]) && this.time >= this.wolves[i].until) this.wolves.splice(i, 1);
  }

  /** A pack comes out of the woods, after this stable. `from`, `size`: from here, and so many (for tests and playtests). */
  startWolves(this: Sim, stable: Shack, from?: Vec2, size?: number): WolfPack | undefined {
    const { wolfRng: rng, world: w } = this;
    const strip = w.stripAt(stable.pos);
    this.wolvesAt.set(strip, this.time + WOLVES_EVERY); // (set again when they are gone)
    const open = new WayField(w, stable.pos, WOLF_WAYS);
    let start = from;
    let best = -1;
    for (let i = 0; i < 40 && !from; i++) {
      const p = w.findLand(rng, stable.pos, WOLVES_FROM.min, WOLVES_FROM.max);
      if (w.stripAt(p) !== strip || this.walledIn(p) || !len(open.from(p))) continue;
      const unseen = Math.min(WOLVES_UNSEEN, ...this.players.filter((q) => !q.ghost).map((q) => dist(q.pos, p)));
      const trees = Math.min(6, w.obstaclesNear(p, 8).length);
      if (unseen + trees > best) [start, best] = [p, unseen + trees];
    }
    if (!start) return undefined;
    const pack: WolfPack = { id: this.nextPackId++, stable: stable.id, at: { ...stable.pos }, from: { ...start }, since: this.time, torn: 0, leaves: null };
    this.wolfPacks.push(pack);
    this.wolfWays.set(pack.id, { open, walled: null, version: -1, back: null });
    for (let i = 0; i < (size ?? this.packSizes[strip]); i++) {
      this.wolves.push({ id: this.nextWolfId++, pack: pack.id, pos: w.findLand(rng, start, 0, SPREAD), vel: v(0, 0), facing: heading(sub(stable.pos, start)), state: 'run', prey: null, until: 0, bold: 0 });
    }
    const near = this.watchedTown(stable.pos)?.town;
    const warned = this.players.filter((p) => p.id === stable.owner || within(p.pos, stable.pos, HOWL_RANGE)).map((p) => p.id);
    this.log('wolves', `Wolves howl: a pack is after ${near ? `the stable of ${near}` : `${stable.ownerName}'s stable`}`, 'bad', warned, start);
    return pack;
  }

  private waysOf(this: Sim, pack: WolfPack): Ways {
    let ways = this.wolfWays.get(pack.id);
    if (!ways) this.wolfWays.set(pack.id, (ways = { open: new WayField(this.world, pack.at, WOLF_WAYS), walled: null, version: -1, back: null }));
    const net = this.walls.length ? this.wallNet : null;
    const version = net?.version ?? -1;
    if (ways.version !== version) {
      ways.version = version;
      ways.walled = net && new WayField(this.world, pack.at, WOLF_WAYS, undefined, net.cells);
    }
    return ways;
  }

  /** Which way a wolf goes to the stable from here; undefined when walls are in the way all around. */
  private wayToStable(this: Sim, pack: WolfPack, from: Vec2, ahead?: number): Vec2 | undefined {
    const { open, walled } = this.waysOf(pack);
    const way = (walled ?? open).from(from, ahead);
    return len(way) || !walled ? way : undefined;
  }

  private stepPack(this: Sim, pack: WolfPack, dt: number) {
    const stable = this.shacks.find((s) => s.id === pack.stable);
    const wolves = this.packWolves(pack.id);
    if (pack.leaves === null && (!stable || this.time - pack.since > WOLVES_STAY)) {
      pack.leaves = this.time;
      if (stable && wolves.length) this.log('wolvesGone', 'The wolves give up: the stable still stands', 'good', this.peopleNear(pack.at, WOLF_HELPERS * 2), pack.at);
    }
    if (pack.leaves === null) {
      let at = 0;
      for (const w of wolves) if (w.state === 'gnaw') at++;
      pack.torn += at * dt;
      if (stable && pack.torn >= WOLF_TEARS) {
        pack.torn = 0;
        this.hitShack(stable, undefined, 'axe', 'Wolves');
      }
    }
    const gone = new Set<Wolf>();
    for (const w of wolves) {
      // (Not all at the same moment.)
      const turn = (t: number) => Math.floor((t + w.id * 0.037) / THINKS);
      if (turn(this.time) !== turn(this.time - dt)) this.wolfThinks(pack, w, wolves, stable);
      const was = w.pos;
      this.moveCow(w, dt, WOLF_RADIUS);
      if (this.crossesGate(was, w.pos)) w.pos = was;
      if (w.state === 'run' && w.prey !== null) this.wolfBites(w);
      if (pack.leaves === null || w.state === 'hold') continue;
      const away = this.time - pack.leaves > WOLVES_RUN || within(w.pos, pack.from, BACK) || !this.players.some((p) => within(p.pos, w.pos, UNSEEN));
      if (away) gone.add(w);
    }
    if (gone.size) for (let i = this.wolves.length - 1; i >= 0; i--) if (gone.has(this.wolves[i])) this.wolves.splice(i, 1);
    if (this.packWolves(pack.id).length) return;
    this.wolfPacks.splice(this.wolfPacks.indexOf(pack), 1);
    this.wolfWays.delete(pack.id);
    this.wolvesAt.set(this.world.stripAt(pack.at), this.time + WOLVES_EVERY);
  }

  private peopleNear(this: Sim, at: Vec2, r: number): number[] {
    return this.players.filter((p) => within(p.pos, at, r)).map((p) => p.id);
  }

  /** Someone a wolf could get hold of. */
  private biteable(this: Sim, p: Player): boolean {
    return this.canBeHit(p) && !p.bones && !this.aloft(p) && !this.onLookout(p) && this.time >= (this.wolfFree.get(p.id) ?? -Infinity);
  }

  /** Whether there is a gate between two spots, open or not. */
  private crossesGate(this: Sim, from: Vec2, to: Vec2): boolean {
    return this.walls.length > 0 && this.wallNet.near(add(from, scale(sub(to, from), 0.5)), dist(from, to) / 2 + 0.01).some((g) => g.gate && crossing(g, from, to) !== null);
  }

  /** Whether nothing that stops a wolf is between two spots. */
  private wolfRuns(this: Sim, from: Vec2, to: Vec2): boolean {
    if (this.wallBetween(from, to)) return false;
    if (this.crossesGate(from, to)) return false;
    const n = Math.ceil(dist(from, to));
    for (let i = 1; i < n; i++) if (this.world.blocked(onMap(add(from, scale(sub(to, from), i / n))))) return false;
    return true;
  }

  /** What a wolf does now: hold on, chase someone, or go on to the stable. */
  private wolfThinks(this: Sim, pack: WolfPack, w: Wolf, wolves: Wolf[], stable: Shack | undefined) {
    const prey = w.prey === null ? undefined : this.player(w.prey);
    if (w.state === 'hold') {
      w.vel = v(0, 0);
      if (!prey || prey.ghost || !within(prey.pos, w.pos, WOLF_BITES * 2)) this.letGo(w);
      else if (this.time >= w.until) {
        this.letGo(w);
        this.kill(prey, undefined, 'wolf');
      }
      return;
    }
    if (w.state === 'scared') {
      if (this.time < w.until) return;
      w.state = 'run';
    }
    w.state = 'run';
    w.prey = this.wolfPrey(w, prey, wolves)?.id ?? null;
    const q = w.prey === null ? undefined : this.player(w.prey);
    if (q) {
      // Where they will be, if they run on.
      const off = sub(add(q.pos, scale(q.vel, Math.min(0.6, dist(w.pos, q.pos) / WOLF_CHASES))), w.pos);
      this.wolfTurns(w, len(off) > 0.05 ? norm(off) : v(0, 0), WOLF_CHASES, wolves);
      return;
    }
    if (pack.leaves !== null) {
      const ways = this.waysOf(pack);
      ways.back ??= new WayField(this.world, pack.from, WOLF_WAYS);
      this.wolfTurns(w, ways.back.from(w.pos), WOLF_CHASES, wolves);
      return;
    }
    const body = stable && shackBody(stable);
    if (body && dist(w.pos, body.pos) < shackRadius(stable) + WOLF_RADIUS + AT_STABLE && !this.wallBetween(w.pos, body.pos)) {
      w.state = 'gnaw';
      w.vel = v(0, 0);
      w.facing = heading(sub(body.pos, w.pos));
      return;
    }
    const way = this.wayToStable(pack, w.pos);
    if (way) this.wolfTurns(w, way, WOLF_LOPES, wolves);
    else this.wolfTurns(w, this.alongTheWall(pack, w), WOLF_LOPES, wolves);
  }

  /** No way in: up to the wall, and then around and around it. */
  private alongTheWall(this: Sim, pack: WolfPack, w: Wolf): Vec2 {
    const wall = this.wallNet.near(w.pos, OFF_WALL + 2.5).sort((a, b) => wallDist(a, w.pos) - wallDist(b, w.pos))[0];
    if (!wall) return this.waysOf(pack).open.from(w.pos);
    const off = sub(w.pos, closestOn(wall, w.pos));
    const far = len(off);
    if (far < 0.01) return v(0, 0);
    const out = scale(off, 1 / far);
    const side = w.id % 2 ? 1 : -1;
    return norm(add(v(out.z * side, -out.x * side), scale(out, (OFF_WALL - far) * 0.6)));
  }

  /** Who a wolf goes after: who it was after already, or the nearest that it sees and can get to, if not too many others are. */
  private wolfPrey(this: Sim, w: Wolf, was: Player | undefined, wolves: Wolf[]): Player | undefined {
    const ok = (p: Player) => this.biteable(p) && wolves.filter((o) => o !== w && o.prey === p.id).length < WOLVES_EACH && !this.holderOf(p) && this.wolfRuns(w.pos, p.pos);
    if (was && within(was.pos, w.pos, WOLF_LOSES) && ok(was)) return was;
    let best: Player | undefined;
    for (const p of this.players) {
      if (p.ghost || !within(p.pos, w.pos, p.sneaking ? WOLF_SIGHT_SNEAK : WOLF_SIGHT) || (best && dist(best.pos, w.pos) <= dist(p.pos, w.pos)) || !ok(p)) continue;
      best = p;
    }
    return best;
  }

  /** It turns rather than jumps about, and keeps some room from the others. */
  private wolfTurns(this: Sim, w: Wolf, way: Vec2, speed: number, wolves: Wolf[]) {
    let want = way;
    for (const o of wolves) {
      if (o === w || !within(o.pos, w.pos, WOLF_ROOM)) continue;
      const off = sub(w.pos, o.pos);
      want = add(want, scale(len(off) > 0.01 ? norm(off) : v(Math.sin(w.id), Math.cos(w.id)), 0.7));
    }
    const l = len(want);
    w.vel = l < 0.05 ? v(0, 0) : add(scale(w.vel, 0.4), scale(want, (0.6 * speed) / Math.max(1, l)));
    if (len(w.vel) > 0.3) w.facing = heading(w.vel);
  }

  /** Close enough to its prey, it gets hold of them; a raised shield keeps it off. */
  private wolfBites(this: Sim, w: Wolf) {
    const p = this.player(w.prey!);
    if (!p || !within(p.pos, w.pos, WOLF_BITES) || !this.biteable(p) || this.holderOf(p) || this.wallBetween(w.pos, p.pos)) return;
    if (this.shieldFaces(p, w.pos)) {
      this.log('block', `${p.name} kept a wolf off`, 'good', [p.id], p.pos);
      this.scareWolf(w, p.pos);
      return;
    }
    w.state = 'hold';
    w.vel = v(0, 0);
    w.facing = heading(sub(p.pos, w.pos));
    w.until = this.time + WOLF_GRIP;
    this.pinDown(p, WOLF_GRIP + 0.5);
    this.log('wolfBite', `A wolf has ${p.name}! Kill it or sling a stone at it within ${WOLF_GRIP} s`, 'bad', [p.id], p.pos);
  }

  /** A wolf lets go of who it holds, if anyone. */
  private letGo(this: Sim, w: Wolf) {
    const p = w.state === 'hold' && w.prey !== null ? this.player(w.prey) : undefined;
    w.state = 'run';
    w.prey = null;
    if (!p) return;
    this.wolfFree.set(p.id, this.time + WOLF_LETS);
    if (!p.ghost) p.stunnedUntil = this.time;
  }

  /** A stone or a shield drives a wolf off for a moment. */
  scareWolf(this: Sim, w: Wolf, from: Vec2, by?: Player) {
    const held = w.state === 'hold' ? this.player(w.prey ?? -1) : undefined;
    this.letGo(w);
    if (by && held) this.log('wolfFree', `${by.name} got a wolf off ${held.name}`, 'good', [by.id, held.id], held.pos);
    const off = sub(w.pos, from);
    w.state = 'scared';
    w.until = this.time + WOLF_SCARED;
    w.bold = w.until + WOLF_BOLD;
    w.vel = scale(len(off) > 0.01 ? norm(off) : v(0, 1), WOLF_CHASES);
    w.facing = heading(w.vel);
  }

  /** An arrow kills a wolf, and a stone drives it off. */
  shotHitsWolf(this: Sim, a: Arrow, ground: number): boolean {
    if (!this.wolves.length || a.y > ground + WOLF_HEIGHT + 0.4) return false;
    const w = this.wolves.find((x) => prowls(x) && within(x.pos, a.pos, x.state === 'hold' ? WOLF_HIT + PLAYER_RADIUS : WOLF_HIT));
    const by = w && this.player(a.owner);
    if (!w || !by) return false;
    if (a.stone) {
      if (w.state === 'hold' || this.time >= w.bold) this.scareWolf(w, sub(w.pos, a.dir), by);
    }
    else this.killWolf(by, w);
    return true;
  }

  /** A strike kills every wolf that it reaches. */
  strikeWolves(this: Sim, p: Player, range: number, arc: number, least = 0) {
    for (const w of this.wolves) {
      if (!prowls(w)) continue;
      const d = dist(p.pos, w.pos);
      if (d - WOLF_LENGTH > range || d < least || Math.abs(angleDiff(heading(sub(w.pos, p.pos)), p.facing)) > arc || this.wallBetween(p.pos, w.pos)) continue;
      this.killWolf(p, w);
    }
  }

  /** Who a wolf has hold of: blows and arrows meant for that wolf do them no harm, so nobody has to think twice before helping. */
  spared(this: Sim, q: Player): boolean {
    return this.wolves.length > 0 && !!this.holderOf(q);
  }

  /** A wolf is dead: everyone around gets the full pay, as for a deer. */
  killWolf(this: Sim, by: Player, w: Wolf) {
    const held = w.state === 'hold' ? this.player(w.prey ?? -1) : undefined;
    this.letGo(w);
    w.state = 'dead';
    w.vel = v(0, 0);
    w.until = this.time + WOLF_LIES;
    const helpers = this.players.filter((p) => !p.ghost && !p.bones && (p === by || within(p.pos, w.pos, WOLF_HELPERS)));
    const pay = this.payAt(w.pos).wolf;
    for (const p of helpers) this.award(p, pay);
    const ids = [by.id, ...helpers.filter((p) => p !== by).map((p) => p.id)];
    const others = ids.length - 1;
    this.log('wolf', `${by.name} killed a wolf${held && held !== by ? ` and saved ${held.name}` : ''} (+${pay}${others ? ` each for ${ids.length}` : ''})`, 'good', ids, w.pos);
    const pack = this.wolfPacks.find((x) => x.id === w.pack);
    if (pack && !this.packWolves(pack.id).length) this.log('wolvesGone', 'The pack is dead: the town is safe for now', 'good', [...new Set([...ids, ...this.peopleNear(pack.at, WOLF_HELPERS * 2)])], pack.at);
  }
}
