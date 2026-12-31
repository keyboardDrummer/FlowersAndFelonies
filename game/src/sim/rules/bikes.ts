/** Riding bikes, and buying vehicles (the numbers are in ../bike.ts). */
import {
  Bike,
  BIKE_ACCEL,
  BIKE_BOARD_SPEED,
  BIKE_BRAKE,
  BIKE_COAST,
  BIKE_OFF_SECONDS,
  BIKE_ON_SECONDS,
  BIKE_PRICE,
  BIKE_REACH,
  BIKE_REVERSE_ANGLE,
  BIKE_SEAT_GAP,
  BIKE_SECONDS,
  BIKE_TOP,
  BIKE_TURN,
  Ride,
  Seat,
} from '../bike';
import { PLAIN_REGEN, RUNNER_REGEN, sprintBootRegen } from '../boots';
import { PLAYER_RADIUS } from '../constants';
import {
  add,
  angleDiff,
  clampLen,
  dist,
  fromHeading,
  heading,
  isPos,
  len,
  onMap,
  scale,
  sub,
  v,
  Vec2,
} from '../math';
import { extraRoom, shackBody, TOWER_LADDER_SECONDS } from '../shacks';
import { WALL_HALF } from '../walls';
import type { Sim } from '../sim';
import { sprintSpeed } from '../skills';
import {
  WAGON_PRICE,
  WAGON_SEAT_ASIDE,
  WAGON_SIDE,
  WAGON_TOP,
  WAGON_TURN,
} from '../wagon';
import { ZEPPELIN_LADDER_SECONDS, ZEPPELIN_PRICE } from '../zeppelin';
import { staminaCap } from './movement';
import { towerRide } from './lookouts';
import { OnSim } from './onSim';
import type { Player, PlayerInput } from './types';

/** What the vehicle shop sells, and for how much. */
export type VehicleKind = 'bike' | 'wagon' | 'zeppelin';
export const VEHICLE_PRICE: Record<VehicleKind, number> = { bike: BIKE_PRICE, wagon: WAGON_PRICE, zeppelin: ZEPPELIN_PRICE };
export const isVehicleKind = (x: unknown): x is VehicleKind => x === 'bike' || x === 'wagon' || x === 'zeppelin';
/** "bike" or "wagon". */
export const bikeName = (b: Pick<Bike, 'wagon'>) => (b.wagon ? 'wagon' : 'bike');

export class BikeRules extends OnSim {
  static readonly lists = {
    bikes: 'copied',
  } as const;
  static readonly ids = {
    nextVehicleId: (sim: Sim) => [...sim.bikes, ...sim.zeppelins].map((b) => b.id),
  };
  static readonly mends = {
    bikes: (x: Partial<Bike>, sim: Sim): Bike | undefined => (isPos(x.pos) ? { owner: -1, heading: 0, speed: 0, until: sim.time + BIKE_SECONDS, ...(x as Pick<Bike, 'id' | 'pos'>) } : undefined),
  };
  static readonly orders = {
    buyVehicle: (x: unknown) => (isVehicleKind(x) ? x : undefined),
    mount: (x: unknown) => (x ? true : undefined),
  };

  /** The bikes and wagons around, ridden or parked. Who is on one is kept with the players (Player.ride). */
  readonly bikes: Bike[] = [];
  nextVehicleId = 1;

  bike(this: Sim, id: number): Bike | undefined {
    return this.bikes.find((b) => b.id === id);
  }

  /** Who has a seat on a bike, also while they are still getting on. */
  rider(this: Sim, b: Bike, seat: Seat): Player | undefined {
    return this.players.find((p) => p.ride?.vehicle === b.id && p.ride.seat === seat);
  }

  /** Whether two players are on the same bike or zeppelin: they do not bump into or hit each other. */
  shareRide(this: Sim, p: Player, q: Player): boolean {
    return !!p.ride && p.ride.vehicle === q.ride?.vehicle;
  }

