/** Towns: the shops around a town square, which has the name its builder gave it (its numbers are in ../../buildings/townSquare.ts). */
import { dist, Vec2, within } from '../math';
import {
  isShop,
  Shack,
  TOWN_BOOST,
  TOWN_GAP,
  TOWN_REACH,
} from '../shacks';
import { townAt } from '../shops';
import type { Sim } from '../sim';
import { sameName, suggestTownName } from '../townNames';
import { WALL_NEAR } from '../walls';
import { OnSim } from './onSim';

export class TownRules extends OnSim {
  /** The names of the towns there are. */
  townNames(this: Sim): string[] {
    return this.shacks.flatMap((s) => s.town ?? []);
  }

  /** A name for a new town, for those who have none in mind. */
  freeTownName(this: Sim, pick: number): string {
    return suggestTownName(this.townNames(), pick);
  }

  /** How far from here the next town square must be (meters): that differs per zone. */
  townGapAt(this: Sim, c: Vec2): number {
    return this.world.zoneAt(c).townGap ?? TOWN_GAP;
  }

  /** Why no town square can stand here, in a few words; null when one can (as far as other towns are concerned). */
  townSpotProblem(this: Sim, c: Vec2): string | null {
    const near = this.shacks.find((s) => s.kind === 'town' && dist(s.pos, c) < Math.max(this.townGapAt(c), this.townGapAt(s.pos)));
    if (near) return `too close to the town square of ${near.town}`;
    return this.wallNet.near(c, WALL_NEAR).some((w) => !within(w.center, c, TOWN_REACH)) ? 'too close to the walls of another town' : null;
  }

  /** Why a new town cannot have this name, in a few words; null when it can. */
  townNameProblem(this: Sim, name: string): string | null {
    if (!name) return 'a town needs a name';
    return this.townNames().some((n) => sameName(n, name)) ? 'there is a town of that name already' : null;
  }

  /** Tells every shop and hovel which town it is in: whenever one of those or a town square comes or goes. */
  nameTowns(this: Sim) {
    for (const s of this.shacks) {
      if (!isShop(s.kind) && s.kind !== 'hovel') continue;
      const name = s.kind === 'hovel' ? this.hovelTown(s.pos)?.town : s.owner >= 0 ? townAt(this.shacks, s.pos)?.town : undefined;
      if (name) s.village = name;
      else delete s.village;
    }
  }

  /** How many times the usual its owner earns on a sale: a little more in a town. */
  townBoost(this: Sim, s: Shack): number {
    return townAt(this.shacks, s.pos) ? TOWN_BOOST : 1;
  }
}
