/**
 * Guilds: people who chose to belong together, and what they say to each other. A guild has a name, and may own towns: a town
 * square is of the guild of whoever builds it. It lasts as long as it has a member or a town.
 * AI players belong to the guild of the village they are with in a zone at war (see war.ts), of the town square they built, or, where
 * there is no war, of the first town they did something at a shop in.
 */
import { BULLS } from '../bull';
import { dist, Vec2, within } from '../math';
import { cleanText } from '../monuments';
import { Shack } from '../shacks';
import { townAt } from '../shops';
import { cleanShares, ShareKind } from '../shares';
import type { Sim } from '../sim';
import { sameName } from '../townNames';
import { OnSim } from './onSim';
import { compassDir } from './types';
import type { Player } from './types';

/** The most characters in the name of a guild. */
export const GUILD_NAME_MAX = 30;
/** What AI players call theirs: nothing like the names of towns, which are something else. */
export const GUILD_NAMES = [
  'The Sticky Fingers',
  'The Velvet Gloves',
  'The Thirsty Badgers',
  'The Last Biscuit',
  'The Honest Thieves',
  'The Bent Spoons',
  'The Polite Bandits',
  'The Muddy Boots',
  'The Quiet Riot',
  'The Borrowed Crown',
  'The Loose Change',
  'The Seventh Sneeze',
] as const;
/** This close to the middle of a town square of a guild (meters), or to someone in it, a player can join. */
export const SQUARE_REACH = 3.5;
export const MEMBER_REACH = 8;
/** The longest line, and the least time between two lines of one player (seconds). */
export const CHAT_MAX = 120;
export const CHAT_EVERY = 0.5;
/** Of each guild this many lines are kept, for who comes later. */
export const CHAT_KEPT = 30;
/** A watchtower this close to a town square (meters) warns the guild that owns it. */
export const TOWN_WATCH_RANGE = 45;
/** How often it is checked who AI players belong to, and which guilds are left (seconds). */
const GUILD_CHECK = 1;

export interface Guild {
  id: number;
  name: string;
  /** The kinds of income and expenses its people share: chosen when it is founded (see guildMoney.ts). */
  shares?: ShareKind[];
  /** The coins in its bank; and who wants those paid out (player ids). */
  bank?: number;
  payout?: number[];
}

export interface GuildOrder {
  found?: string;
  /** With found: what the new guild shares. */
  shares?: ShareKind[];
  join?: number;
  leave?: true;
  /** Put this many coins in the bank; and vote for a payout, or take that back. */
  give?: number;
  payout?: boolean;
}

export interface ChatLine {
  id: number;
  guild: number;
  /** Who said it (player id, and their name then). */
  by: number;
  name: string;
  text: string;
  at: number;
  /** It tells what they did, instead of what they said. */
  deed?: true;
}

export const cleanGuildName = (x: unknown): string => cleanText(x, GUILD_NAME_MAX);

/** What a guild shares, as part of it: nothing if it shares nothing. */
const sharing = (x: unknown): Pick<Guild, 'shares'> => {
  const shares = cleanShares(x);
  return shares.length ? { shares } : {};
};

export class GuildRules extends OnSim {
  static readonly lists = {
    chats: 'shared',
    guilds: 'shared',
  } as const;
  static readonly mends = {
    chats: (x: Partial<ChatLine>): ChatLine | undefined =>
      [x.id, x.guild, x.by, x.at].every(Number.isFinite) && typeof x.name === 'string' && typeof x.text === 'string' ? (x as ChatLine) : undefined,
    guilds: (x: Partial<Guild>): Guild | undefined => (Number.isFinite(x.id) && cleanGuildName(x.name) ? { id: x.id!, name: cleanGuildName(x.name), ...sharing(x.shares), ...(Number.isInteger(x.bank) && x.bank! > 0 ? { bank: x.bank } : {}) } : undefined),
  };
  static readonly ids = {
    nextChatId: (sim: Sim) => sim.chats.map((c) => c.id),
    nextGuildId: (sim: Sim) => sim.guilds.map((g) => g.id),
  };
  static readonly orders = {
    say: (x: unknown) => cleanText(x, CHAT_MAX) || undefined,
    guild: (x: unknown): GuildOrder | undefined => {
      const o = (typeof x === 'object' && x ? x : {}) as Record<string, unknown>;
      const found = cleanGuildName(o.found);
      if (found) return { found, ...sharing(o.shares) };
      if (Number.isInteger(o.join)) return { join: o.join as number };
      if (Number.isInteger(o.give) && (o.give as number) > 0) return { give: o.give as number };
      if (typeof o.payout === 'boolean') return { payout: o.payout };
      return o.leave === true ? { leave: true } : undefined;
    },
  };

