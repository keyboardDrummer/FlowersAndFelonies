/**
 * The runner: swift shoes lie somewhere, and whoever puts them on is faster than everyone else and has to stay out of their
 * hands. For as long as someone is after them, a pot fills up; when the time is up it is all theirs. One touch ends it: then
 * they keep half, and everyone close to the catch shares the rest, whoever made the touch. Chasing a faster player from
 * behind never works, so it takes a few who close in from all sides. (On open land it takes at least pi / asin(1 / RUN_SPEED)
 * players to leave no way out: with 1.25 that is 3.4, and rivers and woods do some of the work.)
 * A competitive safe game: the pot is not anyone's until the end, so nobody loses coins they had.
 */
import {
  dist,
  Rng,
  v,
  Vec2,
  within,
} from '../math';
import type { Sim, SimOptions } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

/** The runner walks and sprints this many times as fast as they would without the shoes. */
export const RUN_SPEED = 1.25;
/** Their stamina can fill the whole bar, whatever boots they had, and comes back this fast while they do not sprint, also while walking (seconds of sprint per second). */
export const RUN_REGEN = 0.15;
/** For this long after putting the shoes on nobody can catch them: their head start. It pays nothing. */
export const RUN_HEAD_START = 5;
/** Whoever is free this long after that has made it (seconds). */
export const RUN_SECONDS = 90;
/** What goes into the pot every RUN_PAY_SECONDS with someone after them, and how many times that with someone close. */
export const COINS_PER_RUN = 10;
export const RUN_PAY_SECONDS = 2;
export const RUN_CLOSE_PAY = 2;
/** Someone within this many meters is after them, and within this many is close: running far away earns nothing. */
export const RUN_NEAR = 25;
export const RUN_CLOSE = 8;
/** The pot does not grow while they have been within RUN_ROAM meters of one place for longer than RUN_LINGER seconds. */
export const RUN_LINGER = 4;
export const RUN_ROAM = 4;
/**
 * A stone stops the runner for a moment, like anyone. But whoever slung it cannot make the catch for this long after (seconds), so
 * that someone else has to: alone with a slingshot, catching a runner would be easy.
 */
export const RUN_STONE_WAIT = 2;
/** This close (from middle to middle) is a touch. */
export const RUN_TOUCH = 1.4;
/** What a caught runner keeps of the pot. */
export const RUN_KEEP = 0.5;
/** Everyone this close to the catch shares the rest: cutting off a way out counts as much as the touch. */
export const RUN_SHARE = 15;
/** From how close you can take the shoes off the ground. */
export const RUN_REACH = 1.9;
/** New shoes come up this long after a run, at least this far from every living player if they can. */
export const RUN_GAP = 15;
export const RUN_CLEAR = 20;
/** Whoever is this close to a run is told about it. */
export const RUN_HUNT = 60;

export interface RunSpot {
  /** Another number for every new pair of shoes. */
  id: number;
  /** In a mixed world: the strip of the zone it belongs to. The next shoes come up there too. */
  strip?: number;
  /** Where the shoes lie, or their runner is. */
  pos: Vec2;
  /** Who runs in them (player id), or null while they lie on the ground. */
  runner: number | null;
  /** When their head start is over, and when they have made it. */
  startsAt: number;
  until: number;
  /** The coins at stake, and when some are added next. */
  pot: number;
  payAt: number;
  /** Where the runner has been hanging around, since when. */
  stay: { pos: Vec2; since: number };
  /** Who stopped them with a stone last, and until when that player cannot catch them. */
  stone: { by: number; until: number } | null;
  /** When the next shoes come up somewhere else; null while there are some here. */
  nextAt: number | null;
}

export class RunnerRules extends OnSim {
  static readonly lists = {
    runs: 'shared',
  } as const;
  static readonly ids = {
    nextRunId: (sim: Sim) => sim.runs.map((r) => r.id),
  };

  /** The swift shoes, on the ground or on someone's feet. */
  readonly runs: RunSpot[] = [];
  nextRunId = 1;
  runRng!: Rng;

