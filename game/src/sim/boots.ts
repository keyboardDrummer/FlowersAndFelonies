/**
 * Boots: how much stamina you have, and how it comes back. Everyone starts in plain shoes, which have a
 * small stamina bar that refills slowly. Every kind of boots is bought at a cobbler's shack, and wears out after BOOT_LIFE seconds
 * (or when you die): then you are back in plain shoes. So everyone keeps buying boots, which is what
 * cobblers live on (see balanceGuide.md). Boots are worn, not carried: they do not take the place of a weapon.
 */
import { WALK_SPEED } from './skills';

export type Boot = 'plain' | 'runner' | 'sprint' | 'skates' | 'quiet';

export interface BootSpec {
  id: Boot;
  name: string;
  /** Coins at a cobbler's shack (0: plain shoes, what everyone has; not sold). */
  price: number;
  /** One line for the shack. */
  blurb: string;
}

/** Seconds bought boots last, worn or not, before you are back in plain shoes. */
export const BOOT_LIFE = 300;
/** In the last this many seconds, the boots look and are shown as worn out. */
export const BOOT_WORN_SECONDS = 30;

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
    id: 'plain',
    name: 'Plain shoes',
    price: 0,
    blurb: 'What everyone has. A short sprint now and then: a small stamina bar, which comes back slowly and only while you stand still.',
  },
  {
    id: 'runner',
    name: 'Runner boots',
    price: 105,
    blurb: 'Your full stamina bar, which comes back twice as fast as in plain shoes: but only while you stand still. You never slow down.',
  },
  {
    id: 'sprint',
    name: 'Sprint boots',
    price: 115,
    blurb:
      'Stamina comes back even while you move, but until the bar is full again you are slow. A sprint is paid back in slowness: it gets you there sooner, never further. The only boots that grip on the wet ground under the storm: dart out of a lightning circle, and pick up its glass.',
  },
  {
    id: 'skates',
    name: 'Skates',
    price: 125,
    blurb:
      'No sprinting, and slower than walking at first: but keep going straight and you pick up speed, up to faster than most sprints. Turn and the speed is gone.',
  },
  {
    id: 'quiet',
    name: 'Quiet boots',
    price: 125,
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

/** The boots for sale at a cobbler: all but plain shoes. */
export const SOLD_BOOTS = BOOTS.filter((b) => b.price > 0);
/** Plain shoes: this share of your stamina bar. */
export const PLAIN_STAMINA = 0.4;
/** Plain shoes: stamina comes back this fast (seconds of sprint per second), only while standing still. */
export const PLAIN_REGEN = 0.5;
/** The share of the stamina bar these boots give. */
export const staminaShare = (id: Boot) => (id === 'plain' ? PLAIN_STAMINA : 1);

const BY_ID = new Map(BOOTS.map((b) => [b.id, b]));
export const bootSpec = (id: string | null | undefined): BootSpec | undefined => (id ? BY_ID.get(id as Boot) : undefined);
export const isBoot = (id: unknown): id is Boot => typeof id === 'string' && BY_ID.has(id as Boot);

/**
 * How fast sprint boots refill, for this sprint speed: so that sprinting for a while and then
 * being slowed until the bar is full covers exactly as much ground as walking all that time.
 * Sprinting t seconds and then refilling for t / R: S·t + s·t/R = W·(t + t/R), so R = (W - s) / (S - W).
 */
export const sprintBootRegen = (sprint: number) => (WALK_SPEED * (1 - WINDED_SPEED)) / Math.max(0.1, sprint - WALK_SPEED);
