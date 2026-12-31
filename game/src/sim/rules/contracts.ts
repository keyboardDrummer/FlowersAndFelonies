/** Contracts players make for each other (the numbers are in ../contracts.ts). */
import {
  ATTACH_RANGE,
  Contract,
  CONTRACT_RANGE,
  contractCost,
  contractEarned,
  contractFull,
  ContractOrder,
  CONTRACTS_EACH,
  isContractOrder,
  MARK_RANGE,
  PROTECT_PAY_EVERY,
  PROTECT_RADIUS,
  protectShare,
  SeenContract,
  shareAt,
} from '../contracts';
import { Vec2, within } from '../math';
import { shackSpec } from '../shacks';
import type { Part } from '../shares';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

/** Only what belongs in a contract order. */
function cleanContract(x: unknown): ContractOrder | undefined {
  if (!isContractOrder(x)) return undefined;
  const { kind, shack, target, pay, stake, minutes, limit } = x;
  return {
    kind,
    ...(shack !== undefined ? { shack } : { target }),
    pay,
    stake,
    minutes,
    limit,
  };
}

export class ContractRules extends OnSim {
  static readonly lists = {
    contracts: 'shared',
  } as const;
  static readonly ids = {
    nextContractId: (sim: Sim) => sim.contracts.map((o) => o.id),
  };
  static readonly mends = {
    contracts: (x: Partial<Contract>, sim: Sim): Contract | undefined =>
      isContractOrder(x)
        ? { by: -1, byName: 'Someone', what: '', until: sim.time, takers: [], from: [], paid: [], share: { coins: 0, at: sim.time }, held: 0, ...(x as ContractOrder & Pick<Contract, 'id'>) }
        : undefined,
  };
  static readonly orders = {
    contract: cleanContract,
    takeContract: (x: unknown) => (typeof x === 'number' ? x : undefined),
  };

  /** The contracts players made for each other, taken or not (see contracts.ts). */
  readonly contracts: Contract[] = [];
  nextContractId = 1;

  /** Why p cannot make this contract now, in a few words; null when they can. */
  contractProblem(this: Sim, p: Player, o: ContractOrder): string | null {
    if (!isContractOrder(o)) return 'that is no contract';
    if (p.ghost) return 'ghosts cannot make contracts';
    if (this.contracts.filter((x) => x.by === p.id).length >= CONTRACTS_EACH) return `you have ${CONTRACTS_EACH} contracts out already`;
    if (o.kind === 'protect' && o.shack !== undefined) {
      const s = this.shacks.find((x) => x.id === o.shack);
      if (!s) return 'it is gone';
      if (s.owner !== p.id && !within(s.pos, p.pos, ATTACH_RANGE)) return 'stand next to it';
    } else {
      const q = this.player(o.target!);
      if (!q) return 'they are gone';
      if (o.kind === 'protect') {
        if (q.ghost) return 'they are a ghost';
        if (q.bones) return 'they are not to be found';
        if (q !== p && !(within(q.pos, p.pos, ATTACH_RANGE) && this.canSeePlayer(p, q))) return 'stand next to them';
      } else {
        if (q === p) return 'that is you';
        if (p.killedBy !== q.id && (q.ghost || q.bones || !within(q.pos, p.pos, MARK_RANGE) || !this.canSeePlayer(p, q))) return 'you do not see them';
      }
    }
    const cost = contractCost(o);
    return !this.canPay(p, cost, 'hiring') ? `it takes ${cost} coins` : null;
  }

  makeContract(this: Sim, p: Player, order: ContractOrder) {
    if (this.contractProblem(p, order)) return;
    const { kind, shack, target, pay, stake, minutes, limit } = order;
    const s = shack === undefined ? undefined : this.shacks.find((x) => x.id === shack)!;
    const what = !s ? this.player(target!)!.name : `${s.owner < 0 ? 'the old' : `${s.ownerName}'s`} ${shackSpec(s.kind).name.toLowerCase()}`;
    const parts = this.spend(p, contractCost(order), 'hiring');
    this.contracts.push({
      id: this.nextContractId++,
      kind,
      ...(s ? { shack } : { target }),
      pay,
      stake: kind === 'kill' ? 0 : stake,
      minutes,
      limit,
      by: p.id,
      byName: p.name,
      what,
      until: this.time + minutes * 60,
      takers: [],
      from: [],
      paid: [],
      share: { coins: 0, at: this.time },
      held: contractCost(order),
      ...(parts.some((x) => x.id !== p.id) ? { parts } : {}),
    });
    this.log('contract', `${p.name} made a contract: ${kind} ${what}`, 'info', [p.id], p.pos);
  }