  /** The shoes, as the game starts. Zones say how many there are; without a zone, none. */
  setUpRuns(this: Sim, seed: number, opts: SimOptions) {
    const { world } = this;
    this.runRng = new Rng(seed * 49979687 + 29);
    for (const { zone, region, home } of world.regions)
      for (let i = 0; i < (opts.runs ?? zone.games.runs ?? 0); i++) {
        // The first ones are not too far from the start.
        const pos = home && i === 0 ? this.findShoeSpot(world.spawnPoint, 30, 90, region) : this.findShoeSpot(v(0, 0), 0, world.halfSize * 1.4, region);
        this.runs.push({ id: this.nextRunId++, ...(region === undefined ? {} : { strip: region }), pos, runner: null, startsAt: 0, until: 0, pot: 0, payAt: 0, stay: { pos, since: 0 }, stone: null, nextAt: null });
      }
  }

  /** The run someone is the runner of. */
  runOf(this: Sim, p: Player): RunSpot | undefined {
    return p.run ? this.runs.find((r) => r.runner === p.id) : undefined;
  }

  /** The run a player has something to do with, if any: their own, or the nearest one going on around here. */
  runNear(this: Sim, p: Player): RunSpot | undefined {
    if (p.ghost) return undefined;
    if (p.run) return this.runOf(p);
    let best: RunSpot | undefined;
    for (const r of this.runs) if (r.runner !== null && within(p.pos, r.pos, RUN_HUNT) && (!best || dist(p.pos, r.pos) < dist(p.pos, best.pos))) best = r;
    return best;
  }

  /** Who may be after the runner, within this many meters: everyone alive and on their feet. */
  chasers(this: Sim, r: RunSpot, range: number): Player[] {
    return this.players.filter((p) => !p.ghost && !p.ride && p.id !== r.runner && within(p.pos, r.pos, range));
  }

  /** The shoes a player can put on right now, if any. */
  takeableShoes(this: Sim, p: Player): RunSpot | undefined {
    if (p.ghost || p.ride || p.crown || p.run || p.action) return undefined;
    return this.runs.find((r) => r.nextAt === null && r.runner === null && within(p.pos, r.pos, RUN_REACH));
  }

  takeShoes(this: Sim, p: Player, r: RunSpot) {
    p.run = true;
    p.kite = null;
    p.pickTarget = null;
    p.pickProgress = 0;
    r.runner = p.id;
    r.startsAt = this.time + RUN_HEAD_START;
    r.until = r.startsAt + RUN_SECONDS;
    r.payAt = r.startsAt + RUN_PAY_SECONDS;
    r.pot = 0;
    r.stone = null;
    r.pos = { ...p.pos };
    r.stay = { pos: { ...p.pos }, since: r.startsAt };
    this.log('run', `${p.name} runs in the swift shoes`, 'good', [p.id], p.pos);
  }

  stepRuns(this: Sim) {
    for (const r of this.runs) {
      if (r.nextAt !== null) {
        if (this.time >= r.nextAt) this.placeShoes(r);
        continue;
      }
      if (r.runner === null) continue;
      const p = this.player(r.runner);
      if (!p || p.ghost || p.ride) {
        this.loseShoes(r, p);
        continue;
      }
      r.pos = { ...p.pos };
      if (!within(p.pos, r.stay.pos, RUN_ROAM)) r.stay = { pos: { ...p.pos }, since: this.time };
      if (this.time < r.startsAt) continue;
      const by = this.touching(r);
      if (by) {
        this.catchRunner(r, p, by);
        continue;
      }
      if (this.time >= r.payAt) {
        r.payAt = this.time + RUN_PAY_SECONDS;
        r.pot += this.runPay(r);
      }
      if (this.time >= r.until) {
        this.award(p, r.pot);
        this.log('runWon', `${p.name} outran everyone (+${r.pot})`, 'good', [p.id], p.pos);
        this.endRun(r, p);
      }
    }
  }

  /** Whether q can catch the runner now: not while stunned, and not right after stopping them with a stone. */
  canCatch(this: Sim, r: RunSpot, q: Player): boolean {
    return !this.isStunned(q) && !(r.stone && r.stone.by === q.id && this.time < r.stone.until);
  }

