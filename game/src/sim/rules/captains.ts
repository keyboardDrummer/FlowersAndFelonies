/**
 * The captain of a town: someone in it who calls the others together, and leads them. It is a role anyone in the town can take when
 * nobody has it, or when an AI player does: those only stand in (see ../captaincy.ts). A call puts up a banner, and tells the town.
 */
import {
  dist,
  Vec2,
  within,
  wrap,
} from '../math';
import { BANNER_SECONDS, Shack } from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import { compassDir } from './types';
import type { Player } from './types';

/** The least time between two banners of a town (seconds). */
export const BANNER_EVERY = 10;
/** Nobody has been captain for this long before an AI player takes it (seconds): players go first. */
export const CAPTAIN_OPEN = 180;

/** Who leads a town, or since when nobody does. */
export interface Captaincy {
  id: number;
  town: string;
  by: number | null;
  since: number;
}

export interface Banner {
  id: number;
  town: string;
  by: number;
  pos: Vec2;
  at: number;
  until: number;
}

export class CaptainRules extends OnSim {
  static readonly lists = {
    banners: 'shared',
    captaincies: 'shared',
  } as const;
  static readonly mends = {
    captaincies: (x: Partial<Captaincy>): Captaincy | undefined =>
      Number.isFinite(x.id) && typeof x.town === 'string' && Number.isFinite(x.since) && (x.by === null || Number.isFinite(x.by)) ? (x as Captaincy) : undefined,
  };
  static readonly ids = {
    nextBannerId: (sim: Sim) => sim.banners.map((b) => b.id),
    nextCaptaincyId: (sim: Sim) => sim.captaincies.map((c) => c.id),
  };
  static readonly orders = {
    /** Become the captain of your town (true), or stop being it. */
    captain: (x: unknown) => (typeof x === 'boolean' ? x : undefined),
    /** As captain: call everyone to where you stand. */
    rally: (x: unknown) => (x === true ? true : undefined),
  };

  banners: Banner[] = [];
  captaincies: Captaincy[] = [];
  nextBannerId = 1;
  nextCaptaincyId = 1;

  captainOf(this: Sim, town: string | undefined): Player | undefined {
    const c = town ? this.captaincies.find((x) => x.town === town) : undefined;
    return c && c.by !== null ? this.player(c.by) : undefined;
  }

  isCaptain(this: Sim, p: Player): boolean {
    return !!p.village && this.captainOf(p.village) === p;
  }

  /** Whether p can take the lead of their town now: a player when no other player has it, an AI player when it was free for a while. */
  canLead(this: Sim, p: Player): boolean {
    const c = this.captaincies.find((x) => x.town === p.village);
    if (!c || c.by === p.id) return false;
    return p.isHuman ? !this.captainOf(p.village)?.isHuman : c.by === null && this.time - c.since >= CAPTAIN_OPEN;
  }

  lead(this: Sim, p: Player, on: boolean) {
    if (on ? !this.canLead(p) : !this.isCaptain(p)) return;
    // (New ones each time: guests are sent what changed.)
    this.captaincies = this.captaincies.map((c) => (c.town === p.village ? { ...c, by: on ? p.id : null, since: this.time } : c));
    this.tellTown(p, on ? 'is the captain now' : 'is no longer the captain', p.village!);
  }

  bannerOf(this: Sim, town: string | undefined): Banner | undefined {
    return town ? this.banners.find((b) => b.town === town) : undefined;
  }

  /** How long until this town can be called again (seconds). */
  callWait(this: Sim, town: string): number {
    const b = this.bannerOf(town);
    return b ? Math.max(0, b.at + BANNER_EVERY - this.time) : 0;
  }

  /** The captain calls the town together, here. */
  callTown(this: Sim, p: Player, at: Vec2) {
    const town = p.village;
    if (!town || !this.isCaptain(p) || p.ghost || p.bones || this.callWait(town) > 0) return;
    const pos = wrap({ ...at });
    this.banners = [...this.banners.filter((b) => b.town !== town), { id: this.nextBannerId++, town, by: p.id, pos, at: this.time, until: this.time + BANNER_SECONDS }];
    this.tellTown(p, `calls everyone to the banner, ${this.fromSquare(town, pos)}`, town);
  }

  /** Where something is, for the people of a town. */
  fromSquare(this: Sim, town: string, at: Vec2): string {
    const s: Shack | undefined = this.shacks.find((x) => x.kind === 'town' && x.town === town) ?? this.shacks.find((x) => x.village === town);
    if (!s) return 'over there';
    return within(s.pos, at, 8) ? 'at the square' : `${Math.round(dist(s.pos, at) / 5) * 5} m ${compassDir(s.pos, at)} of the square`;
  }

  /** Banners come down, and nobody leads a town that they left, or that is gone. */
  stepCaptains(this: Sim) {
    if (this.banners.some((b) => this.time >= b.until)) this.banners = this.banners.filter((b) => this.time < b.until);
    if (this.captaincies.some((c) => c.by !== null && this.player(c.by)?.village !== c.town))
      this.captaincies = this.captaincies.map((c) => (c.by !== null && this.player(c.by)?.village !== c.town ? { ...c, by: null, since: this.time } : c));
  }

  /** One for every town there is (see forgetTowns). */
  countTowns(this: Sim, standing: Set<string>) {
    if (this.captaincies.some((c) => !standing.has(c.town))) this.captaincies = this.captaincies.filter((c) => standing.has(c.town));
    if (this.banners.some((b) => !standing.has(b.town))) this.banners = this.banners.filter((b) => standing.has(b.town));
    for (const town of standing)
      if (!this.captaincies.some((c) => c.town === town)) this.captaincies = [...this.captaincies, { id: this.nextCaptaincyId++, town, by: null, since: this.time }];
  }
}
