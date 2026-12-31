/** What the smithy and the bowyer share: they both sell weapons. */
import type { Player } from '../sim/sim';
import {
  WEAPON_LIFE,
  weaponClass,
  WEAPONS,
  WeaponSpec,
  weaponSpec,
} from '../sim/weapons';
import type { Asks, CanPay, Stock } from './building';
import { card, clock } from './format';

/** The builder's share at a smithy or bowyer: far fewer coins are spent on weapons than on boots or clothes (see balanceGuide.md). */
export const WEAPON_SHARE = 0.75;

/** The weapons a smithy (or a bowyer: bows) sells. */
export const weaponsOf = (bows: boolean) => WEAPONS.filter((w) => (weaponClass(w.id) === 'bow') === bows);

export function weaponStock(goods: WeaponSpec[], me: Player, now: number, pictures: Map<string, string>, asks: Asks, canPay: CanPay): Stock {
  const carrying = me.carried ? weaponSpec(me.carried)!.name.toLowerCase() : null;
  const cards = goods.map((w) => {
    const carried = me.carried === w.id;
    return card({
      picture: pictures.get(w.id),
      standIn: '<span class="swatch" style="background:#8a8a96"></span>',
      name: w.name,
      blurb: w.blurb,
      ...(carried ? { having: `<b>Carrying</b>${me.carriedUntil > 0 ? `: ${clock(Math.max(0, me.carriedUntil - now))} left` : ''}` } : {}),
      // Carrying one: a new one, for the same price.
      button: `<button data-arm="${w.id}" class="buy" ${!canPay(asks(w.price)) ? 'disabled' : ''}>◉ ${asks(w.price)}${carried ? ' · new one' : ''}</button>`,
    });
  });
  return {
    note:
      `You carry one thing at a time: what you buy takes the place of ${carrying ? `your ${carrying}` : 'empty hands'}, and it wears out ${WEAPON_LIFE / 60} minutes after you buy it, or is lost when you die. ` +
      'Then you have only your slingshot.',
    cards: cards.join(''),
  };
}
