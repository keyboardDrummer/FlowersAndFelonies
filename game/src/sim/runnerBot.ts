/**
 * How bots play the runner (see rules/runners.ts). In the swift shoes a bot stays just out of reach: close enough for the pot to
 * grow, and never where it can be shut in. Bots after a runner work together: the nearest one drives them, the others go around
 * to where no one is yet, and once there is no wide way out left they all close in at once. Humans who join in count as part of
 * the circle.
 */
import type { BotBrain } from './ai';
import { widestGap } from './herding';
import {
  add,
  angleDiff,
  dist,
  fromHeading,
  heading,
  scale,
  sub,
  Vec2,
  within,
  wrap,
} from './math';
import { NavGrid } from './nav';
import {
  RUN_CLOSE,
  RUN_HUNT,
  RUN_NEAR,
  RUN_REACH,
  RUN_SPEED,
  RunSpot,
} from './rules/runners';
import type { Player, PlayerInput, Sim } from './sim';
import { WALK_SPEED } from './skills';

/** The runner thinks this often (seconds), about this many ways to go, looking this far along each (meters). */
const THINK = 0.3;
const WAYS = 24;
const LOOK = 15;
const LOOK_STEP = 1.5;
/** It expects chasers to come at it this fast (m/s): between a walk and a sprint. */
const FOE_SPEED = 5.2;
/** With this much room (meters) it feels at ease, and rather stays close to someone: that pays double. It takes that risk, or nobody would ever catch it. */
const AT_EASE = 3;
/** It sprints with someone this close, or with less room than this ahead. */
const SPRINT_FROM = 6;
const SPRINT_ROOM = 2;
/** With nobody after it, it goes looking for others up to here from them. */
const TEASE = 14;

/** The circle around a runner: how wide (meters), and with no way out wider than this (radians) and everyone this close they close in. */
const RING = 12;
const RING_GAP = 2.4;
const RING_TIGHT = 17;
/** From this far off they just come nearer. */
const FAR = 28;
/** A chaser sprints from this close, when it goes for the runner: its sprint is short. */
const POUNCE = 7;
/** Around the runner rather than through it: at most this much of the circle at a time (radians). */
const TURN = 0.9;
/** A human this close to the runner is part of the circle. */
const HUMAN_IN = 25;

/** The bots after each runner now, by when they last said so: they all know who else is. */
const after = new WeakMap<RunSpot, Map<number, number>>();

export class RunnerBot {
  private way: number | null = null;
  private room = 0;
  private thinkAt = 0;
  constructor(
    private readonly brain: BotBrain,
    private readonly nav: NavGrid,
  ) {}

  private get sim(): Sim {
    return this.brain.sim;
  }
  private get me(): Player {
    return this.brain.player;
  }

  /** Plays the runner's game. Returns where it wants to walk to, if it needs to find its way there, and whether to sprint. */
  work(input: PlayerInput, spot: RunSpot | undefined): { to: Vec2; sprint: boolean } | null {
    const { sim, me } = this;
    const own = sim.runOf(me);
    if (own) return this.run(input, own);
    if (!spot || spot.nextAt !== null) return null;
    if (spot.runner === null) {
      // The shoes lie there for whoever is first.
      if (within(me.pos, spot.pos, RUN_REACH - 0.2)) input.interact = true;
      return { to: spot.pos, sprint: within(me.pos, spot.pos, 12) && me.stamina > 0.3 };
    }
    return this.chase(spot);
  }

  // ---- in the shoes ---------------------------------------------------------

  private run(input: PlayerInput, spot: RunSpot): { to: Vec2; sprint: boolean } | null {
    const { sim, me } = this;
    const foes = sim.chasers(spot, RUN_NEAR + 15);
    if (!foes.length) {
      // Nobody after it: that earns nothing. Off to where the others are.
      this.way = null;
      let near: Player | undefined;
      for (const q of sim.players) if (q !== me && !q.ghost && !q.ride && (!near || dist(q.pos, me.pos) < dist(near.pos, me.pos))) near = q;
      return near && !within(near.pos, me.pos, TEASE) ? { to: near.pos, sprint: false } : null;
    }
    if (this.way === null || sim.time >= this.thinkAt) {
      this.thinkAt = sim.time + THINK;
      this.think(foes);
    }
    const close = foes.some((q) => within(q.pos, me.pos, SPRINT_FROM));
    input.move = fromHeading(this.way!);
    input.sprint = (close || this.room < SPRINT_ROOM) && me.stamina > 0 && !me.exhausted;
    return null;
  }

