/**
 * Monuments: a statue of whoever builds it, on a plinth with their name and a text of their own, and a donation box in
 * front. It sells nothing and does nothing: it is there to show off, and very expensive. The builder picks how big it is,
 * which sets both what it costs and how many hits it takes.
 */
import type { Outfit } from './cosmetics';

export type MonumentPose = 'proud' | 'hero' | 'flex' | 'thinker' | 'rider' | 'superfly' | 'headspin' | 'crane' | 'lotus' | 'rockstar' | 'disco' | 'dab' | 'pigeons';
export const POSES: { id: MonumentPose; name: string }[] = [
  { id: 'proud', name: 'Proud' },
  { id: 'hero', name: 'Hero' },
  { id: 'flex', name: 'Flex' },
  { id: 'thinker', name: 'The Thinker' },
  { id: 'rider', name: 'Deer rider' },
  { id: 'superfly', name: 'Up, up and away' },
  { id: 'headspin', name: 'Head spin' },
  { id: 'crane', name: 'Crane kick' },
  { id: 'lotus', name: 'Levitating' },
  { id: 'rockstar', name: 'Axe solo' },
  { id: 'disco', name: 'Disco fever' },
  { id: 'dab', name: 'Dab' },
  { id: 'pigeons', name: 'Pigeon perch' },
];

export type MonumentFinish = 'stone' | 'bronze' | 'silver' | 'gold';
/** What it is made of: looks only. The precious ones gleam (`shine`: the colour of the glints). */
export const FINISHES: { id: MonumentFinish; name: string; color: number; shine?: number }[] = [
  { id: 'stone', name: 'Stone', color: 0xa9a79f },
  { id: 'bronze', name: 'Bronze', color: 0xa8683a, shine: 0xffc890 },
  { id: 'silver', name: 'Silver', color: 0xc3ccd6, shine: 0xffffff },
  { id: 'gold', name: 'Gold', color: 0xe9b42c, shine: 0xfff0a0 },
];
export const finishSpec = (id: MonumentFinish) => FINISHES.find((f) => f.id === id)!;

/** What a builder chooses. */
export interface MonumentDesign {
  /** How high it is, plinth and all (meters). */
  size: number;
  pose: MonumentPose;
  finish: MonumentFinish;
  /** Their own words, under their name. May be empty. */
  text: string;
}

/** What a standing monument knows, next to what every building does (see Shack). */
export interface Monument extends MonumentDesign {
  /** What the builder wore when they built it. */
  outfit: Outfit;
  /** Coins put in its donation box so far: the builder got them at once. */
  donated: number;
}

export const MONUMENT_MIN = 3;
export const MONUMENT_MAX = 12;
/** Sizes go by half meters. */
export const MONUMENT_STEP = 0.5;
/** Coins for a monument of 1 m; it grows with the square of the size. The smallest costs more than ten shacks. */
export const MONUMENT_COST = 500;
export const monumentCost = (size: number) => Math.round(MONUMENT_COST * size * size);
/** Hits it takes per meter. (A shack takes 3 in all.) */
export const MONUMENT_HITS = 10;
export const monumentHp = (size: number) => Math.round(MONUMENT_HITS * size);
/** How far around its middle it is solid, the donation box included. */
export const monumentRadius = (size: number) => 0.35 + 0.22 * size;
/** From this far outside that, a living player can read it and donate. */
export const MONUMENT_REACH = 2.2;
export const MONUMENT_TEXT_MAX = 80;
/** What you can put in the box at once. */
export const DONATIONS = [10, 50, 100, 500, 1000];
export const DONATION_MAX = 100000;

/** How worn it looks: 0 as new, 1 cracked, 2 about to fall. */
export const monumentWear = (m: Pick<Monument, 'size'>, hp: number) => {
  const left = hp / monumentHp(m.size);
  return left > 2 / 3 ? 0 : left > 1 / 3 ? 1 : 2;
};

/** One line of plain text: no control characters or marks that turn text around, and not too long. */
export const cleanText = (s: unknown, max = MONUMENT_TEXT_MAX): string =>
  typeof s !== 'string'
    ? ''
    : [...s.slice(0, 1000).replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim();

/** A design with only what belongs in it, or undefined when it makes no sense (it may come from another browser). */
export function cleanDesign(x: unknown): MonumentDesign | undefined {
  const d = x as MonumentDesign | undefined;
  if (!d || typeof d !== 'object' || typeof d.size !== 'number' || !Number.isInteger(d.size / MONUMENT_STEP)) return undefined;
  if (d.size < MONUMENT_MIN || d.size > MONUMENT_MAX) return undefined;
  if (!POSES.some((p) => p.id === d.pose) || !FINISHES.some((f) => f.id === d.finish)) return undefined;
  return { size: d.size, pose: d.pose, finish: d.finish, text: cleanText(d.text) };
}

/** Coins for the donation box of this monument. */
export interface Donation {
  to: number;
  amount: number;
}
export function isDonation(x: unknown): x is Donation {
  const d = x as Donation | undefined;
  return !!d && typeof d === 'object' && Number.isInteger(d.to) && Number.isInteger(d.amount) && d.amount >= 1 && d.amount <= DONATION_MAX;
}