  /** Whether a player's hands are free to attack: not while driving a bike or steering a zeppelin, nor while getting on or off one, nor with binoculars or a crate in them. */
  handsFree(this: Sim, p: Player): boolean {
    if (p.crate !== null) return false;
    return !p.ride || (p.ride.seat === 'passenger' && p.ride.phase === 'riding' && !p.ride.spying);
  }

  canBuyVehicle(this: Sim, p: Player, kind: VehicleKind): boolean {
    return this.shackAt(p)?.kind === 'vehicles' && this.canPay(p, this.askedPrice(p, VEHICLE_PRICE[kind]), 'gear');
  }

  /** The nearest bike a player can get on now, and the seat they would get: the driver's if it is free. */
  boardable(this: Sim, p: Player): { bike: Bike; seat: Seat } | undefined {
    if (p.ghost || p.ride || p.jumpY > 0) return undefined;
    let best: { bike: Bike; seat: Seat } | undefined;
    let bestD = BIKE_REACH;
    for (const bike of this.bikes) {
      const d = dist(p.pos, bike.pos);
      if (d > bestD || bike.speed > BIKE_BOARD_SPEED || this.wallBetween(p.pos, bike.pos)) continue;
      const seat = !this.rider(bike, 'driver') ? 'driver' : !this.rider(bike, 'passenger') ? 'passenger' : null;
      if (!seat) continue;
      best = { bike, seat };
      bestD = d;
    }
    return best;
  }

  /** Buys a bike, a wagon or a zeppelin at a vehicle shop. It is right by the buyer (a zeppelin overhead), for whoever gets on it first. */
  buyVehicle(this: Sim, p: Player, kind: VehicleKind) {
    if (!this.canBuyVehicle(p, kind)) return;
    this.spend(p, this.askedPrice(p, VEHICLE_PRICE[kind]), 'gear');
    if (kind === 'bike') this.addBike(this.freeSpotBy(p.pos, 1.3, p.facing), p.facing, p.id);
    else if (kind === 'wagon') this.addWagon(this.freeSpotBy(p.pos, WAGON_SIDE, p.facing), p.facing, p.id);
    else this.addZeppelin(p.pos, p.facing, p);
    this.sold(p, VEHICLE_PRICE[kind], `a ${kind}`);
  }

  addBike(this: Sim, pos: Vec2, facing: number, owner: number): Bike {
    const b: Bike = { id: this.nextVehicleId++, owner, pos: { ...pos }, heading: facing, speed: 0, until: this.time + BIKE_SECONDS };
    this.bikes.push(b);
    return b;
  }

  addWagon(this: Sim, pos: Vec2, facing: number, owner: number): Bike {
    return Object.assign(this.addBike(pos, facing, owner), { wagon: true as const });
  }

  /** Open ground this far from a spot, trying to the left of a heading first; the spot itself if there is none. */
  freeSpotBy(this: Sim, pos: Vec2, r: number, facing: number): Vec2 {
    const solid = [...this.shacks.map((s) => ({ pos: shackBody(s).pos, r: 1.4 + extraRoom(s) })), ...this.totems.map((t) => ({ pos: t.pos, r: 1.4 }))];
    for (const turn of [0.5, -0.5, 0.75, -0.75, 0.25, -0.25, 1, 0]) {
      const c = onMap(add(pos, scale(fromHeading(facing + turn * Math.PI), r)));
      if (this.world.blocked(c) || this.world.obstaclesNear(c, PLAYER_RADIUS).length > 0 || this.wallNear(c, PLAYER_RADIUS + WALL_HALF) || this.wallBetween(pos, c)) continue;
      if (solid.some((o) => dist(o.pos, c) < o.r) || this.bikes.some((b) => b.speed === 0 && dist(b.pos, c) < 0.7)) continue;
      return c;
    }
    return { ...pos };
  }

