/**
 * Bikes, sold at the vehicle shop. A bike is a thing in the world, not something you
 * carry: whoever gets on it rides it, whoever bought it. It has room for a driver, who
 * cannot attack, and one passenger on the back, who can. Getting on and off takes a
 * moment, and a while after it was bought the bike falls apart, ridden or not.
 */
import { Vec2 } from './math';

export const BIKE_PRICE = 60;
/** A bike lasts this long from the moment it is bought. */
export const BIKE_SECONDS = 600;
/** Getting on and off takes this long, and you cannot attack meanwhile. */
export const BIKE_ON_SECONDS = 1.0;
export const BIKE_OFF_SECONDS = 0.8;
/** You can get on a bike this close by. */
export const BIKE_REACH = 2;
/** Nobody gets on a bike going faster than this, so a driver can ride away from an unwanted passenger. */
export const BIKE_BOARD_SPEED = 1.5;
/** Top speed (m/s): faster than any sprint. Speeds up, brakes and rolls to a stop this fast (m/s²). */
export const BIKE_TOP = 10;
export const BIKE_ACCEL = 4;
export const BIKE_BRAKE = 12;
export const BIKE_COAST = 3;
/** How fast it turns (radians per second). */
export const BIKE_TURN = 2.4;
/** Steering further round than this brakes first, then turns around slowly. */
export const BIKE_REVERSE_ANGLE = 2.2;
/** How far behind the driver the passenger sits. */
export const BIKE_SEAT_GAP = 0.68;

export type Seat = 'driver' | 'passenger';

export interface Bike {
  id: number;
  /** Who bought it (player id). Only for the record: anyone can ride it. */
  owner: number;
  pos: Vec2;
  heading: number;
  speed: number;
  /** It falls apart at this time. */
  until: number;
  /** It is a wagon, for crates (see wagon.ts). */
  wagon?: true;
}

/**
 * A player on a bike or a zeppelin (see zeppelin.ts), or up on a watchtower (see rules/lookouts.ts), or getting on or off one. The seat is taken from the moment they start getting on.
 */
export interface Ride {
  /** The id of the bike or zeppelin: they are numbered together. For a watchtower see towerRide. */
  vehicle: number;
  seat: Seat;
  /** Aboard a zeppelin or on a watchtower: which place on its deck (see PLACES and TOWER_PLACES). */
  place?: number;
  phase: 'on' | 'riding' | 'off';
  /** On a watchtower: looking through the binoculars. */
  spying?: boolean;
  /** When getting on or off started, and when it is done. */
  start: number;
  end: number;
}
