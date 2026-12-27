/** What the smithy and the bowyer share: they both sell weapons. */
import type { Player } from '../sim/sim';
import {
  weaponClass,
  WEAPONS,
  WeaponSpec,
  weaponSpec,
} from '../sim/weapons';
import type { Asks, Stock } from './building';
import { card } from './format';

/** The builder's share at a smithy or bowyer: far fewer coins are spent on weapons than on boots or clothes (see balanceGuide.md). */
export const WEAPON_SHARE = 0.75;

/** The weapons a smithy (or a bowyer: bows) sells. */
export const weaponsOf = (bows: boolean) => WEAPONS.filter((w) => (weaponClass(w.id) === 'bow') === bows);

/** "12 shots", "8 blocks", "30 swings": what is left in a weapon, or in a new one. */
export const usesText = (w: WeaponSpec, uses: number) => {
  const what = w.cls === 'bow' ? 'shot' : w.cls === 'shield' ? 'block' : 'swing';
  return `${uses} ${what}${uses === 1 ? '' : 's'}`;
};

export function weaponStock(goods: WeaponSpec[], me: Player, pictures: Map<string, string>, asks: Asks): Stock {
  const name = (id: Player['carried']) => weaponSpec(id)!.name.toLowerCase();
  const cards = goods.map((w) => {
    const uses = me.carried === w.id ? me.carriedUses : me.spare?.weapon === w.id ? me.spare.uses : null;
    const where = me.carried === w.id ? 'In hand' : 'On your back';
    return card({
      picture: pictures.get(w.id),
      standIn: '<span class="swatch" style="background:#8a8a96"></span>',
      name: w.name,
      blurb: `${w.blurb} Lasts ${usesText(w, w.uses)}.`,
      ...(uses !== null ? { having: `<b>${where}</b>${uses > 0 ? `: ${usesText(w, uses)} left` : ''}` } : {}),
      // Carrying one: a new one, for the same price.
      button: `<button data-arm="${w.id}" class="buy" ${me.coins < asks(w.price) ? 'disabled' : ''}>◉ ${asks(w.price)}${uses !== null ? ' · new one' : ''}</button>`,
    });
  });
  const room = me.carried && me.spare
    ? `What you buy takes the place of the ${name(me.carried)} in your hand; the ${name(me.spare.weapon)} on your back stays`
    : me.carried
      ? `What you buy comes to hand, and your ${name(me.carried)} goes on your back`
      : 'What you buy comes to hand';
  return {
    note: `You carry two weapons: one in hand, one on your back (<kbd>1</kbd> swaps them). ${room}. A weapon breaks after so many uses, and you lose both when you die.`,
    cards: cards.join(''),
  };
}
