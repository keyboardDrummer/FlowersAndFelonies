/**
 * Loading and unloading wagons (the numbers are in ../wagon.ts; driving one is in bikes.ts, and crates themselves are in crates.ts).
 *
 * A crate on a wagon belongs to whoever drives it, as one on a head belongs to whoever carries it. With nobody on the bench it is there for the
 * taking, crate by crate or wagon and all.
 */
import { Bike, BIKE_BOARD_SPEED } from '../bike';
import {
  Crate,
  CRATE_DOOR,
  CRATE_LIES,
  crateName,
} from '../crates';
import { dist, within } from '../math';
import type { Shack } from '../shacks';
import type { Sim } from '../sim';
import { WAGON_CRATES, WAGON_REACH } from '../wagon';
import { OnSim } from './onSim';
import type { Player } from './types';

export class WagonRules extends OnSim {
  /** The wagon p drives, if any. */
  wagonOf(this: Sim, p: Player): Bike | undefined {
    const r = p.ride;
    if (r?.seat !== 'driver' || r.phase === 'on') return undefined;
    const b = this.bike(r.vehicle);
    return b?.wagon ? b : undefined;
  }

  cratesOn(this: Sim, b: Bike): Crate[] {
    return this.crates.filter((c) => c.wagon === b.id);
  }

  /** The crates p brings along: the one on their head, or all on the wagon they drive. */
  cargoOf(this: Sim, p: Player): Crate[] {
    const c = this.crateOf(p);
    if (c) return [c];
    const b = this.wagonOf(p);
    return b ? this.cratesOn(b) : [];
  }

  /** What the crates that p brings along would pay, each in the town that pays most for it. */
  cargoWorth(this: Sim, p: Player): number {
    return this.cargoOf(p).reduce((sum, c) => sum + Math.max(0, ...this.crateBuyers(c).map((t) => this.cratePay(c, t.pos))), 0);
  }

  /** Whether someone else can not get at this crate: it is carried, or on a wagon with someone on the bench (or getting on it). */
  crateHeld(this: Sim, c: Crate): boolean {
    return c.carrier !== null || (c.wagon !== null && this.players.some((p) => p.ride?.vehicle === c.wagon));
  }

  /** The wagon p can put the crate they carry in: the nearest with room that (nearly) stands still. */
  wagonBy(this: Sim, p: Player): Bike | undefined {
    if (p.crate === null) return undefined;
    let best: Bike | undefined;
    for (const b of this.bikes) {
      if (!b.wagon || b.speed > BIKE_BOARD_SPEED || !within(p.pos, b.pos, WAGON_REACH) || (best && dist(p.pos, best.pos) <= dist(p.pos, b.pos))) continue;
      if (this.cratesOn(b).length < WAGON_CRATES && !this.wallBetween(p.pos, b.pos)) best = b;
    }
    return best;
  }

  /** The crate the driver of a wagon can load from the bench: of a stack, one from the top. */
  loadableCrate(this: Sim, p: Player): Crate | undefined {
    const b = this.wagonOf(p);
    if (!b || p.ride!.phase !== 'riding' || b.speed > BIKE_BOARD_SPEED || this.isStunned(p) || this.cratesOn(b).length >= WAGON_CRATES) return undefined;
    let best: Crate | undefined;
    for (const c of this.crates)
      if (c.carrier === null && c.wagon === null && within(b.pos, c.pos, WAGON_REACH) && (!best || (c.slot ?? -1) > (best.slot ?? -1)) && !this.wallBetween(b.pos, c.pos)) best = c;
    return best;
  }

  /** Puts a crate in a wagon: from the ground, a stack or the head of p. */
  loadCrate(this: Sim, p: Player, c: Crate, b: Bike) {
    if (p.crate === c.id) p.crate = null;
    Object.assign(c, { carrier: null, slot: null, until: null, wagon: b.id, pos: { ...b.pos } });
    this.log('crate', `${p.name} put a ${crateName(c)} in a wagon`, 'info', [p.id], p.pos);
  }

  /** A wagon fell apart: its crates lie around where it stood, for anyone to take. */
  spillWagon(this: Sim, b: Bike) {
    this.cratesOn(b).forEach((c, i) => Object.assign(c, { wagon: null, until: this.time + CRATE_LIES, pos: this.freeSpotBy(b.pos, 0.9, b.heading + (i * Math.PI) / 3) }));
  }

  /** A crate on a wagon: sold when it is driven onto the square of the town it is for. */
  stepOnWagon(this: Sim, c: Crate, towns: Shack[]) {
    const b = this.bike(c.wagon!);
    if (!b) {
      // (Only when something went wrong, as in a mended save: see spillWagon.)
      Object.assign(c, { wagon: null, until: this.time + CRATE_LIES });
      return;
    }
    // Where it last stood still: guests are not sent all of its crates again with every step it goes.
    if (b.speed === 0 && dist(c.pos, b.pos) > 0) c.pos = { ...b.pos };
    if (!towns.some((t) => dist(b.pos, t.pos) <= CRATE_DOOR)) return;
    const driver = this.rider(b, 'driver');
    if (!driver || driver.ride!.phase === 'on') return;
    const town = this.crateBuyers(c).find((t) => dist(b.pos, t.pos) <= CRATE_DOOR);
    if (town) this.sellCrate(driver, c, town);
  }
}