  guilds: Guild[] = [];
  chats: ChatLine[] = [];
  nextGuildId = 1;
  nextChatId = 1;
  guildCheckAt = 0;

  guildOf(this: Sim, x: { guild?: number }): Guild | undefined {
    return x.guild === undefined ? undefined : this.guilds.find((g) => g.id === x.guild);
  }

  /** Who is in this guild and in the game. */
  guildMembers(this: Sim, guild: number): Player[] {
    return this.players.filter((p) => p.guild === guild);
  }

  /** The town squares of a guild, the oldest first. */
  guildTowns(this: Sim, guild: number): Shack[] {
    return this.shacks.filter((s) => s.kind === 'town' && s.guild === guild);
  }

  sameGuild(this: Sim, p: Player, q: Player): boolean {
    return p.guild !== undefined && p.guild === q.guild;
  }

  /** The town square a player stands at. */
  squareAt(this: Sim, p: Player): Shack | undefined {
    return p.ghost || p.bones || p.ride ? undefined : this.shacks.find((s) => s.kind === 'town' && within(s.pos, p.pos, SQUARE_REACH));
  }

  /** The guilds a player can join here: of the town whose square they stand at, and of the people around them. */
  guildsHere(this: Sim, p: Player): Guild[] {
    if (p.ghost || p.bones) return [];
    const ids = new Set(this.players.filter((q) => q !== p && !q.ghost && !q.sneaking && within(q.pos, p.pos, MEMBER_REACH)).map((q) => q.guild));
    ids.add(this.squareAt(p)?.guild);
    return this.guilds.filter((g) => ids.has(g.id) && g.id !== p.guild);
  }

  /** Why a new guild cannot have this name, in a few words; null when it can. */
  guildNameProblem(this: Sim, name: string): string | null {
    if (!name) return 'a guild needs a name';
    return this.guilds.some((g) => sameName(g.name, name)) ? 'there is a guild of that name already' : null;
  }

  orderGuild(this: Sim, p: Player, o: GuildOrder) {
    if (o.found !== undefined) this.foundGuild(p, o.found, o.shares);
    else if (o.join !== undefined) {
      if (this.guildsHere(p).some((g) => g.id === o.join)) this.joinGuild(p, o.join);
    } else if (o.give !== undefined) this.give(p, o.give);
    else if (o.payout !== undefined) this.votePayout(p, o.payout);
    else if (o.leave) p.guild = undefined;
  }

  /** p starts a guild, which gets the towns p built that are of no guild. */
  foundGuild(this: Sim, p: Player, name: string, shares?: ShareKind[]) {
    if (p.guild !== undefined || this.guildNameProblem(name)) return;
    const g: Guild = { id: this.nextGuildId++, name, ...sharing(shares) };
    this.guilds = [...this.guilds, g];
    p.guild = g.id;
    for (const s of this.shacks) if (s.kind === 'town' && s.owner === p.id && !this.guildOf(s)) s.guild = g.id;
    this.tellGuild(p, 'founded the guild', g.id);
  }

  joinGuild(this: Sim, p: Player, guild: number) {
    p.guild = guild;
    this.tellGuild(p, 'joined the guild', guild);
  }

  say(this: Sim, p: Player, text: string) {
    const last = this.chats.filter((c) => c.by === p.id && !c.deed).at(-1);
    if (this.guildOf(p) && !(last && this.time - last.at < CHAT_EVERY)) this.putLine(p, p.guild!, text);
  }

  /** Something a player did that a guild should know. */
  tellGuild(this: Sim, p: Player, deed: string, guild: number) {
    this.putLine(p, guild, deed, true);
  }