  /** Starts getting on the bike at hand (or else up the ladder of a zeppelin or a watchtower), or off the one you are on. While still getting on, it calls that off. */
  mount(this: Sim, p: Player) {
    const t = this.time;
    if (p.ride) {
      const z = this.zeppelin(p.ride.vehicle);
      if (p.ride.phase === 'on') p.ride = null;
      else if (p.ride.phase === 'riding' && (!z || this.canLeave(z))) {
        p.ride = { ...p.ride, phase: 'off', start: t, end: t + (z ? ZEPPELIN_LADDER_SECONDS : p.ride.vehicle < 0 ? TOWER_LADDER_SECONDS : BIKE_OFF_SECONDS), spying: undefined };
        p.action = null;
      }
      return;
    }
    const at = this.boardable(p);
    const up = at ? undefined : this.boardableZeppelin(p);
    const climb = at || up ? undefined : this.climbable(p);
    if (at) p.ride = { vehicle: at.bike.id, seat: at.seat, phase: 'on', start: t, end: t + BIKE_ON_SECONDS };
    else if (up) p.ride = { vehicle: up.zeppelin.id, seat: up.seat, place: up.place, phase: 'on', start: t, end: t + ZEPPELIN_LADDER_SECONDS };
    else if (climb) p.ride = { vehicle: towerRide(climb.tower), seat: 'passenger', place: climb.place, phase: 'on', start: t, end: t + TOWER_LADDER_SECONDS };
    else return;
    // The crate in their hands goes in the wagon first, if there is room.
    if (at?.bike.wagon && this.wagonBy(p) === at.bike) this.loadCrate(p, this.crateOf(p)!, at.bike);
    p.action = null;
    p.combo = null;
    p.ritual = null;
    p.pickTarget = null;
    p.pickProgress = 0;
    p.sprinting = false;
    p.glide = 0;
  }

  /** A player on a bike or zeppelin, or getting on or off: the driver steers, the passenger is carried along (see stepBikes, stepZeppelins). */
  stepRide(this: Sim, p: Player, r: Ride, input: PlayerInput, dt: number) {
    const bike = this.bike(r.vehicle);
    p.sprinting = false;
    p.sneaking = false;
    const move = clampLen(input.move, 1);
    const steering = r.seat === 'driver' && r.phase === 'riding' && len(move) > 0.05;
    // (Nobody gets tired of holding the reins.)
    const pedalling = steering && !bike?.wagon;

    // Sitting still is a rest: stamina comes back as when standing still, but not while pedalling.
    const regen = p.boots === 'sprint' ? sprintBootRegen(sprintSpeed(p.skills)) : pedalling ? 0 : p.boots === 'plain' ? PLAIN_REGEN : RUNNER_REGEN;
    p.stamina = Math.min(staminaCap(p), p.stamina + regen * dt);
    const z = this.zeppelin(r.vehicle);
    if (r.vehicle < 0) this.stepLookout(p, r, input);
    else if (z) this.stepAboard(p, r, z, move, dt);
    else if (!bike) p.ride = null;
    else if (r.phase === 'on') this.getOn(p, r, bike, dt);
    else {
      if (r.seat === 'driver') this.drive(p, bike, steering ? move : null, r.phase === 'off', dt);
      if (r.phase === 'off' && this.time >= r.end) {
        p.ride = null;
        p.vel = v(0, 0);
        p.pos = this.freeSpotBy(bike.pos, bike.wagon ? WAGON_SIDE : 0.9, bike.heading);
      }
    }
    this.updateStealth(p, dt);
  }

