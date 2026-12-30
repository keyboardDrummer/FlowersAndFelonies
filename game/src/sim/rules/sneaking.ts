/** Sneaking, and who sees whom. */
import { CROWN_SPOT_SECONDS } from '../crown';
import { BLIND_SPOT_ANGLE } from '../constants';
import {
  fromHeading,
  len,
  sub,
  Vec2,
  within,
} from '../math';
import type { Sim } from '../sim';
import { sightFactor } from '../skills';
import { OnSim } from './onSim';
import { Cover, EMOTE_RANGE, Player } from './types';

/**
 * Anyone can sneak: slower, and only seen by someone who keeps looking right at you.
 * You are spotted once you have been near the middle of their view for SPOT_SECONDS in a row,
 * and they lose you SPOT_GRACE seconds after you leave it. "Near the middle" is how far
 * off their line of sight you are, in meters, so the further away, the more precisely they
 * must look. Standing still hides you better, and better still by a tree or inside a bush.
 * Attacking gives you away. These widths are for a viewer with an average Sight (rank 4); see sightFactor.
 */
export const SNEAK_SPEED = 0.8;
export const SNEAK_WIDTH_MOVING = 2;
export const SNEAK_WIDTH_STILL = 1.2;
export const SNEAK_WIDTH_TREE = 0.8;
export const SNEAK_WIDTH_BUSH = 0.5;
export const SPOT_SECONDS = 3;
export const SPOT_GRACE = 1.5;
/** Nobody hidden is spotted from further than this. */
export const SPOT_RANGE = 60;
/** The cosine of how far to the side you can see: everywhere but the blind spot behind you. */
export const VIEW_COS = Math.cos(Math.PI - BLIND_SPOT_ANGLE / 2);
/** Standing still counts after this long. */
export const STILL_SECONDS = 0.6;
/** Within this of a trunk's edge counts as near a tree. */
export const TREE_COVER = 1.5;

export class SneakRules extends OnSim {
  /** Players who started hiding this step. */
  justHid: Player[] = [];

  /**
   * Whether a viewer can see another player. A hidden sneaker is seen only once the viewer has
   * kept them near the middle of its view for a while, and a little after. Ghosts and yourself
   * are always seen.
   */
  canSeePlayer(this: Sim, viewer: Player, q: Player): boolean {
    // Nobles are always seen.
    if (q === viewer || q.ghost || this.isRevealed(q)) return true;
    // Whoever just took the crown is seen by nobody; when it glints, by everybody.
    if (q.crown) {
      if (this.time < q.crown.glintUntil) return true;
      if (this.time < q.crown.veilUntil) return false;
    }
    if (q.hideWidth === null) return true;
    const since = viewer.watching[q.id];
    if (since !== undefined && this.time - since >= this.spotSeconds(q)) return true;
    return this.time < (viewer.spotted[q.id] ?? -Infinity);
  }

  /**
   * Whether a hidden player is near the middle of a viewer's view: close enough to its line of
   * sight, and not in the blind spot behind it. Close by, that is anywhere in view.
   */
  inGaze(this: Sim, viewer: Player, q: Player): boolean {
    if (q.hideWidth === null || this.isVeiled(q)) return false;
    if (!within(q.pos, viewer.pos, SPOT_RANGE)) return false;
    const rel = sub(q.pos, viewer.pos);
    const d = len(rel);
    const f = fromHeading(viewer.facing);
    if (rel.x * f.x + rel.z * f.z < VIEW_COS * d) return false;
    return Math.abs(rel.x * f.z - rel.z * f.x) <= q.hideWidth * sightFactor(viewer.skills);
  }

  /** Whether a spot is in front of or beside a viewer, not in the blind spot behind it. */
  inView(this: Sim, viewer: Player, at: Vec2): boolean {
    const rel = sub(at, viewer.pos);
    const f = fromHeading(viewer.facing);
    return rel.x * f.x + rel.z * f.z >= VIEW_COS * len(rel);
  }

