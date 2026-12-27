/**
 * The runner: swift shoes lie somewhere. Whoever takes them puts up a stake and is faster than everyone. They are paid, straight
 * into their purse, for as long as others are near, and get the stake back when the time is up. Everyone alive and on foot can
 * catch them: one touch, and whoever made it has the stake, all of it.
 * Nobody signs up for it. So getting away from those behind you is not the end of it: whoever you come across next can cut you
 * off, and staying clear of everyone earns nothing.
 * So a catch always costs the runner the same, and the longer they lasted, the less they lose by it.
 * A competitive risky game: the stake goes from one player to another, and no coins are made by a catch.
 */
import {
  dist,
  Rng,
  v,
  Vec2,
  within,
} from '../math';
import type { Sim, SimOptions } from '../sim';
import { staminaMax } from '../skills';
import { OnSim } from './onSim';
import type { Player } from './types';

/** The runner walks and sprints this many times as fast as they would without the shoes. */
export const RUN_SPEED = 1.25;
/** The runner starts with a full bar, whatever boots they have, and it comes back this fast while they do not sprint, also while walking (seconds of sprint per second). */
export const RUN_REGEN = 0.15;
/** Sprinting in the swift shoes costs this much of the usual stamina: a chaser with a longer bar cannot just wait until the runner is tired. */
export const RUN_COST = 0.5;
/** The head start: for this long nobody can catch or stun the runner. It pays nothing. */
export const RUN_HEAD_START = 5;
/** Whoever is free this long after that has made it (seconds). */
export const RUN_SECONDS = 90;
/** What it takes to start, which goes to whoever catches the runner (see balanceGuide.md for what that comes to). */
export const RUN_STAKE = 500;
/** What the runner is paid every RUN_PAY_SECONDS with someone after them, and how many times that with someone close. */
export const COINS_PER_RUN = 10;
export const RUN_PAY_SECONDS = 2;
export const RUN_CLOSE_PAY = 2;
/** Someone within this many meters is after them, and within this many is close: running far away earns nothing. */
export const RUN_NEAR = 25;
export const RUN_CLOSE = 8;
/** It pays nothing while they have been within RUN_ROAM meters of one place for longer than RUN_LINGER seconds. */
export const RUN_LINGER = 4;
export const RUN_ROAM = 4;
/** This close (from middle to middle) is a touch. */
export const RUN_TOUCH = 1.4;
/** From how close you can take the shoes off the ground. */
export const RUN_REACH = 1.9;
/** New shoes come up this long after a run, at least this far from every living player if they can. */
export const RUN_GAP = 15;
export const RUN_CLEAR = 20;
/** Whoever is this close to a run is told about it. */
export const RUN_SEEN = 60;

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
  /** The runner's coins at stake (set aside), what the run paid them so far, and when it pays next. */
  stake: number;
  earned: number;
  payAt: number;
  /** Where the runner has been hanging around, since when. */
  stay: { pos: Vec2; since: number };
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
        this.runs.push({ id: this.nextRunId++, ...(region === undefined ? {} : { strip: region }), pos, runner: null, startsAt: 0, until: 0, stake: 0, earned: 0, payAt: 0, stay: { pos, since: 0 }, nextAt: null });
      }
  }

  /** The run someone is the runner of. */
  runOf(this: Sim, p: Player): RunSpot | undefined {
    return p.run ? this.runs.find((r) => r.runner === p.id) : undefined;
  }

  /** The run a player has something to do with, if any: their own, or the nearest one going on around here. */
  runNear(this: Sim, p: Player): RunSpot | undefined {
    if (p.ghost || p.bones) return undefined;
    if (p.run) return this.runOf(p);
    let best: RunSpot | undefined;
    for (const r of this.runs) if (r.runner !== null && within(p.pos, r.pos, RUN_SEEN) && (!best || dist(p.pos, r.pos) < dist(p.pos, best.pos))) best = r;
    return best;
  }

  /** Who could catch the runner, within this many meters: everyone alive and on their feet. (Skeletons have a game of their own.) */
  chasers(this: Sim, r: RunSpot, range: number): Player[] {
    return this.players.filter((p) => !p.ghost && !p.bones && !p.ride && p.id !== r.runner && within(p.pos, r.pos, range));
  }

  /** What it takes to put these shoes on. */
  runStake(this: Sim, r: RunSpot): number {
    return this.payAt(r.pos).runStake;
  }

  /** The shoes a player can put on right now, if any. */
  takeableShoes(this: Sim, p: Player): RunSpot | undefined {
    const r = this.shoesHere(p);
    return r && p.coins >= this.runStake(r) ? r : undefined;
  }

  /** The shoes within a player's reach, whether they have the coins or not. */
  shoesHere(this: Sim, p: Player): RunSpot | undefined {
    if (p.ghost || p.bones || p.ride || p.crown || p.run || p.action) return undefined;
    return this.runs.find((r) => r.nextAt === null && r.runner === null && within(p.pos, r.pos, RUN_REACH));
  }

  /** Someone puts on the shoes: they put up the stake, and off they go. */
  takeShoes(this: Sim, p: Player, r: RunSpot) {
    p.run = true;
    p.kite = null;
    p.pickTarget = null;
    p.pickProgress = 0;
    p.stamina = staminaMax(p.skills);
    p.exhausted = false;
    r.runner = p.id;
    r.startsAt = this.time + RUN_HEAD_START;
    r.until = r.startsAt + RUN_SECONDS;
    r.payAt = r.startsAt + RUN_PAY_SECONDS;
    r.stake = Math.min(p.coins, this.runStake(r));
    p.coins -= r.stake;
    r.earned = 0;
    r.pos = { ...p.pos };
    r.stay = { pos: { ...p.pos }, since: r.startsAt };
    this.log('run', `${p.name} runs in the swift shoes, for ${r.stake} coins`, 'good', [p.id], p.pos);
  }

  stepRuns(this: Sim, dt: number) {
    for (const r of this.runs) {
      if (r.nextAt !== null) {
        if (this.time >= r.nextAt) this.placeShoes(r);
        continue;
      }
      if (r.runner === null) continue;
      const p = this.player(r.runner);
      if (!p || p.ghost || p.bones || p.ride) {
        this.loseShoes(r, p);
        continue;
      }
      // Their own boots do nothing meanwhile, so they do not wear out either.
      if (p.boots !== 'plain') p.bootsUntil += dt;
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
        const pay = this.runPay(r);
        r.earned += pay;
        if (pay) this.award(p, pay);
      }
      if (this.time >= r.until) {
        p.coins += r.stake;
        this.log('runWon', `${p.name} outran everyone (+${r.earned})`, 'good', [p.id], p.pos);
        this.endRun(r, p);
      }
    }
  }

  /** Who touches the runner, if anyone: the closest who is not stunned. */
  touching(this: Sim, r: RunSpot): Player | undefined {
    return this.closestTo(r, RUN_TOUCH, (q) => !this.isStunned(q));
  }

  /** The closest of those who could catch the runner, within this many meters. */
  closestTo(this: Sim, r: RunSpot, range: number, can: (q: Player) => boolean = () => true): Player | undefined {
    let best: Player | undefined;
    for (const q of this.chasers(r, range)) if (can(q) && (!best || dist(q.pos, r.pos) < dist(best.pos, r.pos))) best = q;
    return best;
  }

  /** Whether the runner has been in one place for too long to be paid. */
  runLingers(this: Sim, r: RunSpot): boolean {
    return this.time - r.stay.since > RUN_LINGER;
  }

  /** What the runner is paid next: nothing with nobody around or while they stand still, more with someone close. */
  runPay(this: Sim, r: RunSpot): number {
    if (this.runLingers(r) || !this.chasers(r, RUN_NEAR).length) return 0;
    return this.payAt(r.pos).run * (this.chasers(r, RUN_CLOSE).length ? RUN_CLOSE_PAY : 1);
  }

  /** The stake goes to q. (It was set aside: back to the runner first, if they are still here.) */
  payStake(this: Sim, r: RunSpot, p: Player | undefined, q: Player) {
    if (p) {
      p.coins += r.stake;
      this.takeCoins(p, q, r.stake);
    } else q.coins += r.stake;
    r.stake = 0;
  }

  /** The runner is caught: whoever made the touch has the stake. */
  catchRunner(this: Sim, r: RunSpot, p: Player, by: Player) {
    const lost = r.stake;
    this.payStake(r, p, by);
    this.log('runCaught', `${by.name} caught ${p.name}, who earned ${r.earned} and lost ${lost}`, 'info', [by.id, p.id], p.pos);
    this.endRun(r, p);
  }

  /** The runner died, left, was turned into a skeleton, or got on a bike or a zeppelin. That is no way out: whoever was closest has the stake. With nobody near they get it back. */
  loseShoes(this: Sim, r: RunSpot, p: Player | undefined) {
    const by = this.closestTo(r, RUN_NEAR, (q) => q !== p);
    if (by) this.payStake(r, p, by);
    else if (p) p.coins += r.stake;
    this.log('runLost', p ? `${p.name} lost the swift shoes${by ? ` and the stake, to ${by.name}` : ''}` : 'The swift shoes are gone', 'info', [...(p ? [p.id] : []), ...(by ? [by.id] : [])], r.pos);
    this.endRun(r, p);
  }

  /** The shoes are gone: new ones come up somewhere else. */
  endRun(this: Sim, r: RunSpot, p: Player | undefined) {
    if (p) p.run = null;
    Object.assign(r, { runner: null, stake: 0, nextAt: this.time + RUN_GAP });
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
