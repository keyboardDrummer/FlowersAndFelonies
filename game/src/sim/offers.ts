/**
 * Quests that players make for each other. (The totems' quests are in sim.ts; in the code, a player-made one is an offer.)
 *
 * - Kill: the creator carries the offer around, and puts a reward on someone's head. Anyone may take it, any number of
 *   players at once: the first of them to kill the target within the time gets the reward.
 * - Protect: the offer is attached to a building or a player. One player takes it, and is paid over time for as long as
 *   it stands (or they live). If it is destroyed (or they are killed) within the time, the taker pays the creator.
 *
 * The creator sets the prices and the duration, which runs from the moment the offer is made. All coins that may have to
 * be paid are set aside at once, the creator's on making the offer and the taker's on taking it, so a promise is always
 * kept; what is not needed goes back. A quest like this runs in the background, next to any other.
 */
import type { Vec2 } from './math';

export type OfferKind = 'kill' | 'protect';

/** What a player asks for when making an offer. */
export interface OfferOrder {
  kind: OfferKind;
  /** The building to protect. */
  shack?: number;
  /** The player to protect or kill. */
  target?: number;
  /** Kill: the reward. Protect: coins a minute. */
  pay: number;
  /** Protect: what the taker pays the creator if it goes wrong. */
  stake: number;
  minutes: number;
}

export interface Offer extends OfferOrder {
  id: number;
  /** The creator (player id). */
  by: number;
  byName: string;
  /** What or who it is about, in words: "Ilse's smithy", "Bram". */
  what: string;
  until: number;
  /** Who took it (player ids): any number for a kill, at most one for a protection. */
  takers: number[];
  /** Protect: when it was taken, and the coins paid to the taker since. */
  since: number;
  paid: number;
  /** The creator's coins still set aside for it. */
  held: number;
  /** Protect: whoever last harmed the building, and until when the taker is out to stop them. */
  attacker?: { id: number; until: number };
}

/** The most an offer can promise (a reward, coins a minute, or a stake), and how long it can last. */
export const OFFER_MAX_COINS = 1000;
export const OFFER_MAX_MINUTES = 10;
/** Open offers one player can have at a time. */
export const OFFERS_EACH = 5;
/** You take an offer from this close to who or what it is attached to. */
export const OFFER_RANGE = 5;
/** You attach one to a building or a player this close to you. Your own buildings and yourself: from anywhere. */
export const ATTACH_RANGE = 6;
/** You can put a reward on anyone you see within this range, and on whoever killed you last, wherever they are. */
export const MARK_RANGE = 60;
/** A protector is paid what is due this often (seconds). */
export const PROTECT_PAY_EVERY = 5;
/** Someone out to kill or wreck counts as a danger to what is protected from this close. */
export const PROTECT_RADIUS = 35;
/** Who harmed a protected building is remembered this long. */
export const ATTACKER_SECONDS = 20;

/** What the creator sets aside when making an offer. */
export const offerCost = (o: Pick<OfferOrder, 'kind' | 'pay' | 'minutes'>) => (o.kind === 'kill' ? o.pay : o.pay * o.minutes);
/** What a protector earned until time t, in whole coins. */
export const offerEarned = (o: Offer, t: number) => (o.takers.length ? Math.floor((o.pay * Math.max(0, Math.min(t, o.until) - o.since)) / 60 + 1e-6) : 0);

/** Whether an offer order makes sense at all (it may come from another browser). */
export function isOfferOrder(x: unknown): x is OfferOrder {
  const o = x as OfferOrder | undefined;
  const whole = (n: unknown, min: number, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
  if (!o || typeof o !== 'object') return false;
  if (!whole(o.pay, 1, OFFER_MAX_COINS) || !whole(o.stake, 0, OFFER_MAX_COINS) || !whole(o.minutes, 1, OFFER_MAX_MINUTES)) return false;
  const player = whole(o.target, 0, Infinity);
  const shack = whole(o.shack, 0, Infinity);
  return o.kind === 'kill' ? player && o.shack === undefined : o.kind === 'protect' && player !== shack;
}

/** An offer someone can see, and where it hangs. */
export interface SeenOffer {
  offer: Offer;
  at: Vec2;
}
