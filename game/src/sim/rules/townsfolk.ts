/**
 * Who belongs to a town, and what they say to each other. People join a town at its square, and leave it, when they choose to;
 * AI players belong to where they shop (see war.ts). Someone in a town talks to everyone in it, wherever they are.
 */
import { dist, Vec2, within } from '../math';
import { cleanText } from '../monuments';
import { Shack } from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import { compassDir } from './types';
import type { Player } from './types';

/** This close to the middle of a town square someone can join the town (meters). */
export const SQUARE_REACH = 3.5;
/** The longest line, and the least time between two lines of one player (seconds). */
export const CHAT_MAX = 120;
export const CHAT_EVERY = 0.5;
/** Of each town this many lines are kept, for who comes later. */
export const CHAT_KEPT = 30;
/** A watchtower this close to a town square (meters) warns that town. */
export const TOWN_WATCH_RANGE = 45;

export interface ChatLine {
  id: number;
  town: string;
  /** Who said it (player id, and their name then). */
  by: number;
  name: string;
  text: string;
  at: number;
  /** It tells what they did, instead of what they said. */
  deed?: true;
}

export class TownsfolkRules extends OnSim {
  static readonly lists = {
    chats: 'shared',
  } as const;
  static readonly mends = {
    chats: (x: Partial<ChatLine>): ChatLine | undefined =>
      [x.id, x.by, x.at].every(Number.isFinite) && typeof x.town === 'string' && typeof x.name === 'string' && typeof x.text === 'string' ? (x as ChatLine) : undefined,
  };
  static readonly ids = {
    nextChatId: (sim: Sim) => sim.chats.map((c) => c.id),
  };
  static readonly orders = {
    say: (x: unknown) => cleanText(x, CHAT_MAX) || undefined,
    /** The town square (id) of the town to join; 0: leave the one they are in. */
    joinTown: (x: unknown) => (Number.isInteger(x) && (x as number) >= 0 ? (x as number) : undefined),
  };

  chats: ChatLine[] = [];
  nextChatId = 1;

  /** The town square a player stands at. */
  squareAt(this: Sim, p: Player): Shack | undefined {
    return p.ghost || p.bones || p.ride ? undefined : this.shacks.find((s) => s.kind === 'town' && within(s.pos, p.pos, SQUARE_REACH));
  }

  /** Who belongs to this town and is in the game. */
  townsfolk(this: Sim, town: string): Player[] {
    return this.players.filter((p) => p.village === town);
  }

  joinTown(this: Sim, p: Player, square: number) {
    if (!square) {
      p.village = undefined;
      return;
    }
    const s = this.squareAt(p);
    if (!s?.town || s.id !== square || p.village === s.town) return;
    p.village = s.town;
    this.tellTown(p, 'joined the town', s.town);
  }

  say(this: Sim, p: Player, text: string) {
    const last = this.chats.filter((c) => c.by === p.id && !c.deed).at(-1);
    if (p.village && !(last && this.time - last.at < CHAT_EVERY)) this.putLine(p, p.village, text);
  }

  /** Something a player did that a town should know. */
  tellTown(this: Sim, p: Player, deed: string, town: string) {
    this.putLine(p, town, deed, true);
  }

  putLine(this: Sim, p: Player, town: string, text: string, deed?: true) {
    const line: ChatLine = { id: this.nextChatId++, town, by: p.id, name: p.name, text, at: this.time, ...(deed ? { deed } : {}) };
    const old = this.chats.filter((c) => c.town === town).slice(0, -(CHAT_KEPT - 1));
    this.chats = [...this.chats.filter((c) => !old.includes(c)), line];
  }

  /** The horn of a watchtower by a town: its people hear where to look, wherever they are. */
  hornNews(this: Sim, p: Player, tower: Vec2, at: Vec2, seen = 0) {
    const near = this.shacks.filter((s) => s.kind === 'town' && within(s.pos, tower, TOWN_WATCH_RANGE)).sort((a, b) => dist(a.pos, tower) - dist(b.pos, tower))[0];
    if (near?.town) this.tellTown(p, `blew the horn: ${seen ? `about ${seen} devil${seen === 1 ? '' : 's'}` : 'look'} ${Math.round(dist(near.pos, at) / 10) * 10} m ${compassDir(near.pos, at)} of the square`, near.town);
  }

  /** Nobody belongs to a town whose square is gone, and what was said there is forgotten. */
  forgetTowns(this: Sim) {
    const standing = new Set(this.townNames());
    // (In a playtest or test a village may have a name without a square.)
    for (const s of this.shacks) if (s.village) standing.add(s.village);
    for (const p of this.players) if (p.isHuman && p.village && !standing.has(p.village)) p.village = undefined;
    this.countTowns(standing);
    if (this.chats.some((c) => !standing.has(c.town))) this.chats = this.chats.filter((c) => standing.has(c.town));
  }
}
