/**
 * Whose side everyone is on, in a zone where villages raid each other (see `war` in ../zones.ts, and packs.ts for the raids).
 *
 * People in a guild with a town there belong to that town (see guilds.ts). Otherwise you belong to the village where you have a shop, and otherwise to the one where you last bought something, until no shop of it
 * stands anymore: dying does not change it. It forbids nothing, but bots go on raids with their neighbours,
 * spare their own village and defend it.
 */
import { isShop, Shack } from '../shacks';
import { villages } from '../shops';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

/** How often sides are looked at again (seconds): villages come and go. */
const WAR_CHECK = 1;

export class WarRules extends OnSim {
  warCheckAt = 0;

  /** The town in a zone at war that a person belongs to by their guild: the one they are with already, or its oldest. */
  warTown(this: Sim, p: Player): string | undefined {
    if (!p.isHuman || p.guild === undefined) return undefined;
    const towns = this.guildTowns(p.guild).filter((s) => this.world.zoneAt(s.pos).war);
    return (towns.find((s) => s.town === p.village) ?? towns[0])?.town;
  }

  /** p did something at this shop: from now on they belong to its village, if it is in one and they have no shop elsewhere. */
  sideWith(this: Sim, p: Player, s: Shack | undefined) {
    this.joinByTrade(p, s);
    if (this.warTown(p) || !s?.village || !this.world.zoneAt(s.pos).war || s.owner < 0 || p.village === s.village) return;
    if (s.owner !== p.id && this.shacks.some((x) => x.owner === p.id && x.village && isShop(x.kind) && this.world.zoneAt(x.pos).war)) return;
    p.village = s.village;
    this.log('village', `${p.name} belongs to ${s.village} now`, 'info', [p.id], p.pos);
  }

  /** Nobody belongs to villages that are gone, and whoever owns a shop in one belongs to it. */
  stepWar(this: Sim) {
    if (!this.world.war || this.time < this.warCheckAt) return;
    this.warCheckAt = this.time + WAR_CHECK;
    const standing = new Set(this.shacks.filter((s) => isShop(s.kind)).map((s) => s.village));
    for (const p of this.players) if (p.village && !standing.has(p.village)) p.village = undefined;
    for (const p of this.players) {
      const town = this.warTown(p);
      if (town && p.village !== town) p.village = town;
    }
    for (const v of villages(this.shacks)) {
      for (const s of v.shops) {
        const owner = this.player(s.owner);
        if (owner && !this.shacks.some((x) => x.owner === owner.id && x.village && x.village === owner.village)) this.sideWith(owner, s);
      }
    }
  }
}