  /** Where a contract hangs: on its creator (a kill), or on what it protects. Undefined while the creator is a ghost. */
  contractAt(this: Sim, o: Contract): Vec2 | undefined {
    if (o.shack !== undefined) return this.shacks.find((s) => s.id === o.shack)?.pos;
    const q = this.player(o.kind === 'kill' ? o.by : o.target!);
    return q && !q.ghost ? q.pos : undefined;
  }

  /** Whether p sees that a contract is there for the taking. Not what a sneaking player holds. */
  openContract(this: Sim, p: Player, o: Contract): SeenContract | undefined {
    if (p.ghost || o.by === p.id || o.takers.includes(p.id) || contractFull(o)) return undefined;
    const holder = o.shack !== undefined ? undefined : this.player(o.kind === 'kill' ? o.by : o.target!);
    const at = this.contractAt(o);
    // (On a skeleton it would tell who that is.)
    if (holder?.bones) return undefined;
    return at && !(holder && !this.canSeePlayer(p, holder)) ? { contract: o, at } : undefined;
  }

  /** The contracts p is close enough to take, or to be told why not. */
  contractsNear(this: Sim, p: Player): Contract[] {
    if (!this.contracts.length) return [];
    return this.contracts.filter((o) => {
      const s = this.openContract(p, o);
      return !!s && within(s.at, p.pos, CONTRACT_RANGE);
    });
  }

  /** Why p cannot take this contract, in a few words; null when they can. */
  takeProblem(this: Sim, p: Player, o: Contract): string | null {
    const s = this.openContract(p, o);
    if (!s || !within(s.at, p.pos, CONTRACT_RANGE)) return 'it is not here';
    if (o.target === p.id) return 'it is about you';
    return p.coins < o.stake ? `you need ${o.stake} coins to set aside` : null;
  }

  takeContract(this: Sim, p: Player, id: number) {
    const o = this.contracts.find((x) => x.id === id);
    if (!o || this.takeProblem(p, o)) return;
    p.coins -= o.stake;
    this.countShare(o);
    o.takers.push(p.id);
    o.from.push(o.share.coins);
    o.paid.push(0);
    this.log('contractTaken', `${p.name} took ${o.byName}'s contract: ${o.kind} ${o.what}`, 'info', [p.id, o.by], p.pos);
  }

  /** The players p is on a kill contract for. */
  marksOf(this: Sim, p: Player): Player[] {
    if (!this.contracts.length) return [];
    return this.contracts.filter((o) => o.kind === 'kill' && o.takers.includes(p.id)).map((o) => this.player(o.target!)).filter((q): q is Player => !!q);
  }

  /**
   * Whether q is a danger to what a contract protects: they are close to it, and would be paid for bringing it down, or
   * have just been hitting it.
   */
  endangers(this: Sim, q: Player, o: Contract): boolean {
    if (q.ghost || q.id === o.by || o.takers.includes(q.id)) return false;
    if (o.attacker?.id === q.id && o.attacker.until > this.time) return true;
    const at = this.contractAt(o);
    if (!at || !within(q.pos, at, PROTECT_RADIUS)) return false;
    if (o.shack !== undefined) return q.quest?.kind === 'devil' && this.shacks.find((s) => s.id === o.shack)?.owner !== q.id;
    const target = this.player(o.target!);
    return !!target && target !== q && this.killRewards(q, target);
  }

  /** Coins of p's that are set aside for contracts, and for the upkeep of waypoints: theirs again if nothing has to be paid. */
  setAside(this: Sim, p: Player): number {
    let sum = this.upkeepOf(p);
    for (const o of this.contracts) {
      for (const r of this.refunds(o)) if (r.id === p.id) sum += r.coins;
      if (o.takers.includes(p.id)) sum += o.stake;
    }
    return sum;
  }

  /** Who gets back how much of what is still set aside for a contract: each as much of it as their part of the cost was, and the creator what is left over. */
  refunds(this: Sim, o: Contract): Pick<Part, 'id' | 'coins'>[] {
    const others = (o.parts ?? []).filter((x) => x.id !== o.by && this.belongs(x.id)).map(({ id, coins }) => ({ id, coins: Math.floor((o.held * coins) / contractCost(o)) }));
    return [...others, { id: o.by, coins: others.reduce((left, x) => left - x.coins, o.held) }];
  }

