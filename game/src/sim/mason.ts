/**
 * How bots build walls around their towns (the rules are in rules/walls.ts), and what they do with the gates. Only where villages
 * are at war, only around a town that does well, and only when its players left it without walls for a while: they get to do it
 * first. The people of a town build together, each paying for the pieces it puts up. The gates stay open for customers, until
 * devils come.
 */
import type { AIDirector, BotBrain } from './ai';
import {
  add,
  angleDiff,
  dist,
  heading,
  onMap,
  scale,
  sub,
  Vec2,
  within,
} from './math';
import { isShop, Shack, TOWN_REACH } from './shacks';
import type { Player, PlayerInput, Sim } from './sim';
import {
  GATE_NOTICE,
  WALL_FAR,
  wallCost,
  wallDist,
  wallMiddle,
  WallOrder,
  WallPiece,
} from './walls';

/** A town is worth walls with this many shops, once it stood this long (seconds) without a player working on them. */
export const WALL_SHOPS = 3;
export const PLAYERS_FIRST = 300;
/** Without a road, a ring still gets a gate wherever there is none within this angle (radians): that makes three. */
const GATE_EVERY = 1.6;
/** A bot keeps this many coins for itself: for the upkeep of its shops, and a weapon or boots. */
const KEEPS = 250;
/** The director looks this often (seconds). */
const LOOK_EVERY = 5;
const TRY_EVERY = 30;
/** One piece takes a bot at most this long, the walk not included (seconds). */
const PIECE_PATIENCE = 20;
/** It closes the gates when a devil who is not of the town is seen this close to the square, and opens them again when none was for this long. */
const DEVIL_NEAR = 45;
const QUIET = 20;
/** Someone on their way to a piece or a gate says so again before this is over (seconds): whoever died, or does something else, leaves it to others. */
const CLAIM = 1;
/** It comes to build from this far, and to a gate from this far (meters). */
const COMES = 80;
const GATE_COMES = 80;

/** A town that gets walls. */
interface Site {
  square: Shack;
  /** What is still missing, and who is on their way to build which (by player id), and until when that counts. */
  todo: WallOrder[];
  taken: Map<number, { order: WallOrder; until: number }>;
}

const near = (w: WallOrder) => `${w.a.x},${w.a.z},${w.b.x},${w.b.z}`;

/** Which towns get walls, and which gates have to be turned: once for all bots. */
export class MasonLead {
  readonly sites = new Map<number, Site>();
  /** Until when the gates of a town stay closed, by the id of its square. */
  readonly alarms = new Map<number, number>();
  /** Since when each town stands without a player at work on its walls, by the id of its square. */
  private readonly since = new Map<number, number>();
  /** Whether bots build walls. Off for now (decided, 2026-12-30): towns come first. They still mind the gates in walls of players. */
  on = false;
  private lookAt = 0;
  private lastEvent = 0;
  /** When it looks again whether a ring could be closed around a town, by the id of its square. */
  private readonly tryAt = new Map<number, number>();
  /** Who is on their way to turn which gate (both by id), and until when that counts. */
  readonly turning = new Map<number, { by: number; until: number }>();

  constructor(private readonly director: AIDirector) {}

  update() {
    const { sim } = this.director;
    if (sim.time < this.lookAt || !sim.world.war) return;
    this.lookAt = sim.time + LOOK_EVERY;
    const towns = sim.shacks.filter((s) => s.kind === 'town' && sim.world.zoneAt(s.pos).war);
    for (const id of [...this.since.keys(), ...this.sites.keys()]) if (!towns.some((t) => t.id === id)) [this.since, this.sites, this.alarms, this.tryAt].forEach((m) => m.delete(id));
    // A human put up a piece, or took one down: they are at it, so there the wait starts again.
    for (const e of sim.events) {
      if (e.seq <= this.lastEvent) continue;
      this.lastEvent = e.seq;
      if ((e.type !== 'wallDown' && e.type !== 'build') || !e.at || !sim.player(e.involves[0])?.isHuman) continue;
      const t = towns.find((x) => within(x.pos, e.at!, WALL_FAR));
      if (!t || !this.since.has(t.id)) continue;
      this.since.set(t.id, sim.time);
      this.sites.delete(t.id);
    }
    for (const t of towns) {
      this.watch(t);
      if (!this.on) continue;
      if (!this.since.has(t.id)) this.since.set(t.id, sim.time);
      if (sim.time - this.since.get(t.id)! < PLAYERS_FIRST) continue;
      // (Walls that are half up are finished, also when a shop is lost meanwhile.)
      if (this.sites.has(t.id) || sim.shacks.filter((s) => isShop(s.kind) && s.owner >= 0 && within(s.pos, t.pos, TOWN_REACH)).length >= WALL_SHOPS) this.plan(t);
    }
  }

