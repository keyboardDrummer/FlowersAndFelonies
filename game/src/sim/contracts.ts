/**
 * Contracts: what players ask of each other for coins. (The totems' quests are in rules/totems.ts.)
 *
 * - Kill: the creator carries the contract around, and puts a reward on someone's head. The first of those who took it to
 *   kill the target within the time gets the reward.
 * - Protect: the contract is attached to a building or a player. It pays over time for as long as it stands (or they live),
 *   shared equally by whoever has it at that moment: alone, you get all of it. If it is destroyed (or they are killed) within
 *   the time, each of them pays the creator.
 *
 * The creator sets the prices, how many players can take it, and the duration, which runs from the moment the contract is
 * made. All coins that may have to be paid are set aside at once, the creator's on making the contract and the taker's on
 * taking it, so a promise is always kept; what is not needed goes back. A contract runs in the background, next to a quest.
 */
import type { Vec2 } from './math';
import type { Part } from './shares';

export type ContractKind = 'kill' | 'protect';

/** What a player asks for when making a contract. */
export interface ContractOrder {
  kind: ContractKind;
  /** The building to protect. */
  shack?: number;
  /** The player to protect or kill. */
  target?: number;
  /** Kill: the reward. Protect: coins a minute, for all protectors together. */
  pay: number;
  /** Protect: what the taker pays the creator if it goes wrong. */
  stake: number;
  minutes: number;
  /** How many players can have it at a time; 0: any number (only for a kill). Protect: they share the pay, so this sets the least each gets; and each has a stake in it. */
  limit: number;
}

export interface Contract extends ContractOrder {
  id: number;
  /** The creator (player id). */
  by: number;
  byName: string;
  /** What or who it is about, in words: "Ilse's smithy", "Bram". */
  what: string;
  until: number;
  /** Who took it (player ids); and for each of them, what `share` was then, and the coins they were paid since (protect). */
  takers: number[];
  from: number[];
  paid: number[];
  /** Protect: the coins one protector would have earned by the time `at`, had they been there all along. Brought up to date when their number changes. */
  share: { coins: number; at: number };
  /** The coins still set aside for it: the creator's, and of whoever shared the cost with them. */
  held: number;
  /** Whose part of the cost was how much, if the creator's guild shared it. */
  parts?: Part[];
  /** Protect: whoever last harmed the building, and until when the taker is out to stop them. */
  attacker?: { id: number; until: number };
}

/** The most a contract can promise (a reward, coins a minute, or a stake), and how long it can last. */
export const CONTRACT_MAX_COINS = 1000;
export const CONTRACT_MAX_MINUTES = 10;
/** Open contracts one player can have at a time. */
export const CONTRACTS_EACH = 5;
/** The most players a creator can limit a contract to (a kill can also be for any number). */
export const CONTRACT_MAX_LIMIT = 10;
/** You take a contract from this close to who or what it is attached to. */
export const CONTRACT_RANGE = 5;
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

/** What the creator sets aside when making a contract: all it can pay, however many take it. */
export const contractCost = (o: Pick<ContractOrder, 'kind' | 'pay' | 'minutes'>) => (o.kind === 'kill' ? o.pay : o.pay * o.minutes);
/** Coins a minute for each of n protectors. */
export const protectShare = (o: Pick<ContractOrder, 'pay'>, n: number) => o.pay / Math.max(1, n);
/** What one protector would have earned by time t, had they been there all along (see Contract.share). */
export const shareAt = (o: Contract, t: number) =>
  o.share.coins + (o.takers.length ? (protectShare(o, o.takers.length) * Math.max(0, Math.min(t, o.until) - o.share.at)) / 60 : 0);
/** What its i-th protector earned until time t, in whole coins. */
export const contractEarned = (o: Contract, i: number, t: number) => Math.floor(shareAt(o, t) - o.from[i] + 1e-6);
/** Whether nobody else can take it for now. */
export const contractFull = (o: Contract) => o.limit > 0 && o.takers.length >= o.limit;

/** Whether a contract order makes sense at all (it may come from another browser). */
export function isContractOrder(x: unknown): x is ContractOrder {
  const o = x as ContractOrder | undefined;
  const whole = (n: unknown, min: number, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
  if (!o || typeof o !== 'object') return false;
  if (!whole(o.pay, 1, CONTRACT_MAX_COINS) || !whole(o.stake, 0, CONTRACT_MAX_COINS) || !whole(o.minutes, 1, CONTRACT_MAX_MINUTES)) return false;
  if (!whole(o.limit, o.kind === 'kill' ? 0 : 1, CONTRACT_MAX_LIMIT)) return false;
  const player = whole(o.target, 0, Infinity);
  const shack = whole(o.shack, 0, Infinity);
  return o.kind === 'kill' ? player && o.shack === undefined : o.kind === 'protect' && player !== shack;
}

/** A contract someone can see, and where it hangs. */
export interface SeenContract {
  contract: Contract;
  at: Vec2;
}
