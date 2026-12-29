/**
 * AI players as captain of their guild (the rules are in rules/captains.ts). One takes the role if it suits it, once nobody has
 * wanted it for a while, and gives way to any player. It knows no more than others do: it calls the guild together when a
 * watchtower warned of devils, or when it sees a pack of them near a town of the guild.
 */
import type { AIDirector, BotBrain, Lean } from './ai';
import { lean } from './ai';
import {
  add,
  dist,
  norm,
  scale,
  sub,
  Vec2,
  within,
} from './math';
import { HOME_RANGE } from './raids';
import { Rng } from './math';
import { compassDir } from './sim';
import type { Shack } from './shacks';
import type { Guild, Player } from './sim';

/** How likely a bot is to become captain, if nobody is (one roll for each time it is free). Whoever keeps to themselves never does. */
export const CAPTAIN_WISH: Lean = { peaceful: { solo: 0, team: 0.9 }, aggressive: { solo: 0, team: 0.6 } };
/** It calls for this many devils that it sees, and no more than once in this long (seconds): once for each raid. */
export const CALL_FOR = 2;
export const CALL_AGAIN = 90;
/** It has the guild gather this far from the square (meters), on the side they come from. */
export const CALL_AHEAD = 12;
/** Armed bots of the guild come from this far (meters), as likely as they are to defend it; and there they wait this close to the banner. */
export const RALLY_RANGE = 100;
export const RALLY_NEAR = 5;

export class GuildCaptains {
  /** Off: to measure what captains do. */
  on = true;
  readonly stats = { captains: 0, calls: 0 };
  private readonly rng: Rng;
  private readonly rolls = new Set<string>();
  private readonly calledAt = new Map<number, number>();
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
      const captain = g.captain === undefined ? undefined : brains.find((b) => b.player.id === g.captain);
      if (captain) this.watch(captain, g);
      else if (g.captain === undefined) this.fill(g);
    }
  }

  /** Whoever it suits best goes first. */
  private fill(g: Guild) {
    const { sim, brains } = this.director;
    const able = brains.filter((b) => b.player.guild === g.id && !b.player.ghost && sim.canLead(b.player));
    for (const b of able.sort((x, y) => lean(CAPTAIN_WISH, y.personality) - lean(CAPTAIN_WISH, x.personality))) {
      const key = `${g.id}/${g.captainSince}/${b.player.id}`;
      if (this.rolls.has(key)) continue;
      this.rolls.add(key);
      if (this.rng.next() >= lean(CAPTAIN_WISH, b.personality)) continue;
      sim.lead(b.player, true);
      this.stats.captains++;
      return;
    }
  }

  private watch(b: BotBrain, g: Guild) {
    const { sim } = this.director;
    const me = b.player;
    if (me.ghost || me.bones || me.quest) return;
    for (const p of sim.guildMembers(g.id)) {
      const key = `${g.id}/${p.id}`;
      if (!p.isHuman || this.greeted.has(key)) continue;
      this.greeted.add(key);
      sim.say(me, `Welcome, ${p.name}! When I call, come to the banner.`);
    }
    if (sim.time - (this.calledAt.get(g.id) ?? -Infinity) < CALL_AGAIN) return;
    const raid = this.raidOn(me, g);
    if (!raid) return;
    this.calledAt.set(g.id, sim.time);
    this.stats.calls++;
    const { town, pos, count } = raid;
    const far = dist(town.pos, pos);
    sim.callGuild(me, far < 1 ? pos : add(town.pos, scale(norm(sub(pos, town.pos)), Math.min(CALL_AHEAD, far))));
    sim.say(me, `Devils ${compassDir(town.pos, pos)} of ${town.town}${count > 1 ? `, about ${count}` : ''}! Everyone to the banner!`);
  }

  /** What it knows of devils that come for a town of the guild. */
  private raidOn(me: Player, g: Guild): { town: Shack; pos: Vec2; count: number } | undefined {
    const { sim } = this.director;
    for (const town of sim.guildTowns(g.id)) {
      const near = (at: Vec2) => within(town.pos, at, HOME_RANGE);
      const flare = sim.flares.find((f) => near(f.from));
      if (flare) return { town, pos: flare.pos, count: flare.seen ?? 0 };
      const seen = sim.players.filter((q) => q !== me && !q.ghost && q.quest?.kind === 'devil' && near(q.pos) && sim.canSeePlayer(me, q));
      if (seen.length >= CALL_FOR) return { town, pos: seen[0].pos, count: seen.length };
    }
    return undefined;
  }
}
