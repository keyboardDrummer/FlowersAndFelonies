/**
 * Wagons, sold at the vehicle shop: a donkey, a bench and room for several crates of goods (see crates.ts). It is a kind of bike to the
 * rules (see bike.ts): anyone can take the reins, one more can ride along and fight, and it falls apart after a while. It never drives by itself, and
 * it goes no faster than someone on foot with a crate: all it does is bring several at once.
 */
import { WALK_SPEED } from './skills';

export const WAGON_PRICE = 120;
/** It takes this many crates. */
export const WAGON_CRATES = 6;
/** Top speed (m/s), and how fast it turns (radians per second). */
export const WAGON_TOP = WALK_SPEED;
export const WAGON_TURN = 1.6;
/** From the wagon you load crates this close by, and on foot you put one in from this close (meters). To take one out you stand next to it, as for getting on (BIKE_REACH). */
export const WAGON_REACH = 3.5;
/** The two on the bench sit this far from its middle (meters). */
export const WAGON_SEAT_ASIDE = 0.33;
/** Getting off, you stand this far from the middle of the bench: next to the wagon (meters). */
export const WAGON_SIDE = 1.5;