  /** How long someone has to keep looking right at a hidden player to see them. */
  spotSeconds(this: Sim, q: Player): number {
    return q.crown ? CROWN_SPOT_SECONDS : SPOT_SECONDS;
  }

  /** Whether a player just took the crown, or it just glinted, and nobody can see them for a moment. */
  isVeiled(this: Sim, p: Player): boolean {
    return !!p.crown && !this.isRevealed(p) && this.time >= p.crown.glintUntil && this.time < p.crown.veilUntil;
  }

  /** Whether q would notice an emoji over p's head: p is close by, in view, and not hidden from q. */
  canShow(this: Sim, p: Player, q: Player): boolean {
    return within(p.pos, q.pos, EMOTE_RANGE) && this.inView(q, p.pos) && this.canSeePlayer(q, p);
  }

  /** Keeps track of who is looking at whom among the hidden. */
  updateGaze(this: Sim) {
    for (const v of this.players) {
      for (const key in v.watching) {
        const id = Number(key);
        const q = this.player(id);
        if (q && this.inGaze(v, q)) continue;
        // Looked away from someone spotted: they stay seen a moment longer.
        if (q && q.hideWidth !== null && this.time - v.watching[id] >= this.spotSeconds(q)) v.spotted[id] = Math.max(v.spotted[id] ?? 0, this.time + SPOT_GRACE);
        delete v.watching[id];
      }
      for (const key in v.spotted) {
        const id = Number(key);
        const q = this.player(id);
        if (!q || q.hideWidth === null || this.time >= v.spotted[id]) delete v.spotted[id];
      }
    }
    for (const q of this.players) {
      if (q.hideWidth === null) continue;
      const fresh = this.justHid.includes(q) && !this.isVeiled(q);
      for (const v of fresh ? this.players : this.playersNear(q.pos, SPOT_RANGE)) {
        if (v === q || v.watching[q.id] !== undefined) continue;
        if (this.inGaze(v, q)) {
          // Someone already in view who starts sneaking is not lost: they were watched all along.
          v.watching[q.id] = fresh ? this.time - this.spotSeconds(q) : this.time;
          if (fresh) delete v.spotted[q.id];
        } else if (fresh) v.spotted[q.id] = this.time + SPOT_GRACE;
      }
    }
    this.justHid = [];
  }

  /** The cover at a spot: inside a bush, or close to a tree trunk. */
  coverAt(this: Sim, pos: Vec2): Cover | null {
    if (this.world.bushesNear(pos, 3).some((b) => within(b.pos, pos, b.radius))) return 'bush';
    if (this.world.treesNear(pos, 5).some((t) => within(t.pos, pos, t.trunkRadius + TREE_COVER))) return 'tree';
    return null;
  }

  /** Works out from how far a player can be seen, after they moved this step. */
  updateStealth(this: Sim, p: Player, dt: number) {
    const was = p.hideWidth;
    this.setStealth(p, dt);
    if (was === null && p.hideWidth !== null) this.justHid.push(p);
  }

  setStealth(this: Sim, p: Player, dt: number) {
    const still = len(p.vel) < 0.3 && len(p.input.move) < 0.05;
    p.stillFor = still ? p.stillFor + dt : 0;
    // Swinging or drawing a bow gives you away.
    if (!p.sneaking || p.ghost || p.action) {
      p.cover = null;
      p.hideWidth = null;
      return;
    }
    if (p.stillFor < STILL_SECONDS) {
      p.cover = null;
      p.hideWidth = SNEAK_WIDTH_MOVING;
      return;
    }
    p.cover = this.coverAt(p.pos);
    p.hideWidth = p.cover === 'bush' ? SNEAK_WIDTH_BUSH : p.cover === 'tree' ? SNEAK_WIDTH_TREE : SNEAK_WIDTH_STILL;
  }
}
