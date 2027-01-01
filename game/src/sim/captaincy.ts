/**
 * AI players that act as captain of their guild. It is no role in the game, only something a bot does: when it knows that devils come
 * for a town of the guild, it says in the guild chat where to gather, and armed bots of the guild go and wait there. A player can do
 * the same, with the chat or the horn of a watchtower, so when one near that town speaks up first it says nothing, and the
 * bots gather around that player instead. It knows no more than others
 * do: what a watchtower warned of, or a pack of devils that it sees itself.
 */
import type { AIDirector, BotBrain, Lean } from './ai';
import { lean } from './ai';
import {
  add,
  dist,
  norm,
  Rng,
  scale,
  sub,
  Vec2,
  within,
} from './math';
import { HOME_RANGE } from './raids';
import type { Shack } from './shacks';
import type { Guild, Player } from './sim';
import { compassDir } from './sim';

/** How likely a bot is to act as captain when no other bot of its guild does (one roll for each time). Whoever keeps to themselves never does. */
export const CAPTAIN_WISH: Lean = { peaceful: { solo: 0, team: 0.9 }, aggressive: { solo: 0, team: 0.6 } };
/** It calls for this many devils that it sees, and no more than once in this long (seconds): once for each raid. */
export const CALL_FOR = 2;
export const CALL_AGAIN = 90;
/** It gives players this long to say something first (seconds), and counts what they said this long before. */
export const CALL_WAIT = 4;
export const JUST_SAID = 10;
/** It has the guild gather this far from the square (meters), on the side they come from, for this long (seconds). */
export const CALL_AHEAD = 12;
export const CALL_SECONDS = 45;
/** Armed bots of the guild come from this far (meters), as likely as they are to defend it; and there they wait this close to the spot. */
export const RALLY_RANGE = 100;
export const RALLY_NEAR = 5;

/** Where the bots of a guild gather. */
export interface Call {
  id: number;
  pos: Vec2;
  until: number;
  /** The player who leads them, if one does: they stay around them. */
  by?: number;
}

export class GuildCaptains {
  /** Off: to measure what captains do. */
  on = true;
  readonly stats = { captains: 0, calls: 0 };
  /** Which bot acts as captain of which guild (ids). */
  readonly captains = new Map<number, number>();
  private readonly rng: Rng;
  private readonly rolls = new Map<number, Set<number>>();
  private readonly calls = new Map<number, Call>();
  /** When it first knew of the raid that it is about to call for. */
  private readonly heardAt = new Map<number, number>();
  private readonly dealtAt = new Map<number, number>();
  private readonly greeted = new Set<string>();

  constructor(
    private readonly director: AIDirector,
    seed: number,
  ) {
    this.rng = new Rng(seed + 4171);
  }

  update() {
    if (!this.on) return;
    const { sim, brains } = this.director;
    for (const g of sim.guilds) {
      const id = this.captains.get(g.id);
      const captain = id === undefined ? undefined : brains.find((b) => b.player.id === id && b.player.guild === g.id);
      if (captain) {
        this.watch(captain.player, g);
        continue;
      }
      // (It left the guild or the game: everyone thinks about it again.)
      if (this.captains.delete(g.id)) this.rolls.delete(g.id);
      this.fill(g);
    }
    for (const c of this.calls.values()) {
      const leader = this.leader(c);
      if (leader) c.pos = { ...leader.pos };
    }
    for (const b of brains) {
      const c = b.player.guild === undefined ? undefined : this.calls.get(b.player.guild);
      b.rally = c && sim.time < c.until ? c : undefined;
    }
  }

