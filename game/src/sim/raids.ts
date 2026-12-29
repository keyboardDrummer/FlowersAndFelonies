/**
 * Where bots go as a pack of devils (the rules are in rules/packs.ts): together, to where there are buildings to bring down that
 * are not their own. That is mostly another village, or a shop by itself when that is closer. There they do what any devil does.
 * When it is gone, they go on to the next. Nothing here starts a raid: that takes players who set out from a devil totem.
 */
import type { AIDirector } from './ai';
import type { Lean } from './ai';
import {
  add,
  dist,
  scale,
  sub,
  Vec2,
  within,
  wrap,
} from './math';
import { Shack, shackSpec } from './shacks';
import { villages } from './shops';
import type { Player, Sim } from './sim';

/** The chance that a bot joins those who wait at a devil totem (one roll for each time the totem comes up), if they are of its own village or none. */
export const PACK_JOIN: Lean = { peaceful: { solo: 0.15, team: 0.45 }, aggressive: { solo: 0.7, team: 0.95 } };
/** How long a bot waits there for others to come (seconds), and with how many it waits no longer. */
export const PACK_WAIT = 20;
export const PACK_ENOUGH = 4;
/** Without a weapon it goes along only with this many coins, to buy one on the way. */
export const PACK_PURSE = 100;
/** How likely a bot is to go for a devil near its own village (one roll for each). */
export const DEFEND_WISH: Lean = { peaceful: 0.5, aggressive: 1 };
/** It goes for devils it sees within this far (meters) and this close to its village, for this long (seconds). */
export const DEFEND_SIGHT = 40;
export const DEFEND_CHASE = 15;
export const HOME_RANGE = 45;
/** Whoever comes when the horn of a watchtower by their village is blown goes on until this close to the flare (meters). */
export const HORN_CLOSE = 10;
/** On its way a pack leaves people alone that are further than this (meters), so that they get there together... */
export const RAID_SIGHT = 15;
/** ...and whoever is this far ahead of the last of them (meters) waits. */
export const RAID_ABREAST = 9;
/** To a devil, someone of its own village counts as this much further away (meters). */
export const NEIGHBOUR_COST = 25;
/** They are there within this far of the square (meters), or once a hovel on the outskirts is within reach. From there on each goes for what is close and quick to break. */
const RAID_NEAR = 18;
/** On its way each brings down the buildings that are this close (meters). */
export const RAID_REACH = 12;
/** A village with twice the shops is worth a walk that is longer by the first walk and this (meters). */
const RAID_WALK = 30;

export interface Raid {
  /** The pack (see Quest.group), and what it is after (see Prey.key); empty: nothing. */
  group: string;
  on: string;
  target: Vec2;
  members: Player[];
  there: boolean;
  /** For the statistics: whether they ever had somewhere to go, and got there. */
  sent: boolean;
  arrived: boolean;
}

/** The village most of them belong to, if any. */
function homeOf(members: Player[]): string | undefined {
  const count = new Map<string, number>();
  for (const p of members) if (p.village) count.set(p.village, (count.get(p.village) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Buildings worth a raid: a village, or one that stands by itself. */
interface Prey {
  key: string;
  center: Vec2;
  shacks: Shack[];
}

function preyIn(sim: Sim): Prey[] {
  const all: Prey[] = villages(sim.shacks).map((v) => ({ key: v.name ?? `village ${v.id}`, center: v.center, shacks: v.shops }));
  const inVillage = new Set(all.flatMap((v) => v.shacks));
  // (A hovel by itself pays too little to go out for.)
  for (const s of sim.shacks) if (shackSpec(s.kind).botsWreck && s.kind !== 'hovel' && !inVillage.has(s)) all.push({ key: `#${s.id}`, center: s.pos, shacks: [s] });
  return all;
}

export class PackLead {
  readonly raids = new Map<string, Raid>();
  /** Packs so far, their members, those of 3 or more, those with somewhere to go, and those that got there. */
  readonly stats = { packs: 0, members: 0, big: 0, raids: 0, arrived: 0 };

  constructor(private readonly director: AIDirector) {}

  /** Every pack picks where to go, for as long as it is out. */
  update() {
    const { sim, brains } = this.director;
    const w = sim.world;
    if (!w.war) return;
    const packs = new Map<string, Player[]>();
    for (const p of sim.players) {
      const group = p.quest?.kind === 'devil' && !p.ghost ? p.quest.group : undefined;
      // (In a mixed world only the packs from where villages are at war, and only on villages there.)
      if (group !== undefined && (packs.has(group) || this.raids.has(group) || w.zoneAt(p.pos).war)) packs.set(group, [...(packs.get(group) ?? []), p]);
    }
    for (const id of this.raids.keys()) if (!packs.has(id)) this.raids.delete(id);
    const all = packs.size ? preyIn(sim).filter((v) => w.zoneAt(v.center).war) : [];
    for (const [group, members] of packs) {
      let r = this.raids.get(group);
      if (r) r.members = members;
      if (!r || !all.some((v) => v.key === r!.on)) {
        const to = this.pick(members, all);
        if (!r) {
          this.stats.packs++;
          this.stats.members += members.length;
          if (members.length >= 3) this.stats.big++;
        }
        if (to && !r?.sent) this.stats.raids++;
        // (With nowhere to go, they are devils like any other.)
        r = { group, on: to?.key ?? '', target: to?.center ?? members[0].pos, members, there: !to, sent: !!to || !!r?.sent, arrived: !!r?.arrived };
        this.raids.set(group, r);
      }
      const outskirts = r.there ? [] : sim.hovelsOf(r.on);
      if (!r.there && members.some((p) => within(p.pos, r!.target, RAID_NEAR) || outskirts.some((s) => within(s.pos, p.pos, RAID_REACH)))) {
        r.there = true;
        if (!r.arrived) this.stats.arrived++;
        r.arrived = true;
      }
    }
    for (const b of brains) b.raid = (b.player.quest?.kind === 'devil' && !b.player.ghost && this.raids.get(b.player.quest.group ?? '')) || null;
  }

  /** The buildings with the most to divide for the walk, but not of the village of most of them, nor where any of them has one. */
  private pick(members: Player[], all: Prey[]): Prey | undefined {
    const home = homeOf(members);
    const from = members[0].pos;
    const middle = wrap(add(from, scale(members.reduce((a, p) => add(a, sub(p.pos, from)), { x: 0, z: 0 }), 1 / members.length)));
    const worth = (v: Prey) => v.shacks.length / (RAID_WALK + dist(v.center, middle));
    return all
      .filter((v) => !v.shacks.some((s) => (home && s.village === home) || members.some((p) => p.id === s.owner)))
      .sort((a, b) => worth(b) - worth(a))[0];
  }
}
