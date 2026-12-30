/** Walking on roads and using teleporters (how roads run is in ../roads.ts). */
import {
  dist,
  v,
  Vec2,
  within,
} from '../math';
import {
  ROAD_SPEED,
  RoadNet,
  RoadOption,
  roadOptions,
} from '../roads';
import { Shack, TELEPORT_SECONDS, WAYPOINT_RADIUS } from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import { waypointAt } from './shacks';
import type { Player } from './types';

export class RoadRules extends OnSim {
  roadNet!: RoadNet;

  /** The roads there are now. */
  get roads(): RoadNet {
    return this.roadNet.update((this as unknown as Sim).shacks);
  }

  /** The waypoints that a new one here, turned this way, could get a road to, and those roads. */
  roadOptions(this: Sim, at: Vec2, turn: number): RoadOption[] {
    return roadOptions(this.world, waypointAt(at, turn), this.shacks, this.wallNet);
  }

  /** The teleporter this one is linked to, if any. It has one link, made when the newer of the two was built. */
  gateOf(this: Sim, s: Shack): Shack | undefined {
    return s.kind !== 'teleporter' ? undefined : this.shacks.find((x) => x.kind === 'teleporter' && (x.id === s.gate || x.gate === s.id));
  }

  /** The teleporters a new one can be linked to (not linked yet, or their other end is gone): p's own first, then the nearest. */
  freeGates(this: Sim, p: Player): Shack[] {
    return this.shacks
      .filter((s) => s.kind === 'teleporter' && !this.gateOf(s))
      .sort((a, b) => Number(b.owner === p.id) - Number(a.owner === p.id) || dist(a.pos, p.pos) - dist(b.pos, p.pos));
  }

  /** The teleporter a player stands on, if any. Ghosts do not see them, and riders must get off first. */
  gateAt(this: Sim, p: Player): Shack | undefined {
    return p.ghost || p.ride ? undefined : this.shacks.find((s) => s.kind === 'teleporter' && within(s.pos, p.pos, WAYPOINT_RADIUS));
  }

  /** How far along a player is in being taken to the other teleporter, 0 to 1. */
  warpProgress(this: Sim, p: Player): number {
    return Math.max(0, p.warp ?? 0) / TELEPORT_SECONDS;
  }

  /** Holding E on a linked teleporter takes you to the other one. Returns whether E does this now. */
  teleport(this: Sim, p: Player, held: boolean, dt: number): boolean {
    const from = held && !p.action ? this.gateAt(p) : undefined;
    const to = from && this.gateOf(from);
    if (!from || !to) {
      // (Once you arrive, E must be let go before it takes you back.)
      if (!held || !((p.warp ?? 0) < 0)) p.warp = 0;
      return false;
    }
    if ((p.warp ?? 0) < 0) return true;
    p.warp = (p.warp ?? 0) + dt;
    if (p.warp < TELEPORT_SECONDS) return true;
    p.warp = -1;
    p.pos = { ...to.pos };
    this.near.players.moved();
    p.vel = v(0, 0);
    p.glide = 0;
    this.log('teleport', `${p.name} left by teleporter`, 'info', [p.id], from.pos);
    this.log('teleport', `${p.name} came out of a teleporter`, 'info', [p.id], to.pos);
    return true;
  }

  /** How much faster (1: not) a player is for being on a road. Ghosts do not even see them. */
  roadBoost(this: Sim, p: Player): number {
    return !p.ghost && !p.sneaking && this.roads.on(p.pos) ? ROAD_SPEED : 1;
  }
}