  /** Whoever it suits best goes first. */
  private fill(g: Guild) {
    let rolled = this.rolls.get(g.id);
    if (!rolled) this.rolls.set(g.id, (rolled = new Set()));
    const wish = (b: BotBrain) => lean(CAPTAIN_WISH, b.personality);
    const able = this.director.brains.filter((b) => b.player.guild === g.id && !b.player.ghost && !rolled.has(b.player.id));
    for (const b of able.sort((x, y) => wish(y) - wish(x))) {
      rolled.add(b.player.id);
      if (this.rng.next() >= wish(b)) continue;
      this.captains.set(g.id, b.player.id);
      this.stats.captains++;
      return;
    }
  }

  private watch(me: Player, g: Guild) {
    const { sim } = this.director;
    if (me.ghost || me.bones || me.quest) return;
    for (const p of sim.guildMembers(g.id)) {
      const key = `${g.id}/${p.id}`;
      if (!p.isHuman || this.greeted.has(key)) continue;
      this.greeted.add(key);
      const town = sim.guildTowns(g.id)[0];
      const peace = town && !sim.world.zoneAt(town.pos).war;
      sim.say(me, peace ? `Welcome, ${p.name}! When a herd of cattle comes by, say so here: we drive it home together.` : `Welcome, ${p.name}! When devils come for us, I say here where to gather.`);
    }
    if (sim.time - (this.dealtAt.get(g.id) ?? -Infinity) < CALL_AGAIN) return;
    const raid = this.raidOn(me, g);
    if (!raid) {
      this.heardAt.delete(g.id);
      return;
    }
    const heard = this.heardAt.get(g.id) ?? sim.time;
    this.heardAt.set(g.id, heard);
    const led = sim.players.find((p) => p.isHuman && !p.ghost && within(p.pos, raid.town.pos, HOME_RANGE) && sim.chats.some((c) => c.guild === g.id && !c.deed && c.at >= heard - JUST_SAID && c.by === p.id));
    if (!led && sim.time - heard < CALL_WAIT) return;
    this.heardAt.delete(g.id);
    this.dealtAt.set(g.id, sim.time);
    if (led) this.gather(g, led.pos, led.id);
    else this.call(me, g, raid);
  }

  private leader(c: Call): Player | undefined {
    const p = c.by === undefined ? undefined : this.director.sim.player(c.by);
    return p?.ghost ? undefined : p;
  }

  private gather(g: Guild, pos: Vec2, by?: number) {
    this.stats.calls++;
    this.calls.set(g.id, { id: this.stats.calls, pos: { ...pos }, until: this.director.sim.time + CALL_SECONDS, ...(by === undefined ? {} : { by }) });
  }

  private call(me: Player, g: Guild, { town, pos, count }: Raid) {
    const { sim } = this.director;
    const far = dist(town.pos, pos);
    const spot = far < 1 ? pos : add(town.pos, scale(norm(sub(pos, town.pos)), Math.min(CALL_AHEAD, far)));
    this.gather(g, sim.openGround(spot));
    const side = compassDir(town.pos, pos);
    sim.say(me, `${count ? `About ${count} devils` : 'Devils'} ${side} of ${town.town}! Everyone to the ${side} side of the square!`);
  }

  /** What it knows of devils that come for a town of the guild. */
  private raidOn(me: Player, g: Guild): Raid | undefined {
    const { sim } = this.director;
    for (const town of sim.guildTowns(g.id)) {
      const near = (at: Vec2) => within(town.pos, at, HOME_RANGE);
      const seen = sim.players.filter((q) => q !== me && !q.ghost && q.quest?.kind === 'devil' && near(q.pos) && sim.canSeePlayer(me, q));
      if (seen.length >= CALL_FOR) return { town, pos: seen[0].pos, count: seen.length };
      const flare = sim.flares.find((f) => near(f.from) && !sim.herdAt(f.pos) && !sim.bullNear(f.pos)); // (cattle is no danger, nor is a bull)
      if (flare) return { town, pos: flare.pos, count: 0 };
    }
    return undefined;
  }
}

interface Raid {
  town: Shack;
  pos: Vec2;
  /** How many it sees itself: 0 when it only knows of a warning. */
  count: number;
}
