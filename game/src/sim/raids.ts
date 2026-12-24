/**
 * Where bots go as a pack of devils (the rules are in rules/packs.ts): to the nearest village that is not their own, together. There
 * they do what any devil does. When it is gone, or there is nothing left to do, they go on to the next.
 */
import type { AIDirector } from './ai';
import type { Lean } from './ai';
import {
  add,
  dist,
  scale,
  Vec2,
  within,
  wrap,
  wrapDelta,
} from './math';
import { Village, villages } from './shops';
import type { Player } from './sim';

/** The chance that a bot answers a call for a pack (one roll for each call), if its own village or none is calling. */
export const PACK_JOIN: Lean = { peaceful: { solo: 0.15, team: 0.45 }, aggressive: { solo: 0.7, team: 0.95 } };
/** How likely a bot is to go for a devil near its own village (one roll for each). */
export const DEFEND_WISH: Lean = { peaceful: 0.5, aggressive: 1 };
/** It goes for devils it sees within this far (meters) and this close to its village, for this long (seconds). */
export const DEFEND_SIGHT = 40;
export const DEFEND_CHASE = 15;
export const HOME_RANGE = 45;
/** On its way a pack leaves people alone that are further than this (meters), so that they get there together... */
export const RAID_SIGHT = 15;
/** ...and whoever is this far ahead of the last of them (meters) waits. */
export const RAID_ABREAST = 9;
/** To a devil, someone of its own village counts as this much further away (meters). */
export const NEIGHBOUR_COST = 25;
/** They are there within this far of the square (meters). */
const RAID_NEAR = 18;

export interface Raid {
  /** The pack (see Quest.group), and the village it is after. */
  group: string;
  on: string;
  target: Vec2;
  members: Player[];
  there: boolean;
}

/** The village most of them belong to, if any. */
function homeOf(members: Player[]): string | undefined {
  const count = new Map<string, number>();
  for (const p of members) if (p.village) count.set(p.village, (count.get(p.village) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export class WarCouncil {
  readonly raids = new Map<string, Raid>();
  readonly stats = { packs: 0, members: 0, raids: 0, arrived: 0 };

  constructor(private readonly director: AIDirector) {}

  /** Gives every pack a village to go to, for as long as it is out. */
  update() {
    const { sim, brains } = this.director;
    if (!sim.world.zone.war) return;
    const packs = new Map<string, Player[]>();
    for (const p of sim.players) {
      const group = p.quest?.kind === 'devil' && !p.ghost ? p.quest.group : undefined;
      if (group !== undefined) packs.set(group, [...(packs.get(group) ?? []), p]);
    }
    for (const id of this.raids.keys()) if (!packs.has(id)) this.raids.delete(id);
    const all = packs.size ? villages(sim.shacks) : [];
    for (const [group, members] of packs) {
      let r = this.raids.get(group);
      if (r) r.members = members;
      if (!r || !all.some((v) => v.name === r!.on)) {
        const to = this.pick(members, all);
        if (!r) {
          this.stats.packs++;
          this.stats.members += members.length;
        }
        // (With no village to go to, they are devils like any other.)
        r = { group, on: to?.name ?? '', target: to?.center ?? members[0].pos, members, there: !to };
        if (to) this.stats.raids++;
        this.raids.set(group, r);
      }
      if (!r.there && members.some((p) => within(p.pos, r!.target, RAID_NEAR))) {
        r.there = true;
        this.stats.arrived++;
      }
    }
    for (const b of brains) b.raid = (b.player.quest?.kind === 'devil' && !b.player.ghost && this.raids.get(b.player.quest.group ?? '')) || null;
  }

  /** The nearest village that is not that of most of them, and where none of them has a shop. */
  private pick(members: Player[], all: Village[]): Village | undefined {
    const home = homeOf(members);
    const from = members[0].pos;
    const middle = wrap(add(from, scale(members.reduce((a, p) => add(a, wrapDelta(from, p.pos)), { x: 0, z: 0 }), 1 / members.length)));
    return all
      .filter((v) => v.name !== home && !v.shops.some((s) => members.some((p) => p.id === s.owner)))
      .sort((a, b) => dist(a.center, middle) - dist(b.center, middle))[0];
  }
}
