/**
 * The bank of a guild. Whoever founds a guild chooses the kinds of income and expenses it shares (see ../shares.ts), and that stays so.
 * Shared income goes into the bank. Shared expenses come out of it, and whoever spends pays what the bank is short. Nobody else's pocket is
 * ever touched. What comes back of such an expense goes back to the bank.
 * The bank is at the oldest town square of the guild. Whoever brings that down takes part of it, so coins are not safe from thieves there; the
 * rest moves to its next town. Without a town a guild shares nothing, and what was in its bank waits until it has one again.
 * Coins come out in one other way: when more than half of its people want a payout, everyone in the guild gets as much.
 * Only people share, not AI players.
 */
import { ExpenseKind, IncomeKind, ShareKind } from '../shares';
import { Shack } from '../shacks';
import type { Sim } from '../sim';
import type { Guild } from './guilds';
import { OnSim } from './onSim';
import type { Player } from './types';

/** The part of a bank that whoever brings down its town square takes. */
export const BANK_LOOT = 0.5;
/** Spending this much from the bank at once (coins) is told in the chat of the guild. */
export const BANK_NEWS = 25;

export class GuildMoneyRules extends OnSim {
  /** The town square where the bank of a guild is: its oldest. */
  bankAt(this: Sim, guild: number): Shack | undefined {
    return this.shacks.find((s) => s.kind === 'town' && s.guild === guild);
  }

  /** The guild whose bank this kind goes through for p, if any. */
  sharedBy(this: Sim, p: Player, kind: ShareKind): Guild | undefined {
    const g = p.isHuman ? this.guildOf(p) : undefined;
    return g?.shares?.includes(kind) && this.bankAt(g.id) ? g : undefined;
  }

  /** The coins there are for something of this kind that p wants to pay. */
  funds(this: Sim, p: Player, kind: ExpenseKind): number {
    return p.coins + (this.sharedBy(p, kind)?.bank ?? 0);
  }

  canPay(this: Sim, p: Player, cost: number, kind: ExpenseKind): boolean {
    return this.funds(p, kind) >= cost;
  }

  /** Changes something about a guild. (A new one each time: guests are sent what changed.) */
  private changeGuild(this: Sim, id: number, change: Partial<Guild>) {
    this.guilds = this.guilds.map((g) => (g.id === id ? { ...g, ...change } : g));
  }

  /** Puts coins in the bank of a guild, or takes them out (below zero). Those for a guild that is no more are lost. */
  bank(this: Sim, id: number, coins: number) {
    const g = this.guildOf({ guild: id });
    if (g && coins) this.changeGuild(id, { bank: (g.bank ?? 0) + coins });
  }

  /** Pays new coins, for what a game is worth. Never for killing someone: see takeCoins. */
  award(this: Sim, p: Player, coins: number, kind: IncomeKind = 'games') {
    this.shareOut(p, coins, kind);
  }

  /** p earned this: it is theirs, or goes into the bank if their guild shares it. */
  shareOut(this: Sim, p: Player, coins: number, kind: IncomeKind) {
    const g = this.sharedBy(p, kind);
    if (g) this.bank(g.id, coins);
    else p.coins += coins;
  }

  /** p pays this, with what is in the bank first if their guild shares it. Check canPay first. Returns how much the bank paid. */
  spend(this: Sim, p: Player, cost: number, kind: ExpenseKind): number {
    const g = this.sharedBy(p, kind);
    const banked = Math.min(g?.bank ?? 0, cost);
    p.coins -= cost - banked;
    if (g) this.bank(g.id, -banked);
    if (g && banked >= BANK_NEWS) this.tellGuild(p, `spent ${banked} coins from the bank (${kind})`, g.id);
    return banked;
  }

  /** p puts coins of their own in the bank. */
  give(this: Sim, p: Player, coins: number) {
    if (!p.isHuman || !this.guildOf(p) || !this.bankAt(p.guild!) || !(coins > 0) || p.coins < coins) return;
    p.coins -= coins;
    this.bank(p.guild!, coins);
    this.tellGuild(p, `put ${coins} coins in the bank`, p.guild!);
  }

  /** The people of a guild, also those who are away from a saved world: a payout is for all of them. */
  private people(this: Sim, guild: number): Player[] {
    return [...this.players, ...[...this.membersAway.values()].map((m) => m.player)].filter((q) => q.isHuman && q.guild === guild);
  }

  /** Those in the game who want a payout, and how many it takes. */
  payoutVotes(this: Sim, g: Guild): { for: number; needed: number } {
    const here = this.guildMembers(g.id).filter((q) => q.isHuman);
    return { for: here.filter((q) => g.payout?.includes(q.id)).length, needed: Math.floor(here.length / 2) + 1 };
  }

  /** p wants what is in the bank paid out, or no longer does. */
  votePayout(this: Sim, p: Player, wants: boolean) {
    const g = this.guildOf(p);
    if (!g || !p.isHuman || !this.bankAt(g.id) || (g.bank ?? 0) < this.people(g.id).length || !!g.payout?.includes(p.id) === wants) return;
    this.changeGuild(g.id, { payout: wants ? [...(g.payout ?? []), p.id] : g.payout!.filter((id) => id !== p.id) });
    if (wants) this.tellGuild(p, 'wants the bank paid out', g.id);
    this.countPayout(g.id);
  }

  /** Pays out a bank if enough people want that: everyone gets as much, and what cannot be divided stays. */
  private countPayout(this: Sim, id: number) {
    const g = this.guildOf({ guild: id })!;
    const votes = this.payoutVotes(g);
    if (votes.for < votes.needed || !this.bankAt(id)) return;
    const people = this.people(id);
    const each = Math.floor((g.bank ?? 0) / people.length);
    for (const q of people) q.coins += each;
    this.changeGuild(id, { bank: (g.bank ?? 0) - each * people.length, payout: undefined });
    // (Whoever voted last says it.)
    const last = this.player(g.payout!.at(-1)!);
    if (last && each) this.tellGuild(last, `had the last vote: the bank paid everyone ${each} coins`, id);
  }

  /** Votes of those who left the guild or the game do not count. */
  tendBanks(this: Sim) {
    for (const g of this.guilds) {
      const left = g.payout?.filter((id) => this.player(id)?.guild === g.id);
      if (left && left.length < g.payout!.length) this.changeGuild(g.id, { payout: left });
    }
  }

  /** Someone brings down a town square: if the bank is in it, they take part of what is there. Not from their own guild. Returns how much. */
  robBank(this: Sim, by: Player | undefined, square: Shack): number {
    const g = this.guildOf(square);
    if (square.kind !== 'town' || !by || !g || by.guild === g.id || this.bankAt(g.id) !== square) return 0;
    const coins = Math.floor((g.bank ?? 0) * BANK_LOOT);
    if (!coins) return 0;
    this.bank(g.id, -coins);
    this.shareOut(by, coins, 'loot');
    this.tellGuild(by, `brought down ${square.town} and took ${coins} coins from the bank`, g.id);
    return coins;
  }
}