  /** Whoever lives in a town and builds: the bots that belong to it. */
  private masons(t: Shack): Player[] {
    return this.director.brains.filter((b) => !b.player.ghost && !b.player.bones && this.director.sim.belongsTo(b.player, t.pos)).map((b) => b.player);
  }

  private plan(t: Shack) {
    const { sim } = this.director;
    const all = sim.ringGaps(t);
    const todo = withGates(sim, t.pos, all.filter((o) => !sim.wallSpotProblem(o)));
    if (!todo.length) {
      this.sites.delete(t.id);
      return;
    }
    const site = this.sites.get(t.id);
    if (site) {
      site.todo = todo;
      return;
    }
    // Its people begin when together they can pay for all of it: a ring with a hole in it keeps nobody out.
    if (sim.time < (this.tryAt.get(t.id) ?? 0)) return;
    this.tryAt.set(t.id, sim.time + TRY_EVERY);
    const cost = todo.reduce((sum, o) => sum + wallCost(o.gate), 0);
    const funds = this.masons(t).reduce((sum, p) => sum + Math.max(0, p.coins - KEEPS), 0);
    if (funds >= cost && sim.wallNet.wouldEnclose(todo, t.pos)) this.sites.set(t.id, { square: t, todo, taken: new Map() });
  }

  /** Devils close to a town that are not its own: its gates close. */
  private watch(t: Shack) {
    const { sim } = this.director;
    if (!sim.walls.some((w) => w.gate && within(w.center, t.pos, TOWN_REACH))) return;
    const people = this.masons(t);
    const danger = sim.players.some((q) => q.quest?.kind === 'devil' && !q.ghost && within(q.pos, t.pos, DEVIL_NEAR) && !sim.belongsTo(q, t.pos) && people.some((p) => sim.canSeePlayer(p, q)));
    if (danger) this.alarms.set(t.id, sim.time + QUIET);
  }

  /** Whether the gates of a town are to be closed now. */
  alarm(t: Shack): boolean {
    return (this.alarms.get(t.id) ?? -Infinity) > this.director.sim.time;
  }
}

/** Gives a ring gates: where roads go through, and in every part of it that has none. */
export function withGates(sim: Sim, center: Vec2, gaps: WallOrder[]): WallOrder[] {
  const way = (o: Pick<WallPiece, 'a' | 'b'>) => heading(sub(wallMiddle(o), center));
  const gates = [...sim.walls.filter((w) => w.gate && within(w.center, center, 1)), ...gaps.filter((o) => o.gate)].map(way);
  return gaps.map((o) => {
    if (o.gate || gates.some((g) => Math.abs(angleDiff(g, way(o))) < GATE_EVERY) || sim.wallSpotProblem({ ...o, gate: true })) return o;
    gates.push(way(o));
    return { ...o, gate: true as const };
  });
}

/** What one bot does about the walls of its town. */
export class Mason {
  private piece: { site: Site; order: WallOrder; until: number } | null = null;
  private gate: WallPiece | null = null;
  private restUntil = 0;

  constructor(private readonly brain: BotBrain) {}

  private get lead(): MasonLead {
    return this.brain.masonLead();
  }

  private get sim(): Sim {
    return this.brain.sim;
  }
  private get me(): Player {
    return this.brain.player;
  }

  private drop(rest = 0) {
    this.piece?.site.taken.delete(this.me.id);
    this.piece = null;
    this.restUntil = Math.max(this.restUntil, this.sim.time + rest);
  }

  /** Whether it is on its way to close a gate. */
  get hurries(): boolean {
    return !!this.gate?.open;
  }

  /** Whether it has a gate to close, as devils are near: that comes before weapons, boots and errands. */
  closes(): boolean {
    if (!this.lead.alarms.size || !this.sim.walls.length || this.me.ride) return false;
    this.gate = this.gateToTurn();
    return !!this.gate?.open;
  }

