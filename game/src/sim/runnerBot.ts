/**
 * How bots play the runner (see rules/runners.ts). In the swift shoes a bot stays just out of reach: close enough to be
 * paid, and never where it can be shut in. Bots after a runner work together: the nearest one drives them, the others go around
 * to where no one is yet, and once there is no wide way out left they all close in at once. Those further off sling stones at the runner for the nearest one to use. Humans count as part of the circle.
 */
import type { BotBrain, Lean } from './ai';
import { lean } from './ai';
import { widestGap } from './herding';
import {
  add,
  angleDiff,
  dist,
  fromHeading,
  heading,
  len,
  Rng,
  scale,
  sub,
  Vec2,
  within,
  wrap,
} from './math';
import { NavGrid } from './nav';
import {
  RUN_CLOSE,
  RUN_NEAR,
  RUN_REACH,
  RUN_SPEED,
  RunSpot,
} from './rules/runners';
import type { Player, PlayerInput, Sim } from './sim';
import { sprintSpeed, WALK_SPEED } from './skills';
import { SLING_SHOT } from './weapons';

/** The runner thinks this often (seconds), about this many ways to go, looking this far along each (meters). */
const THINK = 0.3;
const WAYS = 24;
const LOOK = 15;
const LOOK_STEP = 1.5;
/** Someone with less sprint left than this (seconds) is as good as walking. */
const SPENT = 0.4;
/** With this much room (meters) it feels at ease, and rather stays close to someone: that pays double. Less makes it reckless, and then it is always caught. */
const AT_EASE = 5;
/** It sprints with someone this close, or with less room than this ahead. */
const SPRINT_FROM = 9;
/** It rather does not let anyone come closer than this. */
const KEEP_OFF = 9;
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

/**
 * A chaser with a slingshot in hand slings at the runner from this close (meters), on the run, when someone else is closer to
 * them, and close enough to use the moment it wins (who slings cannot catch them right after). So the nearest one never slings, but
 * goes for the catch. Stones with nobody near only waste the time in which the runner cannot be stopped again. It aims this far off to the side at most (radians), and takes up to this long to line up the next one.
 */
const SLING_FAR = 16;
const SLING_USE = 8;
const SLING_ERROR = 0.1;
const SLING_PAUSE = 0.3;
/** Someone this close to the line of the stone, up to this far beyond the runner, is in the way (meters). */
const IN_WAY = 1;
const IN_WAY_BEYOND = 4;
/** This close to a stopped runner they all go for them. */
const GRAB = 9;

/** A bot answers the call for chasers after so long (seconds, from, to): humans get to read it first. */
const ANSWER = [3, 7] as const;
/** How likely it says yes. */
export const CHASE_WISH: Lean = { solo: 0.7, team: 1 };

/** How fast someone can go now: a sprint, or a walk when they are tired. */
const paceOf = (p: Player) => (p.stamina > SPENT && !p.exhausted ? sprintSpeed(p.skills) : WALK_SPEED);

export class RunnerBot {
  private way: number | null = null;
  private room = 0;
  private thinkAt = 0;
  /** How far off this stone is aimed, while it draws, and when it slings again at the earliest. */
  private aimOff: number | null = null;
  private slingAt = 0;
  /** The run it was asked for last, whether it wants to chase, and when it says so. */
  private asked: { id: number; yes: boolean; at: number } | null = null;
  constructor(
    private readonly brain: BotBrain,
    private readonly nav: NavGrid,
    private readonly rng: Rng,
  ) {}

  private get sim(): Sim {
    return this.brain.sim;
  }
  private get me(): Player {
    return this.brain.player;
  }

  /** Someone nearby wants to run: it chases or not. `free`: whether it can leave what it does. */
  answer(input: PlayerInput, free: boolean) {
    const { sim, me, rng } = this;
    const r = sim.runToJoin(me);
    if (!r) return;
    if (this.asked?.id !== r.id) this.asked = { id: r.id, yes: this.brain.only === 'run' || rng.next() < lean(CHASE_WISH, this.brain.personality), at: sim.time + rng.range(...ANSWER) };
    if (this.asked.yes && free && sim.time >= this.asked.at) input.chase = true;
  }

