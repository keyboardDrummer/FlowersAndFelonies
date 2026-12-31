/**
 * How a guild shares income and expenses. Whoever founds it chooses the kinds it shares (see ../shares.ts), and that stays so. There is no
 * chest: a shared income or expense is divided equally among its people at once, so thieves can still take whatever anyone has.
 * Someone who does not have the coins for their part pays what they have, and the others lend them the rest. Whatever they get after that,
 * from anything, first pays that back. So nobody's coins go below zero, but their balance, with what was lent, can.
 * Loans are between people, not with the guild: leaving it changes nothing about them. They end when either leaves the game for good.
 * Only people share, not AI players: a guild would otherwise be a way to have those work and pay for you.
 */
import {
  ExpenseKind,
  IncomeKind,
  Loan,
  Part,
  ShareKind,
} from '../shares';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

export class GuildMoneyRules extends OnSim {
  static readonly lists = {
    loans: 'shared',
  } as const;
  static readonly mends = {
    loans: (x: Partial<Loan>): Loan | undefined => ([x.id, x.by, x.to, x.coins].every(Number.isInteger) && x.coins! > 0 ? (x as Loan) : undefined),
  };
  static readonly ids = {
    nextLoanId: (sim: Sim) => sim.loans.map((l) => l.id),
  };

  loans: Loan[] = [];
  nextLoanId = 1;
  /** Whose turn it is in each guild (by id) for the coins that cannot be divided equally. */
  shareTurns = new Map<number, number>();

  /** Whom p shares this kind with now, p among them, in a fixed order: the people of their guild who are in the game. Only p, if it is not shared. */
  sharers(this: Sim, p: Player, kind: ShareKind): Player[] {
    if (!p.isHuman || !this.guildOf(p)?.shares?.includes(kind)) return [p];
    return [p, ...this.guildMembers(p.guild!).filter((q) => q.isHuman && q.id !== p.id)].sort((a, b) => a.id - b.id);
  }

  /** The coins there are for something of this kind that p wants to pay. */
  funds(this: Sim, p: Player, kind: ExpenseKind): number {
    const all = this.sharers(p, kind);
    return all.length === 1 ? p.coins : all.reduce((sum, q) => sum + q.coins, 0);
  }

  canPay(this: Sim, p: Player, cost: number, kind: ExpenseKind): boolean {
    return this.funds(p, kind) >= cost;
  }

  /** p's coins, with what others owe them and without what they owe: may be below zero. */
  balance(this: Sim, p: Player): number {
    return this.loans.reduce((sum, l) => sum + (l.to === p.id ? l.coins : 0) - (l.by === p.id ? l.coins : 0), p.coins);
  }

  /** Divides coins equally. Those left over go to the next in turn, who are the first in the list this returns. */
  private divide(this: Sim, p: Player, all: Player[], coins: number): { q: Player; part: number }[] {
    const each = Math.floor(coins / all.length);
    const over = coins - each * all.length;
    const turn = (this.shareTurns.get(p.guild!) ?? 0) % all.length;
    this.shareTurns.set(p.guild!, turn + over);
    return all.map((_, i) => ({ q: all[(turn + i) % all.length], part: each + (i < over ? 1 : 0) }));
  }

  /** Pays new coins, for what a game or a building is worth. Never for killing someone: see takeCoins. */
  award(this: Sim, p: Player, coins: number, kind: IncomeKind = 'games') {
    this.shareOut(p, coins, kind);
  }

  /** p earned this: it goes to whoever they share it with. */
  shareOut(this: Sim, p: Player, coins: number, kind: IncomeKind) {
    const all = this.sharers(p, kind);
    if (all.length === 1) this.receive(p, coins);
    else for (const { q, part } of this.divide(p, all, coins)) this.receive(q, part);
  }

  /** Coins for p alone, whatever they are for: what p owes is paid back with them first, the oldest loan before the others. */
  receive(this: Sim, p: Player, coins: number) {
    p.coins += coins;
    if (!this.loans.length || p.coins <= 0) return;
    for (let l; p.coins > 0 && (l = this.loans.find((x) => x.by === p.id)); ) {
      const loan = l;
      const back = Math.min(p.coins, loan.coins);
      p.coins -= back;
      this.loans = back === loan.coins ? this.loans.filter((x) => x !== loan) : this.loans.map((x) => (x === loan ? { ...x, coins: x.coins - back } : x));
      if (!this.loans.some((x) => x.by === p.id)) this.log('loan', `${p.name} paid back all they owed`, 'good', [p.id]);
      const lender = this.account(loan.to);
      if (lender) this.receive(lender, back);
      else p.coins += back;
    }
  }

  /** p pays this, with whom they share it. Check canPay first. Returns whose part was how much: what comes back later is theirs. */
  spend(this: Sim, p: Player, cost: number, kind: ExpenseKind): Part[] {
    const all = this.sharers(p, kind);
    if (all.length === 1) {
      p.coins -= cost;
      return [{ id: p.id, name: p.name, coins: cost }];
    }
    const parts = this.divide(p, all, cost).map((x) => ({ ...x, lent: 0, short: Math.max(0, x.part - x.q.coins) }));
    let short = 0;
    for (const x of parts) {
      x.q.coins -= x.part - x.short;
      short += x.short;
    }
    // The others lend the rest: equally too, as far as they have it.
    while (short > 0) {
      const able = parts.filter((x) => x.q.coins > 0);
      if (!able.length) break;
      const each = Math.max(1, Math.floor(short / able.length));
      for (const x of able) {
        const coins = Math.min(each, x.q.coins, short);
        x.q.coins -= coins;
        x.lent += coins;
        short -= coins;
      }
    }
    for (const x of parts) if (kind !== 'upkeep' && x.q !== p && x.part - x.short + x.lent > 0) {
      const lent = x.lent ? `, ${x.lent} of it lent to who is broke` : '';
      this.log('guildPaid', `${x.q.name} paid ${x.part - x.short + x.lent} of the ${cost} coins that ${p.name} spent for the guild${lent}`, 'info', [x.q.id, p.id]);
    }
    for (const by of parts) for (const to of parts) {
      const coins = Math.min(by.short, to.lent);
      if (!coins) continue;
      by.short -= coins;
      to.lent -= coins;
      this.lend(to.q, by.q, coins);
    }
    return parts.filter((x) => x.part).map(({ q, part }) => ({ id: q.id, name: q.name, coins: part }));
  }

  /** Writes down that p owes this to the lender. (Never both ways: someone who owes anything has no coins to lend.) */
  private lend(this: Sim, lender: Player, p: Player, coins: number) {
    if (!this.loans.some((l) => l.by === p.id)) this.log('loan', `${p.name} is broke: the guild pays their part, and what they earn next pays it back`, 'bad', [p.id]);
    const had = this.loans.find((l) => l.by === p.id && l.to === lender.id);
    this.loans = had ? this.loans.map((l) => (l === had ? { ...l, coins: l.coins + coins } : l)) : [...this.loans, { id: this.nextLoanId++, by: p.id, to: lender.id, coins }];
  }

  /** Nobody owes anything to or by someone who left the game for good. */
  tendLoans(this: Sim) {
    if (this.loans.some((l) => !this.belongs(l.by) || !this.belongs(l.to))) this.loans = this.loans.filter((l) => this.belongs(l.by) && this.belongs(l.to));
  }
}
