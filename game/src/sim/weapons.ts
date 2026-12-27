/**
 * Weapons. Everyone starts with a slingshot: its stones kill nobody, but stun for a moment.
 * At a shack that a player built (see shacks.ts) a living player buys a real weapon for coins.
 * They carry two at most, one in hand and one on their back, until those are used up or they die.
 * Then each either breaks or drops to the ground, for anyone alive to pick up. Coming back to life,
 * they have the slingshot again.
 */

/** Everything a player can carry and fight with. */
export type Weapon = 'sword' | 'bow' | 'spear' | 'axe' | 'longbow' | 'crossbow' | 'shield' | 'swordShield';
/** How a weapon is used: swung, shot, or held up. */
export type WeaponClass = 'blade' | 'bow' | 'shield';

/** A blade that is not the sword: one strike, no combo. */
export interface StrikeStats {
  windup: number;
  range: number;
  /** Half-angle of the strike, in radians. */
  arc: number;
  lunge: number;
  recover: number;
  /** Too close to hit: someone nearer than this (centre to centre) is inside the point. */
  minRange?: number;
}

/** A bow's draw and the arrow (or bolt) it shoots. */
export interface ShotStats {
  draw: number;
  /** From one draw to the next. */
  cooldown: number;
  speed: number;
  maxRange: number;
}

export interface WeaponSpec {
  id: Weapon;
  name: string;
  cls: WeaponClass;
  /** Coins at a shack. */
  price: number;
  /**
   * How often it can be used before it breaks: swings and shots, hit or miss, and for a shield what it stops or takes. Strength is
   * never for keeps, and it is what smithies and bowyers live on (see balanceGuide.md).
   */
  uses: number;
  /** One line for the shack. */
  blurb: string;
  strike?: StrikeStats;
  shot?: ShotStats;
}

/** A plain bow's arrows; the sword's numbers are in rules/combat.ts (it has a combo of its own). */
export const BOW_SHOT: ShotStats = { draw: 1.0, cooldown: 1.8, speed: 26, maxRange: 45 };
/** The slingshot everyone holds when they carry nothing else: quick to draw, its stones fly like arrows. */
export const SLING_SHOT: ShotStats = { draw: 0.45, cooldown: 1.0, speed: BOW_SHOT.speed, maxRange: BOW_SHOT.maxRange };

// ---- the slingshot's stun -----------------------------------------------------------
/**
 * A stone that hits a player stuns them this long: they cannot move, act or pick anything. Only a moment,
 * but enough to keep someone in the lightning's circle, or to break off their picking.
 */
export const STUN_SECONDS = 0.7;
/** After a stun, a player cannot be stunned again for this long: nobody is kept stunned. */
export const STUN_IMMUNE = 2.0;

/** With this part of its uses left or less, a weapon is shown as nearly worn out. */
export const WEAPON_WORN = 0.2;
/** Taking the weapon on your back in hand takes this long (seconds) before you can use it. */
export const SWITCH_SECONDS = 0.5;

export const WEAPONS: WeaponSpec[] = [
  { id: 'sword', name: 'Sword', cls: 'blade', price: 10, uses: 15, blurb: 'The quickest strike, in a three-strike combo, up close.' },
  { id: 'bow', name: 'Bow', cls: 'bow', price: 20, uses: 10, blurb: 'Arrows that arc, up to 45 m.', shot: BOW_SHOT },
  {
    id: 'spear',
    name: 'Spear',
    cls: 'blade',
    price: 50,
    uses: 8,
    blurb: 'A long, narrow thrust: hit them before they reach you, but useless once they are inside the point.',
    strike: { windup: 0.55, range: 3.6, arc: 0.4, lunge: 0.9, recover: 0.55, minRange: 1.5 },
  },
  {
    id: 'axe',
    name: 'Great axe',
    cls: 'blade',
    price: 70,
    uses: 8,
    blurb: 'A slow, wide sweep that cuts down everyone around you.',
    strike: { windup: 0.5, range: 2.8, arc: 1.9, lunge: 0.4, recover: 0.9 },
  },
  {
    id: 'longbow',
    name: 'Longbow',
    cls: 'bow',
    price: 45,
    uses: 8,
    blurb: 'A long draw, but fast arrows that fly up to 70 m.',
    shot: { draw: 1.5, cooldown: 2.4, speed: 34, maxRange: 70 },
  },
  {
    id: 'crossbow',
    name: 'Crossbow',
    cls: 'bow',
    price: 60,
    uses: 6,
    blurb: 'A short draw and a fast, flat bolt; very slow to reload.',
    shot: { draw: 0.65, cooldown: 4.0, speed: 42, maxRange: 35 },
  },
  {
    id: 'shield',
    name: 'Shield',
    cls: 'shield',
    price: 50,
    uses: 4,
    blurb: 'Hold it up to block blades and arrows from the front. Raise it into someone to take their weapon.',
  },
  {
    id: 'swordShield',
    name: 'Sword and shield',
    cls: 'blade',
    price: 60,
    uses: 15,
    blurb: 'Strikes like the sword, and the right mouse button holds up the shield. This one only blocks: it takes no weapons.',
  },
];