  /** Counts what the protectors earned until now. Do this before their number changes: from then on they share with more, or fewer. */
  countShare(this: Sim, o: Contract) {
    o.share = { coins: shareAt(o, this.time), at: this.time };
  }

  /** Pays the i-th protector what is due by now. */
  payProtector(this: Sim, o: Contract, i: number) {
    const p = this.player(o.takers[i]);
    const due = Math.min(o.held, contractEarned(o, i, this.time) - o.paid[i]);
    if (!p || due <= 0) return;
    o.paid[i] += due;
    o.held -= due;
    this.shareOut(p, due, 'contracts');
  }

  /** Takes a contract down: the creator gets back what was not paid, and the protectors their stakes (or the creator does). */
  closeContract(this: Sim, o: Contract, stakeTo: 'taker' | 'creator' = 'taker') {
    if (o.kind === 'protect') o.takers.forEach((_, i) => this.payProtector(o, i));
    this.contracts.splice(this.contracts.indexOf(o), 1);
    const creator = this.player(o.by);
    for (const r of this.refunds(o)) {
      const to = this.account(r.id);
      if (to) this.receive(to, r.coins);
    }
    for (const id of o.takers) {
      const to = stakeTo === 'creator' ? creator : this.player(id);
      if (to) this.receive(to, o.stake);
    }
  }

  /** What these contracts protect was destroyed: each protector pays. Not when the creator did it: that would be a trick. */
  failProtection(this: Sim, which: (o: Contract) => boolean, by: Player | undefined, at: Vec2) {
    for (const o of this.contracts.filter(which)) {
      const lost = by?.id !== o.by;
      this.closeContract(o, lost ? 'creator' : 'taker');
      for (const id of o.takers) {
        const text = lost ? `${this.player(id)?.name} failed to protect ${o.what}: ${o.stake} coins to ${o.byName}` : `The contract to protect ${o.what} is off`;
        this.log(lost ? 'contractLost' : 'contractOver', text, 'bad', [id, o.by], at);
      }
    }
  }

  /** Someone killed q: pays the rewards on q's head that they took a contract for. */
  payMarks(this: Sim, by: Player, q: Player) {
    for (const o of this.contracts.filter((x) => x.kind === 'kill' && x.target === q.id && x.takers.includes(by.id))) {
      this.contracts.splice(this.contracts.indexOf(o), 1);
      this.shareOut(by, o.pay, 'contracts');
      this.log('contractDone', `${by.name} killed ${q.name} for ${o.byName}: +${o.pay}`, 'good', [by.id, o.by, ...o.takers.filter((id) => id !== by.id)], q.pos);
    }
  }

  stepContracts(this: Sim) {
    for (const o of [...this.contracts]) {
      const gone = o.shack !== undefined ? !this.shacks.some((s) => s.id === o.shack) : !this.player(o.target!);
      if (this.time < o.until && !gone) {
        if (o.kind === 'protect')
          o.takers.forEach((_, i) => {
            if (contractEarned(o, i, this.time) - o.paid[i] >= (protectShare(o, o.takers.length) * PROTECT_PAY_EVERY) / 60) this.payProtector(o, i);
          });
        continue;
      }
      this.closeContract(o);
      if (gone || o.kind === 'kill' || !o.takers.length) this.log('contractOver', `${o.byName}'s contract is over: ${o.kind} ${o.what}`, 'info', [o.by, ...o.takers]);
      else o.takers.forEach((id, i) => this.log('contractDone', `${this.player(id)?.name} protected ${o.what} for ${o.byName}: +${o.paid[i]}`, 'good', [id, o.by]));
    }
  }

  /** p leaves the game: their contracts go, and those about them; what they protected is up for someone else again. */
  leaveContracts(this: Sim, p: Player) {
    for (const o of [...this.contracts]) {
      if (o.by === p.id || o.target === p.id) this.closeContract(o);
      else if (o.takers.includes(p.id)) {
        const i = o.takers.indexOf(p.id);
        if (o.kind === 'protect') this.payProtector(o, i);
        this.receive(p, o.stake);
        // The others share the pay from now on, until someone takes their place.
        this.countShare(o);
        for (const list of [o.takers, o.from, o.paid]) list.splice(i, 1);
      }
    }
  }
}
