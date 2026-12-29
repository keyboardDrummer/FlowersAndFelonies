/**
 * How bots gather mushrooms (see mushrooms.ts). A bot that sees one it cares for decides how ripe it lets it get, goes on
 * with what it was doing, and comes back in time to pick it. With someone else close to it there is no time to lose: then
 * it picks the mushroom right away. It only knows what it saw: whether its mushroom is still there, it finds out on its return.
 */
import type { BotBrain } from './ai';
import { dist, Rng, within } from './math';
import {
  burstsIn,
  Mushroom,
  MUSHROOM_PICK_TIME,
  MUSHROOM_SECONDS,
  mushroomSightRange,
} from './mushrooms';
import type { Player, Sim } from './sim';
import { WALK_SPEED } from './skills';

/** How ripe it wants to pick one, at the least and at the most: some lose their nerve early, others nearly let it burst. */
const RIPE_MIN = 0.45;
const RIPE_MAX = 0.98;
/** It counts on going this fast on its way back (m/s), as there are trees and streams in between... */
const PACE = WALK_SPEED * 0.7;
/** ...and does not come back from further than this (meters). */
const COMES_BACK = 90;
/** Someone this close to the mushroom may be after it (meters). */
const RIVAL = 7;

interface Find {
  mushroom: Mushroom;
  /** When it wants to have picked it. */
  pickAt: number;
}

export class Forager {
  /** The mushrooms it found and wants. */
  private finds: Find[] = [];
  /** The mushrooms it made up its mind about, by id. */
  private readonly considered = new Set<number>();
  /** The one it is off to pick now. */
  going: Mushroom | null = null;

  constructor(
    private readonly brain: BotBrain,
    private readonly rng: Rng,
    /** The chance that it cares for a mushroom it sees. */
    private readonly wish: number,
  ) {}

  private get sim(): Sim {
    return this.brain.sim;
  }
  private get me(): Player {
    return this.brain.player;
  }

  /** Looks around, whatever it is doing: remembers what it finds, and forgets what is gone. */
  look() {
    const { sim, me, considered } = this;
    if (me.ghost) return;
    for (const m of sim.mushrooms) {
      if (considered.has(m.id) || !sim.canSeeMushroom(me, m)) continue;
      if (considered.size > 100) considered.clear();
      considered.add(m.id);
      if (this.rng.next() < this.wish) this.finds.push({ mushroom: m, pickAt: m.grewAt + MUSHROOM_SECONDS * this.rng.range(RIPE_MIN, RIPE_MAX) });
    }
    this.finds = this.finds.filter(({ mushroom: m }) => {
      // Gone, as it can see for itself; or it must have burst by now.
      if (within(me.pos, m.pos, mushroomSightRange(me.skills)) && m.state !== 'growing') return false;
      return burstsIn(m, sim.time) > 0;
    });
    if (this.going && !this.finds.some((f) => f.mushroom === this.going)) this.going = null;
  }

  /** Whether it is time to go and pick a mushroom. Once it goes, it goes on until it has it or it is gone: if it is there a little early, it does not wait. */
  wants(): boolean {
    const { sim, me } = this;
    if (this.going && !sim.canGetTo(me, this.going.pos)) this.going = null;
    if (this.going) return true;
    let best = COMES_BACK;
    for (const { mushroom: m, pickAt } of this.finds) {
      const d = dist(me.pos, m.pos);
      const takes = d / PACE + MUSHROOM_PICK_TIME;
      if (d >= best || !sim.canGetTo(me, m.pos) || takes > burstsIn(m, sim.time)) continue;
      if (sim.time + takes < pickAt && !this.contested(m)) continue;
      this.going = m;
      best = d;
    }
    return this.going !== null;
  }

  /** Whether it sees someone else who may be after this mushroom. */
  private contested(m: Mushroom): boolean {
    const { sim, me } = this;
    return sim.canSeeMushroom(me, m) && sim.players.some((q) => q !== me && !q.ghost && within(q.pos, m.pos, RIVAL) && sim.canSeePlayer(me, q));
  }
}