  /** Whether it has a gate to turn, or a piece to build. `free`: whether it can leave what it is doing. */
  wants(free: boolean): boolean {
    const { sim, me } = this;
    if (!sim.world.war) return false;
    if (!free || me.ride) {
      this.gate = null;
      this.drop();
      return false;
    }
    this.gate = this.gateToTurn();
    if (this.gate) return true;
    const p = this.piece;
    if (p && (sim.time > p.until || this.lead.alarm(p.site.square) || this.lead.sites.get(p.site.square.id) !== p.site || !sim.shacks.includes(p.site.square) || !p.site.todo.some((o) => near(o) === near(p.order)) || me.coins < wallCost(p.order.gate) + KEEPS)) this.drop(5);
    if (this.piece) {
      this.piece.site.taken.set(me.id, { order: this.piece.order, until: sim.time + CLAIM });
      return true;
    }
    if (!this.lead.sites.size || sim.time < this.restUntil) return false;
    for (const site of this.lead.sites.values()) {
      if (!within(site.square.pos, me.pos, COMES) || this.lead.alarm(site.square) || !sim.belongsTo(me, site.square.pos)) continue;
      const taken = new Set([...site.taken].flatMap(([id, t]) => (id !== me.id && t.until > sim.time ? [near(t.order)] : [])));
      const open = site.todo.filter((o) => !taken.has(near(o)) && me.coins >= wallCost(o.gate) + KEEPS);
      if (!open.length) continue;
      const order = open.reduce((a, b) => (dist(wallMiddle(b), me.pos) < dist(wallMiddle(a), me.pos) ? b : a));
      site.taken.set(me.id, { order, until: sim.time + CLAIM });
      this.piece = { site, order, until: sim.time + PIECE_PATIENCE + dist(wallMiddle(order), me.pos) / 3 };
      return true;
    }
    this.restUntil = sim.time + 2;
    return false;
  }

  /** The nearest gate it decides about that should be closed (or open) now, and that nobody else is on their way to. */
  private gateToTurn(): WallPiece | null {
    const { sim, me, lead } = this;
    if (!sim.walls.length) return null;
    let best: WallPiece | null = null;
    for (const w of sim.walls) {
      if (!w.gate || !within(me.pos, w.a, GATE_COMES) || !sim.decidesOn(me, w)) continue;
      const square = sim.squareOf(w.center);
      if (!square || !!w.open !== lead.alarm(square)) continue;
      // (What a human wants with a gate of theirs is up to them.)
      if (sim.player(w.owner)?.isHuman || sim.player(square.owner)?.isHuman) continue;
      const other = lead.turning.get(w.id);
      if (other && other.by !== me.id && other.until > sim.time) continue;
      if (!best || wallDist(w, me.pos) < wallDist(best, me.pos)) best = w;
    }
    if (best) lead.turning.set(best.id, { by: me.id, until: sim.time + CLAIM });
    return best;
  }

  /** Returns where it wants to walk to, if anywhere. */
  work(input: PlayerInput): Vec2 | null {
    const { sim, me } = this;
    if (this.gate) {
      const g = this.gate;
      if (wallDist(g, me.pos) > GATE_NOTICE - 0.7 || sim.gateToTurn(me) !== g) return this.inside(g, 1.6);
      input.turnGate = g.id;
      return null;
    }
    const p = this.piece;
    if (!p) return null;
    const problem = sim.wallProblem(me, p.order);
    if (!problem) {
      input.wall = p.order;
      input.face = heading(sub(wallMiddle(p.order), me.pos));
      p.site.todo = p.site.todo.filter((o) => near(o) !== near(p.order));
      this.drop();
      return null;
    }
    const spot = this.inside(p.order, 2.2);
    if (!within(me.pos, spot, 0.8)) return spot;
    // It stands there, and still cannot build: someone is in the way, or it does not fit after all.
    this.drop(3);
    return null;
  }

  /** A spot this far inside a piece. */
  private inside(o: Pick<WallPiece, 'a' | 'b'>, far: number): Vec2 {
    const d = sub(o.b, o.a);
    const l = dist(o.a, o.b);
    return onMap(add(wallMiddle(o), scale({ x: d.z / l, z: -d.x / l }, far)));
  }
}
