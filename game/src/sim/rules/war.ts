/**
 * Whose side everyone is on, in a zone where villages raid each other (see `war` in ../zones.ts, and packs.ts for the raids).
 *
 * AI players belong to the village where they have a shop, and otherwise to the one where they last bought something, until no shop
 * of it stands anymore: dying does not change it. People choose for themselves (see townsfolk.ts). It forbids nothing, but bots go on raids with their neighbours,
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

  /** p did something at this shop: from now on they belong to its village, if it is in one and they have no shop elsewhere. */
  sideWith(this: Sim, p: Player, s: Shack | undefined) {
    if (p.isHuman || !s?.village || !this.world.zoneAt(s.pos).war || s.owner < 0 || p.village === s.village) return;
    if (s.owner !== p.id && this.shacks.some((x) => x.owner === p.id && x.village && isShop(x.kind) && this.world.zoneAt(x.pos).war)) return;
    p.village = s.village;
    this.log('village', `${p.name} belongs to ${s.village} now`, 'info', [p.id], p.pos);
  }

  /** Nobody belongs to villages that are gone, and whoever owns a shop in one belongs to it. */
  stepWar(this: Sim) {
    if (!this.world.war || this.time < this.warCheckAt) return;
    this.warCheckAt = this.time + WAR_CHECK;
    const standing = new Set(this.shacks.map((s) => s.village));
    for (const p of this.players) if (!p.isHuman && p.village && !standing.has(p.village)) p.village = undefined;
    for (const v of villages(this.shacks)) {
      for (const s of v.shops) {
        const owner = this.player(s.owner);
        if (owner && !this.shacks.some((x) => x.owner === owner.id && x.village && x.village === owner.village)) this.sideWith(owner, s);
      }
    }
  }
}
