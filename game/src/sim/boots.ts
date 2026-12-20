/**
 * Boots: how your stamina comes back. Everyone starts in runner boots; the others are
 * bought at a cobbler's shack, worn until you die, and then you are back in runner boots.
 * Boots are worn, not carried: they do not take the place of a weapon.
 */
import { WALK_SPEED } from './skills';

export type Boot = 'runner' | 'sprint' | 'skates' | 'quiet';

export interface BootSpec {
  id: Boot;
  name: string;
  /** Coins at a cobbler's shack (0: free, what everyone starts in). */
  price: number;
  /** One line for the shack. */
  blurb: string;
}

/** Runner boots: stamina comes back only while you stand still, this many seconds of sprint per second. */
export const RUNNER_REGEN = 1.0;
/** Sprint boots: after a sprint you are slowed to this share of walking speed until the bar is full again. */
export const WINDED_SPEED = 0.6;
/** Quiet boots: sneaking at full walking speed uses this many seconds of sprint per second. */
export const QUIET_COST = 0.5;
/** Quiet boots: stamina comes back this fast, moving or not, but never while you sneak (or sprint). */
export const QUIET_REGEN = 0.3;

export const BOOTS: BootSpec[] = [
  {
    id: 'runner',
    name: 'Runner boots',
    price: 0,
    blurb: 'What everyone wears. Stamina comes back only while you stand still, but you never slow down.',
  },
  {
    id: 'sprint',
    name: 'Sprint boots',
    price: 30,
    blurb:
      'Stamina comes back even while you move, but until the bar is full again you are slow. A sprint is paid back in slowness: it gets you there sooner, never further. The only boots that grip on the wet ground under the storm: dart out of a lightning circle, and pick up its glass.',
  },
  {
    id: 'skates',
    name: 'Skates',
    price: 40,
    blurb:
      'No sprinting, and slower than walking at first: but keep going straight and you pick up speed, up to faster than most sprints. Turn and the speed is gone.',
  },
  {
    id: 'quiet',
    name: 'Quiet boots',
    price: 40,
    blurb:
      'Sneak as fast as you walk: good for following someone and picking their pocket. It uses stamina, which comes back slowly, and only while you are not sneaking.',
  },
];

/** Skates: from this share of walking speed (slower than a walk) up to SKATE_TOP times it, going straight for SKATE_RAMP seconds. */
export const SKATE_START = 0.75;
export const SKATE_TOP = 2;
export const SKATE_RAMP = 4;
/** Turning loses this share of the glide per radian turned (a right angle loses it all). */
export const SKATE_TURN_LOSS = 0.65;
/** Standing still or nearly so: the glide is lost this fast (share per second). */
export const SKATE_STOP_LOSS = 3;

const BY_ID = new Map(BOOTS.map((b) => [b.id, b]));
export const bootSpec = (id: string | null | undefined): BootSpec | undefined => (id ? BY_ID.get(id as Boot) : undefined);
export const isBoot = (id: unknown): id is Boot => typeof id === 'string' && BY_ID.has(id as Boot);

/**
 * How fast sprint boots refill, for this sprint speed: so that sprinting for a while and then
 * being slowed until the bar is full covers exactly as much ground as walking all that time.
 * Sprinting t seconds and then refilling for t / R: S·t + s·t/R = W·(t + t/R), so R = (W - s) / (S - W).
 */
export const sprintBootRegen = (sprint: number) => (WALK_SPEED * (1 - WINDED_SPEED)) / Math.max(0.1, sprint - WALK_SPEED);
