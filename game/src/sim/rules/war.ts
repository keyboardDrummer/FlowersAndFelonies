/**
 * Villages at war, in a zone that has it (see `war` in ../zones.ts).
 *
 * You fight for the village where you have a shop, and otherwise for the one where you last bought something. Killing someone
 * who fights for another village takes coins out of their pocket. A village has room for so many fighters for each of its shops, so
 * the biggest does not get everyone, and losing shops costs it. You belong to it until you buy in another one, or until no shop
 * of it stands anymore: dying does not change it. Whoever never bought anything in a village is in nobody's way.
 */
import { isShop, Shack } from '../shacks';
import { villages } from '../shops';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

/** How often sides are looked at again (seconds): villages come and go. */
const WAR_CHECK = 1;
/** A village has room for this many fighters for every shop in it (whoever has a shop there always fits). */
export const FIGHTERS_PER_SHOP = 4;

export class WarRules extends OnSim {
  warCheckAt = 0;
  fightersPerShop = FIGHTERS_PER_SHOP;

  /** How many more can come and fight for a village. */
  villageRoom(this: Sim, name: string): number {
    const shops = this.shacks.filter((s) => s.village === name && isShop(s.kind)).length;
    return shops * this.fightersPerShop - this.players.filter((p) => p.village === name).length;
  }

  /** Whether these two fight for different villages. */
  atWar(this: Sim, p: Player, q: Player): boolean {
    return !!p.village && !!q.village && p.village !== q.village && !!this.world.zone.war;
  }

  /** p did something at this shop: from now on they fight for its village, if it is in one and they have no shop elsewhere. */
  sideWith(this: Sim, p: Player, s: Shack | undefined) {
    if (!this.world.zone.war || !s?.village || s.owner < 0 || p.village === s.village) return;
    if (s.owner !== p.id && this.shacks.some((x) => x.owner === p.id && x.village && isShop(x.kind))) return;
    if (s.owner !== p.id && this.villageRoom(s.village) <= 0) return;
    p.village = s.village;
    this.log('village', `${p.name} fights for ${s.village} now`, 'info', [p.id], p.pos);
  }

  /** Villages that are gone have nobody to fight for them, and whoever owns a shop in one fights for it. */
  stepWar(this: Sim) {
    if (!this.world.zone.war || this.time < this.warCheckAt) return;
    this.warCheckAt = this.time + WAR_CHECK;
    const standing = new Set(this.shacks.map((s) => s.village));
    for (const p of this.players) if (p.village && !standing.has(p.village)) p.village = undefined;
    for (const v of villages(this.shacks)) {
      for (const s of v.shops) {
        const owner = this.player(s.owner);
        if (owner && !this.shacks.some((x) => x.owner === owner.id && x.village && x.village === owner.village)) this.sideWith(owner, s);
      }
    }
  }
}
