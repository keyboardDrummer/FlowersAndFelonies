/**
 * The captain of a guild: a member who calls the others together, and leads them. It is a role any member can take when nobody has
 * it, or when an AI player does: those only stand in (see ../captaincy.ts). A call puts up a banner, and tells the guild.
 */
import { dist, Vec2, within } from '../math';
import { BANNER_SECONDS } from '../shacks';
import type { Sim } from '../sim';
import type { Guild } from './guilds';
import { OnSim } from './onSim';
import { compassDir } from './types';
import type { Player } from './types';

/** The least time between two banners of a guild (seconds). */
export const BANNER_EVERY = 10;
/** Nobody has been captain for this long before an AI player takes it (seconds): players go first. */
export const CAPTAIN_OPEN = 180;
/** A place is told from a town of the guild when there is one this close (meters). */
const TELL_FROM = 150;

export interface Banner {
  id: number;
  guild: number;
  by: number;
  pos: Vec2;
  at: number;
  until: number;
}

export class CaptainRules extends OnSim {
  static readonly lists = {
    banners: 'shared',
  } as const;
  static readonly ids = {
    nextBannerId: (sim: Sim) => sim.banners.map((b) => b.id),
  };
  static readonly orders = {
    /** Become the captain of your guild (true), or stop being it. */
    captain: (x: unknown) => (typeof x === 'boolean' ? x : undefined),
    /** As captain: call everyone to where you stand. */
    rally: (x: unknown) => (x === true ? true : undefined),
  };

  banners: Banner[] = [];
  nextBannerId = 1;

  captainOf(this: Sim, g: Guild | undefined): Player | undefined {
    return g?.captain === undefined ? undefined : this.player(g.captain);
  }

  isCaptain(this: Sim, p: Player): boolean {
    return this.captainOf(this.guildOf(p)) === p;
  }

  /** Whether p can lead their guild now: a player when no other player does, an AI player when it was free for a while. */
  canLead(this: Sim, p: Player): boolean {
    const g = this.guildOf(p);
    if (!g || g.captain === p.id) return false;
    return p.isHuman ? !this.captainOf(g)?.isHuman : g.captain === undefined && this.time - g.captainSince >= CAPTAIN_OPEN;
  }

  lead(this: Sim, p: Player, on: boolean) {
    if (on ? !this.canLead(p) : !this.isCaptain(p)) return;
    this.setCaptain(p.guild!, on ? p.id : undefined);
    this.tellGuild(p, on ? 'is the captain now' : 'is no longer the captain', p.guild!);
  }

  setCaptain(this: Sim, guild: number, captain: number | undefined) {
    // (New ones each time: guests are sent what changed.)
    this.guilds = this.guilds.map((g) => (g.id === guild ? { ...g, captain, captainSince: this.time } : g));
  }

  bannerOf(this: Sim, p: Player): Banner | undefined {
    return p.guild === undefined ? undefined : this.banners.find((b) => b.guild === p.guild);
  }

  /** The captain calls the guild together, here. */
  callGuild(this: Sim, p: Player, at: Vec2) {
    const last = this.bannerOf(p);
    if (!this.isCaptain(p) || p.ghost || p.bones || (last && this.time - last.at < BANNER_EVERY)) return;
    const pos = this.openGround(at);
    this.banners = [...this.banners.filter((b) => b !== last), { id: this.nextBannerId++, guild: p.guild!, by: p.id, pos, at: this.time, until: this.time + BANNER_SECONDS }];
    const town = this.guildTowns(p.guild!).sort((a, b) => dist(a.pos, pos) - dist(b.pos, pos))[0];
    const where = !town || !within(town.pos, pos, TELL_FROM) ? '' : within(town.pos, pos, 8) ? ` at the square of ${town.town}` : `, ${Math.round(dist(town.pos, pos) / 5) * 5} m ${compassDir(town.pos, pos)} of ${town.town}`;
    this.tellGuild(p, `calls everyone to the banner${where}`, p.guild!);
  }

  /** Banners come down, and nobody leads a guild that they left. */
  stepCaptains(this: Sim) {
    if (this.banners.some((b) => this.time >= b.until)) this.banners = this.banners.filter((b) => this.time < b.until);
    for (const g of this.guilds) if (g.captain !== undefined && this.player(g.captain)?.guild !== g.id) this.setCaptain(g.id, undefined);
  }
}