  /** Who touches the runner, if anyone: the closest. */
  touching(this: Sim, r: RunSpot): Player | undefined {
    let best: Player | undefined;
    for (const q of this.chasers(r, RUN_TOUCH)) if (this.canCatch(r, q) && (!best || dist(q.pos, r.pos) < dist(best.pos, r.pos))) best = q;
    return best;
  }

  /** Whether the runner has been in one place for too long for the pot to grow. */
  runLingers(this: Sim, r: RunSpot): boolean {
    return this.time - r.stay.since > RUN_LINGER;
  }

  /** What goes into the pot next: nothing with nobody after them or while they stand still, more with someone close. */
  runPay(this: Sim, r: RunSpot): number {
    if (this.runLingers(r) || !this.chasers(r, RUN_NEAR).length) return 0;
    return this.payAt(r.pos).run * (this.chasers(r, RUN_CLOSE).length ? RUN_CLOSE_PAY : 1);
  }

  /** The runner is caught: they keep part of the pot, and everyone around who helped to leave them no way out shares the rest. */
  catchRunner(this: Sim, r: RunSpot, p: Player, by: Player) {
    const helpers = this.chasers(r, RUN_SHARE);
    const each = Math.floor((r.pot * (1 - RUN_KEEP)) / helpers.length);
    const kept = r.pot - each * helpers.length;
    this.award(p, kept);
    for (const q of helpers) this.award(q, each);
    this.log(
      'runCaught',
      `${by.name} caught ${p.name}, who keeps ${kept}: ${each} coins for ${helpers.length === 1 ? 'the catch' : `each of the ${helpers.length} around`}`,
      'info',
      [by.id, p.id, ...helpers.filter((q) => q !== by).map((q) => q.id)],
      p.pos,
    );
    this.endRun(r, p);
  }

  /** The runner died, left, or got on a bike or a zeppelin: they keep what a caught runner does, and the rest is gone. */
  loseShoes(this: Sim, r: RunSpot, p: Player | undefined) {
    const kept = Math.floor(r.pot * RUN_KEEP);
    if (p) this.award(p, kept);
    this.log('runLost', p ? `${p.name} lost the swift shoes, and keeps ${kept} coins` : 'The swift shoes are gone', 'info', p ? [p.id] : [], r.pos);
    this.endRun(r, p);
  }

  /** The shoes are gone: new ones come up somewhere else. */
  endRun(this: Sim, r: RunSpot, p: Player | undefined) {
    if (p) p.run = null;
    Object.assign(r, { runner: null, pot: 0, nextAt: this.time + RUN_GAP });
  }

  /** New shoes come up, not right next to anyone: nobody gets them just because they happened to stand there. */
  placeShoes(this: Sim, r: RunSpot) {
    const living = this.players.filter((p) => !p.ghost);
    let best = r.pos;
    let bestRoom = -1;
    for (let k = 0; k < 12 && bestRoom < RUN_CLEAR; k++) {
      const at = this.findShoeSpot(r.pos, 40, this.world.halfSize * 1.4, r.strip);
      const room = Math.min(RUN_CLEAR, ...living.map((p) => dist(p.pos, at)));
      if (room > bestRoom) [best, bestRoom] = [at, room];
    }
    r.id = this.nextRunId++;
    r.pos = { ...best };
    r.stay = { pos: { ...best }, since: this.time };
    r.nextAt = null;
  }

  /** Open, dry land to put shoes on: not among the trees, at the water, or where E does something else. */
  findShoeSpot(this: Sim, near: Vec2, minDist: number, maxDist: number, region?: number): Vec2 {
    const { world } = this;
    let at = near;
    for (let k = 0; k < 40; k++) {
      at = world.findLand(this.runRng, near, minDist, maxDist, region);
      if (world.streamDistAt(at) > 10 && world.obstaclesNear(at, 7).length <= 4 && !this.nearInteraction(at)) break;
    }
    return { ...at };
  }
}
