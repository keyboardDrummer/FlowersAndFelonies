import { angleDiff, dist, Vec2 } from './sim/math';
import { Shack } from './sim/shacks';
import { RoadOption } from './sim/roads';
import { Player, Sim } from './sim/sim';

/** A waypoint within reach while you place a new one: the road to it, and whether you want that. */
export interface PlannedRoad extends RoadOption {
  /** The digit that turns it on and off. */
  key: number;
  wanted: boolean;
}

/** Working out where roads run takes a while: not every frame, and only after moving or turning this much. */
const EVERY = 0.08;
const MOVED = 0.1;
const TURNED = 0.02;

/**
 * The roads a waypoint you are placing will get. On its own it picks the nearest waypoint a road can reach; the digits
 * turn the road to each waypoint around on and off.
 */
export class RoadPlan {
  roads: PlannedRoad[] = [];
  /** Goes up whenever the roads change. */
  version = 0;
  /** What you chose yourself, by waypoint id. */
  private readonly choices = new Map<number, boolean>();
  /** The teleporter chosen to link a new one to (-1: none); undefined for the first there is. */
  private gateChoice: number | undefined;
  private last: { at: Vec2; turn: number; net: number; time: number } | null = null;

  constructor(private readonly sim: Sim) {}

  /** The waypoint being placed is here now, turned this way (time in seconds). */
  update(at: Vec2, turn: number, time: number) {
    const { last } = this;
    const net = this.sim.roads.version;
    if (last && last.net === net && (time - last.time < EVERY || (dist(last.at, at) < MOVED && Math.abs(angleDiff(last.turn, turn)) < TURNED))) return;
    this.last = { at, turn, net, time };
    this.roads = this.sim.roadOptions(at, turn).map((o, i) => ({ ...o, key: i + 1, wanted: false }));
    this.choose();
  }

  /** Turns the road with this digit on or off. */
  toggle(key: number) {
    const r = this.roads.find((x) => x.key === key);
    if (!r) return;
    this.choices.set(r.to.id, !r.wanted);
    this.choose();
  }

  /** The teleporter a new one is linked to, if any: your own that has no link yet, or the nearest such, unless you chose otherwise. */
  gate(me: Player): Shack | undefined {
    const free = this.sim.freeGates(me);
    return this.gateChoice === -1 ? undefined : free.find((s) => s.id === this.gateChoice) ?? free[0];
  }

  /** Goes on to the next teleporter to link to; after the last comes none. */
  nextGate(me: Player) {
    const free = this.sim.freeGates(me);
    const now = this.gate(me);
    this.gateChoice = (now ? free[free.indexOf(now) + 1]?.id : free[0]?.id) ?? -1;
  }

  /** The roads that will be built: those you want and that can be there. */
  chosen(): PlannedRoad[] {
    return this.roads.filter((r) => r.wanted && !r.problem);
  }

  /** The waypoint was built, or not after all: start over. */
  reset() {
    this.choices.clear();
    this.gateChoice = undefined;
    this.last = null;
    if (this.roads.length) this.version++;
    this.roads = [];
  }

  private choose() {
    const nearest = this.roads.find((r) => !r.problem);
    for (const r of this.roads) r.wanted = this.choices.get(r.to.id) ?? r === nearest;
    this.version++;
  }
}