  /** The way with the most room: how much further off every chaser still is than they could have come, all along it. */
  private think(foes: Player[]) {
    const { me, nav } = this;
    const speed = WALK_SPEED * RUN_SPEED;
    let best = -Infinity;
    const was = this.way ?? me.facing;
    for (let k = 0; k < WAYS; k++) {
      const way = was + (k * 2 * Math.PI) / WAYS;
      const dir = fromHeading(way);
      let room = Infinity;
      let free = 0;
      let nearest = Infinity;
      for (let d = LOOK_STEP; d <= LOOK; d += LOOK_STEP) {
        const at = wrap(add(me.pos, scale(dir, d)));
        if (nav.isBlocked(at)) break;
        free = d;
        nearest = Infinity;
        for (const q of foes) {
          const far = dist(q.pos, at);
          nearest = Math.min(nearest, far);
          room = Math.min(room, far - (FOE_SPEED * d) / speed);
        }
      }
      if (free === 0) continue;
      const score =
        Math.min(room, AT_EASE) - // (a dead end is worse the shorter it is)
        0.7 * (LOOK - free) -
        0.35 * Math.max(0, nearest - (RUN_CLOSE - 1)) +
        0.8 * Math.cos(way - was);
      if (score > best) {
        best = score;
        this.way = way;
        this.room = room;
      }
    }
    // Boxed in by trees and water: any way will do.
    this.way ??= was;
  }

  // ---- after the runner -----------------------------------------------------

  private chase(spot: RunSpot): { to: Vec2; sprint: boolean } | null {
    const { sim, me } = this;
    const runner = sim.player(spot.runner!);
    if (!runner) return null;
    let team = after.get(spot);
    if (!team) after.set(spot, (team = new Map()));
    team.set(me.id, sim.time);
    const d = dist(me.pos, runner.pos);
    const fresh = me.stamina > 0.2 && !me.exhausted;
    // Where the runner will be, not where they are.
    const lead = (by: number) => wrap(add(runner.pos, scale(runner.vel, by)));
    if (d > FAR) return { to: lead(2), sprint: false };

    const circle = sim.players.filter(
      (q) => q !== runner && !q.ghost && !q.ride && (q.isHuman ? within(q.pos, runner.pos, HUMAN_IN) : sim.time - (team.get(q.id) ?? -9) < 0.5 && within(q.pos, runner.pos, FAR)),
    );
    const focus = lead(Math.min(1, d / 12));
    const gap = widestGap(runner.pos, circle.map((q) => q.pos));
    const nearest = circle.every((q) => q === me || dist(q.pos, runner.pos) >= d);
    const shut = !!gap && gap.width <= RING_GAP && circle.every((q) => within(q.pos, runner.pos, RING_TIGHT));
    if (shut || nearest || d < RUN_CLOSE / 2) return { to: lead(Math.min(0.8, d / 9)), sprint: fresh && d < POUNCE };

    // Its own place: evenly around the runner, turned so that all of them have the least to walk.
    const around = circle.map((q) => ({ q, a: heading(sub(q.pos, focus)) })).sort((x, y) => x.a - y.a);
    const step = (2 * Math.PI) / around.length;
    const off = around.map((c, i) => c.a - i * step);
    const turn = Math.atan2(off.reduce((s, x) => s + Math.sin(x), 0), off.reduce((s, x) => s + Math.cos(x), 0));
    const i = around.findIndex((c) => c.q === me);
    const by = Math.max(-TURN, Math.min(TURN, angleDiff(turn + i * step, around[i].a)));
    // The circle draws in as they get to their places.
    const r = Math.abs(by) < 0.4 ? Math.max(5, Math.min(RING, d - 3)) : Math.max(RING, Math.min(d, RING + 5));
    return { to: wrap(add(focus, scale(fromHeading(around[i].a + by), r))), sprint: false };
  }
}

/** How far from a run a bot still thinks of joining it (meters). */
export const RUN_JOINS = 2 * RUN_HUNT;