  putLine(this: Sim, p: Player, guild: number, text: string, deed?: true) {
    const line: ChatLine = { id: this.nextChatId++, guild, by: p.id, name: p.name, text, at: this.time, ...(deed ? { deed } : {}) };
    const old = this.chats.filter((c) => c.guild === guild).slice(0, -(CHAT_KEPT - 1));
    this.chats = [...this.chats.filter((c) => !old.includes(c)), line];
  }

  /** An AI player in no guild that does something at a shop in a town joins the guild that owns that town. Where villages are at war, see sideWith. */
  joinByTrade(this: Sim, p: Player, s: Shack | undefined) {
    if (!s || p.isHuman || this.guildOf(p) || this.world.zoneAt(s.pos).war) return;
    const town = townAt(this.shacks, s.pos);
    if (this.guildOf(town ?? {})) p.guild = town!.guild;
  }

  /** The town that a watchtower warns. */
  watchedTown(this: Sim, tower: Vec2): Shack | undefined {
    return this.shacks.filter((s) => s.kind === 'town' && within(s.pos, tower, TOWN_WATCH_RANGE)).sort((a, b) => dist(a.pos, tower) - dist(b.pos, tower))[0];
  }

  /** The horn of a watchtower by a town: the guild that owns it hears where to look, wherever its people are. */
  hornNews(this: Sim, p: Player, tower: Vec2, at: Vec2) {
    const near = this.watchedTown(tower);
    if (!near || !this.guildOf(near)) return;
    const where = `${Math.round(dist(near.pos, at) / 10) * 10} m ${compassDir(near.pos, at)} of ${near.town}`;
    const bull = this.bullNear(at);
    const herd = this.herdAt(at);
    const wolves = this.wolfNear(at);
    this.tellGuild(p, wolves ? `blew the horn: wolves ${where}! Bring your weapons` : bull ? `blew the horn: a ${BULLS[bull.size].name} ${where}! Get your bikes and bows` : herd ? `blew the horn: cattle ${where}! Come and drive them home` : `blew the horn: look ${where}`, near.guild!);
  }

  stepGuilds(this: Sim) {
    if (this.time < this.guildCheckAt) return;
    this.guildCheckAt = this.time + GUILD_CHECK;
    this.tendGuilds();
    this.tendBanks();
  }

  /** AI players find their guild, and a guild with neither members nor towns is no more. */
  tendGuilds(this: Sim) {
    const squares = this.shacks.filter((s) => s.kind === 'town');
    for (const s of squares) {
      const owner = this.player(s.owner);
      if (this.guildOf(s) || !owner || owner.isHuman) continue;
      // An AI player that builds a town makes a guild of it, if it is in none.
      if (!this.guildOf(owner)) {
        owner.guild = undefined;
        // (Which one depends on the town, not on chance.)
        const names = GUILD_NAMES.map((_, i) => GUILD_NAMES[(s.id + i) % GUILD_NAMES.length] as string);
        let name = names.find((n) => !this.guildNameProblem(n)) ?? names[0];
        for (let n = 2; this.guildNameProblem(name); n++) name = `${names[0]} ${n}`;
        this.foundGuild(owner, name);
      }
      s.guild = owner.guild;
    }
    for (const p of this.players) {
      if (p.isHuman) continue;
      const home = (p.village && squares.find((s) => s.town === p.village)) || squares.find((s) => s.owner === p.id);
      if (home) p.guild = home.guild;
      // (Without a village of its own it stays with the guild it joined, see joinByTrade, for as long as that has a town.)
      else if (p.village || (p.guild !== undefined && !squares.some((s) => s.guild === p.guild))) p.guild = undefined;
    }
    const used = new Set([...this.players, ...[...this.membersAway.values()].map((m) => m.player), ...squares].map((x) => x.guild));
    if (this.guilds.some((g) => !used.has(g.id))) this.guilds = this.guilds.filter((g) => used.has(g.id));
    const left = new Set(this.guilds.map((g) => g.id));
    for (const x of [...this.players, ...squares]) if (x.guild !== undefined && !left.has(x.guild)) x.guild = undefined;
    if (this.chats.some((c) => !left.has(c.guild))) this.chats = this.chats.filter((c) => left.has(c.guild));
  }
}