  /** Plays the runner's game. Returns where it wants to walk to, if it needs to find its way there, and whether to sprint. */
  work(input: PlayerInput, spot: RunSpot | undefined): { to: Vec2; sprint: boolean } | null {
    const { sim, me } = this;
    if (sim.heldBack(me)) return null;
    const own = sim.runOf(me);
    if (own) return this.run(input, own);
    if (!spot || spot.nextAt !== null) return null;
    if (spot.runner === null) {
      // The shoes lie there for whoever is first.
      if (within(me.pos, spot.pos, RUN_REACH - 0.2)) input.interact = true;
      return { to: spot.pos, sprint: within(me.pos, spot.pos, 12) && me.stamina > 0.3 };
    }
    // Only who has a place can do anything; before the start they come closer.
    if (me.chases !== spot.id) return null;
    if (spot.callUntil !== null) return within(me.pos, spot.pos, RING) ? null : { to: spot.pos, sprint: false };
    this.sling(input, spot);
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
    // Someone close who sprints: walking away is too slow. (From whoever walks it can walk away.)
    const close = foes.some((q) => within(q.pos, me.pos, q.sprinting ? SPRINT_FROM : SPRINT_FROM / 2));
    input.move = fromHeading(this.way!);
    input.sprint = (close || this.room < SPRINT_ROOM) && me.stamina > 0 && !me.exhausted;
    return null;
  }

  /** The way with the most room: how much further off every chaser still is than they could have come, all along it. */
  private think(foes: Player[]) {
    const { me, nav } = this;
    const speed = RUN_SPEED * paceOf(me);
    const theirs = foes.map(paceOf);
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
        for (let i = 0; i < foes.length; i++) {
          const far = dist(foes[i].pos, at);
          nearest = Math.min(nearest, far);
          room = Math.min(room, far - (theirs[i] * d) / speed);
        }
      }
      if (free === 0) continue;
      const score =
        Math.min(room, AT_EASE) - // (a dead end is worse the shorter it is)
        0.7 * (LOOK - free) -
        0.35 * Math.max(0, nearest - KEEP_OFF) +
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

  /** A stone at the runner, if it would stop them, someone can use that, and nobody is in the way. It keeps walking. */
  private sling(input: PlayerInput, spot: RunSpot) {
    const { sim, me } = this;
    const runner = sim.player(spot.runner!);
    if (!me.action) {
      this.aimOff = null;
      if (!runner || me.item !== 'slingshot' || sim.time < Math.max(me.readyAt, this.slingAt) || !sim.canBeStunned(runner)) return;
      if (!within(me.pos, runner.pos, SLING_FAR) || !sim.chasers(spot, Math.min(SLING_USE, dist(me.pos, runner.pos))).some((q) => q !== me && sim.canCatch(spot, q)) || !this.clearLine(runner)) return;
      this.slingAt = sim.time + SLING_SHOT.draw + SLING_SHOT.cooldown + this.rng.range(0, SLING_PAUSE);
      this.aimOff = this.rng.range(-SLING_ERROR, SLING_ERROR);
      input.use = true;
    }
    if (this.aimOff === null || !runner) return;
    // At where they will be when it gets there, as long as it draws.
    const flies = dist(me.pos, runner.pos) / SLING_SHOT.speed + (me.action ? Math.max(0, me.action.end - sim.time) : SLING_SHOT.draw);
    const at = sub(add(runner.pos, scale(runner.vel, flies)), me.pos);
    input.aim = heading(at) + this.aimOff;
    input.aimDist = len(at);
    input.holdFire = false;
  }

  /** No tree and nobody else in the line of a stone at q, or just behind them. */
  private clearLine(q: Player): boolean {
    const { sim, me } = this;
    if (!this.nav.clearLine(me.pos, q.pos)) return false;
    const to = sub(q.pos, me.pos);
    const d = len(to);
    if (d < 0.1) return true;
    return !sim.players.some((o) => {
      if (o === me || o === q || o.ghost) return false;
      const rel = sub(o.pos, me.pos);
      const along = (rel.x * to.x + rel.z * to.z) / d;
      return along > 0 && along < d + IN_WAY_BEYOND && Math.abs(rel.x * to.z - rel.z * to.x) / d < IN_WAY;
    });
  }

  private chase(spot: RunSpot): { to: Vec2; sprint: boolean } | null {
    const { sim, me } = this;
    const runner = sim.player(spot.runner!);
    if (!runner) return null;
    const d = dist(me.pos, runner.pos);
    const fresh = me.stamina > 0.2 && !me.exhausted;
    // Where the runner will be, not where they are.
    const lead = (by: number) => wrap(add(runner.pos, scale(runner.vel, by)));
    if (sim.isStunned(runner) && d < GRAB) return { to: runner.pos, sprint: fresh };
    if (d > FAR) return { to: lead(2), sprint: false };

    const circle = sim.chasers(spot, FAR);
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