const BY_ID = new Map(WEAPONS.map((w) => [w.id, w]));
export const weaponSpec = (id: string | null | undefined): WeaponSpec | undefined => (id ? BY_ID.get(id as Weapon) : undefined);
export const isWeapon = (id: unknown): id is Weapon => typeof id === 'string' && BY_ID.has(id as Weapon);
/** How an item in hand is used; the slingshot shoots like a bow. */
export const weaponClass = (item: string | null | undefined): WeaponClass | null =>
  item === 'slingshot' ? 'bow' : (weaponSpec(item)?.cls ?? null);
/** The bow numbers for something that shoots arrows (or stones). */
export const shotStats = (item: string | null | undefined): ShotStats => (item === 'slingshot' ? SLING_SHOT : (weaponSpec(item)?.shot ?? BOW_SHOT));
/** Whether something in hand can kill a deer: a blade or a bow, but no shield, and a stone only makes it run. */
export const killsDeer = (item: string | null | undefined): boolean => item !== 'slingshot' && (weaponClass(item) === 'blade' || weaponClass(item) === 'bow');
/** Whether something in hand is a melee weapon (a blade or a shield): with one of those you cannot play a pigeon shoot. */
export const isMelee = (item: string | null | undefined): boolean => {
  const c = weaponClass(item);
  return c === 'blade' || c === 'shield';
};
/** Whether it strikes in the sword's combo: a sword, with or without a shield. */
export const isSword = (item: string | null | undefined): boolean => item === 'sword' || item === 'swordShield';
/** Whether there is a shield to raise: on its own, or next to a sword. */
export const hasShield = (item: string | null | undefined): boolean => item === 'shield' || item === 'swordShield';
/** "a spear", "an axe". */
export const weaponWithArticle = (id: Weapon) => {
  const n = weaponSpec(id)!.name.toLowerCase();
  return `${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`;
};

// ---- dropped weapons ---------------------------------------------------------------
/** The chance that a weapon survives its carrier's death and drops to the ground. Otherwise it breaks. */
export const WEAPON_SURVIVAL = 0.5;
/** A weapon on the ground is gone after this many seconds. */
export const DROPPED_SECONDS = 60;
/** How close you must be to pick it up. */
export const GRAB_RANGE = 1.8;

// ---- the shield --------------------------------------------------------------------
/**
 * A raised shield stays up for at least this long, and for as long as F is held;
 * after lowering it, it can be raised again after the cooldown.
 */
export const BLOCK_TIME = 0.3;
export const BLOCK_COOLDOWN = 0.9;
/** Half-angle in front of the shield that it covers. */
export const BLOCK_ARC = 1.3;
/** Behind a raised shield you move this much slower. */
export const SHIELD_SPEED = 0.45;
/** Raising the shield into an armed player this close (edge to edge) takes their weapon away. */
export const BASH_RANGE = 0.6;
/** The shield takes weapons only once it has been up this long, so a quick blade can still beat it. */
export const BASH_DELAY = 0.2;
/** With a sword in the other hand: this long after lowering the shield before you can strike, or raise it again. */
export const SWORD_SHIELD_LOWER = 0.3;