  getOn(this: Sim, p: Player, r: Ride, bike: Bike, dt: number) {
    const seat = r.seat === 'driver' ? bike.pos : this.backSeat(bike);
    p.vel = v(0, 0);
    // It rode off, or was pushed away.
    if (bike.speed > BIKE_BOARD_SPEED || dist(p.pos, seat) > BIKE_REACH + BIKE_SEAT_GAP + 0.5) {
      p.ride = null;
      return;
    }
    const left = r.end - this.time;
    if (left > 0) {
      p.pos = onMap(add(p.pos, scale(sub(seat, p.pos), Math.min(1, dt / left))));
      return;
    }
    p.pos = { ...seat };
    p.ride = { ...r, phase: 'riding' };
    const owner = bike.owner !== p.id ? this.player(bike.owner) : undefined;
    const whose = owner ? `${owner.name}'s ${bikeName(bike)}` : `a ${bikeName(bike)}`;
    this.log('bike', r.seat === 'driver' ? `${p.name} rides off on ${whose}` : `${p.name} got on ${bike.wagon ? 'the bench' : 'the back'} of ${whose}`, 'info', [p.id], p.pos);
  }

  /** Steers and speeds up toward where the driver wants to go; a bike turns in a curve, and not on the spot at speed. */
  drive(this: Sim, p: Player, b: Bike, move: Vec2 | null, stopping: boolean, dt: number) {
    let target = 0;
    let slow = stopping ? BIKE_BRAKE : BIKE_COAST;
    if (move) {
      const turn = b.wagon ? WAGON_TURN : BIKE_TURN;
      const off = angleDiff(heading(move), b.heading);
      b.heading = angleDiff(b.heading + Math.max(-turn * dt, Math.min(turn * dt, off)), 0);
      const back = Math.abs(off) > BIKE_REVERSE_ANGLE;
      // Slower through a sharp turn; steering right back brakes before turning around.
      target = back ? BIKE_BOARD_SPEED : (b.wagon ? WAGON_TOP : BIKE_TOP) * this.roadBoost(p) * len(move) * Math.max(0.35, Math.cos(off));
      slow = BIKE_BRAKE;
    }
    b.speed = b.speed < target ? Math.min(target, b.speed + BIKE_ACCEL * dt) : Math.max(target, b.speed - slow * dt);
    const dir = fromHeading(b.heading);
    const rise = this.world.groundAt(add(p.pos, dir)) - this.world.groundAt(p.pos);
    const slope = rise > 0 ? 1 / (1 + rise * 0.9) : Math.min(1.15, 1 - rise * 0.1);
    p.facing = b.heading;
    p.vel = scale(dir, b.speed * slope);
    this.moveBy(p, scale(p.vel, dt));
  }

  /** Where the passenger sits: on the back of a bike, or next to the driver of a wagon. */
  backSeat(this: Sim, b: Bike): Vec2 {
    return onMap(add(b.pos, b.wagon ? scale(fromHeading(b.heading - Math.PI / 2), WAGON_SEAT_ASIDE) : scale(fromHeading(b.heading), -BIKE_SEAT_GAP)));
  }

  /** After everyone moved: bikes go where their driver went and take the passenger along, and old ones fall apart. */
  stepBikes(this: Sim, dt: number) {
    for (let i = this.bikes.length - 1; i >= 0; i--) {
      const b = this.bikes[i];
      const driver = this.rider(b, 'driver');
      const passenger = this.rider(b, 'passenger');
      if (this.time >= b.until) {
        for (const p of [driver, passenger]) {
          if (!p) continue;
          p.ride = null;
          p.action = null;
        }
        this.spillWagon(b);
        this.bikes.splice(i, 1);
        this.log('bikeEnd', `A ${bikeName(b)} fell apart`, 'info', [driver, passenger].flatMap((p) => (p ? [p.id] : [])), b.pos);
        continue;
      }
      if (driver && driver.ride!.phase !== 'on') {
        // Riding into something takes the speed out.
        b.speed = Math.min(b.speed, (dist(b.pos, driver.pos) / dt) * 1.5 + BIKE_ACCEL * dt);
        b.pos = onMap(driver.pos);
      } else b.speed = 0;
      if (passenger && passenger.ride!.phase !== 'on') {
        passenger.pos = this.backSeat(b);
        passenger.vel = scale(fromHeading(b.heading), b.speed);
      }
    }
  }
}
