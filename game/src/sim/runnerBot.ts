/**
 * How bots play the runner (see rules/runners.ts). In the swift shoes a bot stays just out of reach: close enough to be
 * paid, and never where it can be shut in. A bot that sees a runner coming goes to where they will be before they are there, and
 * gives up once they got past: running behind them never works. Those close to a runner who cannot cut them off spread out
 * around them, for when they turn, and whoever has a clear line slings stones. Each is after the prize for itself.
 */
import type { BotBrain } from './ai';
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
  RUN_SEEN,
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
 * A bot after the runner slings at them from this close (meters), on the run, unless it is about to touch them already: whoever is
 * closest then gets there first. It aims this far off to the side at most (radians), and takes up to this long to line up the next one.
 */
const SLING_FAR = 16;
const SLING_NEAR = 3;
const SLING_ERROR = 0.1;
const SLING_PAUSE = 0.3;
/** Someone this close to the line of the stone, up to this far beyond the runner, is in the way (meters). */
const IN_WAY = 1;
const IN_WAY_BEYOND = 4;
/** This close to a stopped runner they all go for them. */
const GRAB = 9;

/** A bot sees a runner coming from this far (meters), and goes after them this often, unless so many bots are at it already: the prize is for one. */
const NOTICE = RUN_SEEN;
const CHASE_WISH = 0.85;
const CHASE_FULL = 5;
/** It gives up once the runner is this far and getting away, and has eyes for them again after this long (seconds). */
const GIVE_UP = 18;
const REST = 3;
/** It looks this far ahead (seconds) for a place where it can be before the runner. */
const CUT_OFF = 6;
/** A human this close to the runner is part of the circle. */
const HUMAN_IN = 25;

/** The bots after each runner now, by when they last said so. */
const after = new WeakMap<RunSpot, Map<number, number>>();
const isAfter = (r: RunSpot, id: number, now: number) => now - (after.get(r)?.get(id) ?? -9) < 1;

/** How fast someone can go now: a sprint, or a walk when they are tired. */
const paceOf = (p: Player) => (p.stamina > SPENT && !p.exhausted ? sprintSpeed(p.skills) : WALK_SPEED);

export class RunnerBot {
  private way: number | null = null;
  private room = 0;
  private thinkAt = 0;
  /** How far off this stone is aimed, while it draws, and when it slings again at the earliest. */
  private aimOff: number | null = null;
  private slingAt = 0;
  /** The runner it is after. */
  chasing: RunSpot | undefined;
  /** The run it last made up its mind about, whether it wants to, and until when it does not look at runners. */
  private mind: { id: number; yes: boolean } | null = null;
  private restUntil = 0;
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

  /** A runner comes near: it goes after them or not, and gives up once they got past. `free`: whether it can leave what it does. */
  look(free: boolean) {
    const { sim, me, rng } = this;
    const r = this.chasing;
    if (r) {
      const runner = sim.player(r.runner ?? -1);
      const off = runner ? sub(runner.pos, me.pos) : undefined;
      const away = !!runner && !!off && len(off) > GIVE_UP && off.x * runner.vel.x + off.z * runner.vel.z > 0 && !this.cutOff(runner);
      if (!runner || me.ghost || me.bones || me.ride || r.id !== this.mind?.id || away) {
        this.chasing = undefined;
        this.restUntil = sim.time + REST;
      } else after.get(r)!.set(me.id, sim.time);
      return;
    }
    if (!free || me.ghost || me.bones || me.ride || sim.time < this.restUntil) return;
    const near = sim.runNear(me);
    if (!near || near.runner === me.id || sim.time < near.startsAt || !within(me.pos, near.pos, NOTICE)) return;
    if (this.mind?.id !== near.id) this.mind = { id: near.id, yes: this.brain.only === 'run' || rng.next() < CHASE_WISH };
    if (!this.mind.yes) return;
    let team = after.get(near);
    if (!team) after.set(near, (team = new Map()));
    if ([...team.keys()].filter((id) => isAfter(near, id, sim.time)).length >= CHASE_FULL) return;
    // Someone who is already past and faster is not worth the trouble.
    const runner = sim.player(near.runner!)!;
    if (!within(me.pos, runner.pos, GIVE_UP) && !this.cutOff(runner)) return;
    team.set(me.id, sim.time);
    this.chasing = near;
  }

  /** Where it can be before the runner, if they go on like this, and whether that takes a sprint. */
  private cutOff(runner: Player): { to: Vec2; sprint: boolean } | null {
    const { me } = this;
    const fast = paceOf(me);
    let run: Vec2 | null = null;
    for (let t = 0.25; t <= CUT_OFF; t += 0.25) {
      const at = wrap(add(runner.pos, scale(runner.vel, t)));
      if (this.nav.isBlocked(at)) break;
      const d = dist(me.pos, at) - 1;
      if (d <= WALK_SPEED * t) return { to: at, sprint: false };
      if (!run && t <= me.stamina && d <= fast * t) run = at;
    }
    return run && { to: run, sprint: true };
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
    if (this.chasing !== spot) return null;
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
      for (const q of sim.players) if (q !== me && !q.ghost && !q.bones && !q.ride && (!near || dist(q.pos, me.pos) < dist(near.pos, me.pos))) near = q;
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

  /** A stone at the runner, if it would stop them and nobody is in the way. It keeps walking. */
  private sling(input: PlayerInput, spot: RunSpot) {
    const { sim, me } = this;
    const runner = sim.player(spot.runner!);
    if (!me.action) {
      this.aimOff = null;
      if (!runner || me.item !== 'slingshot' || sim.time < Math.max(me.readyAt, this.slingAt) || !sim.canBeStunned(runner)) return;
      if (!within(me.pos, runner.pos, SLING_FAR) || within(me.pos, runner.pos, SLING_NEAR) || !this.clearLine(runner)) return;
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
    // Ahead of them: to where they are going. Those behind spread out, for when they turn.
    const cut = d > POUNCE ? this.cutOff(runner) : null;
    if (cut) return cut;
    if (d > FAR) return { to: lead(2), sprint: false };

    const circle = sim.chasers(spot, FAR).filter((q) => q === me || (q.isHuman ? within(q.pos, runner.pos, HUMAN_IN) : isAfter(spot, q.id, sim.time)));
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
