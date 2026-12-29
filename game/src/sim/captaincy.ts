/**
 * AI players as captain of their town (the rules are in rules/captains.ts). One takes the role if it suits it, once nobody has
 * wanted it for a while, and gives way to any player. It knows no more than others do: it calls the town together when a
 * watchtower warned of devils, or when it sees a pack of them near the town itself.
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
import type { Player } from './sim';

/** How likely a bot is to become captain, if nobody is (one roll for each time it is free). Whoever keeps to themselves never does. */
export const CAPTAIN_WISH: Lean = { peaceful: { solo: 0, team: 0.9 }, aggressive: { solo: 0, team: 0.6 } };
/** It calls for this many devils that it sees, and no more than once in this long (seconds): once for each raid. */
export const CALL_FOR = 2;
export const CALL_AGAIN = 90;
/** It has the town gather this far from the square (meters), on the side they come from. */
export const CALL_AHEAD = 12;
/** Armed bots of the town come from this far (meters), as likely as they are to defend it; and there they wait this close to the banner. */
export const RALLY_RANGE = 100;
export const RALLY_NEAR = 5;

export class TownCaptains {
  /** Off: to measure what captains do. */
  on = true;
  readonly stats = { captains: 0, calls: 0 };
  private readonly rng: Rng;
  private readonly rolls = new Set<string>();
  private readonly calledAt = new Map<string, number>();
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
    for (const c of sim.captaincies) {
      const captain = c.by === null ? undefined : brains.find((b) => b.player.id === c.by);
      if (captain) this.watch(captain, c.town);
      else if (c.by === null) this.fill(c.town, c.since);
    }
  }

  /** Whoever it suits best goes first. */
  private fill(town: string, since: number) {
    const { sim, brains } = this.director;
    const able = brains.filter((b) => b.player.village === town && !b.player.ghost && sim.canLead(b.player));
    for (const b of able.sort((x, y) => lean(CAPTAIN_WISH, y.personality) - lean(CAPTAIN_WISH, x.personality))) {
      const key = `${town}/${since}/${b.player.id}`;
      if (this.rolls.has(key)) continue;
      this.rolls.add(key);
      if (this.rng.next() >= lean(CAPTAIN_WISH, b.personality)) continue;
      sim.lead(b.player, true);
      this.stats.captains++;
      return;
    }
  }

  private watch(b: BotBrain, town: string) {
    const { sim } = this.director;
    const me = b.player;
    if (me.ghost || me.bones || me.quest) return;
    for (const p of sim.townsfolk(town)) {
      const key = `${town}/${p.id}`;
      if (!p.isHuman || this.greeted.has(key)) continue;
      this.greeted.add(key);
      sim.say(me, `Welcome, ${p.name}! When I call, come to the banner.`);
    }
    if (sim.time - (this.calledAt.get(town) ?? -Infinity) < CALL_AGAIN) return;
    const raid = this.raidOn(me, town);
    if (!raid) return;
    this.calledAt.set(town, sim.time);
    this.stats.calls++;
    const home = this.middle(town);
    const far = dist(home, raid.pos);
    const ahead = far < 1 ? home : add(home, scale(norm(sub(raid.pos, home)), Math.min(CALL_AHEAD, far)));
    sim.callTown(me, sim.openGround(ahead));
    sim.say(me, `Devils from the ${compassDir(home, raid.pos)}${raid.count > 1 ? `, about ${raid.count}` : ''}! Everyone to the banner!`);
  }

  private middle(town: string): Vec2 {
    const { sim } = this.director;
    return (sim.shacks.find((s) => s.kind === 'town' && s.town === town) ?? sim.shacks.find((s) => s.village === town)!).pos;
  }

  /** What it knows of devils that come for the town. */
  private raidOn(me: Player, town: string): { pos: Vec2; count: number } | undefined {
    const { sim } = this.director;
    const near = (at: Vec2) => sim.shacks.some((s) => (s.village === town || s.town === town) && within(s.pos, at, HOME_RANGE));
    const flare = sim.flares.find((f) => near(f.from));
    if (flare) return { pos: flare.pos, count: flare.seen ?? 0 };
    const seen = sim.players.filter((q) => q !== me && !q.ghost && q.quest?.kind === 'devil' && near(q.pos) && sim.canSeePlayer(me, q));
    return seen.length >= CALL_FOR ? { pos: seen[0].pos, count: seen.length } : undefined;
  }
}
